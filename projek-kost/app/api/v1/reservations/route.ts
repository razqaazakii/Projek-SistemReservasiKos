import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { bacaSesiDariRequest } from '@/lib/session';
import { skemaKueriReservasi, skemaReservasiBaru } from '@/lib/skema';

/**
 * Menyelaraskan identitas sesi dengan record pengguna otoritatif di database.
 * Memastikan userId dan role selalu berasal dari server/database, bukan input klien.
 */
async function ambilPenggunaSesi(request: Request) {
  const sesi = await bacaSesiDariRequest(request);
  if (!sesi) return null;

  return prisma.user.findUnique({
    where: sesi.userId ? { id: sesi.userId } : { email: sesi.email },
    select: { id: true, email: true, role: true },
  });
}

// Field aman yang dikembalikan untuk daftar/detail reservasi (bebas data sensitif)
const RESERVATION_SELECT = {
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
 * GET /api/v1/reservations
 * ADMIN melihat seluruh reservasi; PENYEWA hanya melihat reservasi miliknya (ReBAC).
 */
export async function GET(request: NextRequest) {
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk melihat daftar reservasi.',
    });
  }

  const kueri = skemaKueriReservasi.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!kueri.success) {
    return problem(400, 'Bad Request', {
      detail: 'Parameter kueri reservasi tidak valid.',
      errors: kueri.error.flatten().fieldErrors,
    });
  }

  const { halaman, batas, status } = kueri.data;
  const isAdmin = pengguna.role.toUpperCase() === 'ADMIN';

  // Terapkan isolasi kepemilikan (ownership) untuk peran selain ADMIN
  const where = {
    ...(isAdmin ? {} : { userId: pengguna.id }),
    ...(status ? { status } : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.reservation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (halaman - 1) * batas,
      take: batas,
      select: RESERVATION_SELECT,
    }),
    prisma.reservation.count({ where }),
  ]);

  return Response.json({ data, meta: { halaman, batas, total } });
}

/**
 * POST /api/v1/reservations
 * Membuat reservasi baru untuk pengguna terautentikasi; harga dihitung ulang di sisi server.
 */
export async function POST(request: Request) {
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk membuat reservasi.',
    });
  }

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaReservasiBaru.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error);
  }

  const { roomId, checkInDate, durationMonths, notes } = hasil.data;

  // Mendukung pencarian kamar berdasarkan ID CUID maupun slug
  const room = await prisma.room.findFirst({
    where: { OR: [{ id: roomId }, { slug: roomId }] },
    select: { id: true, price: true, isAvailable: true },
  });

  if (!room) {
    return problem(404, 'Not Found', {
      detail: `Kamar ${roomId} tidak ditemukan.`,
    });
  }

  if (!room.isAvailable) {
    return problem(409, 'Conflict', {
      detail: 'Kamar sedang tidak tersedia untuk dipesan.',
    });
  }

  // Hitung totalPrice di server untuk mencegah manipulasi harga dari sisi klien
  const totalPrice = room.price * durationMonths;

  const reservation = await prisma.reservation.create({
    data: {
      userId: pengguna.id,
      roomId: room.id,
      checkInDate,
      durationMonths,
      totalPrice,
      notes: notes ?? null,
      status: 'PENDING',
    },
    select: RESERVATION_SELECT,
  });

  return Response.json(reservation, {
    status: 201,
    headers: { Location: `/api/v1/reservations/${reservation.id}` },
  });
}
