'use client';

import React, { useState } from 'react';
import { Save } from 'lucide-react';
import type { Room } from '@/types/room';
import { inputClass, Isian, KakiModal, Modal, Tombol } from './ui';

export interface DataKamar {
  name: string;
  price: string;
  type: Room['type'];
  description: string;
  location: string;
  facilities: string;
  imageUrl: string;
  isAvailable: boolean;
}

export type GalatKamar = Record<string, string[] | undefined>;

interface Props {
  /** Tanpa `kamar` berarti menambah kamar baru. */
  kamar: Room | null;
  semuaKamar: Room[];
  /** Mengembalikan galat per kolom bila server menolak isian. */
  onSimpan: (data: DataKamar) => Promise<GalatKamar | undefined>;
  onClose: () => void;
}

export default function RoomFormModal({ kamar, semuaKamar, onSimpan, onClose }: Props) {
  const [data, setData] = useState<DataKamar>({
    name: kamar?.name ?? '',
    price: kamar ? String(kamar.price) : '',
    type: kamar?.type ?? ('' as Room['type']),
    description: kamar?.description ?? '',
    location: kamar?.location ?? '',
    facilities: kamar ? kamar.facilities.join(', ') : 'AC, WiFi Cepat, Kamar Mandi Dalam',
    imageUrl: kamar?.imageUrl ?? '',
    isAvailable: kamar?.isAvailable ?? true,
  });
  const [galat, setGalat] = useState<GalatKamar>({});
  const [menyimpan, setMenyimpan] = useState(false);

  const ubah = (bagian: Partial<DataKamar>) => setData((prev) => ({ ...prev, ...bagian }));
  const pesan = (kolom: string, isi?: string) => setGalat((prev) => ({ ...prev, [kolom]: isi ? [isi] : undefined }));

  const periksaNama = (nama: string) => {
    const bersih = nama.trim().toLowerCase();
    const dipakai = semuaKamar.some((r) => r.id !== kamar?.id && r.name.trim().toLowerCase() === bersih);
    if (dipakai) return 'Judul sudah dipakai item lain.';
    if (bersih.length > 0 && bersih.length < 3) return 'Judul minimal 3 karakter.';
  };
  const periksaDeskripsi = (isi: string) => {
    const panjang = isi.trim().length;
    if (panjang > 0 && panjang < 10) return 'Deskripsi minimal 10 karakter.';
    if (isi.length > 300) return 'Deskripsi maksimal 300 karakter.';
  };

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setMenyimpan(true);
    setGalat({});
    try {
      const hasil = await onSimpan(data);
      if (hasil) setGalat(hasil);
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <Modal
      judul={kamar ? 'Edit kamar' : 'Tambah kamar'}
      keterangan="Perubahan langsung tampil di katalog."
      onClose={onClose}
    >
      <form onSubmit={kirim} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Isian id="dasbor-judul-nama-kamar" label="Nama kamar" wajib galat={galat.name?.[0]}>
              <input
                id="dasbor-judul-nama-kamar"
                value={data.name}
                onChange={(e) => {
                  ubah({ name: e.target.value });
                  pesan('name', periksaNama(e.target.value));
                }}
                placeholder="Contoh: Kost Griya Asri Deluxe"
                aria-invalid={Boolean(galat.name)}
                className={inputClass}
              />
            </Isian>
          </div>
          <Isian id="dasbor-harga-sewa-bulan" label="Harga per bulan (Rp)" wajib galat={galat.price?.[0]}>
            <input
              id="dasbor-harga-sewa-bulan"
              type="number"
              min={0}
              value={data.price}
              onChange={(e) => ubah({ price: e.target.value })}
              placeholder="Contoh: 1750000"
              aria-invalid={Boolean(galat.price)}
              className={inputClass}
            />
          </Isian>
          <Isian id="dasbor-kategori-tipe-kos" label="Tipe kos" wajib galat={galat.type?.[0]}>
            <select
              id="dasbor-kategori-tipe-kos"
              value={data.type}
              onChange={(e) => ubah({ type: e.target.value as Room['type'] })}
              aria-invalid={Boolean(galat.type)}
              className={inputClass}
            >
              <option value="">Pilih tipe</option>
              <option value="Campur">Campur</option>
              <option value="Putra">Putra</option>
              <option value="Putri">Putri</option>
            </select>
          </Isian>
          <div className="sm:col-span-2">
            <Isian id="dasbor-lokasi-alamat-kos" label="Lokasi" wajib galat={galat.location?.[0]}>
              <input
                id="dasbor-lokasi-alamat-kos"
                value={data.location}
                onChange={(e) => ubah({ location: e.target.value })}
                placeholder="Contoh: Kebayoran Baru, Jakarta Selatan"
                aria-invalid={Boolean(galat.location)}
                className={inputClass}
              />
            </Isian>
          </div>
          <div className="sm:col-span-2">
            <Isian
              id="dasbor-deskripsi-kamar"
              label="Deskripsi"
              wajib
              bantuan={`${data.description.length} dari 300 karakter`}
              galat={galat.description?.[0]}
            >
              <textarea
                id="dasbor-deskripsi-kamar"
                rows={3}
                value={data.description}
                onChange={(e) => {
                  ubah({ description: e.target.value });
                  pesan('description', periksaDeskripsi(e.target.value));
                }}
                placeholder="Minimal 10 karakter"
                aria-invalid={Boolean(galat.description)}
                className={inputClass}
              />
            </Isian>
          </div>
          <div className="sm:col-span-2">
            <Isian
              id="dasbor-fasilitas-kamar-pisahkan"
              label="Fasilitas"
              bantuan="Pisahkan dengan koma"
              galat={galat.facilities?.[0]}
            >
              <input
                id="dasbor-fasilitas-kamar-pisahkan"
                value={data.facilities}
                onChange={(e) => ubah({ facilities: e.target.value })}
                className={inputClass}
              />
            </Isian>
          </div>
          <div className="sm:col-span-2">
            <Isian id="dasbor-url-foto-kamar" label="URL foto" bantuan="Opsional" galat={galat.imageUrl?.[0]}>
              <input
                id="dasbor-url-foto-kamar"
                type="url"
                value={data.imageUrl}
                onChange={(e) => ubah({ imageUrl: e.target.value })}
                placeholder="https://images.unsplash.com/..."
                className={inputClass}
              />
            </Isian>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800 sm:col-span-2">
            <input
              type="checkbox"
              checked={data.isAvailable}
              onChange={(e) => ubah({ isAvailable: e.target.checked })}
              className="h-4 w-4 cursor-pointer accent-blue-600"
            />
            Kamar tersedia untuk dipesan
          </label>
        </div>
        <KakiModal>
          <Tombol onClick={onClose}>Batal</Tombol>
          <Tombol type="submit" warna="utama" Ikon={Save} sibuk={menyimpan}>
            {menyimpan ? 'Menyimpan...' : 'Simpan'}
          </Tombol>
        </KakiModal>
      </form>
    </Modal>
  );
}
