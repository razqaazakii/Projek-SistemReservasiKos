import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Kunci enkripsi uji acak per proses, jadi tabel kunci dibuat di memori; tabel lain tetap PostgreSQL
vi.mock('@/lib/prisma', async (asli) => {
  const { prisma } = await asli<typeof import('@/lib/prisma')>();
  const signingKey = (await import('../mocks/signing-key')).buatTabelSigningKey();
  const db: object = new Proxy(prisma, {
    get: (asal, nama) => {
      if (nama === 'signingKey') return signingKey;
      if (nama === '$transaction') return (fn: (tx: unknown) => unknown) => fn(db);
      return Reflect.get(asal, nama);
    },
  });
  return { prisma: db };
});

import { POST as verifikasi } from '@/app/api/v1/reservations/verify-receipt/route';
import {
  tandatanganiBuktiReservasi,
  type SignedReservationReceipt,
  type StatusBuktiReservasi,
} from '@/lib/crypto/receipt-signature';
import { prisma } from '@/lib/prisma';

/** Bukti lama dibandingkan dengan status reservasi terkini di PostgreSQL uji (.env.test). */
const AWALAN = 'uji-status-bukti';
let id: string;

async function bersihkan() {
  await prisma.user.deleteMany({ where: { email: { startsWith: AWALAN } } });
  await prisma.room.deleteMany({ where: { slug: { startsWith: AWALAN } } });
}
async function terbitkan(status: StatusBuktiReservasi) {
  const r = await prisma.reservation.update({ where: { id }, data: { status } });
  return tandatanganiBuktiReservasi({ ...r, reservationId: r.id, status });
}
const ubah = (status: StatusBuktiReservasi) => prisma.reservation.update({ where: { id }, data: { status } });
async function periksa(receipt: SignedReservationReceipt) {
  const res = await verifikasi(
    new Request('http://localhost/api/v1/reservations/verify-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receipt }),
    }),
  );
  expect(res.status).toBe(200);
  return ((await res.json()) as { data: Record<string, unknown> }).data;
}

describe('Verifikasi bukti terhadap status reservasi terkini', () => {
  beforeEach(async () => {
    await bersihkan();
    const user = await prisma.user.create({
      data: { email: `${AWALAN}@sintetis.test`, name: 'Akun Uji', phone: '081200000000', password: 'x', role: 'PENYEWA' },
    });
    const room = await prisma.room.create({
      data: { name: 'Kamar Uji', slug: AWALAN, price: 1000000, type: 'Putri', location: 'Uji', facilities: [], images: [] },
    });
    const r = await prisma.reservation.create({
      data: { userId: user.id, roomId: room.id, checkInDate: new Date('2030-01-01'), durationMonths: 1, totalPrice: 1000000 },
    });
    id = r.id;
  });
  afterAll(bersihkan);

  it('bukti yang statusnya masih sama tetap sah', async () => {
    expect(await periksa(await terbitkan('CONFIRMED'))).toMatchObject({
      valid: true,
      reason: 'VALID',
      currentStatus: 'CONFIRMED',
    });
  });

  it('bukti disetujui ditolak setelah reservasinya dibatalkan', async () => {
    const bukti = await terbitkan('CONFIRMED');
    await ubah('CANCELLED');
    expect(await periksa(bukti)).toMatchObject({
      valid: false,
      reason: 'RESERVATION_STATUS_CHANGED',
      currentStatus: 'CANCELLED',
    });
  });

  it('bukti ditolak setelah reservasinya dihapus', async () => {
    const bukti = await terbitkan('CONFIRMED');
    await prisma.reservation.delete({ where: { id } });
    expect(await periksa(bukti)).toMatchObject({ valid: false, currentStatus: 'DELETED' });
  });

  it('bukti menunggu tetap sah setelah disetujui dan menampilkan status baru', async () => {
    const bukti = await terbitkan('PENDING');
    await ubah('CONFIRMED');
    expect(await periksa(bukti)).toMatchObject({ valid: true, currentStatus: 'CONFIRMED' });
  });

  it('bukti yang diubah tidak membuka status reservasi maupun data pribadi', async () => {
    const bukti = await terbitkan('CONFIRMED');
    const hasil = await periksa({ ...bukti, payload: { ...bukti.payload, totalPrice: 1 } });
    expect(hasil).toMatchObject({ valid: false, reason: 'INVALID_SIGNATURE' });
    expect(hasil).not.toHaveProperty('currentStatus');
    expect(Object.keys(await periksa(bukti)).sort()).toEqual(
      ['currentStatus', 'keyId', 'keyStatus', 'reason', 'valid', 'verifiedAt'],
    );
  });
});
