import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
const sesi = vi.hoisted(() => ({ token: '' }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => ({ value: sesi.token }), set: () => {}, delete: () => {} }),
  headers: async () => new Headers(),
}));

import {
  createBookingAction,
  deleteReservationAction,
  updateReservationStatusAction,
} from '@/actions/booking';
import { DELETE, PATCH } from '@/app/api/v1/reservations/[id]/route';
import { POST } from '@/app/api/v1/reservations/route';
import { prisma } from '@/lib/prisma';
import { buatTokenSesi } from '@/lib/session';
import { tanggalWIB } from '@/lib/date';

/**
 * Aturan reservasi terhadap PostgreSQL uji (.env.test), lewat REST API dan Server Action.
 * Nomor F-xx dan T-xx merujuk ke EVALUASI.md.
 */
const AWALAN = 'uji-aturan';
const tanggal = (hari: number) =>
  tanggalWIB(new Date(Date.now() + hari * 86_400_000));

type Akun = { id: string; email: string; role: string; password: string };
let a: Akun, b: Akun, admin: Akun;
let roomId: string;

async function bersihkan() {
  await prisma.user.deleteMany({ where: { email: { startsWith: AWALAN } } });
  await prisma.room.deleteMany({ where: { slug: { startsWith: AWALAN } } });
}

const buatAkun = (nama: string, role: string) =>
  prisma.user.create({
    data: { email: `${AWALAN}-${nama}@sintetis.test`, name: 'Akun Uji', phone: '081200000000', password: '-', role },
  });

const tokenUntuk = (u: Akun) => buatTokenSesi(u.email, u.role, u.id, u.password).token;

function permintaan(u: Akun, method: string, body?: unknown) {
  return new Request('http://localhost/api/v1/reservations', {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: `sesi=${tokenUntuk(u)}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const pesan = (u: Akun, ubahan: object = {}) =>
  POST(permintaan(u, 'POST', { roomId, checkInDate: tanggal(7), durationMonths: 1, ...ubahan }));
const pesanId = async (u: Akun) => ((await (await pesan(u)).json()) as { id: string }).id;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const ubah = (id: string, status: string) => PATCH(permintaan(admin, 'PATCH', { status }), ctx(id));
const tersedia = async () =>
  (await prisma.room.findUniqueOrThrow({ where: { id: roomId } })).isAvailable;
const jumlahDisetujui = () => prisma.reservation.count({ where: { roomId, status: 'CONFIRMED' } });

describe('Aturan reservasi pada database uji', () => {
  beforeEach(async () => {
    await bersihkan();
    a = await buatAkun('a', 'PENYEWA');
    b = await buatAkun('b', 'PENYEWA');
    admin = await buatAkun('admin', 'ADMIN');
    roomId = (
      await prisma.room.create({
        data: { slug: `${AWALAN}-kamar`, name: 'Kamar Uji', price: 1000000, type: 'Campur', location: 'Kota Uji' },
      })
    ).id;
  });
  afterAll(bersihkan);

  it('F-07/T-05: API menolak tanggal lampau, null, dan angka, tetapi menerima hari ini', async () => {
    for (const checkInDate of ['2020-01-01', tanggal(-1), null, 0, 'bukan-tanggal']) {
      expect((await pesan(a, { checkInDate })).status).toBe(422);
    }
    expect((await pesan(a, { checkInDate: tanggal(0) })).status).toBe(201);
  });

  it('F-08/T-04: pesanan ganda ditolak 409, juga saat dikirim bersamaan', async () => {
    const hasil = await Promise.all([pesan(a), pesan(a), pesan(a)]);
    expect(hasil.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.reservation.count({ where: { roomId } })).toBe(1);
  });

  it('F-08: pemesan boleh memesan lagi setelah reservasinya dibatalkan', async () => {
    await ubah(await pesanId(a), 'CANCELLED');
    expect((await pesan(a)).status).toBe(201);
  });

  it('F-09/T-01: hanya satu penyewa disetujui untuk satu kamar, juga saat bersamaan', async () => {
    const [idA, idB] = [await pesanId(a), await pesanId(b)];
    const hasil = await Promise.all([ubah(idA, 'CONFIRMED'), ubah(idB, 'CONFIRMED')]);
    expect(hasil.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await jumlahDisetujui()).toBe(1);
    // Persetujuan yang gagal tidak meninggalkan data penghuni
    expect(await prisma.penghuni.count({ where: { roomId } })).toBe(1);
  });

  it('F-09: aksi dasbor memakai aturan yang sama dan memberi pesan yang jelas', async () => {
    const [idA, idB] = [await pesanId(a), await pesanId(b)];
    sesi.token = tokenUntuk(admin);
    expect((await updateReservationStatusAction(idA, 'CONFIRMED')).success).toBe(true);
    const kedua = await updateReservationStatusAction(idB, 'CONFIRMED');
    expect(kedua).toMatchObject({ success: false, message: expect.stringContaining('sudah disetujui') });
    expect(await jumlahDisetujui()).toBe(1);
  });

  it('F-10/T-03: menghapus reservasi yang disetujui membuka kamar lagi (API dan dasbor)', async () => {
    const idA = await pesanId(a);
    await ubah(idA, 'CONFIRMED');
    expect(await tersedia()).toBe(false);
    expect((await DELETE(permintaan(a, 'DELETE'), ctx(idA))).status).toBe(200);
    expect(await tersedia()).toBe(true);

    const idB = await pesanId(b);
    await ubah(idB, 'CONFIRMED');
    sesi.token = tokenUntuk(admin);
    expect((await deleteReservationAction(idB)).success).toBe(true);
    expect(await tersedia()).toBe(true);
  });

  it('F-10: menghapus reservasi PENDING tidak membuka kamar yang sudah disetujui untuk orang lain', async () => {
    const [idA, idB] = [await pesanId(a), await pesanId(b)];
    await ubah(idA, 'CONFIRMED');
    await DELETE(permintaan(b, 'DELETE'), ctx(idB));
    expect(await tersedia()).toBe(false);
  });

  it('F-11/T-11: persetujuan lewat API membuat tepat satu data penghuni', async () => {
    const idA = await pesanId(a);
    await ubah(idA, 'CONFIRMED');
    await ubah(idA, 'CONFIRMED');
    expect(await prisma.penghuni.count({ where: { userId: a.id, roomId } })).toBe(1);
  });

  const penghuni = () => prisma.penghuni.count({ where: { userId: a.id, roomId } });
  const statusDb = async (id: string) =>
    (await prisma.reservation.findUniqueOrThrow({ where: { id } })).status;

  it('disetujui, dibatalkan, disetujui lagi, lalu dihapus: penghuni ikut berubah', async () => {
    const lama = await pesanId(a);
    await ubah(lama, 'CONFIRMED');
    expect([await penghuni(), await tersedia()]).toEqual([1, false]);

    expect((await ubah(lama, 'CANCELLED')).status).toBe(200);
    expect([await penghuni(), await tersedia()]).toEqual([0, true]);

    expect((await ubah(lama, 'CONFIRMED')).status).toBe(409);
    expect([await statusDb(lama), await penghuni(), await tersedia()]).toEqual(['CANCELLED', 0, true]);

    const baru = await pesanId(a);
    await ubah(baru, 'CONFIRMED');
    expect(await penghuni()).toBe(1);
    await DELETE(permintaan(a, 'DELETE'), ctx(baru));
    expect([await penghuni(), await tersedia()]).toEqual([0, true]);
  });

  it('pembatalan hanya menghapus penghuni milik reservasi itu', async () => {
    const idA = await pesanId(a);
    await ubah(idA, 'CONFIRMED');
    const kamarLain = await prisma.room.create({
      data: { slug: `${AWALAN}-lain`, name: 'Kamar Lain', price: 1, type: 'Campur', location: 'Kota Uji' },
    });
    const dasar = { nik: '-', biayaSewa: 1, jatuhTempo: new Date() };
    await prisma.penghuni.create({ data: { ...dasar, userId: a.id, roomId: kamarLain.id } });
    await prisma.penghuni.create({ data: { ...dasar, userId: b.id, roomId } });
    await ubah(idA, 'CANCELLED');
    expect(await penghuni()).toBe(0);
    expect(await prisma.penghuni.count({ where: { roomId: { in: [roomId, kamarLain.id] } } })).toBe(2);
  });

  it('transisi mundur ditolak 409 lewat API dan dasbor', async () => {
    const id = await pesanId(a);
    await ubah(id, 'CONFIRMED');
    const res = await ubah(id, 'PENDING');
    expect(res.status).toBe(409);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect([await statusDb(id), await penghuni()]).toEqual(['CONFIRMED', 1]);

    await ubah(id, 'CANCELLED');
    sesi.token = tokenUntuk(admin);
    for (const status of ['PENDING', 'CONFIRMED']) {
      expect((await ubah(id, status)).status).toBe(409);
      expect(await updateReservationStatusAction(id, status)).toMatchObject({
        success: false,
        message: expect.stringContaining('tidak diizinkan'),
      });
    }
    expect(await statusDb(id)).toBe('CANCELLED');
  });

  it('status yang sama diterima tanpa mengubah data', async () => {
    const id = await pesanId(a);
    for (const status of ['PENDING', 'CONFIRMED', 'CANCELLED']) {
      await ubah(id, status);
      const sebelum = await prisma.reservation.findUniqueOrThrow({ where: { id } });
      const jumlah = await penghuni();
      expect((await ubah(id, status)).status).toBe(200);
      expect(await prisma.reservation.findUniqueOrThrow({ where: { id } })).toEqual(sebelum);
      expect(await penghuni()).toBe(jumlah);
    }
  });

  it('pembatalan dan persetujuan bersamaan tidak pernah menghidupkan reservasi yang batal', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await pesanId(a);
      const [batal, setuju] = await Promise.all([ubah(id, 'CANCELLED'), ubah(id, 'CONFIRMED')]);
      expect(batal.status).toBe(200);
      expect([200, 409]).toContain(setuju.status);
      expect([await statusDb(id), await penghuni(), await tersedia()]).toEqual(['CANCELLED', 0, true]);
    }
  });

  it('menolak pesanan PENDING tidak membuka kamar yang ditutup pengelola', async () => {
    const id = await pesanId(a);
    await prisma.room.update({ where: { id: roomId }, data: { isAvailable: false } });
    await ubah(id, 'CANCELLED');
    expect(await tersedia()).toBe(false);
  });

  it('database menolak status di luar daftar walaupun aplikasi dilewati', async () => {
    const id = await pesanId(a);
    await expect(
      prisma.$executeRawUnsafe(`UPDATE "Reservation" SET "status" = 'LUNAS' WHERE "id" = $1`, id),
    ).rejects.toThrow(/ReservationStatus/);
    expect(await statusDb(id)).toBe('PENDING');
  });

  it('formulir dan API memberi keputusan yang sama untuk pesanan ganda', async () => {
    await pesan(a);
    sesi.token = tokenUntuk(a);
    const res = await createBookingAction({
      roomId,
      fullName: 'Akun Uji',
      email: a.email,
      whatsapp: '081200000000',
      checkInDate: tanggal(7),
      duration: '1',
    });
    expect(res).toMatchObject({ success: false, message: expect.stringContaining('reservasi aktif') });
  });
});
