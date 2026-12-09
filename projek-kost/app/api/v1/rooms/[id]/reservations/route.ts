import { prisma } from '@/lib/prisma';
import { wajibLoginApi } from '@/lib/api/auth';
import { bacaId, problem } from '@/lib/api/problem';
import { bacaPii } from '@/lib/pii';

type Ctx = { params: Promise<{ id: string }> };

// GET /api/v1/rooms/{id}/reservations (wajib login; PENYEWA hanya melihat reservasi miliknya)
export async function GET(request: Request, { params }: Ctx) {
  const auth = await wajibLoginApi(
    request,
    'Autentikasi diperlukan untuk melihat daftar reservasi kamar.',
  );
  if (!auth.ok) return auth.res;

  const id = await bacaId(params);
  if (id === null) {
    return problem(400, 'Bad Request', {
      detail: 'id harus berupa CUID atau slug yang valid (minimal 4 karakter).',
    });
  }

  const isAdmin = auth.pengguna.role.toUpperCase() === 'ADMIN';

  const room = await prisma.room.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    select: {
      id: true,
      reservations: {
        // Isolasi ReBAC: penyewa hanya melihat reservasi miliknya sendiri pada kamar ini
        where: isAdmin ? undefined : { userId: auth.pengguna.id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          roomId: true,
          checkInDate: true,
          durationMonths: true,
          totalPrice: true,
          notes: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });

  if (!room) {
    return problem(404, 'Not Found', { detail: `Kamar ${id} tidak ditemukan.` });
  }

  return Response.json({
    data: room.reservations.map((r) => ({
      ...r,
      notes: bacaPii('Reservation.notes', r.user.id, r.notes),
    })),
  });
}
