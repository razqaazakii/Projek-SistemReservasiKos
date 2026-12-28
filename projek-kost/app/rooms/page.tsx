import React, { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { daftarKamarPublik } from '@/lib/services/room';
import KatalogKamarClient from '@/components/rooms/RoomCatalog';
import KartuCuaca from '@/components/weather/WeatherCard';

export default async function RoomsCatalogPage() {
  // Jangan prerender saat build: database tidak tersedia (dan tidak boleh dibutuhkan) di dalam docker build
  await connection();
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
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 mb-2">
            Pilihan Kamar Terverifikasi
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Katalog Kamar Kos R-Stay
          </h1>
          <p className="mt-2 text-base text-slate-600 max-w-2xl">
            Jelajahi berbagai pilihan kamar kos putra, putri, dan campur dengan fasilitas lengkap dan transparansi harga.
          </p>
          <p className="mt-2 text-xs font-medium text-slate-500">
            Data diambil pukul {waktuDiambil} WIB
          </p>
          <Suspense
            fallback={
              <p className="mt-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-500">
                Memuat suhu kampus…
              </p>
            }
          >
            <KartuCuaca />
          </Suspense>
        </div>

        <KatalogKamarClient initialRooms={kamar} />
      </div>
    </div>
  );
}
