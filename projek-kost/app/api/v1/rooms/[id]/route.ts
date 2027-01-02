import { revalidateTag } from 'next/cache';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { wajibAdminApi } from '@/lib/api/auth';
import { bacaId, bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { catatKejadian } from '@/lib/security-logger';
import { skemaKamarUbah } from '@/lib/validations/api';

type Ctx = { params: Promise<{ id: string }> };

const idTidakSah = () =>
  problem(400, 'Bad Request', {
    detail: 'id harus berupa CUID atau slug yang valid (minimal 4 karakter).',
  });

const tidakAda = (id: string) =>
  problem(404, 'Not Found', { detail: `Kamar ${id} tidak ditemukan.` });

const rekamanTidakAda = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025';

// GET /api/v1/rooms/{id}
export async function GET(_request: Request, { params }: Ctx) {
  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const room = await prisma.room.findFirst({
    where: { OR: [{ id }, { slug: id }] },
  });

  return room ? Response.json(room) : tidakAda(id);
}

// PATCH /api/v1/rooms/{id} (khusus ADMIN — fail-closed 401/403)
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk memperbarui kamar kos.',
    'Hanya pengelola (ADMIN) yang berwenang memperbarui data kamar kos.',
  );
  if (!auth.ok) return auth.res;

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaKamarUbah.safeParse(body.data);
  if (!hasil.success) return galatValidasi(hasil.error, request);

  const existing = await prisma.room.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    select: { id: true },
  });
  if (!existing) return tidakAda(id);

  try {
    const room = await prisma.room.update({
      where: { id: existing.id },
      data: hasil.data,
    });
    await catatKejadian(
      'data.room.mutated',
      { action: 'update', resource_id: room.id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );
    revalidateTag('kamar', 'max');
    return Response.json(room);
  } catch (e) {
    if (rekamanTidakAda(e)) return tidakAda(id);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return problem(409, 'Conflict', {
        detail: 'Slug kamar sudah digunakan.',
      });
    }
    throw e;
  }
}

// DELETE /api/v1/rooms/{id} (khusus ADMIN — fail-closed 401/403)
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk menghapus kamar kos.',
    'Hanya pengelola (ADMIN) yang berwenang menghapus kamar kos.',
  );
  if (!auth.ok) return auth.res;

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const existing = await prisma.room.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    select: { id: true },
  });
  if (!existing) return tidakAda(id);

  const [jumlahReservasi, jumlahPenghuni] = await Promise.all([
    prisma.reservation.count({ where: { roomId: existing.id } }),
    prisma.penghuni.count({ where: { roomId: existing.id } }),
  ]);

  if (jumlahReservasi > 0 || jumlahPenghuni > 0) {
    return problem(409, 'Conflict', {
      detail: `Kamar ${id} masih memiliki ${jumlahReservasi} reservasi dan ${jumlahPenghuni} data penghuni terkait.`,
    });
  }

  try {
    await prisma.room.delete({ where: { id: existing.id } });
  } catch (e) {
    if (rekamanTidakAda(e)) return tidakAda(id);
    throw e;
  }

  await catatKejadian(
      'data.room.mutated',
      { action: 'delete', resource_id: existing.id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );
  revalidateTag('kamar', 'max');

  return new Response(null, { status: 204 });
}
