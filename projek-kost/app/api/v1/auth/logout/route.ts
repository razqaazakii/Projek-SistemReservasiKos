import {
  SESSION_COOKIE_NAME,
  bangunSetCookieSesi,
  cabutTokenSesi,
  catatLogout,
  hapusSesi,
} from '@/lib/session';

/**
 * Mengambil token cookie 'sesi' dari header Cookie bila tersedia.
 */
function ambilTokenCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const bagian of cookieHeader.split(';')) {
    const idx = bagian.indexOf('=');
    if (idx === -1) continue;
    if (bagian.slice(0, idx).trim() === SESSION_COOKIE_NAME) {
      try {
        return decodeURIComponent(bagian.slice(idx + 1).trim());
      } catch {
        return bagian.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

/**
 * POST /api/v1/auth/logout
 * Mencabut sesi server aktif dan mengosongkan cookie 'sesi' pada klien.
 */
export async function POST(request: Request) {
  const tokenHeader = ambilTokenCookie(request.headers.get('cookie'));
  if (tokenHeader) {
    await catatLogout(await cabutTokenSesi(tokenHeader), request);
  }
  await hapusSesi();

  return Response.json(
    { message: 'Logout berhasil.' },
    {
      status: 200,
      headers: {
        'Set-Cookie': bangunSetCookieSesi('', 0),
      },
    },
  );
}
