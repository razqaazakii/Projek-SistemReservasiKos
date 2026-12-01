import { prisma } from '@/lib/prisma';
import { problem } from '@/lib/api/problem';
import { bacaSesiDariRequest } from '@/lib/session';

/**
 * GET /api/v1/auth/me
 * Mengembalikan profil pengguna yang sedang terautentikasi (fail-closed 401 bila tanpa sesi valid).
 */
export async function GET(request: Request) {
  const sesi = await bacaSesiDariRequest(request);
  if (!sesi) {
    return problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk mengakses profil pengguna.',
    });
  }

  // Pilih eksplisit field non-sensitif agar password tidak pernah terkirim keluar
  const user = await prisma.user.findUnique({
    where: sesi.userId ? { id: sesi.userId } : { email: sesi.email },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
    },
  });

  if (!user) {
    return problem(401, 'Unauthorized', {
      detail: 'Sesi pengguna tidak lagi valid.',
    });
  }

  return Response.json({ data: user });
}
