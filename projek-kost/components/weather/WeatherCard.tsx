import React from 'react';
import { ambilCuaca } from '@/lib/external/weather';

function formatJamWib(waktu: string): string {
  const cocok = waktu.match(/T(\d{2}:\d{2})/);
  if (cocok) return cocok[1];

  const tanggal = new Date(waktu);
  if (!Number.isNaN(tanggal.getTime())) {
    return tanggal
      .toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: 'Asia/Jakarta',
      })
      .replace('.', ':');
  }

  return waktu;
}

/**
 * Server Component async untuk menampilkan suhu terkini dari Open-Meteo.
 * Sengaja tidak di-cache dan menampilkan status peringatan bila layanan eksternal gagal.
 */
export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-900"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  return (
    <p className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm text-sky-950">
      Suhu di sekitar kampus: <strong className="font-semibold">{cuaca.suhuC} °C</strong>{' '}
      (data pukul {formatJamWib(cuaca.waktu)} WIB, sumber Open-Meteo)
    </p>
  );
}
