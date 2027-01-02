import { prisma } from '@/lib/prisma';
import { bacaJson, galatValidasi, problem } from '@/lib/api/problem';
import { periksaLogin, pesanDitahan } from '@/lib/login';
import { catatKejadian, targetLogin } from '@/lib/security-logger';
import { skemaLoginApi } from '@/lib/validations/api';
import { bangunSetCookieSesi, buatTokenSesi } from '@/lib/session';

/**
 * POST /api/v1/auth/login
 * Mengautentikasi pengguna dengan email & password lalu menerbitkan cookie sesi HttpOnly bertanda tangan.
 */
export async function POST(request: Request) {
  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaLoginApi.safeParse(body.data);
  if (!hasil.success) {
    return galatValidasi(hasil.error, request);
  }

  const { email, password } = hasil.data;

  // Ambil hanya kolom yang diperlukan untuk autentikasi dan respons non-sensitif
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      name: true,
      email: true,
      password: true,
      role: true,
      phone: true,
    },
  });

  const login = await periksaLogin(user, email, password, request);
  if (!login.ok && login.tungguDetik) {
    const res = problem(429, 'Too Many Requests', { detail: pesanDitahan(login.tungguDetik) });
    res.headers.set('Retry-After', String(login.tungguDetik));
    return res;
  }
  // Pesan galat generik agar tidak membocorkan apakah email terdaftar (anti-enumerasi)
  if (!login.ok || !user) {
    return problem(401, 'Unauthorized', {
      detail: 'Email atau password tidak valid.',
    });
  }

  // Terbitkan token sesi HMAC-SHA256 yang mengikat userId dan role
  const { token } = buatTokenSesi(user.email, user.role, user.id, login.hash);
  await catatKejadian(
    'auth.login.success',
    { status_code: 200, actor: user.id, role: user.role, ...targetLogin(email) },
    request,
  );

  // Jangan pernah menyertakan hash password pada respons JSON
  return Response.json(
    {
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    },
    {
      status: 200,
      headers: {
        'Set-Cookie': bangunSetCookieSesi(token),
      },
    },
  );
}
