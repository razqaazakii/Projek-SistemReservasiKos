import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_NAME, verifikasiTokenSesi } from '@/lib/session';

/**
 * Penjaga rute Next.js 16 (Proxy Boundary).
 * Memverifikasi keabsahan tanda tangan cookie sesi secara fail-closed dan menegakkan
 * pembatasan akses peran ADMIN pada rute pengelolaan katalog.
 */
export function proxy(request: NextRequest) {
  const cookieSesi = request.cookies.get(SESSION_COOKIE_NAME);
  const sesi = verifikasiTokenSesi(cookieSesi?.value);

  // Tolak jika cookie tidak ada, kosong, kedaluwarsa, atau tanda tangan tidak valid
  if (!sesi) {
    const loginUrl = new URL('/masuk', request.url);
    loginUrl.searchParams.set('redirect', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Rute penambahan/kelola katalog & dashboard administrasi hanya diizinkan untuk peran ADMIN
  if (
    (request.nextUrl.pathname.startsWith('/katalog') ||
      request.nextUrl.pathname.startsWith('/dashboard')) &&
    sesi.role.toUpperCase() !== 'ADMIN'
  ) {
    return NextResponse.redirect(new URL('/rooms', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/katalog/tambah',
    '/katalog/:path*',
    '/dashboard/:path*',
    '/profile',
  ],
};
