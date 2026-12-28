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
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  penghuni: {
    findFirst: vi.fn(),
    create: vi.fn(),
    deleteMany: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $transaction: async (fn: (tx: unknown) => Promise<unknown>): Promise<unknown> => fn(mockPrisma),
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

vi.mock('@/lib/services/room-availability', () => ({
  sinkronkanKetersediaanKamar: vi.fn().mockResolvedValue(undefined),
}));

import { registerUserAction, updateUserProfileDbAction } from '@/actions/auth';
import {
  createBookingAction,
  deleteReservationAction,
  getUserReservationsAction,
  updateReservationStatusAction,
} from '@/actions/booking';
import { decryptProductNotesAction, encryptProductNotesAction } from '@/actions/room';
import { tambahItemKatalogAction } from '@/actions/session';
import { dekripsiPii, enkripsiPii } from '@/lib/pii';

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

    it('mengizinkan pendaftaran ADMIN dengan ADMIN_REGISTRATION_KEY sah dan meng-hash sandi dengan scrypt', async () => {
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
            password: expect.stringMatching(/^\$scrypt\$ln=15,r=8,p=3\$/),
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
      // Relatif terhadap hari ini agar uji tidak kedaluwarsa
      checkInDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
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
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'user-001', email: 'budi@example.com' });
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
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'user-001', email: 'budi@example.com' });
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

      // Catatan tidak boleh sampai ke database sebagai teks polos
      const { notes } = mockPrisma.reservation.create.mock.calls[0][0].data;
      expect(notes).toMatch(/^v1:/);
      expect(notes).not.toContain('Lantai 1');
      expect(dekripsiPii('Reservation.notes', 'user-001', notes)).toBe('Lantai 1');
    });
  });

  describe('Enkripsi PII pada alur reservasi', () => {
    const notes = () => enkripsiPii('Reservation.notes', 'user-001', 'Alergi debu');

    it('pemilik menerima catatan yang sudah didekripsi', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-1',
        userId: 'user-001',
        email: 'budi@example.com',
        role: 'PENYEWA',
      });
      mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'user-001' });
      mockPrisma.reservation.findMany.mockResolvedValueOnce([
        {
          id: 'resv-1',
          userId: 'user-001',
          notes: notes(),
          user: { name: 'Budi', email: 'budi@example.com', phone: '0812' },
        },
      ]);

      const res = await getUserReservationsAction('budi@example.com');

      expect(res.data[0].notes).toBe('Alergi debu');
    });

    it('konfirmasi reservasi menyimpan nik dan catatan Penghuni dalam bentuk terenkripsi', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-9',
        userId: 'admin-1',
        email: 'admin@example.com',
        role: 'ADMIN',
      });
      const baris = {
        id: 'resv-1',
        userId: 'user-001',
        roomId: 'room-001',
        checkInDate: new Date('2026-12-20'),
        notes: notes(),
        status: 'PENDING',
        room: { price: 1500000 },
      };
      mockPrisma.reservation.findUnique.mockResolvedValueOnce(baris);
      mockPrisma.reservation.count.mockResolvedValueOnce(0);
      mockPrisma.reservation.update.mockResolvedValueOnce(baris);
      mockPrisma.penghuni.findFirst.mockResolvedValueOnce(null);
      mockPrisma.penghuni.create.mockResolvedValueOnce({ id: 'p-1' });

      const res = await updateReservationStatusAction('resv-1', 'CONFIRMED');

      expect(res.success).toBe(true);
      expect(res.data?.notes).toBe('Alergi debu');
      const { nik, catatan } = mockPrisma.penghuni.create.mock.calls[0][0].data;
      expect(nik).toMatch(/^v1:/);
      expect(catatan).toMatch(/^v1:/);
      expect(dekripsiPii('Penghuni.nik', 'user-001', nik)).toBe('BELUM_DIISI');
      expect(dekripsiPii('Penghuni.catatan', 'user-001', catatan)).toBe('Alergi debu');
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

  describe('Isolasi Kepemilikan (ReBAC / Anti-IDOR) Server Actions', () => {
    it('getUserReservationsAction menolak akses saat penyewa meminta riwayat email pengguna lain', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-a',
        userId: 'user-a',
        email: 'a@example.com',
        role: 'PENYEWA',
      });

      const res = await getUserReservationsAction('b@example.com');

      expect(res.success).toBe(false);
      expect(res.data).toEqual([]);
      expect(mockPrisma.reservation.findMany).not.toHaveBeenCalled();
    });

    it('deleteReservationAction menolak 403 saat penyewa mencoba menghapus reservasi pengguna lain', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-a',
        userId: 'user-a',
        email: 'a@example.com',
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-b',
        userId: 'user-b',
        user: { email: 'b@example.com' },
      });

      const res = await deleteReservationAction('resv-b');

      expect(res.success).toBe(false);
      expect(res.message).toContain('403');
      expect(mockPrisma.reservation.delete).not.toHaveBeenCalled();
    });

    it('updateUserProfileDbAction menolak 403 saat penyewa mencoba mengubah profil pengguna lain', async () => {
      mockSession.bacaSesi.mockResolvedValueOnce({
        id: 'sid-a',
        userId: 'user-a',
        email: 'a@example.com',
        role: 'PENYEWA',
      });

      const res = await updateUserProfileDbAction('b@example.com', {
        name: 'Peretas',
        email: 'b@example.com',
        phone: '081234567890',
      });

      expect(res.success).toBe(false);
      expect(res.message).toContain('403');
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });
});
