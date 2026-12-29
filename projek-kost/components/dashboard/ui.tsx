'use client';

import React, { useEffect, useId, useRef } from 'react';
import { LoaderCircle, X, type LucideIcon } from 'lucide-react';

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/30 aria-invalid:border-red-500';

const TOMBOL = {
  utama: 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700',
  netral: 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
  sukses: 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800',
  bahaya: 'border-red-200 bg-white text-red-700 hover:bg-red-50',
  hapus: 'border-red-700 bg-red-700 text-white hover:bg-red-800',
} as const;

const DASAR_TOMBOL =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50';

type PropsTombol = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  warna?: keyof typeof TOMBOL;
  Ikon?: LucideIcon;
  sibuk?: boolean;
};

export function Tombol({ warna = 'netral', Ikon, sibuk, children, disabled, className = '', ...props }: PropsTombol) {
  return (
    <button
      type="button"
      disabled={disabled || sibuk}
      className={`${DASAR_TOMBOL} h-10 px-4 text-sm ${TOMBOL[warna]} ${className}`}
      {...props}
    >
      {sibuk ? (
        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        Ikon && <Ikon className="h-4 w-4" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

/** Tombol aksi di baris tabel: ikon selalu disertai tulisan. */
export function AksiBaris({
  label,
  Ikon,
  warna = 'netral',
  ...props
}: Omit<PropsTombol, 'children' | 'className' | 'sibuk'> & { label: string; Ikon: LucideIcon }) {
  return (
    <button
      type="button"
      className={`${DASAR_TOMBOL} h-9 px-3 text-xs ${TOMBOL[warna]}`}
      {...props}
    >
      <Ikon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );
}

const STATUS = {
  sukses: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  menunggu: 'border-amber-200 bg-amber-50 text-amber-800',
  bahaya: 'border-red-200 bg-red-50 text-red-800',
  netral: 'border-slate-300 bg-slate-100 text-slate-700',
} as const;

export function LabelStatus({
  warna,
  Ikon,
  children,
}: {
  warna: keyof typeof STATUS;
  Ikon?: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${STATUS[warna]}`}
    >
      {Ikon && <Ikon className="h-3.5 w-3.5" aria-hidden="true" />}
      {children}
    </span>
  );
}

export function KartuAngka({ label, nilai, Ikon }: { label: string; nilai: number | null; Ikon: LucideIcon }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
        <Ikon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-slate-600">{label}</p>
        <p className="text-2xl font-bold leading-tight text-slate-900">{nilai ?? '–'}</p>
      </div>
    </div>
  );
}

/** Tabel di layar lebar; di HP setiap baris menjadi kartu sehingga tidak perlu digeser ke samping. */
export function Tabel({ judul, kolom, children }: { judul: string; kolom: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm max-lg:block">
        <caption className="sr-only">{judul}</caption>
        <thead className="border-b border-slate-200 bg-slate-50 max-lg:hidden">
          <tr>
            {kolom.map((nama) => (
              <th
                key={nama}
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-xs lg:max-xl:px-3 font-semibold text-slate-600 last:text-right"
              >
                {nama}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 text-slate-700 max-lg:block">{children}</tbody>
      </table>
    </div>
  );
}

export function Baris({ children }: { children: React.ReactNode }) {
  return <tr className="transition-colors hover:bg-slate-50 max-lg:block max-lg:p-4">{children}</tr>;
}

export function Sel({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <td
      data-label={label}
      className={`px-4 py-3 align-middle lg:max-xl:px-3 max-lg:px-0 max-lg:py-1.5 ${
        label
          ? 'max-lg:flex max-lg:items-center max-lg:justify-between max-lg:gap-4 max-lg:text-right max-lg:before:shrink-0 max-lg:before:text-xs max-lg:before:text-slate-600 max-lg:before:content-[attr(data-label)]'
          : 'max-lg:block'
      }`}
    >
      {children}
    </td>
  );
}

/** `banyak`: aksi disusun tiga per baris agar tetap sejajar. */
export function SelAksi({ banyak, children }: { banyak?: boolean; children: React.ReactNode }) {
  return (
    <td className="px-4 py-3 align-middle lg:max-xl:px-3 max-lg:block max-lg:px-0 max-lg:pb-0">
      <div
        className={
          banyak ? 'grid grid-cols-3 gap-1.5 lg:ml-auto lg:w-48 lg:grid-cols-2 xl:w-72 xl:grid-cols-3' : 'flex flex-wrap gap-2 lg:flex-nowrap lg:justify-end'
        }
      >{children}</div>
    </td>
  );
}

export function KeadaanTabel({
  memuat,
  Ikon,
  judul,
  children,
}: {
  memuat?: boolean;
  Ikon: LucideIcon;
  judul: string;
  children?: React.ReactNode;
}) {
  const Tampil = memuat ? LoaderCircle : Ikon;
  return (
    <div role={memuat ? 'status' : undefined} className="flex flex-col items-center gap-2 px-4 py-14 text-center">
      <Tampil className={`h-8 w-8 text-slate-400 ${memuat ? 'animate-spin' : ''}`} aria-hidden="true" />
      <p className="text-sm font-semibold text-slate-800">{judul}</p>
      {children}
    </div>
  );
}

export function Isian({
  id,
  label,
  wajib,
  bantuan,
  galat,
  children,
}: {
  id: string;
  label: string;
  wajib?: boolean;
  bantuan?: React.ReactNode;
  galat?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-slate-800">
          {label} {wajib && <span className="text-red-600">*</span>}
        </label>
        {bantuan && <span className="text-xs text-slate-600">{bantuan}</span>}
      </div>
      {children}
      {galat && <p className="mt-1 text-xs font-semibold text-red-700">{galat}</p>}
    </div>
  );
}

/** Dialog bawaan browser: fokus terkunci di dalam dan Esc menutupnya. */
export function Modal({
  judul,
  keterangan,
  lebar = 'max-w-lg',
  onClose,
  children,
}: {
  judul: string;
  keterangan?: React.ReactNode;
  lebar?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idJudul = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idJudul}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className={`m-auto max-h-[90dvh] w-[calc(100%-2rem)] ${lebar} overflow-y-auto rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/50`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 id={idJudul} className="text-lg font-bold">
            {judul}
          </h2>
          {keterangan && <p className="mt-0.5 text-sm text-slate-600">{keterangan}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="-mr-2 rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function KakiModal({ children }: { children: React.ReactNode }) {
  return <div className="mt-5 flex justify-end gap-2 border-t border-slate-200 pt-4">{children}</div>;
}
