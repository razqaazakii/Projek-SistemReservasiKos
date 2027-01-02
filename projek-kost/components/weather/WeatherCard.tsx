import React from 'react';
import { CloudOff, Thermometer } from 'lucide-react';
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
      <p role="status" className="flex items-center gap-1.5 font-semibold text-amber-800">
        <CloudOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  return (
    <p className="flex items-center gap-1.5">
      <Thermometer className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>
        Suhu di sekitar kampus: <strong className="font-semibold">{cuaca.suhuC} °C</strong>{' '}
        (data pukul {formatJamWib(cuaca.waktu)} WIB, sumber Open-Meteo)
      </span>
    </p>
  );
}
