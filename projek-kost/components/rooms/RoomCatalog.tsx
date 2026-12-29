'use client';

import React, { useMemo, useState } from 'react';
import { RotateCcw, Search, SearchX } from 'lucide-react';
import { Room, RoomType } from '@/types/room';
import RoomCard from '@/components/rooms/RoomCard';

interface KatalogKamarClientProps {
  initialRooms: Room[];
  kataKunciAwal?: string;
  tipeAwal?: string;
}

const TIPE: RoomType[] = ['Putra', 'Putri', 'Campur'];
const BATAS_HARGA = [1_000_000, 1_500_000, 2_000_000];
const KOSONG = { cari: '', tipe: '', maks: '', urut: '', tersedia: false };

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const kelasIsian =
  'h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30';
const kelasLabel = 'mb-1.5 block text-sm font-semibold text-slate-900';

export default function KatalogKamarClient({ initialRooms, kataKunciAwal = '', tipeAwal = '' }: KatalogKamarClientProps) {
  const [saring, setSaring] = useState({
    ...KOSONG,
    cari: kataKunciAwal,
    tipe: TIPE.find((t) => t === tipeAwal) ?? '',
  });
  const ubah = (bagian: Partial<typeof KOSONG>) => setSaring((prev) => ({ ...prev, ...bagian }));

  const hasil = useMemo(() => {
    const kata = saring.cari.trim().toLowerCase();
    const cocok = initialRooms.filter(
      (r) =>
        (r.name.toLowerCase().includes(kata) || r.location.toLowerCase().includes(kata)) &&
        (!saring.tipe || r.type === saring.tipe) &&
        (!saring.maks || r.price <= Number(saring.maks)) &&
        (!saring.tersedia || r.isAvailable)
    );
    if (saring.urut === 'murah') cocok.sort((a, b) => a.price - b.price);
    if (saring.urut === 'mahal') cocok.sort((a, b) => b.price - a.price);
    return cocok;
  }, [saring, initialRooms]);

  const adaSaringan = Boolean(saring.cari.trim() || saring.tipe || saring.maks || saring.tersedia);

  return (
    <>
      <section
        aria-label="Filter dan Pencarian Kamar"
        className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-[2fr_1fr_1fr_1fr]"
      >
        <div>
          <label htmlFor="search-rooms-input" className={kelasLabel}>
            Nama atau lokasi
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="search-rooms-input"
              type="search"
              value={saring.cari}
              onChange={(e) => ubah({ cari: e.target.value })}
              placeholder="Contoh: Setiabudi, BSD, Malang"
              className={`${kelasIsian} pl-9 placeholder:text-slate-400`}
            />
          </div>
        </div>
        <div>
          <label htmlFor="saring-tipe" className={kelasLabel}>
            Tipe kos
          </label>
          <select id="saring-tipe" value={saring.tipe} onChange={(e) => ubah({ tipe: e.target.value })} className={kelasIsian}>
            <option value="">Semua tipe</option>
            {TIPE.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="saring-harga" className={kelasLabel}>
            Harga per bulan
          </label>
          <select id="saring-harga" value={saring.maks} onChange={(e) => ubah({ maks: e.target.value })} className={kelasIsian}>
            <option value="">Semua harga</option>
            {BATAS_HARGA.map((h) => (
              <option key={h} value={h}>
                Maks. {rupiah.format(h)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="urut-kamar" className={kelasLabel}>
            Urutkan
          </label>
          <select id="urut-kamar" value={saring.urut} onChange={(e) => ubah({ urut: e.target.value })} className={kelasIsian}>
            <option value="">Urutan katalog</option>
            <option value="murah">Harga termurah</option>
            <option value="mahal">Harga termahal</option>
          </select>
        </div>
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold text-slate-900 sm:col-span-full">
          <input
            type="checkbox"
            checked={saring.tersedia}
            onChange={(e) => ubah({ tersedia: e.target.checked })}
            className="h-4 w-4 cursor-pointer accent-blue-600"
          />
          Hanya kamar yang tersedia
        </label>
      </section>

      <div className="mb-6 flex min-h-9 items-center justify-between gap-4">
        <p role="status" className="text-sm text-slate-600">
          Menampilkan <strong className="font-bold text-slate-900">{hasil.length}</strong> dari {initialRooms.length} kamar
        </p>
        {adaSaringan && hasil.length > 0 && <TombolReset onClick={() => setSaring(KOSONG)} />}
      </div>

      {hasil.length > 0 ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {hasil.map((room) => (
            <RoomCard key={room.id} room={room} />
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center sm:p-12">
          <SearchX className="mx-auto mb-3 h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Kamar tidak ditemukan</h2>
          <p className="mb-6 mt-1 text-sm text-slate-600">
            Tidak ada kamar yang cocok dengan semua saringan ini. Coba longgarkan harga atau tipenya.
          </p>
          <TombolReset onClick={() => setSaring(KOSONG)} />
        </div>
      )}
    </>
  );
}

function TombolReset({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      Hapus saringan
    </button>
  );
}
