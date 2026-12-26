import 'server-only';
import bcrypt from 'bcryptjs';
import { kunciLogin } from '@/lib/kunci-login';
import { prisma } from '@/lib/prisma';
import { catatKejadian, targetLogin } from '@/lib/security-logger';

export const MAKS_LOGIN_GAGAL = 5;
export const TAHAN_LOGIN_DETIK = 15 * 60;

// Hash dari nilai acak yang sudah dibuang, dengan cost yang sama seperti akun asli (10)
const HASH_TIRUAN = '$2b$10$v1Wesm0NQ/RIX54Sudoq2e/IbgT6fuOrrFkPVEDzeMtcoM3jTyeFW';

type HasilLogin = { ok: true } | { ok: false; tungguDetik?: number };

/**
 * Memakai satu jatah percobaan login dan mengembalikan sisa detik penahanan bila jatahnya habis.
 * Jatah dipotong SEBELUM kata sandi diperiksa dalam satu perintah SQL, sehingga banyak percobaan
 * bersamaan tidak bisa melewati batas. Percobaan selama ditahan tidak memperpanjang penahanan.
 */
async function pakaiJatah(kunci: string): Promise<number> {
  await prisma.loginThrottle.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  const [baris] = await prisma.$queryRaw<{ attempts: number; sisa: number }[]>`
    INSERT INTO "LoginThrottle" AS t ("key", "attempts", "expiresAt")
    VALUES (${kunci}, 1, (now() AT TIME ZONE 'UTC') + ${TAHAN_LOGIN_DETIK}::int * interval '1 second')
    ON CONFLICT ("key") DO UPDATE SET
      "attempts" = LEAST(t."attempts" + 1, ${MAKS_LOGIN_GAGAL + 1}::int),
      "expiresAt" = CASE WHEN t."attempts" < ${MAKS_LOGIN_GAGAL}::int THEN EXCLUDED."expiresAt" ELSE t."expiresAt" END
    RETURNING "attempts", CEIL(EXTRACT(EPOCH FROM "expiresAt" - (now() AT TIME ZONE 'UTC')))::int AS sisa`;
  return baris.attempts > MAKS_LOGIN_GAGAL ? Math.max(baris.sisa, 1) : 0;
}

/**
 * Memeriksa kata sandi untuk REST API dan Server Action, lalu mencatat kegagalannya.
 * Email yang tidak terdaftar diperlakukan sama persis (bcrypt tetap berjalan dan jatah tetap dihitung),
 * sehingga keberadaan akun tidak bisa ditebak dari waktu respons maupun dari penahanan.
 */
export async function periksaLogin(
  user: { id: string; email: string; password: string } | null,
  isian: string,
  sandi: string,
  request?: Request,
): Promise<HasilLogin> {
  const email = user?.email ?? isian;
  const kunci = kunciLogin(email);

  const tungguDetik = await pakaiJatah(kunci);
  if (tungguDetik > 0) {
    await catatKejadian(
      'auth.login.failed',
      { status_code: 429, reason: 'account_throttled', actor: user?.id, ...targetLogin(email) },
      request,
    );
    return { ok: false, tungguDetik };
  }

  const cocok = await bcrypt.compare(sandi, user?.password || HASH_TIRUAN);
  if (!user || !cocok) {
    await catatKejadian(
      'auth.login.failed',
      {
        status_code: 401,
        reason: user ? 'bad_password' : 'unknown_account',
        actor: user?.id,
        ...targetLogin(email),
      },
      request,
    );
    return { ok: false };
  }

  await prisma.loginThrottle.deleteMany({ where: { key: kunci } });
  return { ok: true };
}

export const pesanDitahan = (detik: number): string =>
  `Terlalu banyak percobaan login. Coba lagi dalam ${Math.ceil(detik / 60)} menit.`;
