import { wajibLoginApi } from '@/lib/api/auth';
import { bacaId, bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { catatDitolak } from '@/lib/security-logger';
import { GalatUlasan, buatUlasan, daftarUlasan } from '@/lib/services/review';
import { skemaUlasan } from '@/lib/validations/review';

type Ctx = { params: Promise<{ id: string }> };

const idTidakSah = () =>
  problem(400, 'Bad Request', {
    detail: 'id harus berupa CUID atau slug yang valid (minimal 4 karakter).',
  });

const JUDUL = { 403: 'Forbidden', 404: 'Not Found', 409: 'Conflict' } as const;

// GET /api/v1/rooms/{id}/reviews (publik)
export async function GET(_request: Request, { params }: Ctx) {
  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const hasil = await daftarUlasan(id);
  if (!hasil) return problem(404, 'Not Found', { detail: `Kamar ${id} tidak ditemukan.` });

  return Response.json(hasil);
}

// POST /api/v1/rooms/{id}/reviews (penyewa yang reservasinya pernah disetujui di kamar ini)
export async function POST(request: Request, { params }: Ctx) {
  const auth = await wajibLoginApi(request, 'Autentikasi diperlukan untuk memberi ulasan.');
  if (!auth.ok) return auth.res;

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const isian = skemaUlasan.safeParse(body.data);
  if (!isian.success) return galatValidasi(isian.error, request);

  try {
    const ulasan = await buatUlasan(auth.pengguna, id, isian.data);
    return Response.json(ulasan, { status: 201 });
  } catch (e) {
    if (!(e instanceof GalatUlasan)) throw e;
    if (e.kode === 'BUKAN_PENYEWA') {
      await catatDitolak(
        'not_owner',
        { actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase(), resource: 'review' },
        request,
      );
    }
    return problem(e.statusHttp, JUDUL[e.statusHttp], { detail: e.message });
  }
}
