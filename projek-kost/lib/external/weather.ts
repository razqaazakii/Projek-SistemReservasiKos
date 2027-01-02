import 'server-only';
import { z } from 'zod';

const skemaOpenMeteo = z.object({
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
  }),
});

export type Cuaca = {
  suhuC: number;
  waktu: string;
};

const DEFAULT_CUACA_API_URL = 'https://api.open-meteo.com/v1/forecast';

/**
 * Mengambil data cuaca terkini dari layanan eksternal Open-Meteo secara fail-safe.
 * Mengembalikan null (tanpa melempar galat) jika terjadi timeout, galat jaringan,
 * status HTTP non-2xx, atau bentuk payload tidak sesuai skema Zod.
 */
export async function ambilCuaca(
  lat = -6.23,
  lon = 106.78,
): Promise<Cuaca | null> {
  try {
    const url = new URL(process.env.CUACA_API_URL ?? DEFAULT_CUACA_API_URL);
    url.searchParams.set('latitude', String(lat));
    url.searchParams.set('longitude', String(lon));
    url.searchParams.set('current', 'temperature_2m');
    url.searchParams.set('timezone', 'Asia/Jakarta');

    const res = await fetch(url, {
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      console.error('cuaca: status', res.status);
      return null;
    }

    const body: unknown = await res.json();
    const hasil = skemaOpenMeteo.safeParse(body);
    if (!hasil.success) {
      console.error('cuaca: format respons berubah');
      return null;
    }

    return {
      suhuC: hasil.data.current.temperature_2m,
      waktu: hasil.data.current.time,
    };
  } catch (err) {
    const namaGalat = err instanceof Error ? err.name : 'UnknownError';
    console.error('cuaca: gagal', namaGalat);
    return null;
  }
}
