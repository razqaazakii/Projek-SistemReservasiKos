import 'server-only';
import crypto from 'node:crypto';
import {
  ambilInfoKunciPublik,
  ambilKunciPenandatanganAktif,
  hitungFingerprintKunciPublik,
  type KeyStatus,
} from '@/lib/crypto/key-manager';

export type StatusBuktiReservasi = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

export interface ReceiptPayload {
  version: 'rstay-receipt-v1';
  reservationId: string;
  userId: string;
  roomId: string;
  checkInDate: string;
  durationMonths: number;
  totalPrice: number;
  status: StatusBuktiReservasi;
  issuedAt: string;
  keyId: string;
}

export interface SignedReservationReceipt {
  payload: ReceiptPayload;
  signature: string;
  algorithm: 'Ed25519';
  publicKeyFingerprint?: string;
}

export type VerificationReason =
  | 'VALID'
  | 'KEY_NOT_FOUND'
  | 'KEY_REVOKED'
  | 'KEY_FINGERPRINT_MISMATCH'
  | 'INVALID_ALGORITHM'
  | 'INVALID_PAYLOAD'
  | 'INVALID_SIGNATURE'
  | 'RESERVATION_STATUS_CHANGED';

export interface ReceiptVerificationResult {
  valid: boolean;
  reason: VerificationReason;
  keyId?: string;
  keyStatus?: KeyStatus;
  /** Status reservasi di database saat ini; hanya terisi bila tanda tangannya sah */
  currentStatus?: string;
  verifiedAt: string;
}

const VALID_STATUS = new Set<string>(['PENDING', 'CONFIRMED', 'CANCELLED']);

/**
 * Kanonikalisasi deterministik payload bukti reservasi (urutan kunci alfabetis tetap)
 * sehingga verifikasi tanda tangan tidak bergantung pada urutan properti JSON dari klien.
 */
export function kanonikalisasiPayloadBukti(payload: ReceiptPayload): string {
  return JSON.stringify({
    checkInDate: payload.checkInDate,
    durationMonths: payload.durationMonths,
    issuedAt: payload.issuedAt,
    keyId: payload.keyId,
    reservationId: payload.reservationId,
    roomId: payload.roomId,
    status: payload.status,
    totalPrice: payload.totalPrice,
    userId: payload.userId,
    version: payload.version,
  });
}

function normalisasiTanggalIso(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Tanggal checkInDate tidak valid untuk penandatanganan bukti reservasi.');
  }
  return date.toISOString();
}

/**
 * Menandatangani bukti reservasi digital menggunakan kunci privat Ed25519 aktif.
 */
export async function tandatanganiBuktiReservasi(input: {
  reservationId: string;
  userId: string;
  roomId: string;
  checkInDate: string | Date;
  durationMonths: number;
  totalPrice: number;
  status: StatusBuktiReservasi;
  issuedAt?: string;
}): Promise<SignedReservationReceipt> {
  const aktif = await ambilKunciPenandatanganAktif();
  const payload: ReceiptPayload = {
    version: 'rstay-receipt-v1',
    reservationId: input.reservationId,
    userId: input.userId,
    roomId: input.roomId,
    checkInDate: normalisasiTanggalIso(input.checkInDate),
    durationMonths: input.durationMonths,
    totalPrice: input.totalPrice,
    status: input.status,
    issuedAt: input.issuedAt ?? new Date().toISOString(),
    keyId: aktif.keyId,
  };

  const canonical = kanonikalisasiPayloadBukti(payload);
  const signature = crypto
    .sign(null, Buffer.from(canonical, 'utf8'), aktif.privateKeyPem)
    .toString('base64url');

  return {
    payload,
    signature,
    algorithm: 'Ed25519',
    publicKeyFingerprint: aktif.fingerprintSha256,
  };
}

/**
 * Helper aman untuk menerbitkan bukti dari objek hasil query Prisma.
 * Mengembalikan undefined bila kolom wajib tidak lengkap atau penandatanganan gagal. Reservasinya
 * sudah tersimpan saat fungsi ini dipanggil, jadi kegagalan di sini tidak boleh menjadi galat 500;
 * bukti tetap bisa diambil lewat GET /api/v1/reservations/{id}/receipt.
 */
export async function terbitkanBuktiDariReservasi(
  r: Record<string, unknown>,
): Promise<SignedReservationReceipt | undefined> {
  if (
    typeof r.id !== 'string' ||
    typeof r.userId !== 'string' ||
    typeof r.roomId !== 'string' ||
    (typeof r.checkInDate !== 'string' && !(r.checkInDate instanceof Date)) ||
    typeof r.durationMonths !== 'number' ||
    typeof r.totalPrice !== 'number' ||
    typeof r.status !== 'string' ||
    !VALID_STATUS.has(r.status)
  ) {
    return undefined;
  }

  try {
    return await tandatanganiBuktiReservasi({
      reservationId: r.id,
      userId: r.userId,
      roomId: r.roomId,
      checkInDate: r.checkInDate,
      durationMonths: r.durationMonths,
      totalPrice: r.totalPrice,
      status: r.status as StatusBuktiReservasi,
    });
  } catch (e) {
    console.error('Penerbitan bukti reservasi gagal:', e instanceof Error ? e.message : e);
    return undefined;
  }
}

function isPayloadLengkap(payload: unknown): payload is ReceiptPayload {
  if (!payload || typeof payload !== 'object') return false;
  const p = payload as Record<string, unknown>;
  return (
    p.version === 'rstay-receipt-v1' &&
    typeof p.reservationId === 'string' &&
    p.reservationId.length > 0 &&
    typeof p.userId === 'string' &&
    p.userId.length > 0 &&
    typeof p.roomId === 'string' &&
    p.roomId.length > 0 &&
    typeof p.checkInDate === 'string' &&
    !Number.isNaN(Date.parse(p.checkInDate)) &&
    typeof p.durationMonths === 'number' &&
    Number.isInteger(p.durationMonths) &&
    p.durationMonths > 0 &&
    typeof p.totalPrice === 'number' &&
    Number.isFinite(p.totalPrice) &&
    p.totalPrice >= 0 &&
    typeof p.status === 'string' &&
    VALID_STATUS.has(p.status) &&
    typeof p.issuedAt === 'string' &&
    !Number.isNaN(Date.parse(p.issuedAt)) &&
    typeof p.keyId === 'string' &&
    p.keyId.length > 0
  );
}

/**
 * Memverifikasi keaslian tanda tangan digital Ed25519 secara fail-closed.
 * Memeriksa algoritma, struktur payload, keberadaan & status kunci (menolak 'revoked'),
 * serta tanda tangan kriptografis 64-byte.
 */
export async function verifikasiBuktiReservasi(
  receipt: SignedReservationReceipt,
  explicitPublicKeyPem?: string,
): Promise<ReceiptVerificationResult> {
  const verifiedAt = new Date().toISOString();

  if (!receipt || receipt.algorithm !== 'Ed25519') {
    return { valid: false, reason: 'INVALID_ALGORITHM', verifiedAt };
  }

  if (!isPayloadLengkap(receipt.payload)) {
    return { valid: false, reason: 'INVALID_PAYLOAD', verifiedAt };
  }

  const keyInfo = await ambilInfoKunciPublik(receipt.payload.keyId);
  if (!explicitPublicKeyPem) {
    if (!keyInfo) {
      return {
        valid: false,
        reason: 'KEY_NOT_FOUND',
        keyId: receipt.payload.keyId,
        verifiedAt,
      };
    }
    if (keyInfo.status === 'revoked') {
      return {
        valid: false,
        reason: 'KEY_REVOKED',
        keyId: keyInfo.keyId,
        keyStatus: keyInfo.status,
        verifiedAt,
      };
    }
  }

  const publicKeyPem = explicitPublicKeyPem ?? keyInfo!.publicKeyPem;

  if (typeof receipt.publicKeyFingerprint === 'string' && receipt.publicKeyFingerprint.trim().length > 0) {
    let expectedFingerprint: string;
    try {
      expectedFingerprint = explicitPublicKeyPem
        ? hitungFingerprintKunciPublik(publicKeyPem)
        : keyInfo!.fingerprintSha256;
    } catch {
      return {
        valid: false,
        reason: 'INVALID_SIGNATURE',
        keyId: receipt.payload.keyId,
        keyStatus: keyInfo?.status,
        verifiedAt,
      };
    }

    if (receipt.publicKeyFingerprint.trim().toLowerCase() !== expectedFingerprint.toLowerCase()) {
      return {
        valid: false,
        reason: 'KEY_FINGERPRINT_MISMATCH',
        keyId: receipt.payload.keyId,
        keyStatus: keyInfo?.status,
        verifiedAt,
      };
    }
  }

  let sigBuffer: Buffer;
  try {
    sigBuffer = Buffer.from(receipt.signature, 'base64url');
    if (sigBuffer.length !== 64) {
      return {
        valid: false,
        reason: 'INVALID_SIGNATURE',
        keyId: receipt.payload.keyId,
        keyStatus: keyInfo?.status,
        verifiedAt,
      };
    }
  } catch {
    return {
      valid: false,
      reason: 'INVALID_SIGNATURE',
      keyId: receipt.payload.keyId,
      keyStatus: keyInfo?.status,
      verifiedAt,
    };
  }

  try {
    const canonical = kanonikalisasiPayloadBukti(receipt.payload);
    const valid = crypto.verify(
      null,
      Buffer.from(canonical, 'utf8'),
      publicKeyPem,
      sigBuffer,
    );
    return {
      valid,
      reason: valid ? 'VALID' : 'INVALID_SIGNATURE',
      keyId: receipt.payload.keyId,
      keyStatus: keyInfo?.status,
      verifiedAt,
    };
  } catch {
    return {
      valid: false,
      reason: 'INVALID_SIGNATURE',
      keyId: receipt.payload.keyId,
      keyStatus: keyInfo?.status,
      verifiedAt,
    };
  }
}
