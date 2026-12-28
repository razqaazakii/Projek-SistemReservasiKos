import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { GalatReservasi, buatReservasi } from '@/lib/services/reservation';
import { wajibLoginApi } from '@/lib/api/auth';
import { bacaJson, catatGalatInput, galatValidasi, problem } from '@/lib/api/problem';
import { bukaCatatanReservasi } from '@/lib/pii';
import { terbitkanBuktiDariReservasi } from '@/lib/crypto/receipt-signature';
import { catatKejadian } from '@/lib/security-logger';
import { skemaKueriReservasi, skemaReservasiBaru } from '@/lib/validations/api';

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
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk melihat daftar reservasi.',
  );
  if (!auth.ok) return auth.res;
  const { pengguna } = auth;

  const kueri = skemaKueriReservasi.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!kueri.success) {
    const { fieldErrors } = kueri.error.flatten();
    await catatGalatInput(request, 400, Object.keys(fieldErrors));
    return problem(400, 'Bad Request', {
      detail: 'Parameter kueri reservasi tidak valid.',
      errors: fieldErrors,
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

  return Response.json({ data: data.map(bukaCatatanReservasi), meta: { halaman, batas, total } });
}

/**
 * POST /api/v1/reservations
 * Membuat reservasi baru untuk pengguna terautentikasi; harga dihitung ulang di sisi server.
 */
export async function POST(request: Request) {
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk membuat reservasi.',
  );
  if (!auth.ok) return auth.res;
  const { pengguna } = auth;

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaReservasiBaru.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  // Harga, ketersediaan, dan duplikat diperiksa di layanan yang sama dengan Server Action
  let reservation;
  try {
    reservation = await buatReservasi(
      { ...hasil.data, userId: pengguna.id },
      RESERVATION_SELECT,
    );
  } catch (e) {
    if (!(e instanceof GalatReservasi)) throw e;
    return problem(e.statusHttp, e.statusHttp === 404 ? 'Not Found' : 'Conflict', {
      detail: e.message,
    });
  }

  await catatKejadian(
      'data.reservation.mutated',
      { action: 'create', resource_id: reservation.id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );

  const receipt = await terbitkanBuktiDariReservasi(reservation);

  return Response.json(
    {
      ...bukaCatatanReservasi(reservation),
      ...(receipt ? { receipt } : {}),
    },
    {
      status: 201,
      headers: { Location: `/api/v1/reservations/${reservation.id}` },
    },
  );
}
