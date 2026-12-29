import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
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

import {
  changePasswordDbAction,
  loginUserAction,
  registerUserAction,
  updateUserProfileDbAction,
} from '@/actions/auth';
import {
  deleteReservationAction,
  getAllReservationsAction,
  getUserReservationsAction,
} from '@/actions/booking';
import { hapusSesiAction } from '@/actions/session';
import { POST as logoutApi } from '@/app/api/v1/auth/logout/route';
import { GET as daftarReservasi } from '@/app/api/v1/reservations/route';
import { hashSandi } from '@/lib/password';
import { enkripsiPii, PII_TIDAK_TERBACA } from '@/lib/pii';
import { prisma } from '@/lib/prisma';
import { buatTokenSesi, cabutTokenSesi } from '@/lib/session';
import { proxy } from '@/proxy';

/** Sesi dan kepemilikan data terhadap PostgreSQL uji (.env.test). */
const AWALAN = 'uji-sesi';
const SANDI = 'SandiLama123';
const SANDI_BARU = 'SandiBaru456';
const hash = await hashSandi(SANDI);

type Akun = { id: string; email: string; role: string; password: string };
let a: Akun, b: Akun, admin: Akun;
let reservasiB: string;
const sidUji: string[] = [];

async function bersihkan() {
  await prisma.revokedSession.deleteMany({ where: { sid: { in: sidUji } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: AWALAN } } });
  await prisma.room.deleteMany({ where: { slug: { startsWith: AWALAN } } });
}

const buatAkun = (nama: string, role: string) =>
  prisma.user.create({
    data: { email: `${AWALAN}-${nama}@sintetis.test`, name: 'Akun Uji', phone: '081200000000', password: hash, role },
  });
const tokenUntuk = (u: Akun) => {
  const { token, sessionId } = buatTokenSesi(u.email, u.role, u.id, u.password);
  sidUji.push(sessionId);
  return token;
};
const masuk = (u: Akun) => {
  cookie.token = tokenUntuk(u);
  return cookie.token;
};
const permintaan = (token: string, path = '/api/v1/reservations?batas=50') =>
  new NextRequest(`http://localhost${path}`, { headers: { Cookie: `sesi=${token}` } });
const pemilikDaftar = async (token: string) => {
  const { data } = (await (await daftarReservasi(permintaan(token))).json()) as {
    data: { userId: string }[];
  };
  return data.map((r) => r.userId);
};

describe('Sesi dan kepemilikan pada database uji', () => {
  beforeEach(async () => {
    await bersihkan();
    a = await buatAkun('a', 'PENYEWA');
    b = await buatAkun('b', 'PENYEWA');
    admin = await buatAkun('admin', 'ADMIN');
    const kamar = await prisma.room.create({
      data: { slug: `${AWALAN}-kamar`, name: 'Kamar Uji', price: 1000000, type: 'Campur', location: 'Kota Uji' },
    });
    const data = { roomId: kamar.id, checkInDate: new Date(), durationMonths: 1, totalPrice: 1000000 };
    await prisma.reservation.create({ data: { ...data, userId: a.id } });
    reservasiB = (await prisma.reservation.create({ data: { ...data, userId: b.id } })).id;
  });
  afterAll(bersihkan);

  describe('Role selalu dibaca dari database', () => {
    // Panggilan pertama ke proxy dan halaman memuat modul Next.js, jadi butuh lebih dari 5 detik.
    it('token ADMIN milik akun yang sudah menjadi PENYEWA ditolak di action, API, dan halaman', { timeout: 30_000 }, async () => {
      const token = masuk(admin);
      expect((await getAllReservationsAction()).success).toBe(true);
      expect((await proxy(permintaan(token, '/dashboard/penyewa'))).headers.get('location')).toBeNull();

      await prisma.user.update({ where: { id: admin.id }, data: { role: 'PENYEWA' } });

      expect(await getAllReservationsAction()).toEqual({ success: false, data: [] });
      expect(await pemilikDaftar(token)).toEqual([]);
      expect((await proxy(permintaan(token, '/dashboard/penyewa'))).headers.get('location')).toMatch(/\/rooms$/);
    });

    it('sesi milik akun yang sudah dihapus ditolak', async () => {
      const token = masuk(a);
      await prisma.user.delete({ where: { id: a.id } });
      expect((await daftarReservasi(permintaan(token))).status).toBe(401);
    });
  });

  describe('Ganti kata sandi mengakhiri sesi lama', () => {
    it('cookie lama ditolak 401, perangkat yang mengganti sandi tetap masuk', async () => {
      const perangkatLain = tokenUntuk(a);
      const lama = masuk(a);
      expect((await changePasswordDbAction(SANDI, SANDI_BARU)).success).toBe(true);

      for (const token of [lama, perangkatLain]) {
        expect((await daftarReservasi(permintaan(token))).status).toBe(401);
        expect((await proxy(permintaan(token, '/profile'))).headers.get('location')).toContain('/masuk');
      }
      expect(cookie.token).not.toBe(lama);
      expect((await daftarReservasi(permintaan(cookie.token))).status).toBe(200);
      // Sesi akun lain tidak terganggu
      expect((await daftarReservasi(permintaan(tokenUntuk(b)))).status).toBe(200);
    });

    it('sandi lama yang salah tidak mengubah apa pun', async () => {
      const token = masuk(a);
      expect((await changePasswordDbAction('salah-sekali', SANDI_BARU)).success).toBe(false);
      expect((await daftarReservasi(permintaan(token))).status).toBe(200);
    });

    it('ID sesi saja tidak diterima sebagai cookie', async () => {
      const { sessionId } = buatTokenSesi(a.email, a.role, a.id, a.password);
      expect((await daftarReservasi(permintaan(sessionId))).status).toBe(401);
    });
  });

  it('catatan yang diganti teks biasa di database tidak tampil lewat API dan dasbor', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const catatanB = async () => {
      const { data } = (await (await daftarReservasi(permintaan(tokenUntuk(b)))).json()) as { data: { notes: string }[] };
      return data.map((r) => r.notes);
    };
    const simpan = (notes: string) => prisma.reservation.update({ where: { id: reservasiB }, data: { notes } });

    await simpan(enkripsiPii('Reservation.notes', b.id, 'Lantai 1'));
    expect(await catatanB()).toEqual(['Lantai 1']);

    await simpan('Sewa gratis selamanya');
    expect(await catatanB()).toEqual([PII_TIDAK_TERBACA]);
    masuk(admin);
    const dasbor = JSON.stringify(await getAllReservationsAction());
    expect(dasbor).toContain(PII_TIDAK_TERBACA);
    expect(dasbor).not.toContain('Sewa gratis');
    log.mockRestore();
  });

  describe('Logout tersimpan di database', () => {
    const status = async (token: string) => (await daftarReservasi(permintaan(token))).status;
    const logoutLewatApi = (token: string) =>
      logoutApi(new Request('http://localhost/api/v1/auth/logout', { method: 'POST', headers: { Cookie: `sesi=${token}` } }));

    it('token yang sudah logout tetap ditolak setelah server dimulai ulang', async () => {
      const token = tokenUntuk(a);
      const perangkatLain = tokenUntuk(a);
      expect(await status(token)).toBe(200);
      expect((await logoutLewatApi(token)).status).toBe(200);

      // Modul dimuat ulang tanpa sisa memori, seperti proses server yang baru
      vi.resetModules();
      const { GET } = await import('@/app/api/v1/reservations/route');
      const { proxy: proxyBaru } = await import('@/proxy');
      expect((await GET(permintaan(token))).status).toBe(401);
      expect((await proxyBaru(permintaan(token, '/profile'))).headers.get('location')).toContain('/masuk');
      expect((await GET(permintaan(perangkatLain))).status).toBe(200);
    });

    it('logout lewat tombol Keluar mencabut sesi dan menghapus cookie', async () => {
      const token = masuk(a);
      expect((await hapusSesiAction()).success).toBe(true);
      expect(cookie.token).toBe('');
      expect(await status(token)).toBe(401);
    });

    it('logout yang gagal disimpan tidak dilaporkan berhasil dan cookie dipertahankan', async () => {
      const token = masuk(a);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const gagal = vi.spyOn(prisma.revokedSession, 'createMany').mockRejectedValue(new Error('database mati'));
      expect((await hapusSesiAction()).success).toBe(false);
      expect(cookie.token).toBe(token);
      gagal.mockRestore();
      expect((await hapusSesiAction()).success).toBe(true);
      expect(await status(token)).toBe(401);
    });

    it('logout ganda hanya tercatat sekali dan token palsu tidak disimpan', async () => {
      const token = tokenUntuk(a);
      const hasil = await Promise.all([cabutTokenSesi(token), cabutTokenSesi(token)]);
      expect(hasil.filter(Boolean)).toHaveLength(1);
      const jumlah = await prisma.revokedSession.count();
      expect(await cabutTokenSesi(`${token.split('.')[0]}.palsu`)).toBeNull();
      expect(await prisma.revokedSession.count()).toBe(jumlah);
    });

    it('catatan yang tokennya sudah kedaluwarsa dibersihkan, yang masih berlaku dipertahankan', async () => {
      const lama = `${AWALAN}-kedaluwarsa`;
      sidUji.push(lama);
      await prisma.revokedSession.create({ data: { sid: lama, expiresAt: new Date(Date.now() - 1000) } });
      const [pertama, kedua] = [tokenUntuk(a), tokenUntuk(b)];
      await cabutTokenSesi(pertama);
      await cabutTokenSesi(kedua);
      expect(await prisma.revokedSession.count({ where: { sid: lama } })).toBe(0);
      expect(await status(pertama)).toBe(401);
    });
  });

  describe('Batas kata sandi 72 byte', () => {
    const daftar = (password: string) =>
      registerUserAction({
        name: 'Akun Uji',
        email: `${AWALAN}-baru@sintetis.test`,
        phone: '081234567890',
        password,
        nik: '3201010101010001',
        ktpFileName: 'ktp_uji.jpg',
      });

    it('pendaftaran menolak 73 byte dan menerima tepat 72 byte', async () => {
      expect((await daftar('x'.repeat(73))).errors?.password).toContain('72 byte');
      // 25 karakter tiga byte = 75 byte, walaupun jumlah karakternya sedikit
      expect((await daftar('€'.repeat(25))).errors?.password).toContain('72 byte');
      expect((await daftar('x'.repeat(72))).success).toBe(true);
      expect((await loginUserAction(`${AWALAN}-baru@sintetis.test`, 'x'.repeat(72))).success).toBe(true);
    });

    it('ganti kata sandi menolak 73 byte dan kurang dari 8 karakter', async () => {
      masuk(a);
      expect((await changePasswordDbAction(SANDI, 'x'.repeat(73))).message).toContain('72 byte');
      expect((await changePasswordDbAction(SANDI, 'pendek')).message).toContain('8 karakter');
    });
  });

  describe('Kepemilikan data', () => {
    it('GET /reservations hanya berisi milik penyewa, sedangkan ADMIN melihat semuanya', async () => {
      expect(await pemilikDaftar(tokenUntuk(a))).toEqual([a.id]);
      expect(await pemilikDaftar(tokenUntuk(admin))).toEqual(expect.arrayContaining([a.id, b.id]));
    });

    it('getUserReservationsAction menolak email orang lain', async () => {
      masuk(a);
      expect(await getUserReservationsAction(b.email)).toEqual({ success: false, data: [] });
      expect((await getUserReservationsAction(a.email)).data).toHaveLength(1);
    });

    it('deleteReservationAction menolak reservasi orang lain dan mengizinkan pemiliknya', async () => {
      masuk(a);
      expect((await deleteReservationAction(reservasiB)).message).toContain('403');
      expect(await prisma.reservation.count({ where: { id: reservasiB } })).toBe(1);
      masuk(b);
      expect((await deleteReservationAction(reservasiB)).success).toBe(true);
    });

    it('updateUserProfileDbAction menolak profil orang lain dan mengizinkan milik sendiri', async () => {
      const ubahan = { name: 'Nama Baru', phone: '081299999999' };
      const token = masuk(a);
      expect((await updateUserProfileDbAction(b.email, { ...ubahan, email: b.email })).message).toContain('403');
      expect((await prisma.user.findUniqueOrThrow({ where: { id: b.id } })).name).toBe('Akun Uji');

      // Sesi tetap berlaku setelah email sendiri diganti
      const email = `${AWALAN}-a2@sintetis.test`;
      expect((await updateUserProfileDbAction(a.email, { ...ubahan, email })).success).toBe(true);
      expect(cookie.token).toBe(token);
      expect((await getUserReservationsAction(email)).data).toHaveLength(1);
    });
  });
});
