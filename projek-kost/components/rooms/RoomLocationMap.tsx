'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
} from 'lucide-react';

interface GeocodeData {
  query: string;
  displayName: string;
  lat: number;
  lon: number;
  openStreetMapUrl: string;
  googleMapsUrl: string;
  provider: string;
}

interface ProblemResponse {
  title?: string;
  detail?: string;
  status?: number;
}

type StatusVerifikasi = 'idle' | 'loading' | 'success' | 'not_found' | 'error';

interface CekLokasiPetaProps {
  location: string;
}

/**
 * Komponen klien untuk memverifikasi lokasi kamar kos melalui API eksternal
 * OpenStreetMap Nominatim (/api/v1/external/geocode) dengan indikator loading,
 * status verifikasi, dan penanganan kegagalan yang jelas bagi pengguna.
 */
export default function CekLokasiPeta({ location }: CekLokasiPetaProps) {
  const [query, setQuery] = useState(location);
  const [status, setStatus] = useState<StatusVerifikasi>('idle');
  const [data, setData] = useState<GeocodeData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleVerifikasi(e?: React.FormEvent) {
    if (e) e.preventDefault();

    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setStatus('error');
      setData(null);
      setErrorMessage('Masukkan minimal 3 karakter alamat lokasi untuk diverifikasi.');
      return;
    }

    setStatus('loading');
    setErrorMessage(null);

    try {
      const res = await fetch(
        `/api/v1/external/geocode?q=${encodeURIComponent(trimmed)}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
      );

      if (!res.ok) {
        let detail = 'Gagal memverifikasi lokasi pada layanan peta eksternal.';
        try {
          const problemBody = (await res.json()) as ProblemResponse;
          if (problemBody.detail) {
            detail = problemBody.detail;
          }
        } catch {
          // Gunakan pesan fallback jika body error tidak berformat JSON
        }

        setData(null);
        setStatus(res.status === 404 ? 'not_found' : 'error');
        setErrorMessage(detail);
        return;
      }

      const body = (await res.json()) as { data: GeocodeData };
      setData(body.data);
      setStatus('success');
    } catch {
      setData(null);
      setStatus('error');
      setErrorMessage(
        'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.',
      );
    }
  }

  return (
    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
      <form
        onSubmit={handleVerifikasi}
        className="flex flex-col sm:flex-row gap-2"
        aria-label="Verifikasi lokasi kos di peta"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={status === 'loading'}
          placeholder="Cari atau sesuaikan alamat kos..."
          aria-label="Alamat lokasi yang akan diverifikasi"
          className="flex-1 px-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={status === 'loading'}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed shrink-0"
        >
          {status === 'loading' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Memeriksa...</span>
            </>
          ) : (
            <>
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>Verifikasi Lokasi &amp; Peta</span>
            </>
          )}
        </button>
      </form>

      {/* Kondisi 1: Indikator Loading */}
      {status === 'loading' && (
        <div
          aria-live="polite"
          className="flex items-center gap-2.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs sm:text-sm text-blue-800"
        >
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>Menghubungi layanan peta OpenStreetMap Nominatim...</span>
        </div>
      )}

      {/* Kondisi 2: Informasi Status Terverifikasi */}
      {status === 'success' && data && (
        <div
          aria-live="polite"
          className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lokasi Terverifikasi</span>
            </span>
            <span className="text-[11px] text-emerald-800 font-medium">
              Sumber: {data.provider}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
            {data.displayName}
          </p>

          <p className="text-xs font-mono text-slate-600">
            Koordinat: {data.lat.toFixed(5)}, {data.lon.toFixed(5)}
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href={data.openStreetMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-white hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors"
            >
              <span>Buka di OpenStreetMap</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <a
              href={data.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-white hover:bg-blue-50 border border-blue-300 rounded-lg transition-colors"
            >
              <span>Buka di Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}

      {/* Kondisi 3a: Status Alamat Tidak Ditemukan (404) */}
      {status === 'not_found' && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Alamat tidak ditemukan di peta</p>
              <p className="text-xs text-amber-800 mt-0.5">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleVerifikasi()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-amber-100 border border-amber-300 rounded-lg shrink-0 self-start sm:self-center cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Kondisi 3b: Penanganan Kegagalan Layanan Eksternal / Validasi */}
      {status === 'error' && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Gagal Memverifikasi Lokasi</p>
              <p className="text-xs text-red-800 mt-0.5">{errorMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleVerifikasi()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-red-100 border border-red-300 rounded-lg shrink-0 self-start sm:self-center cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}
    </div>
  );
}
