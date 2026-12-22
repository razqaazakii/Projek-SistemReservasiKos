import React from 'react';

export default function RoomsCatalogLoading() {
  return (
    <main aria-busy="true" className="min-h-screen bg-slate-50 py-8 sm:py-12">
      <span className="sr-only">Memuat katalog…</span>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 animate-pulse">
        {/* Breadcrumb Skeleton */}
        <div className="flex items-center gap-2 mb-6">
          <div className="h-4 w-16 bg-slate-200 rounded" />
          <div className="h-4 w-24 bg-slate-200 rounded" />
        </div>

        {/* Blok Judul Skeleton */}
        <div className="mb-8">
          <div className="h-6 w-40 bg-slate-200 rounded-full mb-3" />
          <div className="h-9 w-72 sm:w-96 bg-slate-200 rounded-lg mb-2" />
          <div className="h-4 w-full max-w-xl bg-slate-200 rounded mb-2" />
          <div className="h-3 w-48 bg-slate-200 rounded mb-3" />
          <div className="h-10 w-full max-w-md bg-slate-200 rounded-xl" />
        </div>

        {/* Panel Filter Skeleton */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-200 shadow-sm mb-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 h-11 bg-slate-100 rounded-xl" />
            <div className="md:col-span-5 h-11 bg-slate-100 rounded-xl" />
          </div>
        </div>

        {/* Grid Kartu Skeleton (Menyesuaikan layout katalog 1/2/3 kolom) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {[...Array(6)].map((_, index) => (
            <div
              key={index}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm flex flex-col"
            >
              <div className="w-full h-52 bg-slate-200" />
              <div className="p-5 flex flex-col gap-3">
                <div className="h-3 w-1/2 bg-slate-200 rounded" />
                <div className="h-5 w-3/4 bg-slate-200 rounded" />
                <div className="flex gap-2">
                  <div className="h-6 w-16 bg-slate-100 rounded-md" />
                  <div className="h-6 w-20 bg-slate-100 rounded-md" />
                  <div className="h-6 w-14 bg-slate-100 rounded-md" />
                </div>
                <div className="h-9 w-full bg-slate-200 rounded-lg mt-2" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
