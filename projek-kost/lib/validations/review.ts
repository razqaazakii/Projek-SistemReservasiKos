import { z } from 'zod';

export const MIN_KOMENTAR = 10;
export const MAKS_KOMENTAR = 500;

/** Isian ulasan kamar (KEB-07), dipakai bersama oleh REST API, Server Action, dan formulir. */
export const skemaUlasan = z.object({
  rating: z.coerce
    .number({ invalid_type_error: 'Rating wajib berupa angka.' })
    .int('Rating harus bilangan bulat.')
    .min(1, 'Rating minimal 1.')
    .max(5, 'Rating maksimal 5.'),
  comment: z
    .string({ required_error: 'Ulasan wajib diisi.' })
    .trim()
    .min(MIN_KOMENTAR, `Ulasan minimal ${MIN_KOMENTAR} karakter.`)
    .max(MAKS_KOMENTAR, `Ulasan maksimal ${MAKS_KOMENTAR} karakter.`),
});

export type UlasanInput = z.infer<typeof skemaUlasan>;
