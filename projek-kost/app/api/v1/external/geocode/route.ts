import type { NextRequest } from 'next/server';
import { problem } from '@/lib/api/problem';
import { skemaKueriGeocode } from '@/lib/validations/api';

interface NominatimItem {
  lat?: string;
  lon?: string;
  display_name?: string;
}

const NOMINATIM_ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const REQUEST_TIMEOUT_MS = 8000;

/**
 * GET /api/v1/external/geocode?q=...
 * Proxy server untuk memverifikasi alamat kos ke layanan eksternal OpenStreetMap Nominatim.
 * Host tujuan dikunci ke URL tetap untuk mencegah serangan SSRF (OWASP A01:2025).
 */
export async function GET(request: NextRequest) {
  const kueri = skemaKueriGeocode.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );

  if (!kueri.success) {
    return problem(400, 'Bad Request', {
      detail: 'Parameter pencarian lokasi tidak valid.',
      errors: kueri.error.flatten().fieldErrors,
    });
  }

  const { q } = kueri.data;

  // Susun query string ke host tepercaya OpenStreetMap Nominatim
  const targetUrl = new URL(NOMINATIM_ENDPOINT);
  targetUrl.searchParams.set('q', q);
  targetUrl.searchParams.set('format', 'jsonv2');
  targetUrl.searchParams.set('limit', '1');
  targetUrl.searchParams.set('addressdetails', '1');

  let response: Response;
  try {
    response = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: {
        // Kebijakan penggunaan Nominatim mewajibkan User-Agent pengenal aplikasi tanpa data pribadi
        'User-Agent': 'R-Stay-App/0.3 (academic-project)',
        Accept: 'application/json',
        'Accept-Language': 'id,en',
      },
      // Batasi waktu tunggu agar server tidak menggantung saat layanan eksternal lambat
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (err) {
    // Bedakan error timeout dengan kegagalan jaringan eksternal tanpa membocorkan stack trace
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');

    if (isTimeout) {
      return problem(504, 'Gateway Timeout', {
        detail: 'Layanan peta eksternal melebihi batas waktu tunggu.',
      });
    }

    return problem(502, 'Bad Gateway', {
      detail: 'Layanan peta eksternal sedang tidak dapat dijangkau.',
    });
  }

  if (!response.ok) {
    return problem(502, 'Bad Gateway', {
      detail: `Layanan peta eksternal mengembalikan status ${response.status}.`,
    });
  }

  let hasil: unknown;
  try {
    hasil = await response.json();
  } catch {
    return problem(502, 'Bad Gateway', {
      detail: 'Respons dari layanan peta eksternal tidak berformat JSON valid.',
    });
  }

  if (!Array.isArray(hasil) || hasil.length === 0) {
    return problem(404, 'Not Found', {
      detail: `Lokasi "${q}" tidak ditemukan pada layanan peta.`,
    });
  }

  const kandidat = hasil[0] as NominatimItem;
  const latNum = Number(kandidat.lat);
  const lonNum = Number(kandidat.lon);

  if (
    !Number.isFinite(latNum) ||
    !Number.isFinite(lonNum) ||
    typeof kandidat.display_name !== 'string'
  ) {
    return problem(502, 'Bad Gateway', {
      detail: 'Data koordinat dari layanan peta eksternal tidak lengkap.',
    });
  }

  return Response.json({
    data: {
      query: q,
      displayName: kandidat.display_name,
      lat: latNum,
      lon: lonNum,
      openStreetMapUrl: `https://www.openstreetmap.org/?mlat=${latNum}&mlon=${lonNum}#map=17/${latNum}/${lonNum}`,
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${latNum},${lonNum}`,
      provider: 'OpenStreetMap Nominatim',
    },
  });
}
