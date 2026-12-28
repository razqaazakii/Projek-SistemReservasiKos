import bcrypt from 'bcryptjs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const cookie = vi.hoisted(() => ({ token: '' }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => (cookie.token ? { value: cookie.token } : undefined),
    set: (_nama: string, nilai: string) => {
      cookie.token = nilai;
    },
    delete: () => {
      cookie.token = '';
    },
  }),
  headers: async () => new Headers(),
}));
vi.mock('@/lib/password', async (asli) => {
  const modul = await asli<typeof import('@/lib/password')>();
  return { ...modul, hashSandi: vi.fn(modul.hashSandi) };
});

import { changePasswordDbAction, loginUserAction } from '@/actions/auth';
import { POST as loginApi } from '@/app/api/v1/auth/login/route';
import { GET as profil } from '@/app/api/v1/auth/me/route';
import { kunciLogin } from '@/lib/login-lock';
import { cocokkanSandi, hashSandi } from '@/lib/password';
import { prisma } from '@/lib/prisma';

/** Hash bcrypt lama berpindah ke scrypt saat login, terhadap PostgreSQL uji (.env.test). */
const EMAIL = 'uji-upgrade-sandi@sintetis.test';
const SANDI = 'SandiLama123';
const SANDI_BARU = 'SandiBaru456';
const hashBcrypt = await bcrypt.hash(SANDI, 4);

async function bersihkan() {
  await prisma.loginThrottle.deleteMany({ where: { key: kunciLogin(EMAIL) } });
  await prisma.user.deleteMany({ where: { email: EMAIL } });
}
const masuk = (password: string) =>
  loginApi(
    new Request('http://localhost/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password }),
    }),
  );
const statusProfil = async (nilaiCookie: string) =>
  (await profil(new Request('http://localhost/api/v1/auth/me', { headers: { Cookie: nilaiCookie } }))).status;
const cookieDari = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];
const tersimpan = async () => (await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).password;

describe('Upgrade hash bcrypt ke scrypt', () => {
  beforeEach(async () => {
    cookie.token = '';
    await bersihkan();
    await prisma.user.create({
      data: { email: EMAIL, name: 'Akun Uji', phone: '081200000000', password: hashBcrypt, role: 'PENYEWA' },
    });
  });
  afterAll(bersihkan);

  it('login API mengganti hash dan sesinya langsung sah', async () => {
    const res = await masuk(SANDI);
    expect(res.status).toBe(200);
    const baru = await tersimpan();
    expect(baru).toMatch(/^\$scrypt\$/);
    expect(await statusProfil(cookieDari(res))).toBe(200);
    // Login berikutnya tidak membuat hash baru, sehingga sesi pertama tetap hidup
    expect((await masuk(SANDI)).status).toBe(200);
    expect(await tersimpan()).toBe(baru);
    expect(await statusProfil(cookieDari(res))).toBe(200);
  });

  it('login formulir mengganti hash dan sesinya langsung sah', async () => {
    expect((await loginUserAction(EMAIL, SANDI)).success).toBe(true);
    expect(await tersimpan()).toMatch(/^\$scrypt\$/);
    expect(await statusProfil(`sesi=${cookie.token}`)).toBe(200);
  });

  it('sandi salah tidak mengubah hash', async () => {
    expect((await masuk('salah')).status).toBe(401);
    expect(await tersimpan()).toBe(hashBcrypt);
  });

  it('dua login bersamaan sama-sama berhasil dan sesinya sah', async () => {
    const hasil = await Promise.all([masuk(SANDI), masuk(SANDI)]);
    expect(hasil.map((r) => r.status)).toEqual([200, 200]);
    for (const res of hasil) expect(await statusProfil(cookieDari(res))).toBe(200);
  });

  it('sandi yang diganti saat login berlangsung tidak tertimpa, dan login dengan sandi lama ditolak', async () => {
    const hashBaru = await hashSandi(SANDI_BARU);
    // Sandi diganti proses lain tepat setelah sandi lama dinyatakan cocok
    vi.mocked(hashSandi).mockImplementationOnce(async () => {
      await prisma.user.update({ where: { email: EMAIL }, data: { password: hashBaru } });
      return '$scrypt$hash-yang-tidak-boleh-tersimpan';
    });
    const res = await masuk(SANDI);
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await tersimpan()).toBe(hashBaru);
    expect((await masuk(SANDI_BARU)).status).toBe(200);
  });

  it('ganti sandi menerima hash bcrypt lama dan menyimpan scrypt', async () => {
    await loginUserAction(EMAIL, SANDI);
    // Kembalikan ke bcrypt dengan sesi yang cocok, seperti akun lama yang belum pernah login ulang
    const u = await prisma.user.update({ where: { email: EMAIL }, data: { password: hashBcrypt } });
    const { buatTokenSesi } = await import('@/lib/session');
    cookie.token = buatTokenSesi(u.email, u.role, u.id, u.password).token;

    expect((await changePasswordDbAction(SANDI, SANDI_BARU)).success).toBe(true);
    expect(await cocokkanSandi(SANDI_BARU, await tersimpan())).toBe(true);
    expect(await tersimpan()).toMatch(/^\$scrypt\$/);
    expect(await statusProfil(`sesi=${cookie.token}`)).toBe(200);
  });
});
