import { z } from 'zod';
import { tanggalBelumLewat } from '@/lib/date';
import { daftarTerbatas, MAKS_FASILITAS, MAKS_GAMBAR } from '@/lib/validations/list';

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
  facilities: daftarTerbatas(
    z
      .array(z.string().trim().min(1, 'Nama fasilitas tidak boleh kosong.'))
      .min(1, 'Minimal cantumkan 1 fasilitas kamar.'),
    MAKS_FASILITAS,
    `Fasilitas maksimal ${MAKS_FASILITAS}.`,
  ),
  images: daftarTerbatas(
    z.array(z.string().url('Format URL gambar tidak valid.')),
    MAKS_GAMBAR,
    `Gambar maksimal ${MAKS_GAMBAR}.`,
  ).default([]),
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

// Daftar status reservasi resmi yang selaras dengan schema.prisma
export const STATUS_RESERVASI = ['PENDING', 'CONFIRMED', 'CANCELLED'] as const;

// Skema validasi login untuk POST /api/v1/auth/login
export const skemaLoginApi = z.object({
  email: z
    .string({ required_error: 'Email wajib diisi.' })
    .trim()
    .toLowerCase()
    .email('Format email tidak valid.'),
  password: z
    .string({ required_error: 'Password wajib diisi.' })
    .min(1, 'Password wajib diisi.')
    .max(128, 'Password terlalu panjang.'),
});

// Skema validasi pengajuan reservasi baru untuk POST /api/v1/reservations
export const skemaReservasiBaru = z.object({
  roomId: skemaId,
  // Hanya string: z.coerce.date mengubah null menjadi 1 Januari 1970
  checkInDate: z
    .string({
      required_error: 'Tanggal mulai sewa (checkInDate) wajib diisi.',
      invalid_type_error: 'Tanggal mulai sewa (checkInDate) tidak valid.',
    })
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: 'Tanggal mulai sewa (checkInDate) tidak valid.',
    })
    .refine((val) => Number.isNaN(Date.parse(val)) || tanggalBelumLewat(val), {
      message: 'Tanggal mulai sewa (checkInDate) tidak boleh di masa lalu.',
    })
    .transform((val) => new Date(val)),
  durationMonths: z.coerce
    .number({ required_error: 'Durasi sewa wajib berupa angka.' })
    .int('Durasi sewa harus bilangan bulat.')
    .min(1, 'Durasi sewa minimal 1 bulan.')
    .max(24, 'Durasi sewa maksimal 24 bulan.'),
  notes: z
    .string()
    .trim()
    .max(500, 'Catatan maksimal 500 karakter.')
    .optional(),
});

// Skema validasi pembaruan status reservasi untuk PATCH /api/v1/reservations/{id}
export const skemaReservasiUbah = z.object({
  status: z.enum(STATUS_RESERVASI, {
    errorMap: () => ({
      message: 'Status reservasi harus PENDING, CONFIRMED, atau CANCELLED.',
    }),
  }),
});

// Skema parameter query untuk GET /api/v1/reservations
export const skemaKueriReservasi = z.object({
  halaman: z.coerce.number().int().min(1, 'Halaman minimal 1.').default(1),
  batas: z.coerce
    .number()
    .int()
    .min(1, 'Batas minimal 1.')
    .max(50, 'Batas maksimal 50.')
    .default(10),
  status: z
    .enum(STATUS_RESERVASI, {
      errorMap: () => ({
        message: 'Filter status harus PENDING, CONFIRMED, atau CANCELLED.',
      }),
    })
    .optional(),
});

// Skema parameter query untuk integrasi layanan eksternal GET /api/v1/external/geocode
export const skemaKueriGeocode = z.object({
  q: z
    .string({ required_error: 'Parameter alamat (q) wajib diisi.' })
    .trim()
    .min(3, 'Kata kunci lokasi minimal 3 karakter.')
    .max(200, 'Kata kunci lokasi maksimal 200 karakter.'),
});

// Skema payload bukti reservasi digital bertanda tangan Ed25519
export const skemaPayloadBuktiReservasi = z.object({
  version: z.literal('rstay-receipt-v1'),
  reservationId: z.string().trim().min(1, 'reservationId wajib diisi.'),
  userId: z.string().trim().min(1, 'userId wajib diisi.'),
  roomId: z.string().trim().min(1, 'roomId wajib diisi.'),
  checkInDate: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'checkInDate harus berformat tanggal ISO yang valid.'),
  durationMonths: z.number().int().min(1, 'Durasi minimal 1 bulan.').max(24, 'Durasi maksimal 24 bulan.'),
  totalPrice: z.number().finite().min(0, 'totalPrice tidak boleh negatif.'),
  status: z.enum(STATUS_RESERVASI, {
    errorMap: () => ({
      message: 'Status reservasi harus PENDING, CONFIRMED, atau CANCELLED.',
    }),
  }),
  issuedAt: z
    .string()
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'issuedAt harus berformat tanggal ISO yang valid.'),
  keyId: z.string().trim().min(4, 'keyId minimal 4 karakter.').max(80, 'keyId terlalu panjang.'),
});

// Skema verifikasi bukti reservasi digital untuk POST /api/v1/reservations/verify-receipt
export const skemaVerifikasiBuktiReservasi = z.object({
  receipt: z.object({
    payload: skemaPayloadBuktiReservasi,
    signature: z
      .string({ required_error: 'Tanda tangan digital wajib diisi.' })
      .trim()
      .min(16, 'Format tanda tangan tidak valid.')
      .max(256, 'Format tanda tangan terlalu panjang.'),
    algorithm: z.literal('Ed25519', {
      errorMap: () => ({ message: 'Algoritma tanda tangan harus Ed25519.' }),
    }),
    publicKeyFingerprint: z.string().trim().optional(),
  }),
});

// Skema pencabutan kunci penandatangan untuk POST /api/v1/crypto/keys/revoke
export const skemaCabutKunci = z.object({
  keyId: z
    .string({ required_error: 'ID kunci (keyId) wajib diisi.' })
    .trim()
    .min(4, 'ID kunci minimal 4 karakter.')
    .max(80, 'ID kunci terlalu panjang.'),
  reason: z
    .string({ required_error: 'Alasan pencabutan wajib diisi.' })
    .trim()
    .min(5, 'Alasan pencabutan minimal 5 karakter.')
    .max(200, 'Alasan pencabutan maksimal 200 karakter.'),
});
