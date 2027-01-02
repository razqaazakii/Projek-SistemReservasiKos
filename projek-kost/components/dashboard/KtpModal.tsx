'use client';

// Modal untuk menampilkan foto KTP penghuni

import React from 'react';
import { IdCard } from 'lucide-react';
import { KakiModal, Modal, Tombol } from './ui';

interface KtpModalProps {
  tenantName: string;
  nik: string;
  imageUrl?: string;
  onClose: () => void;
}

export default function KtpModal({ tenantName, nik, imageUrl, onClose }: KtpModalProps) {
  return (
    <Modal judul="Foto KTP" keterangan={`${tenantName}, NIK ${nik}`} onClose={onClose}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={`KTP ${tenantName}`}
          className="max-h-72 w-full rounded-lg border border-slate-200 bg-slate-50 object-contain"
        />
      ) : (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-12 text-center">
          <IdCard className="mb-2 h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-800">Foto KTP belum ada</p>
          <p className="mt-1 text-sm text-slate-600">Tambahkan URL fotonya lewat tombol Edit.</p>
        </div>
      )}
      <KakiModal>
        <Tombol onClick={onClose}>Tutup</Tombol>
      </KakiModal>
    </Modal>
  );
}
