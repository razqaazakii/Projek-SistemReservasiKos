import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Menyinkronkan flag ketersediaan kamar setelah status reservasi diperbarui.
 * Jika reservasi dibatalkan atau dikembalikan ke PENDING, kamar hanya tersedia kembali
 * apabila tidak ada reservasi lain yang masih berstatus CONFIRMED pada kamar tersebut.
 */
export async function sinkronkanKetersediaanKamar(
  roomId: string,
  reservationId: string,
  status: string,
  db: Prisma.TransactionClient = prisma,
): Promise<void> {
  if (status === 'CONFIRMED') {
    await db.room.update({
      where: { id: roomId },
      data: { isAvailable: false },
    });
    return;
  }

  if (status === 'CANCELLED' || status === 'PENDING') {
    const masihTerkonfirmasi = await db.reservation.count({
      where: {
        roomId,
        status: 'CONFIRMED',
        id: { not: reservationId },
      },
    });

    await db.room.update({
      where: { id: roomId },
      data: { isAvailable: Number(masihTerkonfirmasi ?? 0) === 0 },
    });
  }
}
