import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { catatDitolak } from '@/lib/security-logger';
import { SESSION_COOKIE_NAME, verifikasiDanCatatSesi } from '@/lib/session';

/**
 * Penjaga rute Next.js 16 (Proxy Boundary).
 * Memverifikasi keabsahan tanda tangan cookie sesi secara fail-closed dan menegakkan
 * pembatasan akses peran ADMIN pada rute pengelolaan katalog.
 */
export async function proxy(request: NextRequest) {
  const cookieSesi = request.cookies.get(SESSION_COOKIE_NAME);
  const sesi = await verifikasiDanCatatSesi(cookieSesi?.value, request);

  // Tolak jika cookie tidak ada, kosong, kedaluwarsa, atau tanda tangan tidak valid
  if (!sesi) {
    const loginUrl = new URL('/masuk', request.url);
    loginUrl.searchParams.set('redirect', request.nextUrl.pathname);
    await catatDitolak('unauthenticated', {}, request);
    const respons = NextResponse.redirect(loginUrl);
    // Cookie basi dihapus agar tidak terus dikirim dan memicu peringatan sesi palsu (RULE-003)
    if (cookieSesi) respons.cookies.delete(SESSION_COOKIE_NAME);
    return respons;
  }

  // Rute penambahan/kelola katalog & dashboard administrasi hanya diizinkan untuk peran ADMIN
  if (
    (request.nextUrl.pathname.startsWith('/katalog') ||
      request.nextUrl.pathname.startsWith('/dashboard')) &&
    sesi.role.toUpperCase() !== 'ADMIN'
  ) {
    await catatDitolak(
      'forbidden_role',
      { actor: sesi.userId, role: sesi.role.toUpperCase() },
      request,
    );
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
