import { prisma } from '@/lib/prisma';
import { wajibLoginApi } from '@/lib/api/auth';
import { bacaId, problem } from '@/lib/api/problem';
import { tandatanganiBuktiReservasi } from '@/lib/crypto/receipt-signature';
import { bukaCatatanReservasi } from '@/lib/pii';
import { catatDitolak } from '@/lib/security-logger';

type Ctx = { params: Promise<{ id: string }> };

/**
 * GET /api/v1/reservations/{id}/receipt
 * Menerbitkan bukti reservasi digital bertanda tangan Ed25519 untuk pemilik reservasi atau ADMIN.
 */
export async function GET(request: Request, { params }: Ctx) {
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk mengambil bukti reservasi digital.',
  );
  if (!auth.ok) return auth.res;
  const { pengguna } = auth;

  const id = await bacaId(params);
  if (id === null) {
    return problem(400, 'Bad Request', {
      detail: 'id reservasi tidak valid (minimal 4 karakter alfanumerik).',
    });
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id },
    select: {
      id: true,
      userId: true,
      roomId: true,
      checkInDate: true,
      durationMonths: true,
      totalPrice: true,
      notes: true,
      status: true,
      createdAt: true,
      room: {
        select: {
          id: true,
          name: true,
          slug: true,
          location: true,
        },
      },
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  if (!reservation) {
    return problem(404, 'Not Found', {
      detail: `Reservasi ${id} tidak ditemukan.`,
    });
  }

  const isAdmin = pengguna.role.toUpperCase() === 'ADMIN';
  if (!isAdmin && reservation.userId !== pengguna.id) {
    await catatDitolak(
      'not_owner',
      { actor: pengguna.id, role: pengguna.role.toUpperCase(), resource_id: id },
      request,
    );
    return problem(403, 'Forbidden', {
      detail: 'Anda tidak memiliki izin mengambil bukti reservasi milik pengguna lain.',
    });
  }

  const statusBukti =
    reservation.status === 'CONFIRMED' || reservation.status === 'CANCELLED'
      ? reservation.status
      : 'PENDING';

  const receipt = await tandatanganiBuktiReservasi({
    reservationId: reservation.id,
    userId: reservation.userId,
    roomId: reservation.roomId,
    checkInDate: reservation.checkInDate,
    durationMonths: reservation.durationMonths,
    totalPrice: reservation.totalPrice,
    status: statusBukti,
  });

  return Response.json(
    {
      data: {
        reservation: bukaCatatanReservasi(reservation),
        receipt,
      },
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
