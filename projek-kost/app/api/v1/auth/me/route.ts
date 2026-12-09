import { prisma } from '@/lib/prisma';
import { problem } from '@/lib/api/problem';
import { bacaSesiDariRequest, bangunSetCookieSesi } from '@/lib/session';

/**
 * GET /api/v1/auth/me
 * Mengembalikan profil pengguna yang sedang terautentikasi (fail-closed 401 bila tanpa sesi valid).
 */
export async function GET(request: Request) {
  const sesi = await bacaSesiDariRequest(request);
  if (!sesi) {
    const res = problem(401, 'Unauthorized', {
      detail: 'Autentikasi diperlukan untuk mengakses profil pengguna.',
    });
    // Cookie basi dihapus agar tidak terus dikirim dan memicu peringatan sesi palsu (RULE-003)
    res.headers.set('Set-Cookie', bangunSetCookieSesi('', 0));
    return res;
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
