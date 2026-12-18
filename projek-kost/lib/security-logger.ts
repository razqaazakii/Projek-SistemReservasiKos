import crypto from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { headers } from 'next/headers';

/**
 * Pencatat kejadian keamanan: satu baris JSON per kejadian, waktu ISO-8601 UTC.
 * Ditulis ke stdout dan, bila SECURITY_LOG_FILE disetel, ke berkas yang dibaca rstay-log (infra/logging).
 *
 * Pencatatan tidak boleh menggagalkan request, dan tidak boleh memuat password, token, atau PII utuh.
 */
export type KejadianKeamanan =
  | 'auth.login.success'
  | 'auth.login.failed'
  | 'auth.logout'
  | 'auth.session.invalid'
  | 'auth.session.revoked_replay'
  | 'authz.denied'
  | 'data.room.mutated'
  | 'data.reservation.mutated'
  | 'input.validation_failed';

type Rincian = Record<string, string | number | boolean | string[] | null | undefined>;
type SumberRequest = { headers: Headers; method?: string; url?: string };

const TINGKAT: Record<KejadianKeamanan, 'info' | 'warn'> = {
  'auth.login.success': 'info',
  'auth.login.failed': 'warn',
  'auth.logout': 'info',
  'auth.session.invalid': 'warn',
  'auth.session.revoked_replay': 'warn',
  'authz.denied': 'warn',
  'data.room.mutated': 'info',
  'data.reservation.mutated': 'info',
  'input.validation_failed': 'warn',
};

const KUNCI_TERLARANG = /pass|sandi|secret|token|cookie|nik|ktp|notes|catatan|phone|whatsapp|authorization/i;
const POLA_EMAIL = /[^\s@"'<>]+@[^\s@"'<>]+/g;
const MAKS_PANJANG = 200;

/** budi@example.com menjadi b***@example.com */
export function samarkanEmail(email: string): string {
  const [nama = '', domain = ''] = email.trim().toLowerCase().split('@');
  return domain ? `${nama.slice(0, 1)}***@${domain}` : '[disamarkan]';
}

/**
 * Penanda tetap untuk mengelompokkan kejadian pada akun atau sesi yang sama tanpa menulis nilai aslinya.
 * HMAC dipakai, bukan hash biasa, supaya email tidak bisa ditebak dari log.
 */
export function buatRef(nilai: string): string | undefined {
  const kunci = process.env.CRYPTO_PEPPER?.trim();
  if (!kunci) return undefined;
  return crypto
    .createHmac('sha256', kunci)
    .update(`log-keamanan:${nilai.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 16);
}

/** Identitas target login: email disamarkan ditambah penanda pengelompokan. */
export const targetLogin = (email: string): Rincian => ({
  target: samarkanEmail(email),
  target_ref: buatRef(email),
});

const rapikan = (teks: string) =>
  teks.slice(0, MAKS_PANJANG).replace(POLA_EMAIL, (e) => (e.includes('***') ? e : samarkanEmail(e)));

function sensor(rincian: Rincian): Rincian {
  return Object.fromEntries(
    Object.entries(rincian)
      .filter(([, nilai]) => nilai !== undefined)
      .map(([kunci, nilai]) => {
        if (KUNCI_TERLARANG.test(kunci)) return [kunci, '[DISENSOR]'];
        if (typeof nilai === 'string') return [kunci, rapikan(nilai)];
        if (Array.isArray(nilai)) return [kunci, nilai.slice(0, 20).map(rapikan)];
        return [kunci, nilai];
      }),
  );
}

async function bacaKonteks(request?: SumberRequest): Promise<Rincian> {
  let h: Headers | undefined = request?.headers;
  if (!h) {
    try {
      h = await headers(); // Server Action
    } catch {
      // Di luar konteks request, misalnya pengujian
    }
  }
  let path: string | undefined;
  try {
    path = request?.url ? new URL(request.url).pathname : undefined;
  } catch {
    path = undefined;
  }
  return {
    request_id: h?.get('x-request-id') ?? crypto.randomUUID(),
    // Nginx menimpa X-Real-IP, sehingga klien tidak bisa memalsukannya
    source_ip: h?.get('x-real-ip') ?? 'tidak-diketahui',
    method: request?.method,
    path: path ?? (h?.get('next-action') ? 'server-action' : undefined),
    user_agent: h?.get('user-agent')?.slice(0, 120),
  };
}

export async function catatKejadian(
  event: KejadianKeamanan,
  rincian: Rincian = {},
  request?: SumberRequest,
): Promise<void> {
  try {
    const baris = JSON.stringify({
      ts: new Date().toISOString(),
      source: 'app',
      level: TINGKAT[event],
      event,
      ...sensor({ ...(await bacaKonteks(request)), ...rincian }),
    });
    const berkas = process.env.SECURITY_LOG_FILE;
    if (berkas) appendFileSync(berkas, `${baris}\n`);
    if (process.env.NODE_ENV !== 'test') process.stdout.write(`${baris}\n`);
  } catch (galat) {
    console.error('Log keamanan gagal ditulis:', galat instanceof Error ? galat.message : 'tidak dikenal');
  }
}

/** Penolakan akses: 401 = belum login, 403 = peran atau kepemilikan tidak sesuai. */
export function catatDitolak(
  alasan: 'unauthenticated' | 'forbidden_role' | 'not_owner',
  rincian: Rincian = {},
  request?: SumberRequest,
): Promise<void> {
  return catatKejadian(
    'authz.denied',
    { reason: alasan, status_code: alasan === 'unauthenticated' ? 401 : 403, ...rincian },
    request,
  );
}
