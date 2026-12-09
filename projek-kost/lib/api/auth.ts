import { prisma } from '@/lib/prisma';
import { problem } from '@/lib/api/problem';
import { catatDitolak } from '@/lib/security-logger';
import { bacaSesiDariRequest } from '@/lib/session';

export interface PenggunaApi {
  id: string;
  email: string;
  role: string;
}

/**
 * Mengambil identitas pengguna otoritatif dari database berdasarkan cookie sesi pada Request.
 * Memastikan id dan role selalu berasal dari server, bukan input klien.
 */
export async function ambilPenggunaSesi(request: Request): Promise<PenggunaApi | null> {
  const sesi = await bacaSesiDariRequest(request);
  if (!sesi) return null;

  return prisma.user.findUnique({
    where: sesi.userId ? { id: sesi.userId } : { email: sesi.email },
    select: { id: true, email: true, role: true },
  });
}

/**
 * Penjaga autentikasi fail-closed untuk Route Handler API v1.
 * Mengembalikan 401 Problem Details (RFC 9457) apabila sesi tidak ada atau tidak valid.
 */
export async function wajibLoginApi(
  request: Request,
  detail: string = 'Autentikasi diperlukan untuk mengakses sumber daya ini.',
) {
  const pengguna = await ambilPenggunaSesi(request);
  if (!pengguna) {
    await catatDitolak('unauthenticated', {}, request);
    return {
      ok: false as const,
      res: problem(401, 'Unauthorized', { detail }),
    };
  }
  return { ok: true as const, pengguna };
}

/**
 * Penjaga otorisasi RBAC fail-closed khusus peran ADMIN untuk Route Handler API v1.
 * Mengembalikan 401 jika belum login atau 403 jika peran bukan ADMIN.
 */
export async function wajibAdminApi(
  request: Request,
  detailAuth: string = 'Autentikasi diperlukan untuk melakukan operasi ini.',
  detailRole: string = 'Hanya pengelola (ADMIN) yang berwenang melakukan operasi ini.',
) {
  const auth = await wajibLoginApi(request, detailAuth);
  if (!auth.ok) return auth;

  if (auth.pengguna.role.toUpperCase() !== 'ADMIN') {
    await catatDitolak(
      'forbidden_role',
      { actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );
    return {
      ok: false as const,
      res: problem(403, 'Forbidden', { detail: detailRole }),
    };
  }

  return auth;
}
