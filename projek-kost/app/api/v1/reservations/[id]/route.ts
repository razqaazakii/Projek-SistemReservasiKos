import { revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { sinkronkanKetersediaanKamar } from '@/lib/kamar-sync';
import { wajibAdminApi, wajibLoginApi } from '@/lib/api/auth';
import { bacaId, bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { bukaCatatanReservasi } from '@/lib/pii';
import { terbitkanBuktiDariReservasi } from '@/lib/crypto/receipt-signature';
import { catatDitolak, catatKejadian } from '@/lib/security-logger';
import { skemaReservasiUbah } from '@/lib/skema';

type Ctx = { params: Promise<{ id: string }> };

const DETAIL_SELECT = {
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
      price: true,
      location: true,
      type: true,
    },
  },
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
} as const;

/**
 * GET /api/v1/reservations/{id}
 * Hanya dapat diakses oleh pemilik reservasi terkait atau ADMIN.
 */
export async function GET(request: Request, { params }: Ctx) {
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk melihat detail reservasi.',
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
    select: DETAIL_SELECT,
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
      detail: 'Anda tidak memiliki izin mengakses reservasi milik pengguna lain.',
    });
  }

  return Response.json({ data: bukaCatatanReservasi(reservation) });
}

/**
 * PATCH /api/v1/reservations/{id}
 * Mengubah status reservasi (PENDING / CONFIRMED / CANCELLED), khusus peran ADMIN.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk memperbarui reservasi.',
    'Hanya pengelola (ADMIN) yang berwenang mengubah status reservasi.',
  );
  if (!auth.ok) return auth.res;

  const id = await bacaId(params);
  if (id === null) {
    return problem(400, 'Bad Request', {
      detail: 'id reservasi tidak valid (minimal 4 karakter alfanumerik).',
    });
  }

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaReservasiUbah.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { id: true, roomId: true },
  });

  if (!existing) {
    return problem(404, 'Not Found', {
      detail: `Reservasi ${id} tidak ditemukan.`,
    });
  }

  const updated = await prisma.reservation.update({
    where: { id },
    data: { status: hasil.data.status },
    select: DETAIL_SELECT,
  });

  await catatKejadian(
      'data.reservation.mutated',
      { action: 'update', resource_id: id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase(), status: hasil.data.status },
      request,
    );

  // Sinkronkan status ketersediaan kamar dengan tetap memeriksa apakah masih ada reservasi CONFIRMED lain
  if (
    existing.roomId &&
    (hasil.data.status === 'CONFIRMED' ||
      hasil.data.status === 'CANCELLED' ||
      hasil.data.status === 'PENDING')
  ) {
    await sinkronkanKetersediaanKamar(existing.roomId, id, hasil.data.status);
    revalidateTag('kamar', 'max');
  }

  const receipt = terbitkanBuktiDariReservasi(updated);

  return Response.json({
    data: bukaCatatanReservasi(updated),
    ...(receipt ? { receipt } : {}),
  });
}

/**
 * DELETE /api/v1/reservations/{id}
 * Menghapus atau membatalkan reservasi (hanya pemilik reservasi atau ADMIN).
 */
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk menghapus reservasi.',
  );
  if (!auth.ok) return auth.res;
  const { pengguna } = auth;

  const id = await bacaId(params);
  if (id === null) {
    return problem(400, 'Bad Request', {
      detail: 'id reservasi tidak valid (minimal 4 karakter alfanumerik).',
    });
  }

  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });

  if (!existing) {
    return problem(404, 'Not Found', {
      detail: `Reservasi ${id} tidak ditemukan.`,
    });
  }

  const isAdmin = pengguna.role.toUpperCase() === 'ADMIN';
  if (!isAdmin && existing.userId !== pengguna.id) {
    await catatDitolak(
      'not_owner',
      { actor: pengguna.id, role: pengguna.role.toUpperCase(), resource_id: id },
      request,
    );
    return problem(403, 'Forbidden', {
      detail: 'Anda tidak memiliki izin menghapus reservasi milik pengguna lain.',
    });
  }

  const deleted = await prisma.reservation.delete({
    where: { id },
    select: { id: true },
  });

  await catatKejadian(
      'data.reservation.mutated',
      { action: 'delete', resource_id: id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );

  return Response.json({
    message: 'Reservasi berhasil dihapus.',
    id: deleted.id,
  });
}
