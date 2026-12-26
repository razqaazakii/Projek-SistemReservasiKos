import bcrypt from 'bcryptjs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

import { loginUserAction } from '@/actions/auth';
import { POST as loginApi } from '@/app/api/v1/auth/login/route';
import { kunciLogin } from '@/lib/kunci-login';
import { MAKS_LOGIN_GAGAL, TAHAN_LOGIN_DETIK } from '@/lib/login';
import { prisma } from '@/lib/prisma';

/** Batas percobaan login per akun terhadap PostgreSQL uji (.env.test). */
const EMAIL = 'uji-batas-akun@sintetis.test';
const TAK_TERDAFTAR = 'uji-batas-kosong@sintetis.test';
const SANDI = 'SandiBenar123';
const hash = await bcrypt.hash(SANDI, 4);
const kunciUji = [EMAIL, TAK_TERDAFTAR].map(kunciLogin);

async function bersihkan() {
  await prisma.loginThrottle.deleteMany({ where: { key: { in: kunciUji } } });
  await prisma.user.deleteMany({ where: { email: EMAIL } });
}
const masuk = (email: string, password: string) =>
  loginApi(
    new Request('http://localhost/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );
async function gagal(kali: number, email = EMAIL) {
  const status: number[] = [];
  for (let i = 0; i < kali; i++) status.push((await masuk(email, 'salah')).status);
  return status;
}
const baris = (email = EMAIL) =>
  prisma.loginThrottle.findUniqueOrThrow({ where: { key: kunciLogin(email) } });

describe('Batas percobaan login per akun', () => {
  beforeEach(async () => {
    await bersihkan();
    await prisma.user.create({
      data: { email: EMAIL, name: 'Akun Uji', phone: '081200000000', password: hash, role: 'PENYEWA' },
    });
  });
  afterAll(bersihkan);

  it('menahan akun setelah 5 kali gagal, termasuk untuk kata sandi yang benar', async () => {
    expect(await gagal(5)).toEqual([401, 401, 401, 401, 401]);
    const res = await masuk(EMAIL, SANDI);
    expect(res.status).toBe(429);
    expect(res.headers.get('set-cookie')).toBeNull();
    const tunggu = Number(res.headers.get('retry-after'));
    expect(tunggu).toBeGreaterThan(TAHAN_LOGIN_DETIK - 30);
    expect(tunggu).toBeLessThanOrEqual(TAHAN_LOGIN_DETIK);
  });

  it('formulir dan API memakai hitungan yang sama', async () => {
    await gagal(5);
    const res = await loginUserAction(EMAIL.toUpperCase(), SANDI);
    expect(res).toMatchObject({ success: false, message: expect.stringContaining('15 menit') });
  });

  it('email yang tidak terdaftar mendapat jawaban yang sama persis', async () => {
    const isi = async (email: string) => {
      const hasil = [];
      for (let i = 0; i < 6; i++) {
        const res = await masuk(email, 'salah');
        hasil.push([res.status, await res.json()]);
      }
      return hasil;
    };
    expect(await isi(TAK_TERDAFTAR)).toEqual(await isi(EMAIL));
  });

  it('bcrypt berjalan dengan cost 10 walaupun email tidak terdaftar', async () => {
    const mata = vi.spyOn(bcrypt, 'compare');
    expect((await masuk(TAK_TERDAFTAR, 'salah')).status).toBe(401);
    expect(mata).toHaveBeenCalledTimes(1);
    expect(bcrypt.getRounds(mata.mock.calls[0][1])).toBe(10);
    mata.mockRestore();
  });

  it('login berhasil mengosongkan hitungan', async () => {
    await gagal(4);
    expect((await masuk(EMAIL, SANDI)).status).toBe(200);
    expect(await gagal(5)).toEqual([401, 401, 401, 401, 401]);
  });

  it('percobaan selama ditahan tidak memperpanjang penahanan', async () => {
    await gagal(6);
    const { expiresAt } = await baris();
    await gagal(3);
    expect((await baris()).expiresAt).toEqual(expiresAt);
  });

  it('akun terbuka kembali setelah waktunya habis', async () => {
    await gagal(6);
    await prisma.loginThrottle.update({
      where: { key: kunciLogin(EMAIL) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await masuk(EMAIL, SANDI)).status).toBe(200);
  });

  it('percobaan bersamaan tidak bisa melewati batas', async () => {
    const mata = vi.spyOn(bcrypt, 'compare');
    const status = (await Promise.all(Array.from({ length: 20 }, () => masuk(EMAIL, 'salah')))).map((r) => r.status);
    expect(status.filter((s) => s === 401)).toHaveLength(MAKS_LOGIN_GAGAL);
    expect(status.filter((s) => s === 429)).toHaveLength(20 - MAKS_LOGIN_GAGAL);
    expect(mata).toHaveBeenCalledTimes(MAKS_LOGIN_GAGAL);
    mata.mockRestore();
  });

  it('tabel tidak menyimpan email apa adanya', async () => {
    await gagal(1);
    expect((await baris()).key).toMatch(/^[0-9a-f]{64}$/);
  });
});
