import { prisma } from '@/lib/prisma';
import { bacaId, bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { bacaSesiDariRequest } from '@/lib/session';
import { skemaReservasiUbah } from '@/lib/skema';

type Ctx = { params: Promise<{ id: string }> };

/**
 * Mengambil identitas pengguna otoritatif dari sesi aktif pada Request.
 */
async function ambilPenggunaSesi(request: Request) {
  const sesi = await bacaSesiDariRequest(request);
  if (!sesi) return null;

  return prisma.user.findUnique({
    where: sesi.userId ? { id: sesi.userId } : { email: sesi.email },
    select: { id: true, email: true, role: true },
  });
}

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
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk melihat detail reservasi.',
    });
  }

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
    return problem(403, 'Forbidden', {
      detail: 'Anda tidak memiliki izin mengakses reservasi milik pengguna lain.',
    });
  }

  return Response.json({ data: reservation });
}

/**
 * PATCH /api/v1/reservations/{id}
 * Mengubah status reservasi (PENDING / CONFIRMED / CANCELLED), khusus peran ADMIN.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk memperbarui reservasi.',
    });
  }

  const isAdmin = pengguna.role.toUpperCase() === 'ADMIN';
  if (!isAdmin) {
    return problem(403, 'Forbidden', {
      detail: 'Hanya pengelola (ADMIN) yang berwenang mengubah status reservasi.',
    });
  }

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
    return galatValidasi(hasil.error);
  }

  const existing = await prisma.reservation.findUnique({
    where: { id },
    select: { id: true },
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

  return Response.json({ data: updated });
}

/**
 * DELETE /api/v1/reservations/{id}
 * Menghapus atau membatalkan reservasi (hanya pemilik reservasi atau ADMIN).
 */
export async function DELETE(request: Request, { params }: Ctx) {
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk menghapus reservasi.',
    });
  }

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
    return problem(403, 'Forbidden', {
      detail: 'Anda tidak memiliki izin menghapus reservasi milik pengguna lain.',
    });
  }

  const deleted = await prisma.reservation.delete({
    where: { id },
    select: { id: true },
  });

  return Response.json({
    message: 'Reservasi berhasil dihapus.',
    id: deleted.id,
  });
}
