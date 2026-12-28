import { describe, expect, it } from 'vitest';
import { skemaKamarBaru, skemaReservasiBaru } from '@/lib/validations/api';

const kamar = {
  name: 'Kost Melati Uji',
  price: 1_500_000,
  type: 'Putri',
  location: 'Jakarta Selatan',
  facilities: ['AC'],
};

describe('skemaKamarBaru', () => {
  it.each([
    ['data lengkap', kamar],
    ['nama tepat 3 karakter', { ...kamar, name: 'abc' }],
    ['harga tepat batas bawah', { ...kamar, price: 100_000 }],
  ])('menerima %s', (_, data) => {
    expect(skemaKamarBaru.safeParse(data).success).toBe(true);
  });

  it.each([
    ['nama 2 karakter', { ...kamar, name: 'ab' }, 'name'],
    ['nama hanya spasi', { ...kamar, name: '     ' }, 'name'],
    ['harga di bawah batas', { ...kamar, price: 99_999 }, 'price'],
    ['tipe di luar pilihan', { ...kamar, type: 'Keluarga' }, 'type'],
  ])('menolak %s pada field yang tepat', (_, data, field) => {
    const hasil = skemaKamarBaru.safeParse(data);
    expect(hasil.success).toBe(false);
    expect(hasil.error?.issues[0].path).toEqual([field]);
  });
});

describe('skemaReservasiBaru', () => {
  const reservasi = { roomId: 'kost-001', checkInDate: '2099-01-01', durationMonths: 1 };

  it.each([
    [1, true],
    [24, true],
    [0, false],
    [25, false],
  ])('durasi %i bulan diterima: %s', (durationMonths, hasil) => {
    expect(skemaReservasiBaru.safeParse({ ...reservasi, durationMonths }).success).toBe(hasil);
  });

  it('membuang userId dan totalPrice titipan dari klien', () => {
    const data = skemaReservasiBaru.parse({ ...reservasi, userId: 'u-lain', totalPrice: 1 });
    expect(data).not.toHaveProperty('userId');
    expect(data).not.toHaveProperty('totalPrice');
  });
});
