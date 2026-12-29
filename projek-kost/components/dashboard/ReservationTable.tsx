'use client';

import React, { useState } from 'react';
import { CalendarCheck, Check, CircleCheck, CircleX, Clock, Trash2, X } from 'lucide-react';
import { formatRupiah } from '@/lib/dashboardContext';
import { AksiBaris, Baris, KeadaanTabel, LabelStatus, Sel, SelAksi, Tabel } from './ui';

export interface IncomingReservation {
  id: string;
  fullName: string;
  email: string;
  whatsapp: string;
  checkInDate: Date | string;
  durationMonths: number;
  totalPrice: number;
  notes?: string | null;
  status: string;
  createdAt: Date | string;
  room?: { name: string; location: string; price: number } | null;
}

const PENYARING = [
  { nilai: 'SEMUA', label: 'Semua' },
  { nilai: 'PENDING', label: 'Menunggu' },
  { nilai: 'CONFIRMED', label: 'Disetujui' },
  { nilai: 'CANCELLED', label: 'Ditolak' },
];

function StatusReservasi({ status }: { status: string }) {
  if (status === 'CONFIRMED') return <LabelStatus warna="sukses" Ikon={CircleCheck}>Disetujui</LabelStatus>;
  if (status === 'CANCELLED') return <LabelStatus warna="bahaya" Ikon={CircleX}>Ditolak</LabelStatus>;
  return <LabelStatus warna="menunggu" Ikon={Clock}>Menunggu</LabelStatus>;
}

interface Props {
  data: IncomingReservation[];
  kataKunci: string;
  memuat: boolean;
  idDiproses: string | null;
  onUbahStatus: (id: string, status: string) => void;
  onHapus: (reservasi: IncomingReservation) => void;
}

export default function ReservationTable({ data, kataKunci, memuat, idDiproses, onUbahStatus, onHapus }: Props) {
  const [status, setStatus] = useState('SEMUA');

  if (memuat) return <KeadaanTabel memuat Ikon={CalendarCheck} judul="Memuat permohonan reservasi..." />;

  const tampil = data.filter(
    (r) =>
      (status === 'SEMUA' || r.status === status) &&
      [r.fullName, r.email, r.whatsapp, r.room?.name ?? ''].some((s) => s.toLowerCase().includes(kataKunci))
  );

  return (
    <>
      <div role="group" aria-label="Saring status" className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-3">
        {PENYARING.map(({ nilai, label }) => (
          <button
            key={nilai}
            type="button"
            aria-pressed={status === nilai}
            onClick={() => setStatus(nilai)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              status === nilai
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {label} ({nilai === 'SEMUA' ? data.length : data.filter((r) => r.status === nilai).length})
          </button>
        ))}
      </div>

      {tampil.length === 0 ? (
        <KeadaanTabel
          Ikon={CalendarCheck}
          judul={data.length === 0 ? 'Belum ada permohonan reservasi' : 'Tidak ada permohonan yang cocok'}
        >
          <p className="text-sm text-slate-600">
            {data.length === 0
              ? 'Permohonan dari website akan muncul di sini.'
              : 'Ubah kata pencarian atau pilih status lain.'}
          </p>
        </KeadaanTabel>
      ) : (
        <Tabel
          judul="Permohonan reservasi"
          kolom={['Calon penyewa', 'Kamar', 'Mulai sewa', 'Total biaya', 'Status', 'Aksi']}
        >
          {tampil.map((r) => (
            <Baris key={r.id}>
              <Sel>
                <p className="font-semibold text-slate-900">{r.fullName}</p>
                <p className="break-all text-xs text-slate-600">{r.email}</p>
                <p className="text-xs text-slate-600">{r.whatsapp}</p>
              </Sel>
              <Sel label="Kamar">
                <div className="lg:max-w-56">
                  <p className="font-medium text-slate-900">{r.room?.name || 'Kamar R-Stay'}</p>
                  <p className="text-xs text-slate-600">{r.room?.location}</p>
                </div>
              </Sel>
              <Sel label="Mulai sewa">
                <div className="whitespace-nowrap">
                  <p>
                    {new Date(r.checkInDate).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="text-xs text-slate-600">{r.durationMonths} bulan</p>
                </div>
              </Sel>
              <Sel label="Total biaya">
                <span className="whitespace-nowrap font-semibold text-slate-900">{formatRupiah(r.totalPrice)}</span>
              </Sel>
              <Sel label="Status">
                <StatusReservasi status={r.status} />
              </Sel>
              <SelAksi>
                {r.status === 'PENDING' && (
                  <>
                    <AksiBaris
                      label="Setujui"
                      Ikon={Check}
                      warna="sukses"
                      disabled={idDiproses === r.id}
                      onClick={() => onUbahStatus(r.id, 'CONFIRMED')}
                    />
                    <AksiBaris
                      label="Tolak"
                      Ikon={X}
                      warna="bahaya"
                      disabled={idDiproses === r.id}
                      onClick={() => onUbahStatus(r.id, 'CANCELLED')}
                    />
                  </>
                )}
                <AksiBaris
                  label="Hapus"
                  Ikon={Trash2}
                  warna="bahaya"
                  disabled={idDiproses === r.id}
                  onClick={() => onHapus(r)}
                />
              </SelAksi>
            </Baris>
          ))}
        </Tabel>
      )}
    </>
  );
}
