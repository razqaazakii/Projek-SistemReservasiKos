import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import bcrypt from 'bcryptjs';

/**
 * Hash kata sandi akun dengan scrypt (RFC 7914) bawaan node:crypto.
 * Parameter mengikuti OWASP Password Storage Cheat Sheet: N=2^15, r=8, p=3 (sekitar 32 MB per hash).
 *
 * Hanya untuk kode server. Tidak memakai 'server-only' karena juga diimpor prisma/seed.ts dan
 * scripts/reset-password.ts.
 */
const LN = 15;
const R = 8;
const P = 3;
const PANJANG_SALT = 16;
const PANJANG_HASH = 32;
// scrypt butuh 128*N*r byte, sedikit di atas batas bawaan Node.js (32 MB)
const MAKS_MEMORI = 64 * 1024 * 1024;

const AWALAN = `$scrypt$ln=${LN},r=${R},p=${P}$`;
const FORMAT_SCRYPT = /^\$scrypt\$ln=(\d{1,2}),r=(\d{1,2}),p=(\d{1,2})\$([A-Za-z0-9_-]{22})\$([A-Za-z0-9_-]{43})$/;

function turunkan(sandi: string, salt: Buffer, opsi: ScryptOptions): Promise<Buffer> {
  return new Promise((selesai, gagal) => {
    scrypt(sandi, salt, PANJANG_HASH, { ...opsi, maxmem: MAKS_MEMORI }, (e, hash) =>
      e ? gagal(e) : selesai(hash),
    );
  });
}

const susun = (salt: Buffer, hash: Buffer) =>
  `${AWALAN}${salt.toString('base64url')}$${hash.toString('base64url')}`;

/** Bentuk hasil: $scrypt$ln=15,r=8,p=3$<salt>$<hash>. Salt selalu acak. */
export async function hashSandi(sandi: string): Promise<string> {
  if (sandi === '') throw new TypeError('Kata sandi tidak boleh kosong.');
  const salt = randomBytes(PANJANG_SALT);
  return susun(salt, await turunkan(sandi, salt, { N: 2 ** LN, r: R, p: P }));
}

/**
 * Hash dari nilai acak yang tidak cocok dengan sandi apa pun. Dipakai saat akun tidak ada,
 * supaya waktu login tidak menunjukkan apakah sebuah email terdaftar.
 */
export const HASH_TIRUAN = susun(randomBytes(PANJANG_SALT), randomBytes(PANJANG_HASH));

/** Hash bcrypt dari versi sebelum v1.0. Diganti ke scrypt saat pemiliknya berhasil login. */
export const hashLama = (hash: string): boolean => /^\$2[aby]\$/.test(hash);

/** Mencocokkan sandi dengan hash scrypt, atau hash bcrypt lama. Format lain selalu ditolak. */
export async function cocokkanSandi(sandi: string, hash: string): Promise<boolean> {
  if (hashLama(hash)) return bcrypt.compare(sandi, hash);

  const bagian = FORMAT_SCRYPT.exec(hash);
  if (!bagian) {
    // Tetap menghitung scrypt agar akun yang datanya rusak tidak terlihat dari waktu respons
    await cocokkanSandi(sandi, HASH_TIRUAN);
    return false;
  }
  const [, ln, r, p, salt, harapan] = bagian;
  const hasil = await turunkan(sandi, Buffer.from(salt, 'base64url'), { N: 2 ** Number(ln), r: Number(r), p: Number(p) });
  return timingSafeEqual(hasil, Buffer.from(harapan, 'base64url'));
}
