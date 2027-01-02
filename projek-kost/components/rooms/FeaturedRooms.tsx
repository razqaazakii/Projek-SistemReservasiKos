import React from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import RoomCard from '@/components/rooms/RoomCard';
import { daftarKamarPublik } from '@/lib/services/room';
import type { Room, RoomType } from '@/types/room';

const JUMLAH = 3;
const TIPE: RoomType[] = ['Putra', 'Putri', 'Campur'];

/** Satu kamar tersedia dari tiap tipe, lalu sisanya diisi kamar tersedia lain. */
function pilihKamar(kamar: Room[]): Room[] {
  const tersedia = kamar.filter((k) => k.isAvailable);
  const perTipe = TIPE.flatMap((tipe) => tersedia.find((k) => k.type === tipe) ?? []);
  return [...perTipe, ...tersedia.filter((k) => !perTipe.includes(k))].slice(0, JUMLAH);
}

export function FeaturedRoomsSkeleton() {
  return (
    <div role="status" className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">Memuat kamar pilihan...</span>
      {Array.from({ length: JUMLAH }, (_, i) => (
        <div key={i} className="h-106 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ))}
    </div>
  );
}

export default async function FeaturedRooms() {
  // Jangan prerender saat build: database tidak tersedia di dalam docker build
  await connection();

  let pilihan: Room[];
  try {
    pilihan = pilihKamar((await daftarKamarPublik()).kamar);
  } catch (error) {
    console.error('Kamar pilihan gagal dimuat:', error);
    return (
      <p role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-700">
        Kamar pilihan belum bisa dimuat. Coba muat ulang halaman ini.
      </p>
    );
  }

  if (pilihan.length === 0) {
    return (
      <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-700">
        Semua kamar sedang penuh.{' '}
        <Link href="/rooms" className="font-semibold text-blue-600 underline">
          Lihat katalog
        </Link>
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
      {pilihan.map((room) => (
        <RoomCard key={room.id} room={room} />
      ))}
    </div>
  );
}
