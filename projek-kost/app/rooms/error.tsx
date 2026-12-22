'use client';

import React, { useEffect } from 'react';

interface RoomsErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RoomsCatalogError({
  error,
  reset: retry,
}: RoomsErrorProps) {
  useEffect(() => {
    console.error('galat katalog', error.digest);
  }, [error]);

  return (
    <main
      role="alert"
      className="min-h-[60vh] flex items-center justify-center px-4 py-16 sm:px-6 lg:px-8"
    >
      <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 shadow-sm p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          Katalog gagal dimuat
        </h1>
        <p className="text-sm text-slate-600 mb-6">
          Periksa koneksi Anda, lalu coba lagi.
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex items-center justify-center px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 cursor-pointer"
        >
          Coba lagi
        </button>
      </div>
    </main>
  );
}
