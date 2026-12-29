import React, { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { daftarKamarPublik } from '@/lib/services/room';
import KatalogKamarClient from '@/components/rooms/RoomCatalog';
import KartuCuaca from '@/components/weather/WeatherCard';

const satuNilai = (nilai: string | string[] | undefined) => (Array.isArray(nilai) ? nilai[0] : nilai) ?? '';

export default async function RoomsCatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Jangan prerender saat build: database tidak tersedia (dan tidak boleh dibutuhkan) di dalam docker build
  await connection();
  const { q, tipe } = await searchParams;
  const kataKunci = satuNilai(q).slice(0, 100);
  const tipeAwal = satuNilai(tipe);
  const { kamar, diambilPada } = await daftarKamarPublik();
  const waktuDiambil = new Date(diambilPada).toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
  });

  return (
    <div className="min-h-screen bg-slate-50 py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigasi */}
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-sm text-slate-600">
          <Link
            href="/"
            className="hover:text-blue-600 underline font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            Beranda
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-semibold">Katalog Kamar</span>
        </nav>

        {/* Header Halaman Katalog */}
        <div className="mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Katalog Kamar
          </h1>
          <p className="mt-2 text-base text-slate-600 max-w-2xl">
            Saring dan bandingkan semua kamar R-Stay menurut lokasi, tipe, harga, dan ketersediaan.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <p>Data diambil pukul {waktuDiambil} WIB</p>
            <Suspense fallback={<p>Memuat suhu kampus…</p>}>
              <KartuCuaca />
            </Suspense>
          </div>
        </div>

        {/* key: pencarian baru dari beranda memulai ulang saringan */}
        <KatalogKamarClient
          key={`${kataKunci}|${tipeAwal}`}
          initialRooms={kamar}
          kataKunciAwal={kataKunci}
          tipeAwal={tipeAwal}
        />
      </div>
    </div>
  );
}
