import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { buatRef, catatKejadian } from '@/lib/security-logger';

export interface SesiPengguna {
  id: string;
  userId: string;
  email: string;
  role: string;
}

interface PayloadTokenSesi {
  sid: string;
  userId: string;
  email: string;
  role: string;
  /** Sidik hash kata sandi saat token terbit; berubah bila kata sandi diganti */
  pwd: string;
  exp: number;
}

// Disimpan di globalThis agar proxy.ts, Route Handler, dan Server Action memakai kunci dev yang sama, juga saat HMR
const globalForSession = globalThis as unknown as { devSessionSecret: string };

export const SESSION_COOKIE_NAME = 'sesi';
const SESSION_MAX_AGE_SECONDS = 86400; // 24 jam

/**
 * Mengambil kunci HMAC sesi dari environment.
 * Dipisahkan tegas dari PRODUCT_ENCRYPTION_KEY (pemisahan domain kunci kriptografi).
 * Di luar produksi, memakai kunci acak per proses bila SESSION_SECRET belum disetel.
 */
function ambilKunciHmacSesi(): string {
  const envKey = process.env.SESSION_SECRET?.trim();
  if (envKey) {
    if (envKey.length < 32) {
      throw new Error('SESSION_SECRET minimal 32 karakter.');
    }
    return envKey;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET wajib dikonfigurasi di lingkungan produksi.');
  }

  if (!globalForSession.devSessionSecret) {
    globalForSession.devSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForSession.devSessionSecret;
}

/**
 * Membuat tanda tangan HMAC-SHA256 dalam format base64url untuk payload sesi.
 */
function tandaTanganiPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', ambilKunciHmacSesi())
    .update(payloadB64)
    .digest('base64url');
}

/**
 * Mengikat token ke hash kata sandi saat ini, sehingga mengganti kata sandi mematikan semua sesi lama.
 * Hasilnya HMAC terpotong, jadi hash aslinya tidak bisa dibaca dari cookie.
 */
function sidikSandi(hashSandi: string): string {
  return tandaTanganiPayload(`sandi:${hashSandi}`).slice(0, 22);
}

/**
 * Membuat token sesi baru bertanda tangan HMAC-SHA256.
 */
export function buatTokenSesi(
  email: string,
  role: string,
  userId: string,
  hashSandi: string,
): { sessionId: string; token: string } {
  const sessionId = crypto.randomUUID();
  const payload: PayloadTokenSesi = {
    sid: sessionId,
    userId,
    email,
    role,
    pwd: sidikSandi(hashSandi),
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = tandaTanganiPayload(payloadB64);

  return {
    sessionId,
    token: `${payloadB64}.${signature}`,
  };
}

type HasilPeriksa =
  | { sesi: SesiPengguna; pwd: string; exp: number; alasan?: undefined }
  | {
      sesi: null;
      alasan: 'missing' | 'malformed' | 'bad_signature' | 'expired';
      // Hanya terisi bila tanda tangannya sah, sehingga isinya dapat dipercaya
      pemilik?: { sid: string; userId: string };
    };

/**
 * Memeriksa tanda tangan dan masa berlaku token cookie sesi tanpa membaca database,
 * sekaligus menyebutkan alasan penolakannya untuk log keamanan.
 */
function periksaTokenSesi(rawToken: string | undefined | null): HasilPeriksa {
  const token = rawToken?.trim();
  if (!token) return { sesi: null, alasan: 'missing' };

  const [payloadB64, receivedSig, ...sisa] = token.split('.');
  if (!payloadB64 || !receivedSig || sisa.length > 0) {
    return { sesi: null, alasan: 'malformed' };
  }

  const receivedBuf = Buffer.from(receivedSig, 'utf8');
  const expectedBuf = Buffer.from(tandaTanganiPayload(payloadB64), 'utf8');

  // Gunakan timingSafeEqual agar tidak rentan terhadap timing attack
  if (
    receivedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(receivedBuf, expectedBuf)
  ) {
    return { sesi: null, alasan: 'bad_signature' };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8'),
    ) as Partial<PayloadTokenSesi>;

    if (
      !parsed.sid ||
      !parsed.userId ||
      !parsed.email ||
      !parsed.role ||
      !parsed.pwd ||
      typeof parsed.exp !== 'number'
    ) {
      return { sesi: null, alasan: 'malformed' };
    }
    const pemilik = { sid: parsed.sid, userId: parsed.userId };
    if (parsed.exp <= Date.now()) return { sesi: null, alasan: 'expired', pemilik };

    return {
      sesi: {
        id: parsed.sid,
        userId: parsed.userId,
        email: parsed.email,
        role: parsed.role,
      },
      pwd: parsed.pwd,
      exp: parsed.exp,
    };
  } catch {
    return { sesi: null, alasan: 'malformed' };
  }
}

/**
 * Memverifikasi token lalu mencocokkannya dengan database, sehingga role dan email selalu yang terbaru
 * dan sesi ditolak setelah logout, akun dihapus, atau kata sandinya diganti.
 *
 * Penolakan dicatat bila cookie ada; pengunjung tanpa cookie tidak dicatat.
 * Token dan ID sesi tidak pernah ditulis ke log.
 */
export async function verifikasiDanCatatSesi(
  rawToken: string | undefined | null,
  request?: Request,
): Promise<SesiPengguna | null> {
  const hasil = periksaTokenSesi(rawToken);
  if (hasil.alasan === 'missing') return null;

  let alasan: string | undefined = hasil.alasan;
  const pemilik = hasil.sesi ? { sid: hasil.sesi.id, userId: hasil.sesi.userId } : hasil.pemilik;

  if (hasil.sesi) {
    const [akun, dicabut] = await Promise.all([
      prisma.user.findUnique({
        where: { id: hasil.sesi.userId },
        select: { email: true, role: true, password: true },
      }),
      prisma.revokedSession.findUnique({ where: { sid: hasil.sesi.id }, select: { sid: true } }),
    ]);
    if (akun && !dicabut && sidikSandi(akun.password) === hasil.pwd) {
      return { ...hasil.sesi, email: akun.email, role: akun.role };
    }
    alasan = dicabut ? 'revoked' : akun ? 'password_changed' : 'account_missing';
  }

  await catatKejadian(
    pemilik && alasan !== 'expired' ? 'auth.session.revoked_replay' : 'auth.session.invalid',
    {
      reason: alasan,
      actor: pemilik?.userId,
      session_ref: pemilik && buatRef(pemilik.sid),
    },
    request,
  );
  return null;
}

/**
 * Menyusun string header Set-Cookie aman (HttpOnly) untuk dipakai di Route Handler API.
 */
export function bangunSetCookieSesi(token: string, maxAgeSeconds: number = SESSION_MAX_AGE_SECONDS): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.NODE_ENV === 'production') {
    parts.push('Secure');
  }
  return parts.join('; ');
}

/**
 * Mengambil nilai cookie 'sesi' dari header Cookie HTTP secara manual (berguna untuk Request API & pengujian).
 */
function ekstrakCookieDariHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(pair.slice(idx + 1).trim());
      } catch {
        return pair.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

/**
 * Membuat sesi baru dan menyimpannya sebagai cookie HttpOnly (dipakai oleh Server Actions).
 */
export async function simpanSesi(
  email: string,
  role: string,
  userId: string,
  hashSandi: string,
): Promise<string> {
  const { sessionId, token } = buatTokenSesi(email, role, userId, hashSandi);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    path: '/',
    httpOnly: true, // Dikunci agar tidak bisa dibaca/diubah lewat document.cookie (proteksi XSS)
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  return sessionId;
}

/**
 * Membaca dan memvalidasi sesi dari cookie 'sesi' lewat Next.js cookies().
 */
export async function bacaSesi(): Promise<SesiPengguna | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
    return await verifikasiDanCatatSesi(sessionCookie?.value);
  } catch {
    return null;
  }
}

/**
 * Membaca sesi dari Request HTTP (memprioritaskan header Cookie agar kompatibel di Route Handler & Vitest).
 */
export async function bacaSesiDariRequest(request?: Request): Promise<SesiPengguna | null> {
  if (request) {
    const tokenDariHeader = ekstrakCookieDariHeader(request.headers.get('cookie'));
    if (tokenDariHeader !== null) {
      return verifikasiDanCatatSesi(tokenDariHeader, request);
    }
  }
  return bacaSesi();
}

/**
 * Mencatat ID sesi sebagai dicabut di database, sehingga tetap berlaku setelah server dimulai ulang.
 * Token tidak sah diabaikan, supaya daftar cabut tidak bisa dipenuhi dengan nilai sembarang.
 * Mengembalikan null bila token tidak sah atau sesinya sudah dicabut sebelumnya.
 */
export async function cabutTokenSesi(rawToken: string | undefined | null): Promise<SesiPengguna | null> {
  const hasil = periksaTokenSesi(rawToken);
  if (!hasil.sesi) return null;

  // Token kedaluwarsa sudah ditolak lewat exp, jadi barisnya tidak diperlukan lagi
  await prisma.revokedSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const { count } = await prisma.revokedSession.createMany({
    data: { sid: hasil.sesi.id, expiresAt: new Date(hasil.exp) },
    skipDuplicates: true,
  });
  return count > 0 ? hasil.sesi : null;
}

export async function catatLogout(sesi: SesiPengguna | null, request?: Request): Promise<void> {
  if (!sesi) return;
  await catatKejadian(
    'auth.logout',
    { actor: sesi.userId, role: sesi.role.toUpperCase(), session_ref: buatRef(sesi.id) },
    request,
  );
}

/**
 * Mencabut sesi di database dan menghapus cookie dari peramban (Server Actions).
 * Galat database diteruskan dan cookie dipertahankan, agar pengguna tahu logout gagal dan bisa mencoba lagi.
 */
export async function hapusSesi(): Promise<void> {
  let cookieStore: Awaited<ReturnType<typeof cookies>>;
  try {
    cookieStore = await cookies();
  } catch {
    return; // Dipanggil di luar konteks Next.js cookies()
  }

  const sesi = await cabutTokenSesi(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  cookieStore.delete(SESSION_COOKIE_NAME);
  await catatLogout(sesi);
}
