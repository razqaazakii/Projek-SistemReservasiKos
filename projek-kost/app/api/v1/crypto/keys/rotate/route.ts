import { wajibAdminApi } from '@/lib/api/auth';
import { rotasiKunciPenandatangan } from '@/lib/crypto/key-manager';

/**
 * POST /api/v1/crypto/keys/rotate
 * Melakukan rotasi pasangan kunci penandatangan Ed25519 secara halus (khusus ADMIN).
 * Kunci lama diubah ke status 'retired' agar tetap dapat memverifikasi bukti reservasi lama.
 */
export async function POST(request: Request) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk merotasi kunci penandatangan.',
    'Hanya pengelola (ADMIN) yang berwenang merotasi kunci penandatangan.',
  );
  if (!auth.ok) return auth.res;

  const hasil = await rotasiKunciPenandatangan();

  return Response.json(
    { data: hasil },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
