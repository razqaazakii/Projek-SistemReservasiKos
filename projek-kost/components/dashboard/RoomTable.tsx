'use client';

import React from 'react';
import { BedDouble, CircleCheck, DoorClosed, Pencil, Trash2 } from 'lucide-react';
import { formatRupiah } from '@/lib/dashboardContext';
import type { Room } from '@/types/room';
import { AksiBaris, Baris, KeadaanTabel, LabelStatus, Sel, SelAksi, Tabel } from './ui';

interface Props {
  data: Room[];
  kataKunci: string;
  memuat: boolean;
  onEdit: (room: Room) => void;
  onHapus: (room: Room) => void;
}

export default function RoomTable({ data, kataKunci, memuat, onEdit, onHapus }: Props) {
  if (memuat && data.length === 0) return <KeadaanTabel memuat Ikon={BedDouble} judul="Memuat data kamar..." />;

  const tampil = data.filter((r) => [r.name, r.location, r.type].some((s) => s.toLowerCase().includes(kataKunci)));

  if (tampil.length === 0) {
    return (
      <KeadaanTabel Ikon={BedDouble} judul={data.length === 0 ? 'Belum ada kamar' : 'Tidak ada kamar yang cocok'}>
        <p className="text-sm text-slate-600">
          {data.length === 0 ? 'Klik "Tambah Kamar" untuk membuat kamar pertama.' : 'Coba kata pencarian lain.'}
        </p>
      </KeadaanTabel>
    );
  }

  return (
    <Tabel judul="Daftar kamar" kolom={['Kamar', 'Tipe', 'Harga per bulan', 'Status', 'Aksi']}>
      {tampil.map((room) => (
        <Baris key={room.id}>
          <Sel>
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={room.imageUrl}
                alt=""
                className="h-12 w-16 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">{room.name}</p>
                <p className="text-xs text-slate-600">{room.location}</p>
              </div>
            </div>
          </Sel>
          <Sel label="Tipe">{room.type}</Sel>
          <Sel label="Harga per bulan">
            <span className="whitespace-nowrap font-semibold text-slate-900">{formatRupiah(room.price)}</span>
          </Sel>
          <Sel label="Status">
            {room.isAvailable ? (
              <LabelStatus warna="sukses" Ikon={CircleCheck}>Tersedia</LabelStatus>
            ) : (
              <LabelStatus warna="netral" Ikon={DoorClosed}>Penuh</LabelStatus>
            )}
          </Sel>
          <SelAksi>
            <AksiBaris label="Edit" Ikon={Pencil} onClick={() => onEdit(room)} />
            <AksiBaris label="Hapus" Ikon={Trash2} warna="bahaya" onClick={() => onHapus(room)} />
          </SelAksi>
        </Baris>
      ))}
    </Tabel>
  );
}
