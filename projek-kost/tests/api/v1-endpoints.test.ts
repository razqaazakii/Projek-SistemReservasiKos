import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Mock Prisma Client agar pengujian API terisolasi dan tidak menyentuh database lokal maupun .env
const mockPrisma = await vi.hoisted(async () => ({
  signingKey: (await import('../mocks/signing-key')).buatTabelSigningKey(),
  revokedSession: (await import('../mocks/revoked-session')).buatTabelRevokedSession(),
  loginThrottle: { deleteMany: async () => ({ count: 0 }) },
  // Jatah login pertama; baris yang dikunci oleh aturan reservasi tidak dibaca isinya
  $queryRaw: vi.fn(async () => [{ attempts: 1, sisa: 900 }]),
  $executeRaw: vi.fn(),
  room: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  reservation: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  penghuni: {
    count: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  $transaction: async (arg: unknown): Promise<unknown> =>
    typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg as Promise<unknown>[]),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: mockPrisma,
}));

// Mock next/headers cookies() dan next/cache revalidateTag() karena Vitest berjalan di luar runtime Next.js
vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
    set: () => {},
    delete: () => {},
  })),
}));

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
}));

import { GET as getRooms, POST as createRoom } from '@/app/api/v1/rooms/route';
import {
  DELETE as deleteRoom,
  GET as getRoomById,
  PATCH as patchRoomById,
} from '@/app/api/v1/rooms/[id]/route';
import { GET as getRoomReservations } from '@/app/api/v1/rooms/[id]/reservations/route';
import { POST as loginApi } from '@/app/api/v1/auth/login/route';
import { POST as logoutApi } from '@/app/api/v1/auth/logout/route';
import { GET as meApi } from '@/app/api/v1/auth/me/route';
import {
  GET as getReservations,
  POST as createReservation,
} from '@/app/api/v1/reservations/route';
import {
  DELETE as deleteReservationById,
  GET as getReservationById,
  PATCH as patchReservationById,
} from '@/app/api/v1/reservations/[id]/route';
import { GET as geocodeApi } from '@/app/api/v1/external/geocode/route';

// Relatif terhadap hari ini agar uji tidak kedaluwarsa
const tanggalDepan = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

// Hasil findUnique yang dibutuhkan saat status reservasi diubah
const barisReservasi = (id: string) => ({
  id,
  userId: 'user-001',
  roomId: 'room-001',
  checkInDate: new Date(),
  notes: null,
  room: { price: 1500000 },
});

/**
 * Mengekstrak pasangan "sesi=..." dari header Set-Cookie agar dapat dikirim ulang sebagai Cookie request.
 */
function ekstrakCookieSesi(setCookieHeader: string | null): string {
  expect(setCookieHeader).toBeTruthy();
  const bagianPertama = setCookieHeader!.split(';')[0];
  expect(bagianPertama.startsWith('sesi=')).toBe(true);
  return bagianPertama;
}

/**
 * Memastikan respons galat memenuhi standar RFC 9457 (application/problem+json).
 */
async function bacaProblemJson(res: Response) {
  expect(res.headers.get('content-type')).toContain('application/problem+json');
  return (await res.json()) as {
    type: string;
    title: string;
    status: number;
    detail?: string;
    errors?: Record<string, string[]>;
  };
}

describe('Pengujian Otomatis RESTful API v1 (Bagian A)', () => {
  let passwordHash: string;

  beforeAll(async () => {
    // Bangkitkan hash bcrypt asli sekali untuk skenario autentikasi login
    passwordHash = await bcrypt.hash('rahasia123', 4);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Helper internal untuk login dan mendapatkan cookie sesi bertanda tangan
  async function loginSebagai(role: 'ADMIN' | 'PENYEWA', userId: string, email: string) {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id: userId,
      name: role === 'ADMIN' ? 'Pengelola R-Stay' : 'Penyewa Uji',
      email,
      password: passwordHash,
      role,
      phone: '08123456789',
    });

    const res = await loginApi(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'rahasia123' }),
      }),
    );

    expect(res.status).toBe(200);
    return ekstrakCookieSesi(res.headers.get('set-cookie'));
  }

  describe('1. Endpoint /api/v1/rooms (Katalog Kamar)', () => {
    it('GET berhasil mengembalikan daftar kamar dengan metadata paginasi', async () => {
      const sampleRooms = [
        { id: 'room-001', name: 'Kamar Melati 01', price: 1500000, type: 'Putri' },
      ];
      mockPrisma.room.findMany.mockResolvedValueOnce(sampleRooms);
      mockPrisma.room.count.mockResolvedValueOnce(1);

      const req = new NextRequest(
        'http://localhost/api/v1/rooms?halaman=1&batas=5&type=Putri',
      );
      const res = await getRooms(req);
      const json = (await res.json()) as { data: unknown[]; meta: { total: number } };

      expect(res.status).toBe(200);
      expect(json.data).toHaveLength(1);
      expect(json.meta.total).toBe(1);
    });

    it('GET mengembalikan 400 Problem Details jika parameter paginasi tidak valid', async () => {
      const req = new NextRequest('http://localhost/api/v1/rooms?halaman=0');
      const res = await getRooms(req);
      const body = await bacaProblemJson(res);

      expect(res.status).toBe(400);
      expect(body.status).toBe(400);
    });

    it('POST berhasil membuat kamar baru (201) dengan header Location oleh ADMIN', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.room.create.mockResolvedValueOnce({
        id: 'room-baru-1',
        name: 'Kamar Anggrek VIP',
        slug: 'kamar-anggrek-vip-ab12',
        price: 1800000,
        type: 'Putri',
        location: 'Sleman, Yogyakarta',
        facilities: ['WiFi', 'AC'],
        images: [],
        isAvailable: true,
      });

      const res = await createRoom(
        new Request('http://localhost/api/v1/rooms', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({
            name: 'Kamar Anggrek VIP',
            price: 1800000,
            type: 'Putri',
            location: 'Sleman, Yogyakarta',
            facilities: ['WiFi', 'AC'],
          }),
        }),
      );

      expect(res.status).toBe(201);
      expect(res.headers.get('location')).toBe('/api/v1/rooms/room-baru-1');
    });

    it('POST mengembalikan 422 RFC 9457 saat validasi Zod gagal oleh ADMIN', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });

      const res = await createRoom(
        new Request('http://localhost/api/v1/rooms', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({ name: 'A', price: 100 }),
        }),
      );
      const body = await bacaProblemJson(res);

      expect(res.status).toBe(422);
      expect(body.errors).toBeDefined();
    });
  });

  describe('2. Endpoint /api/v1/rooms/[id] (Detail & Hapus Kamar)', () => {
    it('GET mengembalikan 200 saat kamar ditemukan', async () => {
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        name: 'Kamar Melati 01',
      });

      const res = await getRoomById(new Request('http://localhost/api/v1/rooms/room-001'), {
        params: Promise.resolve({ id: 'room-001' }),
      });

      expect(res.status).toBe(200);
    });

    it('GET mengembalikan 400 jika format id kamar kurang dari 4 karakter', async () => {
      const res = await getRoomById(new Request('http://localhost/api/v1/rooms/ab'), {
        params: Promise.resolve({ id: 'ab' }),
      });
      await bacaProblemJson(res);
      expect(res.status).toBe(400);
    });

    it('GET mengembalikan 404 saat kamar tidak ditemukan di database', async () => {
      mockPrisma.room.findFirst.mockResolvedValueOnce(null);

      const res = await getRoomById(
        new Request('http://localhost/api/v1/rooms/kamar-hantu'),
        { params: Promise.resolve({ id: 'kamar-hantu' }) },
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(404);
    });

    it('DELETE mengembalikan 409 Conflict jika kamar masih memiliki reservasi terkait (ADMIN)', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({ id: 'room-001' });
      mockPrisma.reservation.count.mockResolvedValueOnce(2);
      mockPrisma.penghuni.count.mockResolvedValueOnce(0);

      const res = await deleteRoom(
        new Request('http://localhost/api/v1/rooms/room-001', {
          headers: { Cookie: cookieAdmin },
        }),
        {
          params: Promise.resolve({ id: 'room-001' }),
        },
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(409);
    });
  });

  describe('3. Endpoint /api/v1/auth/* (Login, Me, Logout)', () => {
    it('POST login sukses mengembalikan data user tanpa password dan cookie HttpOnly', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        password: passwordHash,
        role: 'PENYEWA',
        phone: '08123456789',
      });

      const res = await loginApi(
        new Request('http://localhost/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'budi@example.com', password: 'rahasia123' }),
        }),
      );

      expect(res.status).toBe(200);
      const setCookie = res.headers.get('set-cookie');
      expect(setCookie).toContain('HttpOnly');

      const json = (await res.json()) as { data: Record<string, unknown> };
      expect(json.data.email).toBe('budi@example.com');
      // Pastikan hash password tidak pernah bocor pada respons API
      expect(json.data.password).toBeUndefined();
    });

    it('POST login dengan password salah ditolak 401 RFC 9457', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        password: passwordHash,
        role: 'PENYEWA',
        phone: '08123456789',
      });

      const res = await loginApi(
        new Request('http://localhost/api/v1/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'budi@example.com', password: 'salah' }),
        }),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(401);
    });

    it('GET /auth/me ditolak 401 tanpa sesi, berhasil 200 dengan sesi, lalu ditolak 401 setelah logout', async () => {
      // Tanpa cookie sesi -> 401 fail-closed
      const unauthRes = await meApi(new Request('http://localhost/api/v1/auth/me'));
      await bacaProblemJson(unauthRes);
      expect(unauthRes.status).toBe(401);

      const cookieSesi = await loginSebagai('PENYEWA', 'user-001', 'budi@example.com');

      // Pertama untuk pemeriksaan sesi, kedua untuk data profil
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        email: 'budi@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        name: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '08123456789',
        role: 'PENYEWA',
        createdAt: new Date().toISOString(),
      });

      const meRes = await meApi(
        new Request('http://localhost/api/v1/auth/me', {
          headers: { Cookie: cookieSesi },
        }),
      );
      expect(meRes.status).toBe(200);

      // Cabut sesi lewat logout dan pastikan token lama tidak bisa dipakai ulang
      const logoutRes = await logoutApi(
        new Request('http://localhost/api/v1/auth/logout', {
          method: 'POST',
          headers: { Cookie: cookieSesi },
        }),
      );
      expect(logoutRes.status).toBe(200);

      const reuseRes = await meApi(
        new Request('http://localhost/api/v1/auth/me', {
          headers: { Cookie: cookieSesi },
        }),
      );
      await bacaProblemJson(reuseRes);
      expect(reuseRes.status).toBe(401);
    });
  });

  describe('4. Endpoint /api/v1/reservations (Daftar & Buat Reservasi)', () => {
    it('GET /reservations ditolak 401 jika belum terautentikasi', async () => {
      const res = await getReservations(
        new NextRequest('http://localhost/api/v1/reservations'),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(401);
    });

    it('GET /reservations mengisolasi daftar reservasi hanya milik PENYEWA yang login', async () => {
      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findMany.mockResolvedValueOnce([
        { id: 'resv-001', userId: 'user-001', notes: null, status: 'PENDING' },
      ]);
      mockPrisma.reservation.count.mockResolvedValueOnce(1);

      const res = await getReservations(
        new NextRequest('http://localhost/api/v1/reservations', {
          headers: { Cookie: cookiePenyewa },
        }),
      );

      expect(res.status).toBe(200);
      expect(mockPrisma.reservation.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: 'user-001' }),
        }),
      );
      expect(mockPrisma.reservation.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ userId: 'user-001' }),
        }),
      );

      const json = (await res.json()) as {
        data: Array<{ userId: string }>;
        meta: { total: number };
      };
      expect(json.data).toHaveLength(1);
      expect(json.data[0].userId).toBe('user-001');
      expect(json.meta.total).toBe(1);
    });

    it('POST /reservations menghitung totalPrice di server dan mengembalikan 201', async () => {
      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        price: 1500000,
        isAvailable: true,
      });
      mockPrisma.reservation.create.mockResolvedValueOnce({
        id: 'resv-001',
        userId: 'user-001',
        roomId: 'room-001',
        durationMonths: 3,
        totalPrice: 4275000,
        status: 'PENDING',
      });

      const res = await createReservation(
        new Request('http://localhost/api/v1/reservations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookiePenyewa,
          },
          body: JSON.stringify({
            roomId: 'room-001',
            checkInDate: tanggalDepan(),
            durationMonths: 3,
            notes: 'Mohon kamar lantai 1',
          }),
        }),
      );

      expect(res.status).toBe(201);
      expect(mockPrisma.reservation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-001',
            totalPrice: 4275000,
            status: 'PENDING',
          }),
        }),
      );
      expect(mockPrisma.reservation.create.mock.calls.at(-1)?.[0].data.notes).toMatch(/^v1:/);
    });

    it('POST /reservations mengembalikan 409 Conflict jika kamar sudah terisi', async () => {
      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-penuh',
        price: 1500000,
        isAvailable: false,
      });

      const res = await createReservation(
        new Request('http://localhost/api/v1/reservations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookiePenyewa,
          },
          body: JSON.stringify({
            roomId: 'room-penuh',
            checkInDate: tanggalDepan(),
            durationMonths: 1,
          }),
        }),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(409);
    });
  });

  describe('5. Endpoint /api/v1/reservations/[id] (RBAC & Ownership)', () => {
    it('GET menolak 403 saat penyewa mencoba membaca reservasi pengguna lain', async () => {
      const cookiePenyewaB = await loginSebagai(
        'PENYEWA',
        'user-002',
        'lain@example.com',
      );

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-002',
        email: 'lain@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-001',
        userId: 'user-001', // Milik user lain
      });

      const res = await getReservationById(
        new Request('http://localhost/api/v1/reservations/resv-001', {
          headers: { Cookie: cookiePenyewaB },
        }),
        { params: Promise.resolve({ id: 'resv-001' }) },
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(403);
    });

    it('PATCH menolak 403 untuk PENYEWA dan mengizinkan ADMIN mengubah status ke CONFIRMED', async () => {
      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });

      const forbiddenRes = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-001', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookiePenyewa,
          },
          body: JSON.stringify({ status: 'CONFIRMED' }),
        }),
        { params: Promise.resolve({ id: 'resv-001' }) },
      );
      await bacaProblemJson(forbiddenRes);
      expect(forbiddenRes.status).toBe(403);

      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce(barisReservasi('resv-001'));
      mockPrisma.reservation.count.mockResolvedValueOnce(0);
      mockPrisma.reservation.update.mockResolvedValueOnce({
        id: 'resv-001',
        status: 'CONFIRMED',
      });

      const adminRes = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-001', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({ status: 'CONFIRMED' }),
        }),
        { params: Promise.resolve({ id: 'resv-001' }) },
      );
      expect(adminRes.status).toBe(200);
    });

    it('PATCH menyinkronkan isAvailable kamar saat reservasi CONFIRMED atau CANCELLED', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce(barisReservasi('resv-002'));
      mockPrisma.reservation.count.mockResolvedValueOnce(0);
      mockPrisma.reservation.update.mockResolvedValueOnce({
        id: 'resv-002',
        roomId: 'room-001',
        status: 'CONFIRMED',
      });
      mockPrisma.room.update.mockResolvedValueOnce({
        id: 'room-001',
        isAvailable: false,
      });

      const res = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-002', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({ status: 'CONFIRMED' }),
        }),
        { params: Promise.resolve({ id: 'resv-002' }) },
      );

      expect(res.status).toBe(200);
      expect(mockPrisma.room.update).toHaveBeenCalledWith({
        where: { id: 'room-001' },
        data: { isAvailable: false },
      });
    });

    it('PATCH CANCELLED tetap mengunci kamar bila ada reservasi lain yang masih CONFIRMED, dan membebaskan kamar saat PENDING tanpa CONFIRMED lain', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-001', 'admin@example.com');

      // Kasus 1: Dibatalkan (CANCELLED), tetapi masih ada 1 reservasi CONFIRMED lain -> isAvailable tetap false
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce(barisReservasi('resv-003'));
      mockPrisma.reservation.update.mockResolvedValueOnce({
        id: 'resv-003',
        roomId: 'room-001',
        status: 'CANCELLED',
      });
      mockPrisma.reservation.count.mockResolvedValueOnce(1);
      mockPrisma.room.update.mockResolvedValueOnce({
        id: 'room-001',
        isAvailable: false,
      });

      const cancelRes = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-003', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({ status: 'CANCELLED' }),
        }),
        { params: Promise.resolve({ id: 'resv-003' }) },
      );

      expect(cancelRes.status).toBe(200);
      expect(mockPrisma.room.update).toHaveBeenLastCalledWith({
        where: { id: 'room-001' },
        data: { isAvailable: false },
      });

      // Kasus 2: Dikembalikan ke PENDING dan tidak ada CONFIRMED lain -> kamar kembali tersedia (true)
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-001',
        email: 'admin@example.com',
        password: passwordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce(barisReservasi('resv-004'));
      mockPrisma.reservation.update.mockResolvedValueOnce({
        id: 'resv-004',
        roomId: 'room-001',
        status: 'PENDING',
      });
      mockPrisma.reservation.count.mockResolvedValueOnce(0);
      mockPrisma.room.update.mockResolvedValueOnce({
        id: 'room-001',
        isAvailable: true,
      });

      const pendingRes = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-004', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieAdmin,
          },
          body: JSON.stringify({ status: 'PENDING' }),
        }),
        { params: Promise.resolve({ id: 'resv-004' }) },
      );

      expect(pendingRes.status).toBe(200);
      expect(mockPrisma.room.update).toHaveBeenLastCalledWith({
        where: { id: 'room-001' },
        data: { isAvailable: true },
      });
    });

    it('DELETE menolak 403 saat penyewa mencoba menghapus reservasi milik pengguna lain', async () => {
      const cookiePenyewaB = await loginSebagai(
        'PENYEWA',
        'user-002',
        'lain@example.com',
      );
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-002',
        email: 'lain@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-001',
        userId: 'user-001',
      });

      const res = await deleteReservationById(
        new Request('http://localhost/api/v1/reservations/resv-001', {
          method: 'DELETE',
          headers: { Cookie: cookiePenyewaB },
        }),
        { params: Promise.resolve({ id: 'resv-001' }) },
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(403);
    });
  });

  describe('6. Endpoint /api/v1/external/geocode (Layanan Eksternal Nominatim)', () => {
    it('GET berhasil memetakan alamat dari Nominatim (200) dan mengirim User-Agent', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              lat: '-7.7681',
              lon: '110.3785',
              display_name: 'Sleman, Daerah Istimewa Yogyakarta, Indonesia',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

      const res = await geocodeApi(
        new NextRequest('http://localhost/api/v1/external/geocode?q=Sleman,Yogyakarta'),
      );
      const json = (await res.json()) as {
        data: { lat: number; lon: number; openStreetMapUrl: string; googleMapsUrl: string };
      };

      expect(res.status).toBe(200);
      expect(json.data.lat).toBeCloseTo(-7.7681);
      expect(json.data.openStreetMapUrl).toContain('openstreetmap.org');
      expect(json.data.googleMapsUrl).toContain('google.com/maps');
      expect(fetchSpy).toHaveBeenCalledWith(
        expect.stringContaining('nominatim.openstreetmap.org/search'),
        expect.objectContaining({
          headers: expect.objectContaining({
            'User-Agent': 'R-Stay-App/0.3 (academic-project)',
          }),
        }),
      );
    });

    it('GET mengembalikan 400 jika query alamat kurang dari 3 karakter', async () => {
      const res = await geocodeApi(
        new NextRequest('http://localhost/api/v1/external/geocode?q=ab'),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(400);
    });

    it('GET mengembalikan 404 saat Nominatim mengembalikan array kosong', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(JSON.stringify([]), { status: 200 }),
      );

      const res = await geocodeApi(
        new NextRequest('http://localhost/api/v1/external/geocode?q=AlamatFiktif999'),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(404);
    });

    it('GET mengembalikan 504 Gateway Timeout saat layanan eksternal melebihi batas waktu', async () => {
      const timeoutErr = new Error('The operation timed out.');
      timeoutErr.name = 'TimeoutError';
      vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(timeoutErr);

      const res = await geocodeApi(
        new NextRequest('http://localhost/api/v1/external/geocode?q=Yogyakarta'),
      );
      await bacaProblemJson(res);
      expect(res.status).toBe(504);
    });
  });

  describe('7. Pengujian Keamanan & RBAC API Kamar (Bagian B)', () => {
    it('POST, PATCH, DELETE /api/v1/rooms* menolak 401 tanpa sesi valid', async () => {
      const postRes = await createRoom(
        new Request('http://localhost/api/v1/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Test' }),
        }),
      );
      await bacaProblemJson(postRes);
      expect(postRes.status).toBe(401);

      const patchRes = await patchRoomById(
        new Request('http://localhost/api/v1/rooms/room-001', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ price: 2000000 }),
        }),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      await bacaProblemJson(patchRes);
      expect(patchRes.status).toBe(401);

      const delRes = await deleteRoom(
        new Request('http://localhost/api/v1/rooms/room-001', {
          headers: { Cookie: 'sesi=token-palsu.tidak-sah' },
        }),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      await bacaProblemJson(delRes);
      expect(delRes.status).toBe(401);
    });

    it('POST, PATCH, DELETE /api/v1/rooms* menolak 403 jika dilakukan oleh PENYEWA', async () => {
      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      const postRes = await createRoom(
        new Request('http://localhost/api/v1/rooms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookiePenyewa },
          body: JSON.stringify({ name: 'Test' }),
        }),
      );
      await bacaProblemJson(postRes);
      expect(postRes.status).toBe(403);

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      const patchRes = await patchRoomById(
        new Request('http://localhost/api/v1/rooms/room-001', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookiePenyewa },
          body: JSON.stringify({ price: 2000000 }),
        }),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      await bacaProblemJson(patchRes);
      expect(patchRes.status).toBe(403);

      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      const delRes = await deleteRoom(
        new Request('http://localhost/api/v1/rooms/room-001', {
          headers: { Cookie: cookiePenyewa },
        }),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      await bacaProblemJson(delRes);
      expect(delRes.status).toBe(403);
    });

    it('GET /api/v1/rooms/{id}/reservations menolak 401 tanpa sesi dan mengisolasi milik PENYEWA', async () => {
      const unauthRes = await getRoomReservations(
        new Request('http://localhost/api/v1/rooms/room-001/reservations'),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      await bacaProblemJson(unauthRes);
      expect(unauthRes.status).toBe(401);

      const cookiePenyewa = await loginSebagai(
        'PENYEWA',
        'user-001',
        'penyewa@example.com',
      );
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'penyewa@example.com',
        password: passwordHash,
        role: 'PENYEWA',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        reservations: [],
      });

      const okRes = await getRoomReservations(
        new Request('http://localhost/api/v1/rooms/room-001/reservations', {
          headers: { Cookie: cookiePenyewa },
        }),
        { params: Promise.resolve({ id: 'room-001' }) },
      );
      expect(okRes.status).toBe(200);
      // Pastikan query Prisma mengunci where userId milik penyewa (ReBAC)
      expect(mockPrisma.room.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          select: expect.objectContaining({
            reservations: expect.objectContaining({
              where: { userId: 'user-001' },
            }),
          }),
        }),
      );
    });
  });
});
