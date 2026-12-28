import 'server-only';
import crypto from 'node:crypto';
import type { Prisma, SigningKey } from '@prisma/client';
import { decryptProductAead, encryptProductAead } from '@/lib/crypto_core';
import { prisma } from '@/lib/prisma';

export type KeyStatus = 'active' | 'retired' | 'revoked';

export interface PublicSigningKeyInfo {
  keyId: string;
  algorithm: 'Ed25519';
  status: KeyStatus;
  publicKeyPem: string;
  fingerprintSha256: string;
  createdAt: string;
  retiredAt?: string;
  revokedAt?: string;
  revokedReason?: string;
}

const KEY_ID_PATTERN = /^[a-zA-Z0-9._:-]{4,64}$/;

// Nomor kunci advisory PostgreSQL agar perubahan registri diproses satu per satu di semua instance
const KUNCI_REGISTRI = 724_105_224;

const aadKunciPrivat = (keyId: string) => `SigningKey.privateKey:${keyId}`;

/**
 * Menghitung fingerprint SHA-256 (hex) dari representasi DER SPKI kunci publik Ed25519.
 */
export function hitungFingerprintKunciPublik(publicKeyPem: string): string {
  const keyObj = crypto.createPublicKey(publicKeyPem);
  const spkiDer = keyObj.export({ type: 'spki', format: 'der' });
  return crypto.createHash('sha256').update(spkiDer).digest('hex');
}

/**
 * Membangkitkan pasangan kunci asimetris Ed25519 baru menggunakan CSPRNG OpenSSL bawaan Node.js.
 */
export function generateSigningKeyPair(prefix: string = 'rstay-ed25519') {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const fingerprintSha256 = hitungFingerprintKunciPublik(publicKey);
  const suffix = crypto.randomBytes(4).toString('hex');
  const keyId = `${prefix}-${fingerprintSha256.slice(0, 8)}-${suffix}`;

  return {
    keyId,
    publicKeyPem: publicKey,
    privateKeyPem: privateKey,
    fingerprintSha256,
    createdAt: new Date().toISOString(),
  };
}

function parseEnvPrivateKeyPem(rawValue: string): string {
  const trimmed = rawValue.trim();
  if (trimmed.includes('-----BEGIN')) {
    return trimmed;
  }
  const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
  if (!decoded.includes('-----BEGIN')) {
    throw new Error('RECEIPT_SIGNING_PRIVATE_KEY harus berupa PEM PKCS#8 atau base64 PEM Ed25519 yang valid.');
  }
  return decoded;
}

function keInfoPublik(k: SigningKey): PublicSigningKeyInfo {
  return {
    keyId: k.keyId,
    algorithm: 'Ed25519',
    status: k.status as KeyStatus,
    publicKeyPem: k.publicKeyPem,
    fingerprintSha256: k.fingerprintSha256,
    createdAt: k.createdAt.toISOString(),
    ...(k.retiredAt ? { retiredAt: k.retiredAt.toISOString() } : {}),
    ...(k.revokedAt ? { revokedAt: k.revokedAt.toISOString() } : {}),
    ...(k.revokedReason ? { revokedReason: k.revokedReason } : {}),
  };
}

/**
 * Membaca pasangan kunci dari RECEIPT_SIGNING_PRIVATE_KEY.
 * Prinsip fail-closed: di lingkungan produksi, variabel ini wajib disetel.
 */
function bacaKunciEnv() {
  const rawEnvKey = process.env.RECEIPT_SIGNING_PRIVATE_KEY?.trim();
  if (!rawEnvKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('RECEIPT_SIGNING_PRIVATE_KEY wajib dikonfigurasi di lingkungan produksi.');
    }
    return null;
  }

  const pem = parseEnvPrivateKeyPem(rawEnvKey);
  let privateKeyObj: crypto.KeyObject;
  try {
    privateKeyObj = crypto.createPrivateKey(pem);
  } catch {
    throw new Error('RECEIPT_SIGNING_PRIVATE_KEY tidak dapat diurai sebagai kunci privat yang valid.');
  }
  if (privateKeyObj.asymmetricKeyType !== 'ed25519') {
    throw new Error('RECEIPT_SIGNING_PRIVATE_KEY harus berupa kunci privat Ed25519.');
  }

  const publicKeyPem = crypto
    .createPublicKey(privateKeyObj)
    .export({ type: 'spki', format: 'pem' })
    .toString();
  return {
    publicKeyPem,
    privateKeyPem: privateKeyObj.export({ type: 'pkcs8', format: 'pem' }).toString(),
    fingerprintSha256: hitungFingerprintKunciPublik(publicKeyPem),
  };
}

function denganKunciRegistri<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${KUNCI_REGISTRI}::bigint)`;
    return fn(tx);
  });
}

/** Membuat kunci aktif baru. Kunci privatnya hanya disimpan dalam bentuk terenkripsi. */
function terbitkanKunciAktif(tx: Prisma.TransactionClient, prefix: string): Promise<SigningKey> {
  const pair = generateSigningKeyPair(prefix);
  return tx.signingKey.create({
    data: {
      keyId: pair.keyId,
      status: 'active',
      publicKeyPem: pair.publicKeyPem,
      fingerprintSha256: pair.fingerprintSha256,
      privateKeyEnc: encryptProductAead(pair.privateKeyPem, null, aadKunciPrivat(pair.keyId))
        .serialized,
    },
  });
}

async function pensiunkanKunciAktif(tx: Prisma.TransactionClient): Promise<SigningKey | null> {
  const aktif = await tx.signingKey.findFirst({ where: { status: 'active' } });
  if (!aktif) return null;
  return tx.signingKey.update({
    where: { keyId: aktif.keyId },
    data: { status: 'retired', retiredAt: new Date(), privateKeyEnc: null },
  });
}

/**
 * Mengembalikan kunci aktif dari registri PostgreSQL dan mendaftarkan kunci environment bila baru.
 * Kunci environment yang sudah tercatat retired atau revoked tidak pernah diaktifkan lagi,
 * walaupun server dinyalakan ulang dengan nilai environment yang sama.
 */
async function pastikanKunciAktif(): Promise<SigningKey> {
  const env = bacaKunciEnv();
  const [aktif, envTercatat] = await Promise.all([
    prisma.signingKey.findFirst({ where: { status: 'active' } }),
    env
      ? prisma.signingKey.findUnique({ where: { fingerprintSha256: env.fingerprintSha256 } })
      : null,
  ]);
  if (aktif && (!env || envTercatat)) return aktif;

  return denganKunciRegistri(async (tx) => {
    if (env) {
      const tercatat = await tx.signingKey.findUnique({
        where: { fingerprintSha256: env.fingerprintSha256 },
      });
      if (!tercatat) {
        // Operator memasang kunci baru: kunci aktif sebelumnya dipensiunkan
        await pensiunkanKunciAktif(tx);
        const envKeyId = process.env.RECEIPT_SIGNING_KEY_ID?.trim();
        const idDipakai =
          !envKeyId ||
          !KEY_ID_PATTERN.test(envKeyId) ||
          (await tx.signingKey.findUnique({ where: { keyId: envKeyId } })) !== null;
        return tx.signingKey.create({
          data: {
            keyId: idDipakai ? `rstay-ed25519-env-${env.fingerprintSha256.slice(0, 12)}` : envKeyId,
            status: 'active',
            publicKeyPem: env.publicKeyPem,
            fingerprintSha256: env.fingerprintSha256,
          },
        });
      }
    }
    return (
      (await tx.signingKey.findFirst({ where: { status: 'active' } })) ??
      (await terbitkanKunciAktif(tx, env ? 'rstay-ed25519' : 'rstay-ed25519-dev'))
    );
  });
}

function bukaKunciPrivat(k: SigningKey): string {
  if (k.privateKeyEnc) {
    try {
      return decryptProductAead(k.privateKeyEnc, null, aadKunciPrivat(k.keyId));
    } catch {
      throw new Error('Kunci penandatangan aktif tidak dapat dibuka. Periksa PRODUCT_ENCRYPTION_KEY.');
    }
  }
  const env = bacaKunciEnv();
  if (env?.fingerprintSha256 === k.fingerprintSha256) return env.privateKeyPem;
  throw new Error('Kunci privat untuk kunci penandatangan aktif tidak tersedia.');
}

/**
 * Mengambil pasangan kunci aktif untuk menandatangani bukti reservasi baru.
 */
export async function ambilKunciPenandatanganAktif(): Promise<{
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprintSha256: string;
}> {
  const aktif = await pastikanKunciAktif();
  return {
    keyId: aktif.keyId,
    publicKeyPem: aktif.publicKeyPem,
    privateKeyPem: bukaKunciPrivat(aktif),
    fingerprintSha256: aktif.fingerprintSha256,
  };
}

/**
 * Mengambil informasi publik suatu kunci berdasarkan keyId (tanpa pernah menyertakan kunci privat).
 */
export async function ambilInfoKunciPublik(keyId: string): Promise<PublicSigningKeyInfo | null> {
  const found = await prisma.signingKey.findUnique({ where: { keyId } });
  return found ? keInfoPublik(found) : null;
}

/**
 * Mengembalikan kunci publik aktif beserta daftar seluruh kunci (active, retired, revoked).
 * Seluruh kunci privat selalu disaring keluar.
 */
export async function daftarKunciPublik(): Promise<{
  activeKey: PublicSigningKeyInfo;
  keys: PublicSigningKeyInfo[];
}> {
  const aktif = await pastikanKunciAktif();
  const keys = await prisma.signingKey.findMany({ orderBy: { createdAt: 'desc' } });
  return { activeKey: keInfoPublik(aktif), keys: keys.map(keInfoPublik) };
}

/**
 * Rotasi kunci secara halus (graceful rotation):
 * Kunci lama ditandai 'retired' (kunci privat dihapus, kunci publik tetap dapat
 * memverifikasi bukti lama), dan pasangan kunci Ed25519 baru diaktifkan.
 */
export async function rotasiKunciPenandatangan(): Promise<{
  activeKey: PublicSigningKeyInfo;
  retiredKey: PublicSigningKeyInfo | null;
}> {
  await pastikanKunciAktif();
  return denganKunciRegistri(async (tx) => {
    const lama = await pensiunkanKunciAktif(tx);
    const baru = await terbitkanKunciAktif(tx, 'rstay-ed25519');
    return { activeKey: keInfoPublik(baru), retiredKey: lama ? keInfoPublik(lama) : null };
  });
}

/**
 * Mencabut kunci penandatangan secara fail-closed.
 * Bukti yang ditandatangani kunci 'revoked' akan ditolak saat verifikasi, juga setelah restart.
 * Bila kunci yang dicabut adalah kunci aktif, sistem otomatis menerbitkan pengganti baru.
 */
export async function cabutKunciPenandatangan(
  keyId: string,
  reason: string,
): Promise<
  | {
      ok: true;
      revokedKey: PublicSigningKeyInfo;
      replacementActiveKey: PublicSigningKeyInfo | null;
    }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_REVOKED' }
> {
  await pastikanKunciAktif();
  return denganKunciRegistri(async (tx) => {
    const target = await tx.signingKey.findUnique({ where: { keyId } });
    if (!target) return { ok: false as const, code: 'NOT_FOUND' as const };
    if (target.status === 'revoked') {
      return { ok: false as const, code: 'ALREADY_REVOKED' as const };
    }

    const dicabut = await tx.signingKey.update({
      where: { keyId },
      data: {
        status: 'revoked',
        revokedAt: new Date(),
        revokedReason: reason.trim(),
        privateKeyEnc: null,
      },
    });
    const pengganti =
      target.status === 'active' ? await terbitkanKunciAktif(tx, 'rstay-ed25519') : null;

    return {
      ok: true as const,
      revokedKey: keInfoPublik(dicabut),
      replacementActiveKey: pengganti ? keInfoPublik(pengganti) : null,
    };
  });
}
