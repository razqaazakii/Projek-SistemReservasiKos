'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { loginUserAction } from '@/actions/auth';
import { tandaiSudahLogin } from '@/lib/auth-client';
import { amankanRedirect } from '@/lib/redirect';

function MasukContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = amankanRedirect(searchParams.get('redirect'), '/katalog/tambah');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsLoading(true);
    setErrorMsg('');

    try {
      // Autentikasi penuh di server + penerbitan sesi cookie HttpOnly
      const res = await loginUserAction(email, password);

      if (!res.success || !res.user) {
        setErrorMsg(res.message || 'Email atau kata sandi salah.');
        setIsLoading(false);
        return;
      }

      // Perbarui tampilan; profil dibaca dari sesi server
      tandaiSudahLogin();

      // Arahkan ke rute target setelah sesi terbit
      router.push(redirectTarget);
    } catch {
      setErrorMsg('Terjadi kesalahan saat masuk.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Brand Header */}
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-lg">
              R
            </div>
            <span className="text-xl font-extrabold text-slate-900">
              R<span className="text-blue-600">-Stay</span>
            </span>
          </Link>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            Masuk ke Akun
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Masuk dengan akun Anda untuk melanjutkan.
          </p>
        </div>

        {/* Card Form */}
        <div className="mt-6 bg-white py-8 px-6 sm:px-8 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="masuk-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Alamat Email
              </label>
              <input
                id="masuk-email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="masuk-password" className="block text-xs font-semibold text-slate-700 mb-1">
                Kata Sandi
              </label>
              <input
                id="masuk-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isLoading ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function MasukPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Memuat...</div>}>
      <MasukContent />
    </Suspense>
  );
}
