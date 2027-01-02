import React, { Suspense } from 'react';
import Form from 'next/form';
import Link from 'next/link';
import { ArrowRight, BedDouble, MapPin, Search, ShieldCheck, Tag } from 'lucide-react';
import FeaturedRooms, { FeaturedRoomsSkeleton } from '@/components/rooms/FeaturedRooms';

const KEUNGGULAN = [
  {
    Ikon: MapPin,
    judul: 'Lokasi Strategis',
    isi: 'Pilihan kos dekat kampus seperti ITB, UB, UNAIR, dan Universitas Pertamina.',
  },
  {
    Ikon: BedDouble,
    judul: 'Fasilitas Lengkap',
    isi: 'Ada pilihan kamar dengan AC, WiFi, kamar mandi dalam, hingga dapur bersama.',
  },
  {
    Ikon: ShieldCheck,
    judul: 'Lingkungan Aman',
    isi: 'Tersedia kos dengan penjaga 24 jam, CCTV, atau akses sidik jari.',
  },
  {
    Ikon: Tag,
    judul: 'Sewa Lama Lebih Hemat',
    isi: 'Potongan 5% untuk sewa 3 bulan, 10% untuk 6 bulan, dan 15% untuk 12 bulan.',
  },
];

const LANGKAH = [
  { judul: 'Pilih kamar', isi: 'Bandingkan harga, lokasi, dan fasilitas di katalog, lalu buka detailnya.' },
  { judul: 'Ajukan reservasi', isi: 'Masuk ke akun Anda, lalu isi tanggal mulai dan lama sewa.' },
  { judul: 'Tunggu persetujuan', isi: 'Pengelola memeriksa pengajuan. Pantau statusnya di Reservasi Saya.' },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero / Banner Section dengan Background Murni rstay-exterior.png (Tanpa Lapisan Warna) */}
      <section
        className="relative overflow-hidden py-16 sm:py-24 md:py-32 text-center text-white bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/rstay-exterior.png')" }}
      >

        {/* Konten Teks Hero */}
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
          <div className="max-w-3xl mx-auto">
            {/* Accent Penanda Kategori / Subtitel */}
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-50 backdrop-blur-md border border-black text-amber-700 text-xs sm:text-sm font-semibold tracking-wider uppercase mb-4 shadow-lg">
              <span className="w-2 h-2 rounded-full bg-amber-700 animate-pulse" />
              Hunian Modern • R-Stay Boarding House
            </span>

            {/* Judul Utama */}
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight leading-tight [text-shadow:0_2px_14px_rgba(0,0,0,0.85),0_1px_4px_rgba(0,0,0,0.9)]">
              Temukan Hunian Kos Nyaman &amp; Strategis
            </h1>

            {/* Subtitel Penjelasan */}
            <p className="mt-4 max-w-2xl mx-auto text-sm sm:text-base text-white font-medium leading-relaxed [text-shadow:0_1px_8px_rgba(0,0,0,0.85)]">
              Pilihan kamar kos terbaik dengan transparansi harga, spesifikasi lengkap, dan kemudahan proses reservasi langsung secara daring.
            </p>
          </div>
        </div>
      </section>

      <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 sm:pb-12 -mt-6 sm:-mt-8">
        {/* Pencarian singkat: hasilnya dibuka di katalog */}
        <Form
          action="/rooms"
          role="search"
          aria-label="Cari kamar"
          className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 md:grid-cols-[1fr_12rem_auto] md:items-end"
        >
          <div>
            <label htmlFor="cari-kamar" className="mb-1.5 block text-sm font-semibold text-slate-900">
              Nama atau lokasi kos
            </label>
            <input
              id="cari-kamar"
              type="search"
              name="q"
              placeholder="Contoh: Setiabudi, BSD, Malang"
              className="h-11 w-full rounded-lg border border-slate-300 px-3 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            />
          </div>
          <div>
            <label htmlFor="cari-tipe" className="mb-1.5 block text-sm font-semibold text-slate-900">
              Tipe kos
            </label>
            <select
              id="cari-tipe"
              name="tipe"
              defaultValue=""
              className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              <option value="">Semua tipe</option>
              <option value="Putra">Putra</option>
              <option value="Putri">Putri</option>
              <option value="Campur">Campur</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Cari Kamar
          </button>
        </Form>

        {/* Bagian Tentang & Fasilitas (#about) */}
        <section
          id="about"
          aria-labelledby="about-heading"
          className="scroll-mt-20 mt-12 sm:mt-16"
        >
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              Keunggulan Kami
            </span>
            <h2
              id="about-heading"
              className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2"
            >
              Kenapa Memilih R-Stay
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3">
              Kos putra, putri, dan campur yang nyaman untuk mahasiswa dan pekerja muda.
            </p>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {KEUNGGULAN.map(({ Ikon, judul, isi }) => (
              <li key={judul} className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-6 text-center">
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Ikon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="mb-1 font-bold text-slate-900">{judul}</h3>
                <p className="text-sm leading-relaxed text-slate-600">{isi}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Cara memesan */}
        <section
          aria-labelledby="cara-heading"
          className="mt-16 sm:mt-20 rounded-2xl border border-slate-200 bg-white px-6 py-10 sm:px-10"
        >
          <h2 id="cara-heading" className="text-center text-2xl font-bold text-slate-900 sm:text-3xl">
            Cara Memesan Kamar
          </h2>
          <ol className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
            {LANGKAH.map(({ judul, isi }, i) => (
              <li key={judul} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold text-white"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-bold text-slate-900">{judul}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{isi}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Cuplikan kamar; daftar lengkapnya ada di katalog */}
        <section aria-labelledby="pilihan-heading" className="mt-16 sm:mt-20">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h2 id="pilihan-heading" className="text-2xl font-bold text-slate-900 sm:text-3xl">
                Kamar Pilihan
              </h2>
              <p className="mt-1 text-sm text-slate-600 sm:text-base">Beberapa kamar yang masih tersedia saat ini.</p>
            </div>
            <Link
              href="/rooms"
              className="inline-flex items-center gap-1.5 rounded font-semibold text-blue-600 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Lihat semua kamar
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <Suspense fallback={<FeaturedRoomsSkeleton />}>
            <FeaturedRooms />
          </Suspense>
        </section>

        {/* Bagian Kontak & FAQ (#faq) */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="scroll-mt-20 mt-16 sm:mt-20 pt-12 sm:pt-16 border-t border-slate-200 mb-8"
        >
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              FAQ
            </span>
            <h2
              id="faq-heading"
              className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2"
            >
              Pertanyaan yang Sering Diajukan
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-3">
              Informasi lengkap seputar ketentuan hunian, fasilitas, dan tata cara sewa di R-Stay.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-900 text-base mb-2">
                Bagaimana cara mengajukan reservasi kamar?
              </h3>
              <p className="text-sm text-slate-600">
                Buka detail kamar yang diinginkan dari katalog, lalu klik tombol <strong>Ajukan Reservasi Sekarang</strong>. Isi formulir dengan data diri dan durasi sewa, lalu ajukan permohonan Anda.
              </p>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-900 text-base mb-2">
                Apakah bisa melakukan survei lokasi terlebih dahulu?
              </h3>
              <p className="text-sm text-slate-600">
                Tentu saja! Anda dapat menghubungi pengelola melalui WhatsApp resmi kami untuk menjadwalkan kunjungan survei fisik di lokasi kos.
              </p>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-900 text-base mb-2">
                Berapa biaya deposit awal yang diperlukan?
              </h3>
              <p className="text-sm text-slate-600">
                Deposit jaminan sebesar 1 bulan sewa dan akan dikembalikan penuh di akhir masa sewa apabila tidak terdapat kerusakan fasilitas.
              </p>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h3 className="font-bold text-slate-900 text-base mb-2">
                Hubungi Tim Layanan R-Stay
              </h3>
              <p className="text-sm text-slate-600">
                Ada kendala atau pertanyaan spesifik? Hubungi customer care kami setiap hari kerja (08.00 - 20.00 WIB).
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
