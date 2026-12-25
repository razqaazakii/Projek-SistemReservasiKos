import { wajibAdminApi } from '@/lib/api/auth';
import { daftarKunciPublik } from '@/lib/crypto/key-manager';

/**
 * GET /api/v1/crypto/keys
 * Mengambil seluruh status kunci penandatangan Ed25519 (khusus ADMIN).
 */
export async function GET(request: Request) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk melihat daftar kunci penandatangan.',
    'Hanya pengelola (ADMIN) yang berwenang melihat manajemen kunci.',
  );
  if (!auth.ok) return auth.res;

  return Response.json(
    { data: await daftarKunciPublik() },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
