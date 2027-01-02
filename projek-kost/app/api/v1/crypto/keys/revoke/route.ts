import { wajibAdminApi } from '@/lib/api/auth';
import { bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { cabutKunciPenandatangan } from '@/lib/crypto/key-manager';
import { skemaCabutKunci } from '@/lib/validations/api';

/**
 * POST /api/v1/crypto/keys/revoke
 * Mencabut kunci penandatangan Ed25519 secara fail-closed (khusus ADMIN).
 * Seluruh bukti yang ditandatangani kunci 'revoked' akan ditolak saat verifikasi.
 */
export async function POST(request: Request) {
  const auth = await wajibAdminApi(
    request,
    'Autentikasi diperlukan untuk mencabut kunci penandatangan.',
    'Hanya pengelola (ADMIN) yang berwenang mencabut kunci penandatangan.',
  );
  if (!auth.ok) return auth.res;

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaCabutKunci.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  const pencabutan = await cabutKunciPenandatangan(hasil.data.keyId, hasil.data.reason);
  if (!pencabutan.ok) {
    if (pencabutan.code === 'NOT_FOUND') {
      return problem(404, 'Not Found', {
        detail: `Kunci penandatangan ${hasil.data.keyId} tidak ditemukan.`,
      });
    }
    return problem(409, 'Conflict', {
      detail: `Kunci penandatangan ${hasil.data.keyId} sudah pernah dicabut sebelumnya.`,
    });
  }

  return Response.json(
    {
      data: {
        revokedKey: pencabutan.revokedKey,
        replacementActiveKey: pencabutan.replacementActiveKey,
      },
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
