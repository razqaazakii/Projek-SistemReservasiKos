'use client';

import React from 'react';
import { ArrowRightLeft, BadgePercent, Banknote, CircleAlert, CircleCheck, IdCard, LogOut, Pencil, Users } from 'lucide-react';
import { formatRupiah } from '@/lib/dashboardContext';
import type { Tenant } from '@/types/dashboard';
import { AksiBaris, Baris, KeadaanTabel, LabelStatus, Sel, SelAksi, Tabel } from './ui';

export type AksiPenghuni = 'edit' | 'ktp' | 'move' | 'discount' | 'checkout';

function tanggal(nilai: string): string {
  const d = new Date(nilai);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  data: Tenant[];
  kataKunci: string;
  onAksi: (aksi: AksiPenghuni, penghuni: Tenant) => void;
  onLunas: (penghuni: Tenant) => void;
}

export default function TenantTable({ data, kataKunci, onAksi, onLunas }: Props) {
  const tampil = data.filter((t) => [t.nama, t.nik, t.roomNumber].some((s) => s.toLowerCase().includes(kataKunci)));

  if (tampil.length === 0) {
    return (
      <KeadaanTabel Ikon={Users} judul={data.length === 0 ? 'Belum ada penghuni' : 'Tidak ada penghuni yang cocok'} />
    );
  }

  return (
    <Tabel
      judul="Daftar penghuni"
      kolom={['Penghuni', 'Kamar', 'Sewa per bulan', 'Tanggal masuk', 'Jatuh tempo', 'Pembayaran', 'Aksi']}
    >
      {tampil.map((t) => (
        <Baris key={t.id}>
          <Sel>
            <p className="font-semibold text-slate-900">{t.nama}</p>
            <p className="whitespace-nowrap text-xs text-slate-600">NIK {t.nik}</p>
            <p className="text-xs text-slate-600">{t.phone}</p>
          </Sel>
          <Sel label="Kamar">
            <span className="font-medium text-slate-900">{t.roomNumber}</span>
          </Sel>
          <Sel label="Sewa per bulan">
            <span className="whitespace-nowrap font-semibold text-slate-900">{formatRupiah(t.biayaSewa)}</span>
          </Sel>
          <Sel label="Tanggal masuk">
            <span className="whitespace-nowrap">{tanggal(t.tanggalMasuk)}</span>
          </Sel>
          <Sel label="Jatuh tempo">
            <span className="whitespace-nowrap">{tanggal(t.jatuhTempo)}</span>
          </Sel>
          <Sel label="Pembayaran">
            {t.statusBayar === 'Lunas' ? (
              <LabelStatus warna="sukses" Ikon={CircleCheck}>Lunas</LabelStatus>
            ) : (
              <LabelStatus warna="bahaya" Ikon={CircleAlert}>Belum Bayar</LabelStatus>
            )}
          </Sel>
          <SelAksi banyak>
            <AksiBaris label="Edit" Ikon={Pencil} onClick={() => onAksi('edit', t)} />
            <AksiBaris label="KTP" Ikon={IdCard} onClick={() => onAksi('ktp', t)} />
            <AksiBaris label="Diskon" Ikon={BadgePercent} onClick={() => onAksi('discount', t)} />
            <AksiBaris label="Pindah" Ikon={ArrowRightLeft} onClick={() => onAksi('move', t)} />
            <AksiBaris label="Keluar" Ikon={LogOut} warna="bahaya" onClick={() => onAksi('checkout', t)} />
            {t.statusBayar !== 'Lunas' && (
              <AksiBaris label="Lunas" Ikon={Banknote} warna="sukses" onClick={() => onLunas(t)} />
            )}
          </SelAksi>
        </Baris>
      ))}
    </Tabel>
  );
}
