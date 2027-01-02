'use client';

import React, { useState } from 'react';
import { ArrowRightLeft, BadgePercent, Save } from 'lucide-react';
import { formatRupiah } from '@/lib/dashboardContext';
import { tanggalWIB } from '@/lib/date';
import type { Room, Tenant } from '@/types/dashboard';
import { inputClass, Isian, KakiModal, Modal, Tombol } from './ui';

type DataPenghuni = Omit<Tenant, 'id'>;

const kosong = (): DataPenghuni => ({
  nama: '',
  nik: '',
  roomId: '',
  roomNumber: '',
  phone: '',
  tanggalMasuk: tanggalWIB(),
  biayaSewa: 0,
  deposit: 0,
  statusBayar: 'Belum Bayar',
  jatuhTempo: '',
  ktpImage: '',
  catatan: '',
});

function PilihKamar({ id, kamar, value, onChange }: { id: string; kamar: Room[]; value: string; onChange: (id: string) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
      <option value="">Pilih kamar yang tersedia</option>
      {kamar.map((r) => (
        <option key={r.id} value={r.id}>
          Kamar {r.number} ({r.type}), {formatRupiah(r.price)} per bulan
        </option>
      ))}
    </select>
  );
}

/** Tanpa `penghuni` berarti menambah penghuni baru. */
export function TenantFormModal({
  penghuni,
  kamarTersedia,
  onSimpan,
  onClose,
}: {
  penghuni: Tenant | null;
  kamarTersedia: Room[];
  onSimpan: (data: DataPenghuni) => void;
  onClose: () => void;
}) {
  const [data, setData] = useState<DataPenghuni>(() => (penghuni ? { ...penghuni } : kosong()));
  const ubah = (bagian: Partial<DataPenghuni>) => setData((prev) => ({ ...prev, ...bagian }));
  const belumLengkap = !data.nama.trim() || !data.nik.trim() || (!penghuni && !data.roomId);

  return (
    <Modal judul={penghuni ? 'Edit penghuni' : 'Tambah penghuni'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!belumLengkap) onSimpan(data);
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Isian id="dasbor-nama-lengkap" label="Nama lengkap" wajib>
              <input
                id="dasbor-nama-lengkap"
                value={data.nama}
                onChange={(e) => ubah({ nama: e.target.value })}
                placeholder="Nama sesuai KTP"
                className={inputClass}
              />
            </Isian>
          </div>
          <Isian id="dasbor-nik-16-digit" label="NIK" wajib bantuan="16 digit">
            <input
              id="dasbor-nik-16-digit"
              inputMode="numeric"
              value={data.nik}
              onChange={(e) => ubah({ nik: e.target.value })}
              className={inputClass}
            />
          </Isian>
          <Isian id="dasbor-no-whatsapp" label="No. WhatsApp">
            <input
              id="dasbor-no-whatsapp"
              type="tel"
              value={data.phone}
              onChange={(e) => ubah({ phone: e.target.value })}
              placeholder="08xxxxxxxxxx"
              className={inputClass}
            />
          </Isian>
          {!penghuni && (
            <div className="sm:col-span-2">
              <Isian id="dasbor-pilih-kamar" label="Kamar" wajib>
                <PilihKamar
                  id="dasbor-pilih-kamar"
                  kamar={kamarTersedia}
                  value={data.roomId}
                  onChange={(roomId) => {
                    const kamar = kamarTersedia.find((r) => r.id === roomId);
                    ubah({ roomId, roomNumber: kamar?.number ?? '', biayaSewa: kamar?.price ?? 0 });
                  }}
                />
              </Isian>
            </div>
          )}
          <Isian id="dasbor-tanggal-masuk" label="Tanggal masuk">
            <input
              id="dasbor-tanggal-masuk"
              type="date"
              value={data.tanggalMasuk}
              onChange={(e) => ubah({ tanggalMasuk: e.target.value })}
              className={inputClass}
            />
          </Isian>
          <Isian id="dasbor-jatuh-tempo" label="Jatuh tempo">
            <input
              id="dasbor-jatuh-tempo"
              type="date"
              value={data.jatuhTempo}
              onChange={(e) => ubah({ jatuhTempo: e.target.value })}
              className={inputClass}
            />
          </Isian>
          <Isian id="dasbor-deposit-rp" label="Deposit (Rp)">
            <input
              id="dasbor-deposit-rp"
              type="number"
              min={0}
              value={data.deposit}
              onChange={(e) => ubah({ deposit: Number(e.target.value) })}
              className={inputClass}
            />
          </Isian>
          <Isian id="dasbor-url-foto-ktp" label="URL foto KTP" bantuan="Opsional">
            <input
              id="dasbor-url-foto-ktp"
              value={data.ktpImage ?? ''}
              onChange={(e) => ubah({ ktpImage: e.target.value })}
              placeholder="https://..."
              className={inputClass}
            />
          </Isian>
          <div className="sm:col-span-2">
            <Isian id="dasbor-catatan" label="Catatan" bantuan="Opsional">
              <textarea
                id="dasbor-catatan"
                rows={2}
                value={data.catatan ?? ''}
                onChange={(e) => ubah({ catatan: e.target.value })}
                className={inputClass}
              />
            </Isian>
          </div>
        </div>
        <KakiModal>
          <Tombol onClick={onClose}>Batal</Tombol>
          <Tombol type="submit" warna="utama" Ikon={Save} disabled={belumLengkap}>
            Simpan
          </Tombol>
        </KakiModal>
      </form>
    </Modal>
  );
}

export function MoveRoomModal({
  penghuni,
  kamarTersedia,
  onPindah,
  onClose,
}: {
  penghuni: Tenant;
  kamarTersedia: Room[];
  onPindah: (roomId: string) => void;
  onClose: () => void;
}) {
  const [tujuan, setTujuan] = useState('');
  return (
    <Modal
      judul="Pindah kamar"
      keterangan={`${penghuni.nama}, sekarang di kamar ${penghuni.roomNumber}`}
      lebar="max-w-md"
      onClose={onClose}
    >
      <Isian id="dasbor-pilih-kamar-tujuan" label="Kamar tujuan" wajib>
        <PilihKamar id="dasbor-pilih-kamar-tujuan" kamar={kamarTersedia} value={tujuan} onChange={setTujuan} />
      </Isian>
      <KakiModal>
        <Tombol onClick={onClose}>Batal</Tombol>
        <Tombol warna="utama" Ikon={ArrowRightLeft} disabled={!tujuan} onClick={() => onPindah(tujuan)}>
          Pindahkan
        </Tombol>
      </KakiModal>
    </Modal>
  );
}

export function DiscountModal({
  penghuni,
  onTerapkan,
  onClose,
}: {
  penghuni: Tenant;
  onTerapkan: (nominal: number) => void;
  onClose: () => void;
}) {
  const [isi, setIsi] = useState('');
  const nominal = Number(isi) || 0;
  const terlaluBesar = nominal > penghuni.biayaSewa;
  return (
    <Modal
      judul="Beri diskon"
      keterangan={`${penghuni.nama}, sewa ${formatRupiah(penghuni.biayaSewa)} per bulan`}
      lebar="max-w-md"
      onClose={onClose}
    >
      <Isian
        id="dasbor-jumlah-potongan-rp"
        label="Potongan (Rp)"
        wajib
        galat={terlaluBesar ? 'Potongan tidak boleh melebihi harga sewa.' : undefined}
      >
        <input
          id="dasbor-jumlah-potongan-rp"
          type="number"
          min={0}
          max={penghuni.biayaSewa}
          value={isi}
          onChange={(e) => setIsi(e.target.value)}
          placeholder="Contoh: 100000"
          aria-invalid={terlaluBesar}
          className={inputClass}
        />
      </Isian>
      {nominal > 0 && !terlaluBesar && (
        <p className="mt-3 text-sm text-slate-700">
          Sewa setelah diskon: <strong>{formatRupiah(penghuni.biayaSewa - nominal)}</strong> per bulan
        </p>
      )}
      <KakiModal>
        <Tombol onClick={onClose}>Batal</Tombol>
        <Tombol
          warna="utama"
          Ikon={BadgePercent}
          disabled={nominal <= 0 || terlaluBesar}
          onClick={() => onTerapkan(nominal)}
        >
          Terapkan
        </Tombol>
      </KakiModal>
    </Modal>
  );
}
