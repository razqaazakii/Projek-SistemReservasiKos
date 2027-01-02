import { problem } from '@/lib/api/problem';
import { ambilCuaca } from '@/lib/external/weather';

// GET /api/v1/cuaca
export async function GET() {
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return problem(503, 'Service Unavailable', {
      detail: 'Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat.',
    });
  }

  return Response.json(cuaca, {
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
