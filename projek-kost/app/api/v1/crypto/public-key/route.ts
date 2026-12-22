import { daftarKunciPublik } from '@/lib/crypto/key-manager';

/**
 * GET /api/v1/crypto/public-key
 * Endpoint publik untuk mempublikasikan kunci publik Ed25519 aktif beserta daftar status kunci
 * (tanpa pernah membocorkan kunci privat).
 */
export async function GET() {
  return Response.json(
    { data: daftarKunciPublik() },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
