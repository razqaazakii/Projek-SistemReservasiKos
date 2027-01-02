import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const mockPrisma = await vi.hoisted(async () => {
  process.env.SESSION_SECRET ||= 'kunci-khusus-uji-sapuan-minimal-32-karakter';
  return {
    signingKey: (await import('../mocks/signing-key')).buatTabelSigningKey(),
    revokedSession: (await import('../mocks/revoked-session')).buatTabelRevokedSession(),
    user: { findUnique: vi.fn() },
    $executeRaw: vi.fn(),
    $transaction: async (fn: (tx: unknown) => unknown): Promise<unknown> => fn(mockPrisma),
  };
});
vi.mock('@/lib/prisma', () => ({ prisma: mockPrisma }));
vi.mock('next/server', async (asli) => ({
  ...(await asli<typeof import('next/server')>()),
  connection: vi.fn(async () => undefined),
}));

import {
  tandatanganiBuktiReservasi,
  verifikasiBuktiReservasi,
  type ReceiptPayload,
  type SignedReservationReceipt,
} from '@/lib/crypto/receipt-signature';
import { dekripsiPii, enkripsiPii } from '@/lib/pii';
import { bacaSesiDariRequest, buatTokenSesi } from '@/lib/session';

/** Mengembalikan salinan data untuk setiap bit, masing-masing dengan satu bit dibalik. */
function* balikTiapBit(data: Buffer) {
  for (let bit = 0; bit < data.length * 8; bit++) {
    const salinan = Buffer.from(data);
    salinan[bit >> 3] ^= 1 << (bit & 7);
    yield salinan;
  }
}

beforeAll(() => {
  // Ribuan penolakan akan membanjiri keluaran uji
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => vi.restoreAllMocks());

describe('Sapuan bit AES-256-GCM', () => {
  const KOLOM = 'Reservation.notes' as const;
  const PEMILIK = 'pengguna-1';
  const ISI = 'Catatan sintetis: datang pukul 14.00';
  const [versi, ...bagian] = enkripsiPii(KOLOM, PEMILIK, ISI).split(':');

  it.each([
    ['nonce', 0, 96],
    ['tag', 1, 128],
    ['ciphertext', 2, ISI.length * 8],
  ])('setiap bit %s yang dibalik ditolak', (_, indeks, jumlahBit) => {
    expect(dekripsiPii(KOLOM, PEMILIK, [versi, ...bagian].join(':'))).toBe(ISI);

    let ditolak = 0;
    for (const rusak of balikTiapBit(Buffer.from(bagian[indeks], 'hex'))) {
      const nilai = [versi, ...bagian.with(indeks, rusak.toString('hex'))].join(':');
      expect(() => dekripsiPii(KOLOM, PEMILIK, nilai)).toThrow();
      ditolak++;
    }
    expect(ditolak).toBe(jumlahBit);
  });

  it('setiap bit konteks (AAD) yang dibalik ditolak', () => {
    const nilai = [versi, ...bagian].join(':');
    for (const lain of balikTiapBit(Buffer.from(PEMILIK, 'latin1'))) {
      expect(() => dekripsiPii(KOLOM, lain.toString('latin1'), nilai)).toThrow();
    }
  });
});

describe('Sapuan bit tanda tangan Ed25519', () => {
  let bukti: SignedReservationReceipt;
  const sah = async (r: SignedReservationReceipt) => (await verifikasiBuktiReservasi(r)).valid;

  beforeAll(async () => {
    bukti = await tandatanganiBuktiReservasi({
      reservationId: 'reservasi-uji',
      userId: 'pengguna-1',
      roomId: 'kost-001',
      checkInDate: '2030-01-01',
      durationMonths: 3,
      totalPrice: 4_987_500,
      status: 'PENDING',
    });
  });

  it('setiap bit tanda tangan (512 bit) yang dibalik ditolak', async () => {
    expect(await sah(bukti)).toBe(true);
    let ditolak = 0;
    for (const rusak of balikTiapBit(Buffer.from(bukti.signature, 'base64url'))) {
      expect(await sah({ ...bukti, signature: rusak.toString('base64url') })).toBe(false);
      ditolak++;
    }
    expect(ditolak).toBe(512);
  });

  it('setiap kolom isi bukti yang diubah ditolak', async () => {
    const ubahan: Record<keyof ReceiptPayload, unknown> = {
      version: 'rstay-receipt-v2',
      reservationId: 'reservasi-lain',
      userId: 'pengguna-2',
      roomId: 'kost-002',
      checkInDate: '2030-01-02T00:00:00.000Z',
      durationMonths: 4,
      totalPrice: 1,
      status: 'CONFIRMED',
      issuedAt: '2030-01-01T00:00:00.000Z',
      keyId: 'kunci-lain',
    };
    expect(Object.keys(ubahan).sort()).toEqual(Object.keys(bukti.payload).sort());
    for (const [kolom, nilai] of Object.entries(ubahan)) {
      const palsu = { ...bukti, payload: { ...bukti.payload, [kolom]: nilai } as ReceiptPayload };
      expect(await sah(palsu), kolom).toBe(false);
    }
  });
});

describe('Sapuan karakter token sesi HMAC-SHA256', () => {
  it('setiap karakter token yang diubah ditolak', async () => {
    const akun = { id: 'pengguna-1', email: 'uji@sintetis.test', role: 'PENYEWA', password: '$scrypt$uji' };
    mockPrisma.user.findUnique.mockResolvedValue(akun);
    const { token } = buatTokenSesi(akun.email, akun.role, akun.id, akun.password);
    const baca = (t: string) =>
      bacaSesiDariRequest(new Request('http://localhost/', { headers: { cookie: `sesi=${t}` } }));

    expect(await baca(token)).toMatchObject({ userId: akun.id, role: 'PENYEWA' });
    for (let i = 0; i < token.length; i++) {
      const palsu = token.slice(0, i) + (token[i] === 'A' ? 'B' : 'A') + token.slice(i + 1);
      expect(await baca(palsu), `karakter ke-${i}`).toBeNull();
    }
  });
});

describe('Pemeriksaan statis kode kriptografi', () => {
  it('tidak memakai algoritma lemah atau acak yang bisa ditebak', () => {
    const lemah =
      /create(?:Hash|Hmac)\(\s*['"](?:md5|sha1)['"]|createCipher\(|createDecipher\(|['"](?:des(?:-[^'"]+|3)?|rc4|aes-\d+-(?:ecb|cbc))['"]/i;
    for (const contoh of ["createHash('md5')", "'aes-256-ecb'", "'des-ede3-cbc'", "'rc4'"]) {
      expect(lemah.test(contoh), contoh).toBe(true);
    }
    const folder = ['lib', 'actions', 'app/api'];
    const berkas = folder.flatMap((f) =>
      readdirSync(f, { recursive: true, encoding: 'utf8' })
        .filter((n) => /\.(?:ts|js)$/.test(n))
        .map((n) => path.join(f, n)),
    );
    expect(berkas.length).toBeGreaterThan(20);
    expect(berkas.filter((b) => lemah.test(readFileSync(b, 'utf8')))).toEqual([]);

    const keamanan = berkas.filter((b) => /crypto|session|password|login|pii/.test(b));
    expect(keamanan.filter((b) => readFileSync(b, 'utf8').includes('Math.random'))).toEqual([]);
  });
});
