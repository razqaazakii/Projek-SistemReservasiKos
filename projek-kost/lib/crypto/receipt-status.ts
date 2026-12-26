import 'server-only';
import { prisma } from '@/lib/prisma';
import type {
  ReceiptVerificationResult,
  SignedReservationReceipt,
} from '@/lib/crypto/receipt-signature';

/**
 * Mencocokkan bukti yang tanda tangannya sah dengan status reservasi terkini.
 * Bukti lama ditolak bila reservasinya sudah dibatalkan, dihapus, atau statusnya berubah. Pengecualiannya
 * bukti PENDING yang kemudian disetujui: isinya tetap benar dan statusnya hanya maju.
 */
export async function periksaStatusTerkini(
  receipt: SignedReservationReceipt,
  hasil: ReceiptVerificationResult,
): Promise<ReceiptVerificationResult> {
  // Status tidak dibuka kepada pemegang bukti palsu
  if (!hasil.valid) return hasil;

  const reservasi = await prisma.reservation.findUnique({
    where: { id: receipt.payload.reservationId },
    select: { status: true },
  });
  const currentStatus = reservasi?.status ?? 'DELETED';
  const tertulis = receipt.payload.status;
  const masihBerlaku =
    currentStatus === tertulis || (tertulis === 'PENDING' && currentStatus === 'CONFIRMED');

  return masihBerlaku
    ? { ...hasil, currentStatus }
    : { ...hasil, valid: false, reason: 'RESERVATION_STATUS_CHANGED', currentStatus };
}
