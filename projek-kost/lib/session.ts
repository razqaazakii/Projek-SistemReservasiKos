import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { buatRef, catatKejadian } from '@/lib/security-logger';

export interface SesiPengguna {
  id: string;
  userId: string;
  email: string;
  role: string;
  createdAt?: number;
}

interface PayloadTokenSesi {
  sid: string;
  userId: string;
  email: string;
  role: string;
  exp: number;
}

// Penyimpanan sesi di memori server + daftar ID sesi yang sudah dicabut (logout)
// Menggunakan globalThis agar proxy.ts, Route Handler, dan Server Action memakai daftar cabut yang sama
// (bundel produksi bisa memuat modul ini lebih dari sekali), dan agar tahan HMR di mode dev
const globalForSession = globalThis as unknown as {
  serverSessionMap: Map<string, SesiPengguna & { createdAt: number }>;
  revokedSessionIds: Set<string>;
  devSessionSecret: string;
};

export const serverSessionMap =
  globalForSession.serverSessionMap ||
  new Map<string, SesiPengguna & { createdAt: number }>();

const revokedSessionIds =
  globalForSession.revokedSessionIds || new Set<string>();

globalForSession.serverSessionMap = serverSessionMap;
globalForSession.revokedSessionIds = revokedSessionIds;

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
 * Membuat sesi baru di memori server sekaligus menghasilkan token bertanda tangan HMAC-SHA256.
 */
export function buatTokenSesi(
  email: string,
  role: string = 'PENYEWA',
  userId: string = '',
): { sessionId: string; token: string } {
  const sessionId = crypto.randomUUID();
  const createdAt = Date.now();
  const exp = createdAt + SESSION_MAX_AGE_SECONDS * 1000;

  // Catat ke serverSessionMap untuk audit/validasi sesi sisi server
  serverSessionMap.set(sessionId, {
    id: sessionId,
    userId,
    email,
    role,
    createdAt,
  });

  const payload: PayloadTokenSesi = {
    sid: sessionId,
    userId,
    email,
    role,
    exp,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = tandaTanganiPayload(payloadB64);

  return {
    sessionId,
    token: `${payloadB64}.${signature}`,
  };
}

type HasilPeriksa =
  | { sesi: SesiPengguna; alasan?: undefined }
  | {
      sesi: null;
      alasan: 'missing' | 'malformed' | 'bad_signature' | 'expired' | 'revoked';
      // Hanya terisi bila tanda tangannya sah, sehingga isinya dapat dipercaya
      pemilik?: { sid: string; userId?: string };
    };

/**
 * Memeriksa token cookie sesi (format signed HMAC maupun legacy UUID di serverSessionMap)
 * sekaligus menyebutkan alasan penolakannya untuk log keamanan.
 */
function periksaTokenSesi(rawToken: string | undefined | null): HasilPeriksa {
  const token = rawToken?.trim();
  if (!token) return { sesi: null, alasan: 'missing' };

  // Dukungan kompatibilitas jika ada sesi UUID lama yang tersimpan di serverSessionMap
  const legacySession = serverSessionMap.get(token);
  if (legacySession && !revokedSessionIds.has(legacySession.id)) {
    return { sesi: legacySession };
  }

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

    if (!parsed.sid || !parsed.email || !parsed.role || typeof parsed.exp !== 'number') {
      return { sesi: null, alasan: 'malformed' };
    }
    const pemilik = { sid: parsed.sid, userId: parsed.userId };
    if (parsed.exp <= Date.now()) return { sesi: null, alasan: 'expired', pemilik };
    if (revokedSessionIds.has(parsed.sid)) return { sesi: null, alasan: 'revoked', pemilik };

    return {
      sesi: {
        id: parsed.sid,
        userId: parsed.userId ?? '',
        email: parsed.email,
        role: parsed.role,
      },
    };
  } catch {
    return { sesi: null, alasan: 'malformed' };
  }
}

/**
 * Memverifikasi token cookie sesi; null bila tidak sah, kedaluwarsa, atau sudah dicabut.
 */
export function verifikasiTokenSesi(rawToken: string | undefined | null): SesiPengguna | null {
  return periksaTokenSesi(rawToken).sesi;
}

/**
 * Sama seperti verifikasiTokenSesi, ditambah pencatatan bila cookie ada tetapi ditolak.
 * Pengunjung tanpa cookie tidak dicatat. Token dan ID sesi tidak pernah ditulis ke log.
 */
export async function verifikasiDanCatatSesi(
  rawToken: string | undefined | null,
  request?: Request,
): Promise<SesiPengguna | null> {
  const hasil = periksaTokenSesi(rawToken);
  if (hasil.sesi || hasil.alasan === 'missing') return hasil.sesi;

  await catatKejadian(
    hasil.alasan === 'revoked' ? 'auth.session.revoked_replay' : 'auth.session.invalid',
    {
      reason: hasil.alasan,
      actor: hasil.pemilik?.userId || undefined,
      session_ref: hasil.pemilik && buatRef(hasil.pemilik.sid),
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
  role: string = 'admin',
  userId: string = '',
): Promise<string> {
  const { sessionId, token } = buatTokenSesi(email, role, userId);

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
 * Mencabut sesi dari memori server dan menandai ID sesi sebagai revoked.
 * Token tidak sah diabaikan, supaya daftar cabut tidak bisa dipenuhi dengan nilai sembarang.
 */
export function cabutTokenSesi(rawToken: string | undefined | null): SesiPengguna | null {
  const sesi = verifikasiTokenSesi(rawToken);
  if (sesi) {
    serverSessionMap.delete(sesi.id);
    revokedSessionIds.add(sesi.id);
  }
  return sesi;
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
 * Mencabut sesi dari Server Storage dan menghapus cookie dari peramban (Server Actions).
 */
export async function hapusSesi(): Promise<void> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
    const sesi = cabutTokenSesi(sessionCookie?.value);
    cookieStore.delete(SESSION_COOKIE_NAME);
    await catatLogout(sesi);
  } catch {
    // Abaikan jika dipanggil di luar konteks Next.js cookies()
  }
}
