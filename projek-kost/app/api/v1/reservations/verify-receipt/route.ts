import { bacaJson, galatValidasi } from '@/lib/api/problem';
import { verifikasiBuktiReservasi } from '@/lib/crypto/receipt-signature';
import { skemaVerifikasiBuktiReservasi } from '@/lib/skema';

/**
 * POST /api/v1/reservations/verify-receipt
 * Memverifikasi keaslian bukti reservasi digital memakai kunci publik Ed25519 dan status registry kunci.
 * Endpoint bersifat publik karena hanya menggunakan kunci publik (fail-closed pada manipulasi / kunci dicabut).
 */
export async function POST(request: Request) {
  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaVerifikasiBuktiReservasi.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  const hasilVerifikasi = await verifikasiBuktiReservasi(hasil.data.receipt);

  return Response.json(
    { data: hasilVerifikasi },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
