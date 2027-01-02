import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
const cookie = vi.hoisted(() => ({ token: '' }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => (cookie.token ? { value: cookie.token } : undefined),
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: async () => new Headers(),
}));

import { kirimUlasanAction } from '@/actions/review';
import { GET, POST } from '@/app/api/v1/rooms/[id]/reviews/route';
import { prisma } from '@/lib/prisma';
import { buatTokenSesi } from '@/lib/session';

/** KEB-07: ulasan kamar terhadap PostgreSQL uji (.env.test). */
const AWALAN = 'uji-ulasan';
const KOMENTAR = 'Kamar bersih, pemilik ramah, dan dekat kampus.';

type Akun = { id: string; email: string; role: string; password: string };
let penyewa: Akun, tamuLain: Akun, admin: Akun;
let kamarId: string;

async function bersihkan() {
  await prisma.user.deleteMany({ where: { email: { startsWith: AWALAN } } });
  await prisma.room.deleteMany({ where: { slug: { startsWith: AWALAN } } });
}

const buatAkun = (nama: string, role: string) =>
  prisma.user.create({
    data: { email: `${AWALAN}-${nama}@sintetis.test`, name: `Akun ${nama}`, phone: '081200000000', password: 'hash-uji', role },
  });
const tokenUntuk = (u: Akun) => buatTokenSesi(u.email, u.role, u.id, u.password).token;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const kirim = (body: unknown, akun?: Akun, id = kamarId) =>
  POST(
    new Request(`http://localhost/api/v1/rooms/${id}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(akun ? { Cookie: `sesi=${tokenUntuk(akun)}` } : {}) },
      body: JSON.stringify(body),
    }),
    ctx(id),
  );

describe('Ulasan kamar pada database uji', () => {
  beforeEach(async () => {
    await bersihkan();
    cookie.token = '';
    penyewa = await buatAkun('penyewa', 'PENYEWA');
    tamuLain = await buatAkun('lain', 'PENYEWA');
    admin = await buatAkun('admin', 'ADMIN');
    const kamar = await prisma.room.create({
      data: { slug: `${AWALAN}-kamar`, name: 'Kamar Uji Ulasan', price: 1000000, type: 'Campur', location: 'Kota Uji' },
    });
    kamarId = kamar.id;
    await prisma.reservation.create({
      data: { userId: penyewa.id, roomId: kamarId, checkInDate: new Date(), durationMonths: 1, totalPrice: 1000000, status: 'CONFIRMED' },
    });
  });
  afterAll(async () => {
    await bersihkan();
    await prisma.$disconnect();
  });

  describe('POST /api/v1/rooms/{id}/reviews', () => {
    it('penyewa dengan reservasi CONFIRMED -> 201 dan tersimpan di database', async () => {
      const res = await kirim({ rating: 4, comment: KOMENTAR }, penyewa);
      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body).toMatchObject({ rating: 4, comment: KOMENTAR, user: { name: 'Akun penyewa' } });
      expect(body.user).not.toHaveProperty('email');
      expect(await prisma.review.count({ where: { roomId: kamarId, userId: penyewa.id } })).toBe(1);
    });

    it('tanpa sesi -> 401', async () => {
      expect((await kirim({ rating: 4, comment: KOMENTAR })).status).toBe(401);
    });

    it('penyewa yang tidak pernah menyewa kamar ini -> 403', async () => {
      expect((await kirim({ rating: 4, comment: KOMENTAR }, tamuLain)).status).toBe(403);
    });

    it('reservasi yang masih PENDING belum boleh mengulas -> 403', async () => {
      await prisma.reservation.create({
        data: { userId: tamuLain.id, roomId: kamarId, checkInDate: new Date(), durationMonths: 1, totalPrice: 1000000 },
      });
      expect((await kirim({ rating: 4, comment: KOMENTAR }, tamuLain)).status).toBe(403);
    });

    it('ADMIN -> 403', async () => {
      expect((await kirim({ rating: 5, comment: KOMENTAR }, admin)).status).toBe(403);
    });

    it('ulasan kedua dari penyewa yang sama -> 409', async () => {
      expect((await kirim({ rating: 4, comment: KOMENTAR }, penyewa)).status).toBe(201);
      expect((await kirim({ rating: 1, comment: 'Ulasan kedua tidak boleh masuk.' }, penyewa)).status).toBe(409);
      expect(await prisma.review.count({ where: { roomId: kamarId } })).toBe(1);
    });

    it.each([
      ['rating 0', { rating: 0, comment: KOMENTAR }],
      ['rating 6', { rating: 6, comment: KOMENTAR }],
      ['komentar terlalu pendek', { rating: 4, comment: 'oke' }],
    ])('%s -> 422', async (_label, body) => {
      const res = await kirim(body, penyewa);
      expect(res.status).toBe(422);
      expect(res.headers.get('content-type')).toContain('application/problem+json');
    });

    it('kamar yang tidak ada -> 404', async () => {
      expect((await kirim({ rating: 4, comment: KOMENTAR }, penyewa, 'kamar-tidak-ada')).status).toBe(404);
    });
  });

  describe('GET /api/v1/rooms/{id}/reviews', () => {
    it('publik melihat ulasan beserta rata-rata dari database', async () => {
      const lain = await buatAkun('lain2', 'PENYEWA');
      await prisma.review.createMany({
        data: [
          { userId: penyewa.id, roomId: kamarId, rating: 5, comment: KOMENTAR },
          { userId: lain.id, roomId: kamarId, rating: 2, comment: KOMENTAR },
        ],
      });

      const res = await GET(new Request(`http://localhost/api/v1/rooms/${AWALAN}-kamar/reviews`), ctx(`${AWALAN}-kamar`));
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.ringkasan).toEqual({ rataRata: 3.5, jumlah: 2 });
      expect(body.data).toHaveLength(2);
    });

    it('kamar tanpa ulasan -> rata-rata null', async () => {
      const body = await (await GET(new Request('http://localhost'), ctx(kamarId))).json();
      expect(body.ringkasan).toEqual({ rataRata: null, jumlah: 0 });
    });

    it('kamar yang tidak ada -> 404', async () => {
      expect((await GET(new Request('http://localhost'), ctx('kamar-tidak-ada'))).status).toBe(404);
    });
  });

  describe('Database menolak rating di luar 1–5', () => {
    it('CHECK constraint menolak rating 9 walau lewat Prisma langsung', async () => {
      await expect(
        prisma.review.create({ data: { userId: penyewa.id, roomId: kamarId, rating: 9, comment: KOMENTAR } }),
      ).rejects.toThrow();
    });
  });

  describe('Server Action kirimUlasanAction', () => {
    it('tanpa sesi ditolak tanpa menyimpan apa pun', async () => {
      const res = await kirimUlasanAction(kamarId, { rating: 4, comment: KOMENTAR });
      expect(res.success).toBe(false);
      expect(await prisma.review.count({ where: { roomId: kamarId } })).toBe(0);
    });

    it('penyewa yang berhak berhasil menyimpan ulasan', async () => {
      cookie.token = tokenUntuk(penyewa);
      const res = await kirimUlasanAction(kamarId, { rating: 5, comment: KOMENTAR });
      expect(res).toMatchObject({ success: true });
      expect(await prisma.review.count({ where: { roomId: kamarId } })).toBe(1);
    });

    it('isian tidak valid mengembalikan galat per kolom', async () => {
      cookie.token = tokenUntuk(penyewa);
      const res = await kirimUlasanAction(kamarId, { rating: 7, comment: 'x' });
      expect(res.success).toBe(false);
      expect(res.errors).toHaveProperty('rating');
      expect(res.errors).toHaveProperty('comment');
    });
  });
});
