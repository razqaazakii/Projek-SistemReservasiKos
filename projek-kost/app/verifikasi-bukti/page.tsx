'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';

interface PublicKeyInfo {
  keyId: string;
  algorithm: string;
  status: 'active' | 'retired' | 'revoked';
  publicKeyPem: string;
  fingerprintSha256: string;
  createdAt: string;
  retiredAt?: string;
  revokedAt?: string;
  revokedReason?: string;
}

interface ReservationSummary {
  id: string;
  roomId: string;
  totalPrice: number;
  status: string;
  durationMonths: number;
  room?: { name?: string };
}

interface VerificationResult {
  valid: boolean;
  reason: string;
  keyId?: string;
  keyStatus?: string;
  currentStatus?: string;
  verifiedAt: string;
}

const STATUS_BADGE: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  retired: 'bg-amber-100 text-amber-800 border-amber-300',
  revoked: 'bg-red-100 text-red-800 border-red-300',
};

const ALASAN_VERIFIKASI: Record<string, string> = {
  VALID: 'Bukti reservasi asli, tanda tangan digital valid, dan kunci penandatangan masih tepercaya.',
  INVALID_SIGNATURE: 'Verifikasi gagal: isi data bukti telah diubah atau tanda tangan digital tidak cocok dengan kunci publik.',
  KEY_REVOKED: 'Verifikasi ditolak: kunci penandatangan bukti ini telah dicabut (revoked).',
  KEY_FINGERPRINT_MISMATCH: 'Verifikasi ditolak: sidik jari SHA-256 kunci publik pada bukti tidak cocok dengan kunci resmi di registri server.',
  KEY_NOT_FOUND: 'Verifikasi gagal: ID kunci penandatangan tidak dikenali dalam registry kunci publik.',
  INVALID_ALGORITHM: 'Algoritma tanda tangan tidak didukung.',
  INVALID_PAYLOAD: 'Struktur data bukti reservasi tidak lengkap atau tidak sah.',
  RESERVATION_STATUS_CHANGED: 'Bukti ini asli, tetapi sudah tidak berlaku karena status reservasinya telah berubah.',
};

const STATUS_RESERVASI: Record<string, string> = {
  PENDING: 'Menunggu persetujuan',
  CONFIRMED: 'Disetujui',
  CANCELLED: 'Dibatalkan',
  DELETED: 'Sudah dihapus',
};

export default function VerifikasiBuktiPage() {
  const [role, setRole] = useState<string | null>(null);
  const [reservations, setReservations] = useState<ReservationSummary[]>([]);
  const [reservationId, setReservationId] = useState('');
  const [receiptJson, setReceiptJson] = useState('');
  const [verification, setVerification] = useState<VerificationResult | null>(null);
  const [activeKey, setActiveKey] = useState<PublicKeyInfo | null>(null);
  const [keys, setKeys] = useState<PublicKeyInfo[]>([]);
  const [revokeKeyId, setRevokeKeyId] = useState('');
  const [revokeReason, setRevokeReason] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const muatKunciPublik = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/crypto/public-key', { cache: 'no-store' });
      if (!res.ok) return;
      const body = (await res.json()) as {
        data: { activeKey: PublicKeyInfo; keys: PublicKeyInfo[] };
      };
      setActiveKey(body.data.activeKey);
      setKeys(body.data.keys);
      setRevokeKeyId((prev) => prev || body.data.activeKey.keyId);
    } catch {
      setNotice({ type: 'error', text: 'Gagal memuat daftar kunci publik verifikasi.' });
    }
  }, []);

  const muatSesiDanReservasi = useCallback(async () => {
    try {
      const meRes = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (!meRes.ok) {
        setRole(null);
        setReservations([]);
        return;
      }
      const meBody = (await meRes.json()) as { data: { role: string } };
      setRole(meBody.data.role.toUpperCase());

      const resvRes = await fetch('/api/v1/reservations?batas=20', { cache: 'no-store' });
      if (resvRes.ok) {
        const resvBody = (await resvRes.json()) as { data: ReservationSummary[] };
        setReservations(resvBody.data ?? []);
        if (resvBody.data?.[0]?.id) {
          setReservationId((prev) => prev || resvBody.data[0].id);
        }
      }
    } catch {
      setRole(null);
    }
  }, []);

  useEffect(() => {
    void muatKunciPublik();
    void muatSesiDanReservasi();
  }, [muatKunciPublik, muatSesiDanReservasi]);

  async function handleAmbilBukti(e: React.FormEvent) {
    e.preventDefault();
    const id = reservationId.trim();
    if (!id) {
      setNotice({ type: 'error', text: 'Masukkan atau pilih ID reservasi terlebih dahulu.' });
      return;
    }

    setLoading(true);
    setNotice(null);
    setVerification(null);

    try {
      const res = await fetch(`/api/v1/reservations/${encodeURIComponent(id)}/receipt`, {
        cache: 'no-store',
      });
      const body = (await res.json()) as {
        data?: { receipt: unknown };
        detail?: string;
      };
      if (!res.ok || !body.data?.receipt) {
        setNotice({
          type: 'error',
          text: body.detail ?? 'Gagal mengambil bukti reservasi. Pastikan Anda sudah masuk sebagai pemilik atau pengelola.',
        });
        return;
      }
      setReceiptJson(JSON.stringify(body.data.receipt, null, 2));
      setNotice({ type: 'success', text: 'Bukti reservasi bertanda tangan digital berhasil dimuat.' });
      await muatKunciPublik();
    } catch {
      setNotice({ type: 'error', text: 'Tidak dapat terhubung ke server saat mengambil bukti.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifikasi() {
    setNotice(null);
    setVerification(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(receiptJson);
    } catch {
      setNotice({ type: 'error', text: 'Format JSON bukti reservasi tidak valid.' });
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/v1/reservations/verify-receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receipt: parsed }),
      });
      const body = (await res.json()) as {
        data?: VerificationResult;
        detail?: string;
      };
      if (!res.ok || !body.data) {
        setNotice({ type: 'error', text: body.detail ?? 'Data bukti reservasi tidak lolos validasi.' });
        return;
      }
      setVerification(body.data);
    } catch {
      setNotice({ type: 'error', text: 'Gagal menghubungi layanan verifikasi bukti.' });
    } finally {
      setLoading(false);
    }
  }

  function handleSimulasiUbahData() {
    try {
      const parsed = JSON.parse(receiptJson) as {
        payload?: { totalPrice?: number };
      };
      if (!parsed.payload || typeof parsed.payload.totalPrice !== 'number') {
        setNotice({ type: 'error', text: 'Muat bukti reservasi terlebih dahulu sebelum simulasi perubahan.' });
        return;
      }
      parsed.payload.totalPrice = Math.max(0, parsed.payload.totalPrice - 500000);
      setReceiptJson(JSON.stringify(parsed, null, 2));
      setVerification(null);
      setNotice({
        type: 'success',
        text: 'Nominal totalPrice pada JSON diubah sementara untuk simulasi manipulasi. Klik Verifikasi Keaslian Bukti.',
      });
    } catch {
      setNotice({ type: 'error', text: 'Format JSON tidak dapat diubah karena tidak valid.' });
    }
  }

  async function handleRotasiKunci() {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/crypto/keys/rotate', { method: 'POST' });
      const body = (await res.json()) as {
        data?: { activeKey: PublicKeyInfo; retiredKey: PublicKeyInfo | null };
        detail?: string;
      };
      if (!res.ok || !body.data) {
        setNotice({ type: 'error', text: body.detail ?? 'Gagal melakukan rotasi kunci.' });
        return;
      }
      setRevokeKeyId(body.data.activeKey.keyId);
      setNotice({
        type: 'success',
        text: `Rotasi kunci berhasil. Kunci aktif baru: ${body.data.activeKey.keyId}. Bukti lama tetap dapat diverifikasi oleh kunci retired.`,
      });
      await muatKunciPublik();
    } catch {
      setNotice({ type: 'error', text: 'Terjadi gangguan jaringan saat merotasi kunci.' });
    } finally {
      setLoading(false);
    }
  }

  async function handleCabutKunci(e: React.FormEvent) {
    e.preventDefault();
    if (!revokeKeyId.trim() || revokeReason.trim().length < 5) {
      setNotice({
        type: 'error',
        text: 'Pilih ID kunci dan isi alasan pencabutan minimal 5 karakter.',
      });
      return;
    }

    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch('/api/v1/crypto/keys/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyId: revokeKeyId.trim(),
          reason: revokeReason.trim(),
        }),
      });
      const body = (await res.json()) as {
        data?: {
          revokedKey: PublicKeyInfo;
          replacementActiveKey: PublicKeyInfo | null;
        };
        detail?: string;
      };
      if (!res.ok || !body.data) {
        setNotice({ type: 'error', text: body.detail ?? 'Gagal mencabut kunci.' });
        return;
      }
      setRevokeReason('');
      setNotice({
        type: 'success',
        text: `Kunci ${body.data.revokedKey.keyId} telah dicabut (revoked). Seluruh bukti yang memakai kunci tersebut kini ditolak.`,
      });
      await muatKunciPublik();
    } catch {
      setNotice({ type: 'error', text: 'Terjadi gangguan jaringan saat mencabut kunci.' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <header className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-blue-100 text-blue-800">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Verifikasi Bukti Reservasi Digital</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
            Cek Keaslian Bukti Reservasi &amp; Kunci Publik
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Halaman ini memungkinkan penyewa, wali, dan pengelola memastikan bahwa bukti reservasi
            tidak mengalami perubahan nominal, durasi, atau status sejak diterbitkan.
          </p>
        </header>

        {notice && (
          <div
            role={notice.type === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2.5 p-4 rounded-xl border text-sm font-medium ${
              notice.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {notice.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* 1. Ambil Bukti Reservasi */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            1. Ambil Bukti Reservasi Bertanda Tangan
          </h2>
          <form onSubmit={handleAmbilBukti} className="flex flex-col sm:flex-row gap-3">
            {reservations.length > 0 ? (
              <select
                value={reservationId}
                onChange={(e) => setReservationId(e.target.value)}
                aria-label="Pilih reservasi"
                className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {reservations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.id} - {r.room?.name ?? r.roomId} ({r.status}, Rp{' '}
                    {r.totalPrice.toLocaleString('id-ID')})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={reservationId}
                onChange={(e) => setReservationId(e.target.value)}
                placeholder="Masukkan ID reservasi (memerlukan sesi login)"
                aria-label="ID reservasi"
                className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl transition-colors cursor-pointer"
            >
              Ambil Bukti Digital
            </button>
          </form>
        </section>

        {/* 2. Verifikasi Bukti */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">
            2. Verifikasi Keaslian Bukti Digital
          </h2>
          <textarea
            value={receiptJson}
            onChange={(e) => setReceiptJson(e.target.value)}
            rows={11}
            placeholder="Tempel JSON bukti reservasi di sini atau gunakan tombol Ambil Bukti Digital di atas."
            aria-label="JSON bukti reservasi digital"
            className="w-full p-3.5 font-mono text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleVerifikasi()}
              disabled={loading || !receiptJson.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Verifikasi Keaslian Bukti</span>
            </button>
            <button
              type="button"
              onClick={handleSimulasiUbahData}
              disabled={!receiptJson.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 disabled:opacity-50 border border-amber-300 rounded-xl transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              <span>Simulasi Ubah Nominal (Uji Tampering)</span>
            </button>
          </div>

          {verification && (
            <div
              role="status"
              className={`p-4 rounded-xl border text-sm space-y-1 ${
                verification.valid
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                  : 'bg-red-50 border-red-300 text-red-950'
              }`}
            >
              <p className="font-bold">
                {verification.valid ? 'HASIL: VALID (ASLI)' : `HASIL: DITOLAK (${verification.reason})`}
              </p>
              <p>{ALASAN_VERIFIKASI[verification.reason] ?? verification.reason}</p>
              {verification.currentStatus && (
                <p className="font-semibold">
                  Status reservasi saat ini:{' '}
                  {STATUS_RESERVASI[verification.currentStatus] ?? verification.currentStatus}
                </p>
              )}
              {verification.keyId && (
                <p className="text-xs font-mono opacity-80">
                  Kunci: {verification.keyId} | Status kunci: {verification.keyStatus ?? '-'} | Diperiksa: {verification.verifiedAt}
                </p>
              )}
            </div>
          )}
        </section>

        {/* 3. Daftar Kunci Publik */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-blue-600" aria-hidden="true" />
              <span>3. Kunci Publik Verifikasi (Ed25519)</span>
            </h2>
            <button
              type="button"
              onClick={() => void muatKunciPublik()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
          </div>

          {activeKey && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              <p className="font-semibold text-slate-900">
                Kunci Aktif: <span className="font-mono">{activeKey.keyId}</span>
              </p>
              <p className="font-mono text-slate-600 break-all">
                Fingerprint SHA-256: {activeKey.fingerprintSha256}
              </p>
              <pre className="p-3 bg-white border border-slate-200 rounded-lg overflow-x-auto text-[11px] text-slate-800">
                {activeKey.publicKeyPem}
              </pre>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600">
                  <th className="py-2 pr-4 font-semibold">Key ID</th>
                  <th className="py-2 pr-4 font-semibold">Algoritma</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Fingerprint (16 awal)</th>
                  <th className="py-2 font-semibold">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {keys.map((k) => (
                  <tr key={k.keyId}>
                    <td className="py-2.5 pr-4 font-mono text-slate-900">{k.keyId}</td>
                    <td className="py-2.5 pr-4 text-slate-700">{k.algorithm}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-semibold uppercase ${
                          STATUS_BADGE[k.status] ?? 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        {k.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600">
                      {k.fingerprintSha256.slice(0, 16)}...
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {k.revokedReason
                        ? `Dicabut: ${k.revokedReason}`
                        : k.retiredAt
                        ? 'Diarsipkan untuk verifikasi bukti lama'
                        : 'Dipakai untuk penandatanganan baru'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. Panel Manajemen Kunci Khusus Pengelola */}
        {role === 'ADMIN' && (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
            <h2 className="text-lg font-semibold text-slate-900">
              4. Manajemen Siklus Hidup Kunci (Khusus Pengelola)
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleRotasiKunci()}
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-xl cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Rotasi Kunci (Graceful)</span>
              </button>
              <span className="text-xs text-slate-600">
                Kunci lama diubah menjadi retired sehingga bukti lama tetap sah diverifikasi.
              </span>
            </div>

            <form
              onSubmit={handleCabutKunci}
              className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              <select
                value={revokeKeyId}
                onChange={(e) => setRevokeKeyId(e.target.value)}
                aria-label="Pilih kunci yang akan dicabut"
                className="px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl"
              >
                {keys
                  .filter((k) => k.status !== 'revoked')
                  .map((k) => (
                    <option key={k.keyId} value={k.keyId}>
                      {k.keyId} ({k.status})
                    </option>
                  ))}
              </select>
              <input
                type="text"
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Alasan pencabutan (min. 5 karakter)"
                aria-label="Alasan pencabutan kunci"
                className="px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:bg-red-400 rounded-xl cursor-pointer"
              >
                <ShieldOff className="w-4 h-4" aria-hidden="true" />
                <span>Cabut Kunci (Revoke)</span>
              </button>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
