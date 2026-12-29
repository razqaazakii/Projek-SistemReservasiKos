import { decryptProductAead, encryptProductAead } from './crypto_core';

/**
 * Enkripsi kolom PII/catatan dengan AEAD AES-256-GCM (PRODUCT_ENCRYPTION_KEY).
 * AAD mengikat ciphertext ke nama kolom dan pemiliknya, sehingga nilai yang dipindah ke
 * kolom atau pengguna lain ditolak saat dibuka.
 *
 * Hanya untuk kode server. Tidak memakai 'server-only' karena juga diimpor prisma/seed.ts.
 */
export type KolomPii = 'Reservation.notes' | 'Penghuni.nik' | 'Penghuni.catatan';

export const PII_TIDAK_TERBACA = '[data tidak dapat dibuka]';

const AWALAN_TERENKRIPSI = 'v1:';
const FORMAT_TERENKRIPSI = /^v1:[0-9a-f]{24}:[0-9a-f]{32}:(?:[0-9a-f]{2})+$/;

const aadPii = (kolom: KolomPii, userId: string) => `${kolom}:${userId}`;

/**
 * Dipakai scripts/encrypt-pii.ts. Cukup dilihat dari awalannya: ciphertext yang rusak tetap
 * dianggap terenkripsi, sehingga tidak pernah dienkripsi ulang sebagai teks lama.
 */
export function sudahTerenkripsi(nilai: string): boolean {
  return nilai.startsWith(AWALAN_TERENKRIPSI);
}

/** Gagal tertutup: bila kunci tidak sah, data tidak disimpan sebagai teks polos. */
export function enkripsiPii(kolom: KolomPii, userId: string, nilai: string): string {
  try {
    return encryptProductAead(nilai, null, aadPii(kolom, userId)).serialized;
  } catch {
    console.error(`Enkripsi ${kolom} gagal. Periksa PRODUCT_ENCRYPTION_KEY.`);
    throw new Error('Data tidak dapat disimpan dengan aman. Hubungi pengelola.');
  }
}

/** Melempar galat bila formatnya cacat, ciphertext diubah, konteksnya salah, atau kuncinya salah. */
export function dekripsiPii(kolom: KolomPii, userId: string, nilai: string): string {
  if (!FORMAT_TERENKRIPSI.test(nilai)) throw new Error('Format data terenkripsi tidak sah.');
  return decryptProductAead(nilai, null, aadPii(kolom, userId));
}

/**
 * Untuk tampilan: satu nilai yang rusak tidak menggagalkan seluruh daftar.
 * Teks biasa juga ditolak, supaya ciphertext tidak bisa diganti langsung di database tanpa ketahuan.
 * Data lama harus dienkripsi lebih dulu dengan scripts/encrypt-pii.ts.
 */
export function bacaPii(kolom: KolomPii, userId: string, nilai: string | null | undefined): string | null {
  if (!nilai) return null;
  try {
    return dekripsiPii(kolom, userId, nilai);
  } catch {
    console.error(`Dekripsi ${kolom} gagal.`);
    return PII_TIDAK_TERBACA;
  }
}

/** Membuka kolom notes pada hasil query reservasi sebelum dikirim ke pemilik atau ADMIN. */
export function bukaCatatanReservasi<T extends { userId: string; notes: string | null }>(r: T): T {
  return { ...r, notes: bacaPii('Reservation.notes', r.userId, r.notes) };
}
