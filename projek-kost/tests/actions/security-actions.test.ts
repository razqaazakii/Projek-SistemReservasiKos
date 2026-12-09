import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  room: {
    findFirst: vi.fn(),
  },
  reservation: {
    findFirst: vi.fn(),
    create: vi.fn(),
  },
}));

const mockSession = vi.hoisted(() => ({
  bacaSesi: vi.fn(),
  simpanSesi: vi.fn(),
  hapusSesi: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: mockPrisma,
}));

vi.mock('@/lib/session', () => mockSession);

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

import { registerUserAction } from '@/actions/auth';
import { createBookingAction } from '@/actions/booking';
import { decryptProductNotesAction, encryptProductNotesAction } from '@/actions/room';
import { tambahItemKatalogAction } from '@/actions/session';

describe('Pengujian Keamanan Server Actions (Hardening)', () => {
  const originalAdminKey = process.env.ADMIN_REGISTRATION_KEY;

  beforeEach(() => {
    process.env.ADMIN_REGISTRATION_KEY = 'KunciAdminRahasiaTest2026!';
  });

  afterEach(() => {
    process.env.ADMIN_REGISTRATION_KEY = originalAdminKey;
    vi.clearAllMocks();
  });

  describe('registerUserAction — Otorisasi Registrasi ADMIN & Validasi Sandi', () => {
    it('menolak pendaftaran ADMIN tanpa adminKey dan tidak menulis ke database', async () => {
      const res = await registerUserAction({
        name: 'Pengguna Jahat',
        email: 'jahat@example.com',
        phone: '081234567890',
        password: 'PasswordKuat123',
        role: 'admin',
      });

      expect(res.success).toBe(false);
      expect(res.errors?.adminKey).toBeDefined();
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('menolak pendaftaran ADMIN jika adminKey salah', async () => {
      const res = await registerUserAction({
        name: 'Pengguna Jahat',
        email: 'jahat@example.com',
        phone: '081234567890',
        password: 'PasswordKuat123',
        role: 'admin',
        adminKey: 'RSTAY-ADMIN-2026',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('tidak valid');
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });

    it('mengizinkan pendaftaran ADMIN dengan ADMIN_REGISTRATION_KEY sah dan meng-hash sandi dengan Bcrypt', async () => {
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);
      mockPrisma.user.create.mockResolvedValueOnce({
        id: 'admin-baru-1',
        email: 'pengelola@example.com',
        name: 'Pengelola Resmi',
        role: 'ADMIN',
      });

      const res = await registerUserAction({
        name: 'Pengelola Resmi',
        email: 'pengelola@example.com',
        phone: '081234567890',
        password: 'PasswordKuat123',
        role: 'admin',
        adminKey: 'KunciAdminRahasiaTest2026!',
      });

      expect(res.success).toBe(true);
      expect(res.data?.role).toBe('ADMIN');
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            role: 'ADMIN',
            password: expect.stringMatching(/^\$2[aby]\$10\$/),
          }),
        }),
      );
    });

    it('menolak pendaftaran penyewa dengan kata sandi kurang dari 8 karakter', async () => {
      const res = await registerUserAction({
        name: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '081234567890',
        password: '123456',
        role: 'penyewa',
        nik: '3201010101010001',
        ktpFileName: 'ktp_budi.jpg',
      });

      expect(res.success).toBe(false);
      expect(res.errors?.password).toContain('8 karakter');
    });
  });

  describe('createBookingAction — Penjagaan Sesi, Kamar, Akun Terdaftar, & Harga', () => {
    const validFormPayload = {
      roomId: 'room-001',
      fullName: 'Budi Santoso',
      email: 'budi@example.com',
      whatsapp: '081234567890',
      checkInDate: '2026-12-20',
      duration: '3',
      notes: 'Lantai 1',
    };

    it('menolak pengajuan reservasi jika pengguna belum memiliki sesi (401)', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce(null);

      const res = await createBookingAction(validFormPayload);

      expect(res.success).toBe(false);
      expect(res.message).toContain('401');
      expect(mockPrisma.reservation.create).not.toHaveBeenCalled();
    });

    it('menolak pengajuan reservasi jika kamar tidak ditemukan di database', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-1',
        userId: 'user-001',
        email: 'budi@example.com',
        role: 'penyewa',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce(null);

      const res = await createBookingAction(validFormPayload);

      expect(res.success).toBe(false);
      expect(res.message).toContain('tidak ditemukan');
      expect(mockPrisma.reservation.create).not.toHaveBeenCalled();
    });

    it('menolak pengajuan reservasi jika kamar berstatus tidak tersedia (penuh)', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-1',
        userId: 'user-001',
        email: 'budi@example.com',
        role: 'penyewa',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        price: 1500000,
        isAvailable: false,
      });

      const res = await createBookingAction(validFormPayload);

      expect(res.success).toBe(false);
      expect(res.message).toContain('tidak tersedia');
      expect(mockPrisma.reservation.create).not.toHaveBeenCalled();
    });

    it('menolak pengajuan jika akun pemesan belum terdaftar (tidak membuat user diam-diam)', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-1',
        userId: 'user-001',
        email: 'budi@example.com',
        role: 'penyewa',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        price: 1500000,
        isAvailable: true,
      });
      mockPrisma.user.findUnique.mockResolvedValueOnce(null);

      const res = await createBookingAction(validFormPayload);

      expect(res.success).toBe(false);
      expect(res.message).toContain('belum terdaftar');
      expect(mockPrisma.user.create).not.toHaveBeenCalled();
      expect(mockPrisma.reservation.create).not.toHaveBeenCalled();
    });

    it('menyimpan reservasi dengan totalPrice hasil hitungTotalHarga (diskon 5% untuk 3 bulan)', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-1',
        userId: 'user-001',
        email: 'budi@example.com',
        role: 'penyewa',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        price: 1500000,
        isAvailable: true,
      });
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-001',
        email: 'budi@example.com',
      });
      mockPrisma.reservation.findFirst.mockResolvedValueOnce(null);
      mockPrisma.reservation.create.mockResolvedValueOnce({ id: 'resv-1' });

      const res = await createBookingAction(validFormPayload);

      expect(res.success).toBe(true);
      expect(mockPrisma.reservation.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-001',
            roomId: 'room-001',
            totalPrice: 4275000,
            status: 'PENDING',
          }),
        }),
      );
    });
  });

  describe('tambahItemKatalogAction — Penegakan RBAC ADMIN', () => {
    it('menolak 403 apabila pengguna berrole PENYEWA mencoba menambah item katalog', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-2',
        userId: 'user-001',
        email: 'penyewa@example.com',
        role: 'PENYEWA',
      });

      const res = await tambahItemKatalogAction({ name: 'Kamar Test' });

      expect(res.success).toBe(false);
      expect(res.message).toContain('403');
    });
  });

  describe('Enkripsi Catatan Kamar — Penjagaan Sesi & RBAC', () => {
    it('menolak encryptProductNotesAction dan decryptProductNotesAction tanpa sesi ADMIN', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce(null);
      const encGuest = await encryptProductNotesAction('room-001', 'rahasia');
      expect(encGuest.success).toBe(false);
      expect(encGuest.error).toContain('401');

      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-4',
        userId: 'user-001',
        email: 'penyewa@example.com',
        role: 'PENYEWA',
      });
      const decPenyewa = await decryptProductNotesAction('room-001', {
        ciphertext: 'aa',
        iv: 'bb',
        tag: 'cc',
      });
      expect(decPenyewa.success).toBe(false);
      expect(decPenyewa.error).toContain('403');
    });
  });
});
