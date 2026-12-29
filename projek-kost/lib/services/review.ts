import 'server-only';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import type { UlasanInput } from '@/lib/validations/review';

/**
 * Aturan bisnis ulasan kamar (KEB-07) untuk REST API dan Server Action, agar keduanya selalu sama.
 * Hanya penyewa yang reservasinya pernah disetujui (CONFIRMED) di kamar itu yang boleh mengulas.
 */
export type KodeGalatUlasan = 'KAMAR_TIDAK_ADA' | 'BUKAN_PENYEWA' | 'DUPLIKAT';

const PESAN: Record<KodeGalatUlasan, string> = {
  KAMAR_TIDAK_ADA: 'Kamar tidak ditemukan.',
  BUKAN_PENYEWA: 'Hanya penyewa yang pernah menempati kamar ini yang dapat memberi ulasan.',
  DUPLIKAT: 'Anda sudah memberi ulasan untuk kamar ini.',
};

export class GalatUlasan extends Error {
  constructor(readonly kode: KodeGalatUlasan) {
    super(PESAN[kode]);
    this.name = 'GalatUlasan';
  }

  get statusHttp(): 403 | 404 | 409 {
    if (this.kode === 'KAMAR_TIDAK_ADA') return 404;
    return this.kode === 'BUKAN_PENYEWA' ? 403 : 409;
  }
}

/** Field yang aman ditampilkan publik: hanya nama pengulas, tanpa email atau ID akun. */
const ULASAN_SELECT = {
  id: true,
  rating: true,
  comment: true,
  createdAt: true,
  user: { select: { name: true } },
} as const;

export type UlasanPublik = Prisma.ReviewGetPayload<{ select: typeof ULASAN_SELECT }>;

async function cariKamar(idAtauSlug: string) {
  return prisma.room.findFirst({ where: { OR: [{ id: idAtauSlug }, { slug: idAtauSlug }] }, select: { id: true } });
}

/** Daftar ulasan terbaru beserta rata-rata dan jumlahnya. Mengembalikan null bila kamar tidak ada. */
export async function daftarUlasan(idAtauSlug: string) {
  const kamar = await cariKamar(idAtauSlug);
  if (!kamar) return null;

  const [data, agregat] = await prisma.$transaction([
    prisma.review.findMany({
      where: { roomId: kamar.id },
      orderBy: { createdAt: 'desc' },
      select: ULASAN_SELECT,
    }),
    prisma.review.aggregate({ where: { roomId: kamar.id }, _avg: { rating: true }, _count: true }),
  ]);

  const rataRata = agregat._avg.rating;
  return {
    data,
    ringkasan: {
      rataRata: rataRata === null ? null : Math.round(rataRata * 10) / 10,
      jumlah: agregat._count,
    },
  };
}

/** Menyimpan ulasan. Peran dan kepemilikan diperiksa di sini, bukan dipercaya dari klien. */
export async function buatUlasan(
  pengguna: { id: string; role: string },
  idAtauSlug: string,
  input: UlasanInput,
): Promise<UlasanPublik> {
  const kamar = await cariKamar(idAtauSlug);
  if (!kamar) throw new GalatUlasan('KAMAR_TIDAK_ADA');

  if (pengguna.role.toUpperCase() !== 'PENYEWA') throw new GalatUlasan('BUKAN_PENYEWA');

  const pernahMenyewa = await prisma.reservation.findFirst({
    where: { userId: pengguna.id, roomId: kamar.id, status: 'CONFIRMED' },
    select: { id: true },
  });
  if (!pernahMenyewa) throw new GalatUlasan('BUKAN_PENYEWA');

  try {
    return await prisma.review.create({
      data: { userId: pengguna.id, roomId: kamar.id, rating: input.rating, comment: input.comment },
      select: ULASAN_SELECT,
    });
  } catch (e) {
    // P2002: indeks unik (userId, roomId) menolak ulasan kedua, termasuk dua kiriman bersamaan
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new GalatUlasan('DUPLIKAT');
    }
    throw e;
  }
}
