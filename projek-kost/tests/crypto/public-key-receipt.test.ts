import crypto from 'node:crypto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = await vi.hoisted(async () => ({
  signingKey: (await import('../mocks/signing-key')).buatTabelSigningKey(),
  revokedSession: (await import('../mocks/revoked-session')).buatTabelRevokedSession(),
  penghuni: { findFirst: vi.fn(), create: vi.fn() },
  loginThrottle: { deleteMany: async () => ({ count: 0 }) },
  // Jatah login pertama; baris yang dikunci oleh aturan reservasi tidak dibaca isinya
  $queryRaw: vi.fn(async () => [{ attempts: 1, sisa: 900 }]),
  $executeRaw: vi.fn(),
  room: {
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  reservation: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  $transaction: async (arg: unknown): Promise<unknown> =>
    typeof arg === 'function' ? arg(mockPrisma) : Promise.all(arg as Promise<unknown>[]),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: mockPrisma,
}));

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
    set: () => {},
    delete: () => {},
  })),
  headers: vi.fn(async () => new Headers()),
}));

vi.mock('next/server', async (asli) => ({
  ...(await asli<typeof import('next/server')>()),
  connection: vi.fn(async () => undefined),
}));

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
}));

import { hashSandi } from '@/lib/password';
import { POST as loginApi } from '@/app/api/v1/auth/login/route';
import { POST as createReservation } from '@/app/api/v1/reservations/route';
import { PATCH as patchReservationById } from '@/app/api/v1/reservations/[id]/route';
import { GET as getReservationReceipt } from '@/app/api/v1/reservations/[id]/receipt/route';
import { POST as verifyReceiptApi } from '@/app/api/v1/reservations/verify-receipt/route';
import { GET as getPublicKeyApi } from '@/app/api/v1/crypto/public-key/route';
import { GET as getCryptoKeysApi } from '@/app/api/v1/crypto/keys/route';
import { POST as rotateKeyApi } from '@/app/api/v1/crypto/keys/rotate/route';
import { POST as revokeKeyApi } from '@/app/api/v1/crypto/keys/revoke/route';
import {
  ambilKunciPenandatanganAktif,
  cabutKunciPenandatangan,
  rotasiKunciPenandatangan,
} from '@/lib/crypto/key-manager';
import {
  tandatanganiBuktiReservasi,
  type SignedReservationReceipt,
} from '@/lib/crypto/receipt-signature';

// Relatif terhadap hari ini agar uji tidak kedaluwarsa
const tanggalDepan = () => new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);

function ekstrakCookieSesi(setCookieHeader: string | null): string {
  expect(setCookieHeader).toBeTruthy();
  return setCookieHeader!.split(';')[0];
}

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

describe('Tugas 3 Kriptografi â€” Ed25519 Digital Signature & Manajemen Kunci', () => {
  const TEST_PASSWORD = 'PasswordSintetis123!';
  let testPasswordHash: string;
  const originalEnvPrivateKey = process.env.RECEIPT_SIGNING_PRIVATE_KEY;
  const originalEnvKeyId = process.env.RECEIPT_SIGNING_KEY_ID;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeAll(async () => {
    testPasswordHash = await hashSandi(TEST_PASSWORD);
  });

  beforeEach(() => {
    delete process.env.RECEIPT_SIGNING_PRIVATE_KEY;
    delete process.env.RECEIPT_SIGNING_KEY_ID;
    vi.stubEnv('NODE_ENV', 'test');
    mockPrisma.signingKey.baris.clear();
  });

  afterEach(() => {
    if (originalEnvPrivateKey === undefined) {
      delete process.env.RECEIPT_SIGNING_PRIVATE_KEY;
    } else {
      process.env.RECEIPT_SIGNING_PRIVATE_KEY = originalEnvPrivateKey;
    }
    if (originalEnvKeyId === undefined) {
      delete process.env.RECEIPT_SIGNING_KEY_ID;
    } else {
      process.env.RECEIPT_SIGNING_KEY_ID = originalEnvKeyId;
    }
    vi.stubEnv('NODE_ENV', originalNodeEnv ?? 'test');
    mockPrisma.signingKey.baris.clear();
    vi.restoreAllMocks();
  });

  async function loginSebagai(role: 'ADMIN' | 'PENYEWA', id: string, email: string): Promise<string> {
    mockPrisma.user.findUnique.mockResolvedValueOnce({
      id,
      name: role === 'ADMIN' ? 'Admin Uji' : 'Penyewa Uji',
      email,
      password: testPasswordHash,
      role,
      phone: '081234567890',
    });

    const res = await loginApi(
      new Request('http://localhost/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: TEST_PASSWORD }),
      }),
    );
    expect(res.status).toBe(200);
    return ekstrakCookieSesi(res.headers.get('set-cookie'));
  }

  describe('Bagian A â€” Integrasi Kunci Publik pada Alur Utama Reservasi', () => {
    it('1. POST /api/v1/reservations menerbitkan bukti reservasi Ed25519 yang valid saat diverifikasi', async () => {
      const cookiePenyewa = await loginSebagai('PENYEWA', 'user-a1', 'penyewa.a1@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-a1',
        email: 'penyewa.a1@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });
      mockPrisma.room.findFirst.mockResolvedValueOnce({
        id: 'room-001',
        price: 1500000,
        isAvailable: true,
      });
      const checkInDate = new Date('2027-02-01T00:00:00.000Z');
      mockPrisma.reservation.create.mockResolvedValueOnce({
        id: 'resv-a1',
        userId: 'user-a1',
        roomId: 'room-001',
        checkInDate,
        durationMonths: 3,
        totalPrice: 4275000,
        notes: null,
        status: 'PENDING',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const res = await createReservation(
        new Request('http://localhost/api/v1/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookiePenyewa },
          body: JSON.stringify({
            roomId: 'room-001',
            checkInDate: tanggalDepan(),
            durationMonths: 3,
          }),
        }),
      );
      expect(res.status).toBe(201);
      const body = (await res.json()) as { id: string; receipt: SignedReservationReceipt };
      expect(body.receipt).toBeDefined();
      expect(body.receipt.algorithm).toBe('Ed25519');
      expect(body.receipt.payload.reservationId).toBe('resv-a1');
      expect(body.receipt.payload.totalPrice).toBe(4275000);

      mockPrisma.reservation.findUnique.mockResolvedValueOnce({ status: 'PENDING' });
      const verifyRes = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: body.receipt }),
        }),
      );
      expect(verifyRes.status).toBe(200);
      const verifyBody = (await verifyRes.json()) as {
        data: { valid: boolean; reason: string; keyId: string; keyStatus: string };
      };
      expect(verifyBody.data.valid).toBe(true);
      expect(verifyBody.data.reason).toBe('VALID');
      expect(verifyBody.data.keyStatus).toBe('active');
    });

    it('2. PATCH /api/v1/reservations/{id} oleh ADMIN menerbitkan bukti baru berstatus CONFIRMED', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-a2', 'admin.a2@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-a2',
        email: 'admin.a2@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-a2',
        status: 'PENDING',
        userId: 'user-a1',
        roomId: 'room-002',
        checkInDate: new Date('2027-03-01T00:00:00.000Z'),
        notes: null,
        room: { price: 1500000 },
      });
      mockPrisma.reservation.update.mockResolvedValueOnce({
        id: 'resv-a2',
        userId: 'user-a1',
        roomId: 'room-002',
        checkInDate: new Date('2027-03-01T00:00:00.000Z'),
        durationMonths: 6,
        totalPrice: 8100000,
        notes: null,
        status: 'CONFIRMED',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });
      mockPrisma.reservation.count.mockResolvedValueOnce(0);

      const res = await patchReservationById(
        new Request('http://localhost/api/v1/reservations/resv-a2', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({ status: 'CONFIRMED' }),
        }),
        { params: Promise.resolve({ id: 'resv-a2' }) },
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        data: { status: string };
        receipt: SignedReservationReceipt;
      };
      expect(body.receipt.payload.status).toBe('CONFIRMED');
      expect(body.receipt.payload.totalPrice).toBe(8100000);

      mockPrisma.reservation.findUnique.mockResolvedValueOnce({ status: 'CONFIRMED' });
      const verifyRes = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: body.receipt }),
        }),
      );
      const verifyBody = (await verifyRes.json()) as {
        data: { valid: boolean; reason: string };
      };
      expect(verifyBody.data.valid).toBe(true);
      expect(verifyBody.data.reason).toBe('VALID');
    });

    it('3. GET /api/v1/reservations/{id}/receipt menegakkan autentikasi (401) dan ReBAC (403)', async () => {
      // Tanpa sesi -> 401
      const unauthRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-a3/receipt'),
        { params: Promise.resolve({ id: 'resv-a3' }) },
      );
      await bacaProblemJson(unauthRes);
      expect(unauthRes.status).toBe(401);

      // Penyewa B mencoba mengambil bukti milik Penyewa A -> 403
      const cookiePenyewaB = await loginSebagai('PENYEWA', 'user-b3', 'penyewa.b3@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-b3',
        email: 'penyewa.b3@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-a3',
        userId: 'user-a3',
        roomId: 'room-003',
        checkInDate: new Date('2027-04-01T00:00:00.000Z'),
        durationMonths: 1,
        totalPrice: 1500000,
        notes: null,
        status: 'PENDING',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const forbiddenRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-a3/receipt', {
          headers: { Cookie: cookiePenyewaB },
        }),
        { params: Promise.resolve({ id: 'resv-a3' }) },
      );
      await bacaProblemJson(forbiddenRes);
      expect(forbiddenRes.status).toBe(403);

      // Pemilik sah -> 200
      const cookiePenyewaA = await loginSebagai('PENYEWA', 'user-a3', 'penyewa.a3@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-a3',
        email: 'penyewa.a3@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-a3',
        userId: 'user-a3',
        roomId: 'room-003',
        checkInDate: new Date('2027-04-01T00:00:00.000Z'),
        durationMonths: 1,
        totalPrice: 1500000,
        notes: null,
        status: 'PENDING',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const okRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-a3/receipt', {
          headers: { Cookie: cookiePenyewaA },
        }),
        { params: Promise.resolve({ id: 'resv-a3' }) },
      );
      expect(okRes.status).toBe(200);
      const okBody = (await okRes.json()) as { data: { receipt: SignedReservationReceipt } };
      expect(okBody.data.receipt.payload.reservationId).toBe('resv-a3');
    });

    it('4. GET /api/v1/crypto/public-key hanya mempublikasikan kunci publik & fingerprint (tanpa kunci privat)', async () => {
      const res = await getPublicKeyApi();
      expect(res.status).toBe(200);
      const rawText = await res.text();
      expect(rawText).not.toContain('PRIVATE KEY');
      expect(rawText).not.toContain('privateKeyPem');

      const json = JSON.parse(rawText) as {
        data: {
          activeKey: {
            keyId: string;
            algorithm: string;
            status: string;
            publicKeyPem: string;
            fingerprintSha256: string;
          };
        };
      };
      expect(json.data.activeKey.algorithm).toBe('Ed25519');
      expect(json.data.activeKey.status).toBe('active');
      expect(json.data.activeKey.publicKeyPem).toContain('BEGIN PUBLIC KEY');
      expect(json.data.activeKey.fingerprintSha256).toMatch(/^[0-9a-f]{64}$/);
    });

    it('5. (Negatif) Manipulasi nominal totalPrice atau status pada bukti ditolak (INVALID_SIGNATURE)', async () => {
      const cookiePenyewa = await loginSebagai('PENYEWA', 'user-a5', 'penyewa.a5@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-a5',
        email: 'penyewa.a5@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-a5',
        userId: 'user-a5',
        roomId: 'room-005',
        checkInDate: new Date('2027-05-01T00:00:00.000Z'),
        durationMonths: 3,
        totalPrice: 4500000,
        notes: null,
        status: 'PENDING',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const receiptRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-a5/receipt', {
          headers: { Cookie: cookiePenyewa },
        }),
        { params: Promise.resolve({ id: 'resv-a5' }) },
      );
      const { data } = (await receiptRes.json()) as {
        data: { receipt: SignedReservationReceipt };
      };

      const tamperedPrice: SignedReservationReceipt = {
        ...data.receipt,
        payload: { ...data.receipt.payload, totalPrice: 100000 },
      };
      const resPrice = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: tamperedPrice }),
        }),
      );
      const bodyPrice = (await resPrice.json()) as { data: { valid: boolean; reason: string } };
      expect(bodyPrice.data.valid).toBe(false);
      expect(bodyPrice.data.reason).toBe('INVALID_SIGNATURE');

      const tamperedStatus: SignedReservationReceipt = {
        ...data.receipt,
        payload: { ...data.receipt.payload, status: 'CONFIRMED' },
      };
      const resStatus = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: tamperedStatus }),
        }),
      );
      const bodyStatus = (await resStatus.json()) as { data: { valid: boolean; reason: string } };
      expect(bodyStatus.data.valid).toBe(false);
      expect(bodyStatus.data.reason).toBe('INVALID_SIGNATURE');
    });

    it('6. (Negatif) Tanda tangan palsu dari kunci privat penyerang ditolak (INVALID_SIGNATURE)', async () => {
      const attackerKey = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      const activeKey = await ambilKunciPenandatanganAktif();

      const fakePayload = {
        version: 'rstay-receipt-v1' as const,
        reservationId: 'resv-palsu',
        userId: 'user-palsu',
        roomId: 'room-vip',
        checkInDate: '2027-06-01T00:00:00.000Z',
        durationMonths: 12,
        totalPrice: 1000,
        status: 'CONFIRMED' as const,
        issuedAt: '2027-01-01T00:00:00.000Z',
        keyId: activeKey.keyId,
      };
      const canonical = JSON.stringify({
        checkInDate: fakePayload.checkInDate,
        durationMonths: fakePayload.durationMonths,
        issuedAt: fakePayload.issuedAt,
        keyId: fakePayload.keyId,
        reservationId: fakePayload.reservationId,
        roomId: fakePayload.roomId,
        status: fakePayload.status,
        totalPrice: fakePayload.totalPrice,
        userId: fakePayload.userId,
        version: fakePayload.version,
      });
      const forgedSignature = crypto
        .sign(null, Buffer.from(canonical, 'utf8'), attackerKey.privateKey)
        .toString('base64url');

      const verifyRes = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            receipt: {
              payload: fakePayload,
              signature: forgedSignature,
              algorithm: 'Ed25519',
              publicKeyFingerprint: activeKey.fingerprintSha256,
            },
          }),
        }),
      );
      const body = (await verifyRes.json()) as { data: { valid: boolean; reason: string } };
      expect(body.data.valid).toBe(false);
      expect(body.data.reason).toBe('INVALID_SIGNATURE');
    });

    it('7. (Negatif) Ketidakcocokan sidik jari SHA-256 kunci publik (publicKeyFingerprint palsu) ditolak gagal tertutup (KEY_FINGERPRINT_MISMATCH)', async () => {
      const cookiePenyewa = await loginSebagai('PENYEWA', 'user-a7', 'penyewa.a7@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-a7',
        email: 'penyewa.a7@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });
      mockPrisma.reservation.findUnique.mockResolvedValueOnce({
        id: 'resv-a7',
        userId: 'user-a7',
        roomId: 'room-007',
        checkInDate: new Date('2027-06-15T00:00:00.000Z'),
        durationMonths: 3,
        totalPrice: 4500000,
        notes: null,
        status: 'CONFIRMED',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const receiptRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-a7/receipt', {
          headers: { Cookie: cookiePenyewa },
        }),
        { params: Promise.resolve({ id: 'resv-a7' }) },
      );
      expect(receiptRes.status).toBe(200);
      const { data } = (await receiptRes.json()) as {
        data: { receipt: SignedReservationReceipt };
      };

      const mismatchedReceipt: SignedReservationReceipt = {
        ...data.receipt,
        publicKeyFingerprint: '0'.repeat(64),
      };

      const verifyRes = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: mismatchedReceipt }),
        }),
      );
      expect(verifyRes.status).toBe(200);
      const body = (await verifyRes.json()) as {
        data: { valid: boolean; reason: string; keyId: string; keyStatus: string };
      };
      expect(body.data.valid).toBe(false);
      expect(body.data.reason).toBe('KEY_FINGERPRINT_MISMATCH');
      expect(body.data.keyId).toBe(data.receipt.payload.keyId);
    });
  });

  describe('Bagian B â€” Fitur Bukti Digital & Manajemen Siklus Hidup Kunci', () => {
    it('8. Memuat kunci privat Ed25519 dari env (base64 PKCS#8) dan gagal tertutup di produksi tanpa env', async () => {
      const envPair = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      process.env.RECEIPT_SIGNING_PRIVATE_KEY = Buffer.from(envPair.privateKey, 'utf8').toString('base64');
      process.env.RECEIPT_SIGNING_KEY_ID = 'rstay-env-test-01';
      mockPrisma.signingKey.baris.clear();

      const loaded = await ambilKunciPenandatanganAktif();
      expect(loaded.keyId).toBe('rstay-env-test-01');
      expect(loaded.publicKeyPem.trim()).toBe(envPair.publicKey.trim());

      // Produksi tanpa env key -> fail-closed
      delete process.env.RECEIPT_SIGNING_PRIVATE_KEY;
      vi.stubEnv('NODE_ENV', 'production');
      mockPrisma.signingKey.baris.clear();
      await expect(ambilKunciPenandatanganAktif()).rejects.toThrow(
        'RECEIPT_SIGNING_PRIVATE_KEY wajib dikonfigurasi di lingkungan produksi.',
      );
    });

    it('9. Rotasi kunci (graceful) mengaktifkan keyId baru sementara bukti lama (retired) tetap valid', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-b8', 'admin.b8@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-b8',
        email: 'admin.b8@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValue({
        id: 'resv-b8',
        userId: 'admin-b8',
        roomId: 'room-008',
        checkInDate: new Date('2027-07-01T00:00:00.000Z'),
        durationMonths: 1,
        totalPrice: 1500000,
        notes: null,
        status: 'CONFIRMED',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const oldRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-b8/receipt', {
          headers: { Cookie: cookieAdmin },
        }),
        { params: Promise.resolve({ id: 'resv-b8' }) },
      );
      const oldReceipt = ((await oldRes.json()) as { data: { receipt: SignedReservationReceipt } }).data.receipt;

      const rotateRes = await rotateKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/rotate', {
          method: 'POST',
          headers: { Cookie: cookieAdmin },
        }),
      );
      expect(rotateRes.status).toBe(200);
      const rotateBody = (await rotateRes.json()) as {
        data: { activeKey: { keyId: string; status: string }; retiredKey: { keyId: string; status: string } };
      };
      expect(rotateBody.data.retiredKey.keyId).toBe(oldReceipt.payload.keyId);
      expect(rotateBody.data.retiredKey.status).toBe('retired');
      expect(rotateBody.data.activeKey.keyId).not.toBe(oldReceipt.payload.keyId);

      // Bukti lama masih valid dengan kunci berstatus retired
      const verifyOld = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: oldReceipt }),
        }),
      );
      const oldCheck = (await verifyOld.json()) as {
        data: { valid: boolean; reason: string; keyStatus: string };
      };
      expect(oldCheck.data.valid).toBe(true);
      expect(oldCheck.data.reason).toBe('VALID');
      expect(oldCheck.data.keyStatus).toBe('retired');

      // Bukti baru memakai keyId baru
      const newRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-b8/receipt', {
          headers: { Cookie: cookieAdmin },
        }),
        { params: Promise.resolve({ id: 'resv-b8' }) },
      );
      const newReceipt = ((await newRes.json()) as { data: { receipt: SignedReservationReceipt } }).data.receipt;
      expect(newReceipt.payload.keyId).toBe(rotateBody.data.activeKey.keyId);
    });

    it('10. (Negatif) Pencabutan kunci menolak verifikasi bukti lama (KEY_REVOKED) dan mengganti kunci aktif otomatis', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-b9', 'admin.b9@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-b9',
        email: 'admin.b9@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValue({
        id: 'resv-b9',
        userId: 'admin-b9',
        roomId: 'room-009',
        checkInDate: new Date('2027-08-01T00:00:00.000Z'),
        durationMonths: 2,
        totalPrice: 3000000,
        notes: null,
        status: 'CONFIRMED',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const issuedRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-b9/receipt', {
          headers: { Cookie: cookieAdmin },
        }),
        { params: Promise.resolve({ id: 'resv-b9' }) },
      );
      const receipt = ((await issuedRes.json()) as { data: { receipt: SignedReservationReceipt } }).data.receipt;

      const revokeRes = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({
            keyId: receipt.payload.keyId,
            reason: 'Simulasi kompromi kunci pada pengujian',
          }),
        }),
      );
      expect(revokeRes.status).toBe(200);
      const revokeBody = (await revokeRes.json()) as {
        data: {
          revokedKey: { keyId: string; status: string };
          replacementActiveKey: { keyId: string; status: string } | null;
        };
      };
      expect(revokeBody.data.revokedKey.status).toBe('revoked');
      expect(revokeBody.data.replacementActiveKey).not.toBeNull();
      expect(revokeBody.data.replacementActiveKey!.keyId).not.toBe(receipt.payload.keyId);

      const verifyRevoked = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt }),
        }),
      );
      const verifyBody = (await verifyRevoked.json()) as {
        data: { valid: boolean; reason: string; keyStatus: string };
      };
      expect(verifyBody.data.valid).toBe(false);
      expect(verifyBody.data.reason).toBe('KEY_REVOKED');
      expect(verifyBody.data.keyStatus).toBe('revoked');
    });

    it('11. (Negatif) Mencabut kunci tidak dikenal -> 404 dan mencabut ulang kunci revoked -> 409 RFC 9457', async () => {
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-b10', 'admin.b10@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-b10',
        email: 'admin.b10@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });

      const notFoundRes = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({
            keyId: 'rstay-tidak-ada-9999',
            reason: 'Uji pencabutan kunci tidak ada',
          }),
        }),
      );
      await bacaProblemJson(notFoundRes);
      expect(notFoundRes.status).toBe(404);

      const activeKey = await ambilKunciPenandatanganAktif();
      const firstRevoke = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({
            keyId: activeKey.keyId,
            reason: 'Pencabutan pertama valid',
          }),
        }),
      );
      expect(firstRevoke.status).toBe(200);

      const secondRevoke = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({
            keyId: activeKey.keyId,
            reason: 'Pencabutan kedua duplikat',
          }),
        }),
      );
      await bacaProblemJson(secondRevoke);
      expect(secondRevoke.status).toBe(409);
    });

    it('12. (Negatif) Endpoint manajemen kunci menolak tanpa sesi (401) dan peran PENYEWA (403)', async () => {
      const unauthGet = await getCryptoKeysApi(new Request('http://localhost/api/v1/crypto/keys'));
      await bacaProblemJson(unauthGet);
      expect(unauthGet.status).toBe(401);

      const unauthRotate = await rotateKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/rotate', { method: 'POST' }),
      );
      await bacaProblemJson(unauthRotate);
      expect(unauthRotate.status).toBe(401);

      const unauthRevoke = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keyId: 'rstay-abc', reason: 'Coba tanpa login' }),
        }),
      );
      await bacaProblemJson(unauthRevoke);
      expect(unauthRevoke.status).toBe(401);

      const cookiePenyewa = await loginSebagai('PENYEWA', 'user-b11', 'penyewa.b11@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-b11',
        email: 'penyewa.b11@sintetis.test',
        password: testPasswordHash,
        role: 'PENYEWA',
      });

      const forbiddenGet = await getCryptoKeysApi(
        new Request('http://localhost/api/v1/crypto/keys', { headers: { Cookie: cookiePenyewa } }),
      );
      await bacaProblemJson(forbiddenGet);
      expect(forbiddenGet.status).toBe(403);

      const forbiddenRotate = await rotateKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/rotate', {
          method: 'POST',
          headers: { Cookie: cookiePenyewa },
        }),
      );
      await bacaProblemJson(forbiddenRotate);
      expect(forbiddenRotate.status).toBe(403);

      const forbiddenRevoke = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookiePenyewa },
          body: JSON.stringify({ keyId: 'rstay-abc-1234', reason: 'Coba oleh penyewa' }),
        }),
      );
      await bacaProblemJson(forbiddenRevoke);
      expect(forbiddenRevoke.status).toBe(403);
    });

    it('13. (Negatif) Validasi masukan menolak JSON rusak (400) dan payload tidak valid (422) RFC 9457', async () => {
      const badJsonVerify = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{rusak',
        }),
      );
      await bacaProblemJson(badJsonVerify);
      expect(badJsonVerify.status).toBe(400);

      const invalidVerify = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: { algorithm: 'RSA' } }),
        }),
      );
      await bacaProblemJson(invalidVerify);
      expect(invalidVerify.status).toBe(422);

      const cookieAdmin = await loginSebagai('ADMIN', 'admin-b12', 'admin.b12@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValueOnce({
        id: 'admin-b12',
        email: 'admin.b12@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });

      const shortReasonRevoke = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({ keyId: 'rstay-key-1', reason: 'ab' }),
        }),
      );
      await bacaProblemJson(shortReasonRevoke);
      expect(shortReasonRevoke.status).toBe(422);
    });

    it('14. Pembuktian manfaat fitur bagi pengguna (sebelum vs sesudah fitur tanda tangan digital & manajemen kunci)', async () => {
      // SEBELUM FITUR: Objek JSON reservasi polos tanpa tanda tangan digital.
      // Pemeriksaan skema struktural semata tidak mampu mendeteksi manipulasi nominal/status oleh pihak ketiga.
      const pemeriksaanStrukturalPolos = (obj: Record<string, unknown>) =>
        typeof obj.reservationId === 'string' &&
        typeof obj.totalPrice === 'number' &&
        obj.totalPrice >= 0 &&
        (obj.status === 'PENDING' || obj.status === 'CONFIRMED' || obj.status === 'CANCELLED');

      const buktiPolosAsli = {
        reservationId: 'resv-b14',
        totalPrice: 4500000,
        status: 'PENDING',
      };
      const buktiPolosDimanipulasi = {
        ...buktiPolosAsli,
        totalPrice: 100000,
        status: 'CONFIRMED',
      };
      // Tanpa fitur tanda tangan digital, manipulasi lolos pemeriksaan struktural (false trust).
      expect(pemeriksaanStrukturalPolos(buktiPolosAsli)).toBe(true);
      expect(pemeriksaanStrukturalPolos(buktiPolosDimanipulasi)).toBe(true);

      // SESUDAH FITUR: Bukti bertanda tangan Ed25519 + manajemen siklus hidup kunci multi-versi.
      const cookieAdmin = await loginSebagai('ADMIN', 'admin-b14', 'admin.b14@sintetis.test');
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-b14',
        email: 'admin.b14@sintetis.test',
        password: testPasswordHash,
        role: 'ADMIN',
      });
      mockPrisma.reservation.findUnique.mockResolvedValue({
        id: 'resv-b14',
        userId: 'admin-b14',
        roomId: 'room-014',
        checkInDate: new Date('2027-09-01T00:00:00.000Z'),
        durationMonths: 3,
        totalPrice: 4500000,
        notes: null,
        status: 'PENDING',
        createdAt: new Date('2027-01-01T00:00:00.000Z'),
      });

      const issuedRes = await getReservationReceipt(
        new Request('http://localhost/api/v1/reservations/resv-b14/receipt', {
          headers: { Cookie: cookieAdmin },
        }),
        { params: Promise.resolve({ id: 'resv-b14' }) },
      );
      expect(issuedRes.status).toBe(200);
      const receipt = ((await issuedRes.json()) as { data: { receipt: SignedReservationReceipt } }).data.receipt;

      // (a) Bukti asli terverifikasi sah
      const cekAsli = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt }),
        }),
      );
      expect(((await cekAsli.json()) as { data: { valid: boolean; reason: string } }).data).toMatchObject({
        valid: true,
        reason: 'VALID',
      });

      // (b) Manipulasi yang sama (totalPrice & status) kini langsung terdeteksi dan ditolak
      const receiptDimanipulasi: SignedReservationReceipt = {
        ...receipt,
        payload: { ...receipt.payload, totalPrice: 100000, status: 'CONFIRMED' },
      };
      const cekManipulasi = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt: receiptDimanipulasi }),
        }),
      );
      expect(((await cekManipulasi.json()) as { data: { valid: boolean; reason: string } }).data).toMatchObject({
        valid: false,
        reason: 'INVALID_SIGNATURE',
      });

      // (c) Rotasi rutin tidak merusak bukti sah milik pengguna lama (retired tetap valid)
      const rotateRes = await rotateKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/rotate', {
          method: 'POST',
          headers: { Cookie: cookieAdmin },
        }),
      );
      expect(rotateRes.status).toBe(200);
      const cekSetelahRotasi = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt }),
        }),
      );
      expect(((await cekSetelahRotasi.json()) as { data: { valid: boolean; reason: string; keyStatus: string } }).data).toMatchObject({
        valid: true,
        reason: 'VALID',
        keyStatus: 'retired',
      });

      // (d) Saat kompromi kunci terjadi, pencabutan langsung menolak bukti kunci bocor & mengganti kunci aktif
      const revokeRes = await revokeKeyApi(
        new Request('http://localhost/api/v1/crypto/keys/revoke', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieAdmin },
          body: JSON.stringify({
            keyId: receipt.payload.keyId,
            reason: 'Simulasi insiden kebocoran kunci pada uji manfaat fitur',
          }),
        }),
      );
      expect(revokeRes.status).toBe(200);
      const cekSetelahCabut = await verifyReceiptApi(
        new Request('http://localhost/api/v1/reservations/verify-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ receipt }),
        }),
      );
      expect(((await cekSetelahCabut.json()) as { data: { valid: boolean; reason: string; keyStatus: string } }).data).toMatchObject({
        valid: false,
        reason: 'KEY_REVOKED',
        keyStatus: 'revoked',
      });
    });

    it('15. (Negatif) Kunci env yang dicabut tidak aktif lagi setelah server dinyalakan ulang (EVALUASI T-02)', async () => {
      const envPair = crypto.generateKeyPairSync('ed25519', {
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      });
      process.env.RECEIPT_SIGNING_PRIVATE_KEY = Buffer.from(envPair.privateKey, 'utf8').toString('base64');
      const input = {
        reservationId: 'resv-b15',
        userId: 'user-b15',
        roomId: 'room-015',
        checkInDate: '2027-10-01',
        durationMonths: 1,
        totalPrice: 1500000,
        status: 'CONFIRMED' as const,
      };

      const buktiKunciEnv = await tandatanganiBuktiReservasi(input);
      await cabutKunciPenandatangan(buktiKunciEnv.payload.keyId, 'Simulasi kunci bocor');
      const buktiPengganti = await tandatanganiBuktiReservasi(input);

      // Modul baru dengan tabel yang sama meniru proses server yang baru menyala
      vi.resetModules();
      const baru = await import('@/lib/crypto/receipt-signature');
      expect(await baru.verifikasiBuktiReservasi(buktiKunciEnv)).toMatchObject({
        valid: false,
        reason: 'KEY_REVOKED',
      });
      expect(await baru.verifikasiBuktiReservasi(buktiPengganti)).toMatchObject({ valid: true });
      expect((await baru.tandatanganiBuktiReservasi(input)).payload.keyId).toBe(
        buktiPengganti.payload.keyId,
      );
    });

    it('16. Kunci privat hasil rotasi tersimpan terenkripsi dan dihapus saat dipensiunkan', async () => {
      const { activeKey } = await rotasiKunciPenandatangan();
      const tersimpan = mockPrisma.signingKey.baris.get(activeKey.keyId)!;
      expect(tersimpan.privateKeyEnc).toMatch(/^v1:/);
      expect(JSON.stringify([...mockPrisma.signingKey.baris.values()])).not.toContain('PRIVATE KEY');

      await rotasiKunciPenandatangan();
      expect(mockPrisma.signingKey.baris.get(activeKey.keyId)).toMatchObject({
        status: 'retired',
        privateKeyEnc: null,
      });
    });
  });
});
