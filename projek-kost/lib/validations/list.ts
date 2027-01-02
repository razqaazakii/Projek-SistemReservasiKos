import { z } from 'zod';

export const MAKS_FASILITAS = 30;
export const MAKS_GAMBAR = 10;

/**
 * Array dengan batas jumlah yang diperiksa SEBELUM isinya divalidasi.
 * `.max()` bawaan Zod 3 tetap memeriksa setiap item, sehingga daftar raksasa
 * dapat menghabiskan memori (GHSA-mrhx-c7xc-m3w5).
 */
export function daftarTerbatas<T extends z.ZodTypeAny>(skema: z.ZodArray<T, 'many' | 'atleastone'>, maks: number, pesan: string) {
  return z
    .unknown()
    .refine((nilai) => !Array.isArray(nilai) || nilai.length <= maks, pesan)
    .pipe(skema);
}
