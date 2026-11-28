import { z } from 'zod';

export const TIPE_KAMAR = ['Putra', 'Putri', 'Campur'] as const;

export const skemaKamarDasar = z.object({
  name: z
    .string({ required_error: 'Nama kamar wajib diisi.' })
    .trim()
    .min(3, 'Judul minimal 3 karakter.')
    .max(100, 'Judul maksimal 100 karakter.'),
  slug: z
    .string()
    .trim()
    .min(3, 'Slug minimal 3 karakter.')
    .max(120, 'Slug maksimal 120 karakter.')
    .regex(/^[a-z0-9-]+$/, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.')
    .optional(),
  price: z
    .number({ required_error: 'Harga sewa wajib berupa angka.' })
    .min(100000, 'Harga sewa minimal Rp 100.000 per bulan.')
    .max(100000000, 'Harga sewa tidak valid.'),
  type: z.enum(TIPE_KAMAR, {
    errorMap: () => ({ message: 'Tipe kamar tidak dikenal (Putra, Putri, atau Campur).' }),
  }),
  location: z
    .string({ required_error: 'Lokasi kos wajib diisi.' })
    .trim()
    .min(5, 'Lokasi kos minimal 5 karakter.'),
  facilities: z
    .array(z.string().trim().min(1, 'Nama fasilitas tidak boleh kosong.'))
    .min(1, 'Minimal cantumkan 1 fasilitas kamar.'),
  images: z.array(z.string().url('Format URL gambar tidak valid.')).default([]),
});

// POST /api/v1/rooms: isAvailable opsional dengan default true
export const skemaKamarBaru = skemaKamarDasar.extend({
  isAvailable: z.boolean().default(true),
});

// PATCH /api/v1/rooms/{id}: minimal 1 field dikirim
export const skemaKamarUbah = skemaKamarDasar
  .extend({ isAvailable: z.boolean() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, {
    message: 'Kirim minimal satu field yang diubah.',
  });

// GET /api/v1/rooms?halaman=1&batas=10&type=Putri
export const skemaKueriKamar = z.object({
  halaman: z.coerce.number().int().min(1, 'Halaman minimal 1.').default(1),
  batas: z.coerce
    .number()
    .int()
    .min(1, 'Batas minimal 1.')
    .max(50, 'Batas maksimal 50.')
    .default(10),
  type: z
    .enum(TIPE_KAMAR, {
      errorMap: () => ({ message: 'Filter type harus Putra, Putri, atau Campur.' }),
    })
    .optional(),
});

// Validasi ID CUID atau slug pada path [id] (panjang < 4 / karakter ilegal -> 400)
export const skemaId = z
  .string()
  .trim()
  .min(4, 'ID kamar minimal 4 karakter.')
  .max(64, 'ID kamar maksimal 64 karakter.')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Format ID kamar tidak valid.');
