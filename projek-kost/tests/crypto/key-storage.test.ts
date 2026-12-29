import crypto from 'node:crypto';
import type { SigningKey } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '@/lib/prisma';

/**
 * Penyimpanan kunci tanda tangan di PostgreSQL uji. Berkas public-key-receipt.test.ts memakai
 * tabel tiruan, sedangkan di sini kuncinya benar-benar ditulis dan dibaca dari database.
 */
const pemBaru = () =>
  crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  }).privateKey;

/** Memuat ulang modul seperti saat server dinyalakan ulang: yang tersisa hanya isi database. */
async function nyalakanUlang() {
  vi.resetModules();
  const [kunci, bukti] = await Promise.all([
    import('@/lib/crypto/key-manager'),
    import('@/lib/crypto/receipt-signature'),
  ]);
  return { ...kunci, ...bukti };
}

const DATA_BUKTI = {
  reservationId: 'uji-penyimpanan-kunci',
  userId: 'pengguna-uji',
  roomId: 'kamar-uji',
  checkInDate: '2030-01-01',
  durationMonths: 1,
  totalPrice: 1_000_000,
  status: 'PENDING' as const,
};

describe('Penyimpanan kunci tanda tangan di PostgreSQL', () => {
  let sebelumUji: SigningKey[] = [];

  beforeAll(async () => {
    sebelumUji = await prisma.signingKey.findMany();
  });
  beforeEach(async () => {
    await prisma.signingKey.deleteMany();
    vi.stubEnv('RECEIPT_SIGNING_PRIVATE_KEY', pemBaru());
    vi.stubEnv('RECEIPT_SIGNING_KEY_ID', '');
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.signingKey.deleteMany();
    await prisma.signingKey.createMany({ data: sebelumUji });
  });

  it('kunci yang dicabut tetap ditolak setelah server dinyalakan ulang', async () => {
    const awal = await nyalakanUlang();
    const bukti = await awal.tandatanganiBuktiReservasi(DATA_BUKTI);
    expect((await awal.verifikasiBuktiReservasi(bukti)).valid).toBe(true);
    await awal.cabutKunciPenandatangan(bukti.payload.keyId, 'Uji pencabutan');

    const ulang = await nyalakanUlang();
    expect(await ulang.verifikasiBuktiReservasi(bukti)).toMatchObject({ valid: false, reason: 'KEY_REVOKED' });
    // Kunci environment yang sama tidak boleh aktif lagi
    expect((await ulang.ambilKunciPenandatanganAktif()).keyId).not.toBe(bukti.payload.keyId);
  });

  it('bukti lama tetap sah setelah rotasi dan server dinyalakan ulang', async () => {
    const awal = await nyalakanUlang();
    const lama = await awal.tandatanganiBuktiReservasi(DATA_BUKTI);
    await awal.rotasiKunciPenandatangan();

    const ulang = await nyalakanUlang();
    expect(await ulang.verifikasiBuktiReservasi(lama)).toMatchObject({ valid: true, keyStatus: 'retired' });
    const baru = await ulang.tandatanganiBuktiReservasi(DATA_BUKTI);
    expect(baru.payload.keyId).not.toBe(lama.payload.keyId);
    expect((await ulang.verifikasiBuktiReservasi(baru)).valid).toBe(true);
  });

  it('kunci privat di tabel hanya berbentuk terenkripsi dan terikat pada ID kuncinya', async () => {
    const m = await nyalakanUlang();
    await m.rotasiKunciPenandatangan();
    const aktif = await m.ambilKunciPenandatanganAktif();

    const isi = await prisma.signingKey.findMany();
    expect(JSON.stringify(isi)).not.toContain('PRIVATE KEY');
    const baris = isi.find((k) => k.keyId === aktif.keyId)!;
    expect(baris.privateKeyEnc).toBeTruthy();
    expect(isi.filter((k) => k.status !== 'active').every((k) => k.privateKeyEnc === null)).toBe(true);

    // Ciphertext yang dipindah ke kunci lain tidak bisa dibuka
    await m.rotasiKunciPenandatangan();
    await prisma.signingKey.updateMany({
      where: { status: 'active' },
      data: { privateKeyEnc: baris.privateKeyEnc },
    });
    await expect(m.ambilKunciPenandatanganAktif()).rejects.toThrow('tidak dapat dibuka');
  });

  it('rotasi bersamaan tetap menyisakan tepat satu kunci aktif', async () => {
    const m = await nyalakanUlang();
    await m.ambilKunciPenandatanganAktif();
    await Promise.all([1, 2, 3].map(() => m.rotasiKunciPenandatangan()));

    expect(await prisma.signingKey.count({ where: { status: 'active' } })).toBe(1);
    expect(await prisma.signingKey.count({ where: { status: 'retired' } })).toBe(3);
  });
});
