import 'server-only';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { sinkronkanKetersediaanKamar } from '@/lib/services/room-availability';
import { bacaPii, enkripsiPii } from '@/lib/pii';
import { hitungTotalHarga } from '@/lib/pricing';
import type { STATUS_RESERVASI } from '@/lib/validations/api';

/**
 * Aturan bisnis reservasi untuk REST API dan Server Action, agar keduanya selalu sama.
 * Setiap mutasi berjalan dalam satu transaksi dan mengunci baris kamar lebih dulu, sehingga
 * dua permintaan bersamaan untuk kamar yang sama diproses bergantian.
 */
export type StatusReservasi = (typeof STATUS_RESERVASI)[number];

export type KodeGalatReservasi =
  | 'KAMAR_TIDAK_ADA'
  | 'KAMAR_PENUH'
  | 'DUPLIKAT'
  | 'RESERVASI_TIDAK_ADA'
  | 'KAMAR_SUDAH_DIKONFIRMASI'
  | 'TRANSISI_DITOLAK';

const PESAN: Record<KodeGalatReservasi, string> = {
  KAMAR_TIDAK_ADA: 'Kamar tidak ditemukan.',
  KAMAR_PENUH: 'Kamar sedang tidak tersedia.',
  DUPLIKAT: 'Email ini sudah memiliki reservasi aktif di kamar ini',
  RESERVASI_TIDAK_ADA: 'Data reservasi tidak ditemukan di database.',
  KAMAR_SUDAH_DIKONFIRMASI:
    'Kamar ini sudah disetujui untuk reservasi lain. Batalkan reservasi tersebut lebih dulu.',
  TRANSISI_DITOLAK:
    'Perubahan status ini tidak diizinkan. Reservasi yang sudah disetujui hanya bisa dibatalkan, dan yang sudah dibatalkan tidak bisa diaktifkan lagi.',
};

/** Status hanya boleh maju. Mengirim status yang sama tetap diterima tanpa mengubah data. */
const TRANSISI_SAH: Record<StatusReservasi, readonly StatusReservasi[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['CANCELLED'],
  CANCELLED: [],
};

export class GalatReservasi extends Error {
  constructor(readonly kode: KodeGalatReservasi) {
    super(PESAN[kode]);
    this.name = 'GalatReservasi';
  }

  get statusHttp(): 404 | 409 {
    return this.kode === 'KAMAR_TIDAK_ADA' || this.kode === 'RESERVASI_TIDAK_ADA' ? 404 : 409;
  }
}

/** Menahan transaksi lain atas kamar yang sama sampai transaksi ini selesai. */
async function kunciKamar(tx: Prisma.TransactionClient, idAtauSlug: string) {
  await tx.$queryRaw`SELECT "id" FROM "Room" WHERE "id" = ${idAtauSlug} OR "slug" = ${idAtauSlug} FOR UPDATE`;
}

/** Sama seperti kunciKamar, tetapi dari ID reservasi. Data reservasi dibaca SETELAH kunci didapat. */
async function kunciKamarReservasi(tx: Prisma.TransactionClient, reservasiId: string) {
  await tx.$queryRaw`SELECT k."id" FROM "Room" k JOIN "Reservation" r ON r."roomId" = k."id" WHERE r."id" = ${reservasiId} FOR UPDATE OF k`;
}

/** P2025: baris sudah dihapus permintaan lain saat transaksi ini menunggu kunci kamar. */
function petakanBarisHilang(e: unknown): never {
  if (e && typeof e === 'object' && (e as { code?: unknown }).code === 'P2025') {
    throw new GalatReservasi('RESERVASI_TIDAK_ADA');
  }
  throw e;
}

export async function buatReservasi<S extends Prisma.ReservationSelect>(
  input: {
    userId: string;
    /** ID atau slug kamar */
    roomId: string;
    checkInDate: Date;
    durationMonths: number;
    notes?: string | null;
  },
  select: S,
): Promise<Prisma.ReservationGetPayload<{ select: S }>> {
  const { userId, roomId, checkInDate, durationMonths, notes } = input;

  return prisma.$transaction(async (tx) => {
    await kunciKamar(tx, roomId);
    const room = await tx.room.findFirst({
      where: { OR: [{ id: roomId }, { slug: roomId }] },
      select: { id: true, price: true, isAvailable: true },
    });
    if (!room) throw new GalatReservasi('KAMAR_TIDAK_ADA');
    if (!room.isAvailable) throw new GalatReservasi('KAMAR_PENUH');

    const aktif = await tx.reservation.findFirst({
      where: { roomId: room.id, userId, status: { not: 'CANCELLED' } },
      select: { id: true },
    });
    if (aktif) throw new GalatReservasi('DUPLIKAT');

    const dibuat = await tx.reservation.create({
      data: {
        userId,
        roomId: room.id,
        checkInDate,
        durationMonths,
        totalPrice: hitungTotalHarga(room.price, durationMonths),
        notes: notes ? enkripsiPii('Reservation.notes', userId, notes) : null,
        status: 'PENDING',
      },
      select,
    });
    return dibuat as Prisma.ReservationGetPayload<{ select: S }>;
  });
}

/**
 * Mengubah status sesuai TRANSISI_SAH dan menyinkronkan ketersediaan kamar.
 * Penghuni dicatat saat CONFIRMED dan dihapus saat persetujuan itu dibatalkan.
 * Satu kamar hanya boleh memiliki satu reservasi CONFIRMED.
 */
export async function ubahStatusReservasi<S extends Prisma.ReservationSelect>(
  id: string,
  status: StatusReservasi,
  select: S,
): Promise<Prisma.ReservationGetPayload<{ select: S }>> {
  return prisma.$transaction(async (tx) => {
    await kunciKamarReservasi(tx, id);
    const reservasi = await tx.reservation.findUnique({
      where: { id },
      select: {
        status: true,
        userId: true,
        roomId: true,
        checkInDate: true,
        notes: true,
        room: { select: { price: true } },
      },
    });
    if (!reservasi) throw new GalatReservasi('RESERVASI_TIDAK_ADA');
    const { userId, roomId, status: statusLama } = reservasi;

    if (status === statusLama) {
      const tetap = await tx.reservation.findUniqueOrThrow({ where: { id }, select });
      return tetap as Prisma.ReservationGetPayload<{ select: S }>;
    }
    if (!TRANSISI_SAH[statusLama].includes(status)) throw new GalatReservasi('TRANSISI_DITOLAK');

    if (status === 'CONFIRMED') {
      const lain = await tx.reservation.count({
        where: { roomId, status: 'CONFIRMED', id: { not: id } },
      });
      if (lain > 0) throw new GalatReservasi('KAMAR_SUDAH_DIKONFIRMASI');
    }

    const diperbarui = await tx.reservation
      .update({ where: { id }, data: { status }, select })
      .catch(petakanBarisHilang);
    // Menolak pesanan PENDING tidak menyentuh kamar, karena pesanan itu belum pernah mengisinya
    if (status === 'CONFIRMED' || statusLama === 'CONFIRMED') {
      await sinkronkanKetersediaanKamar(roomId, id, status, tx);
    }
    if (statusLama === 'CONFIRMED') await hapusPenghuni(tx, userId, roomId);

    if (status === 'CONFIRMED') {
      const penghuni = await tx.penghuni.findFirst({
        where: { userId, roomId },
        select: { id: true },
      });
      if (!penghuni) {
        const jatuhTempo = new Date(reservasi.checkInDate);
        jatuhTempo.setMonth(jatuhTempo.getMonth() + 1);

        await tx.penghuni.create({
          data: {
            userId,
            roomId,
            nik: enkripsiPii('Penghuni.nik', userId, 'BELUM_DIISI'),
            tanggalMasuk: reservasi.checkInDate,
            biayaSewa: reservasi.room.price,
            deposit: 0,
            statusBayar: 'Belum Bayar',
            jatuhTempo,
            catatan: enkripsiPii(
              'Penghuni.catatan',
              userId,
              bacaPii('Reservation.notes', userId, reservasi.notes) ||
                'Penghuni dari reservasi terkonfirmasi',
            ),
          },
        });
      }
    }

    return diperbarui as Prisma.ReservationGetPayload<{ select: S }>;
  });
}

/** Satu kamar hanya punya satu reservasi CONFIRMED, jadi tidak ada persetujuan lain yang memakai baris ini. */
async function hapusPenghuni(tx: Prisma.TransactionClient, userId: string, roomId: string) {
  await tx.penghuni.deleteMany({ where: { userId, roomId } });
}

/** Menghapus reservasi. Bila sudah CONFIRMED, kamarnya dibuka kembali dan data penghuninya dihapus. */
export async function hapusReservasi(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await kunciKamarReservasi(tx, id);
    const dihapus = await tx.reservation
      .delete({ where: { id }, select: { status: true, userId: true, roomId: true } })
      .catch(petakanBarisHilang);
    if (dihapus.status === 'CONFIRMED') {
      await sinkronkanKetersediaanKamar(dihapus.roomId, id, 'CANCELLED', tx);
      await hapusPenghuni(tx, dihapus.userId, dihapus.roomId);
    }
  });
}
