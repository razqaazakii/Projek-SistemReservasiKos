import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  room: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
  reservation: { deleteMany: vi.fn() },
  penghuni: { deleteMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/session', () => ({ bacaSesi: vi.fn() }));
vi.mock('@/lib/security-logger', () => ({ catatDitolak: vi.fn(), catatKejadian: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  createRoomAction,
  deleteRoomAction,
  toggleRoomAvailabilityAction,
  updateRoomAction,
} from '@/actions/room';
import { bacaSesi } from '@/lib/session';

const masukSebagai = (role: string | null) =>
  vi
    .mocked(bacaSesi)
    .mockResolvedValue(role ? { id: 's-1', userId: 'u-1', email: 'uji@sintetis.test', role } : null);

const kamar = {
  id: 'k-1',
  slug: 'kost-uji',
  name: 'Kost Uji',
  price: 1_500_000,
  type: 'Putri',
  location: 'Jakarta Selatan',
  isAvailable: true,
  facilities: ['AC'],
  images: ['https://contoh.test/a.jpg'],
};
const isian = {
  name: 'Kost Uji',
  price: '1500000',
  type: 'Putri',
  location: 'Jakarta Selatan',
  facilities: 'AC, WiFi',
};

beforeEach(() => {
  vi.resetAllMocks();
  masukSebagai('ADMIN');
});

describe('Hak akses aksi kelola kamar', () => {
  const aksi = [
    ['tambah', () => createRoomAction(isian)],
    ['ubah', () => updateRoomAction('k-1', { name: 'Nama Baru' })],
    ['ubah ketersediaan', () => toggleRoomAvailabilityAction('k-1', false)],
    ['hapus', () => deleteRoomAction('k-1')],
  ] as const;

  it.each(aksi)('%s ditolak untuk tamu dan penyewa', async (_, jalankan) => {
    for (const [role, kode] of [[null, '401'], ['PENYEWA', '403']] as const) {
      masukSebagai(role);
      const hasil = await jalankan();
      expect(hasil.success).toBe(false);
      expect(hasil.message).toContain(kode);
    }
    expect(db.room.create).not.toHaveBeenCalled();
    expect(db.room.update).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('Aksi kelola kamar oleh admin', () => {
  it('menyimpan kamar baru dengan harga dan fasilitas yang sudah dirapikan', async () => {
    db.room.findFirst.mockResolvedValue(null);
    db.room.create.mockResolvedValue(kamar);
    expect((await createRoomAction(isian)).success).toBe(true);
    expect(db.room.create.mock.calls[0][0].data).toMatchObject({
      price: 1_500_000,
      facilities: ['AC', 'WiFi'],
      isAvailable: true,
    });
  });

  it.each([
    ['nama terlalu pendek', { ...isian, name: 'ab' }, 'name'],
    ['harga terlalu murah', { ...isian, price: '99999' }, 'price'],
  ])('menolak %s', async (_, data, field) => {
    const hasil = await createRoomAction(data);
    expect(hasil.success).toBe(false);
    expect(Object.keys(hasil.errors ?? {})).toEqual([field]);
    expect(db.room.create).not.toHaveBeenCalled();
  });

  it('menolak nama kamar yang sudah dipakai', async () => {
    db.room.findFirst.mockResolvedValue(kamar);
    expect((await createRoomAction(isian)).errors).toEqual({
      name: ['Judul/Nama kamar sudah terdaftar'],
    });
    expect(db.room.create).not.toHaveBeenCalled();
  });

  it('mengubah harga tanpa mengganti data lain', async () => {
    db.room.findFirst.mockResolvedValue(kamar);
    expect((await updateRoomAction('k-1', { price: '2000000' })).success).toBe(true);
    expect(db.room.update.mock.calls[0][0].data).toMatchObject({
      name: kamar.name,
      price: 2_000_000,
      images: kamar.images,
    });
  });

  it('mengubah ketersediaan dan menghapus kamar yang benar', async () => {
    db.room.findFirst.mockResolvedValue(kamar);
    expect((await toggleRoomAvailabilityAction('k-1', false)).success).toBe(true);
    expect(db.room.update).toHaveBeenCalledWith({
      where: { id: 'k-1' },
      data: { isAvailable: false },
    });
    expect((await deleteRoomAction('k-1')).success).toBe(true);
    expect(db.room.delete).toHaveBeenCalledWith({ where: { id: 'k-1' } });
  });

  it('memberi tahu jika kamar tidak ditemukan', async () => {
    db.room.findFirst.mockResolvedValue(null);
    for (const hasil of [
      await updateRoomAction('x', {}),
      await toggleRoomAvailabilityAction('x', true),
      await deleteRoomAction('x'),
    ]) {
      expect(hasil.message).toBe('Kamar tidak ditemukan atau sudah dihapus.');
    }
  });
});
