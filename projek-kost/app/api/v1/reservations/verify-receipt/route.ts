import { bacaJson, galatValidasi } from '@/lib/api/problem';
import { verifikasiBuktiReservasi } from '@/lib/crypto/receipt-signature';
import { periksaStatusTerkini } from '@/lib/crypto/receipt-status';
import { skemaVerifikasiBuktiReservasi } from '@/lib/validations/api';

/**
 * POST /api/v1/reservations/verify-receipt
 * Memverifikasi keaslian bukti reservasi digital memakai kunci publik Ed25519 dan status registry kunci,
 * lalu mencocokkannya dengan status reservasi terkini.
 * Endpoint bersifat publik; status reservasi hanya dibuka kepada pemegang bukti yang tanda tangannya sah.
 */
export async function POST(request: Request) {
  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaVerifikasiBuktiReservasi.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  const { receipt } = hasil.data;
  const hasilVerifikasi = await periksaStatusTerkini(receipt, await verifikasiBuktiReservasi(receipt));

  return Response.json(
    { data: hasilVerifikasi },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
