import 'server-only';
import crypto from 'node:crypto';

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

interface StoredSigningKey extends PublicSigningKeyInfo {
  privateKeyPem?: string;
}

interface SigningKeyStore {
  keys: Map<string, StoredSigningKey>;
  activeKeyId: string | null;
  initialized: boolean;
}

const KEY_ID_PATTERN = /^[a-zA-Z0-9._:-]{4,64}$/;

const globalForSigningKeys = globalThis as unknown as {
  __rstaySigningKeyStore?: SigningKeyStore;
};

function ambilStore(): SigningKeyStore {
  if (!globalForSigningKeys.__rstaySigningKeyStore) {
    globalForSigningKeys.__rstaySigningKeyStore = {
      keys: new Map<string, StoredSigningKey>(),
      activeKeyId: null,
      initialized: false,
    };
  }
  return globalForSigningKeys.__rstaySigningKeyStore;
}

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

function keInfoPublik(stored: StoredSigningKey): PublicSigningKeyInfo {
  return {
    keyId: stored.keyId,
    algorithm: stored.algorithm,
    status: stored.status,
    publicKeyPem: stored.publicKeyPem,
    fingerprintSha256: stored.fingerprintSha256,
    createdAt: stored.createdAt,
    ...(stored.retiredAt ? { retiredAt: stored.retiredAt } : {}),
    ...(stored.revokedAt ? { revokedAt: stored.revokedAt } : {}),
    ...(stored.revokedReason ? { revokedReason: stored.revokedReason } : {}),
  };
}

/**
 * Menginisialisasi registry kunci penandatangan Ed25519.
 * Prinsip fail-closed: di lingkungan produksi, RECEIPT_SIGNING_PRIVATE_KEY wajib disetel.
 */
function ensureInitialized(): SigningKeyStore {
  const store = ambilStore();
  if (store.initialized && store.activeKeyId && store.keys.has(store.activeKeyId)) {
    return store;
  }

  const rawEnvKey = process.env.RECEIPT_SIGNING_PRIVATE_KEY?.trim();
  if (rawEnvKey) {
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

    const publicKeyObj = crypto.createPublicKey(privateKeyObj);
    const publicKeyPem = publicKeyObj.export({ type: 'spki', format: 'pem' }).toString();
    const privateKeyPem = privateKeyObj.export({ type: 'pkcs8', format: 'pem' }).toString();
    const fingerprintSha256 = hitungFingerprintKunciPublik(publicKeyPem);
    const envKeyId = process.env.RECEIPT_SIGNING_KEY_ID?.trim();
    const keyId =
      envKeyId && KEY_ID_PATTERN.test(envKeyId)
        ? envKeyId
        : `rstay-ed25519-env-${fingerprintSha256.slice(0, 12)}`;

    store.keys.set(keyId, {
      keyId,
      algorithm: 'Ed25519',
      status: 'active',
      publicKeyPem,
      privateKeyPem,
      fingerprintSha256,
      createdAt: new Date().toISOString(),
    });
    store.activeKeyId = keyId;
    store.initialized = true;
    return store;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('RECEIPT_SIGNING_PRIVATE_KEY wajib dikonfigurasi di lingkungan produksi.');
  }

  const devPair = generateSigningKeyPair('rstay-ed25519-dev');
  store.keys.set(devPair.keyId, {
    ...devPair,
    algorithm: 'Ed25519',
    status: 'active',
  });
  store.activeKeyId = devPair.keyId;
  store.initialized = true;
  return store;
}

/**
 * Mengambil pasangan kunci aktif untuk menandatangani bukti reservasi baru.
 */
export function ambilKunciPenandatanganAktif(): {
  keyId: string;
  publicKeyPem: string;
  privateKeyPem: string;
  fingerprintSha256: string;
} {
  const store = ensureInitialized();
  const active = store.activeKeyId ? store.keys.get(store.activeKeyId) : undefined;
  if (!active || active.status !== 'active' || !active.privateKeyPem) {
    throw new Error('Tidak ada kunci penandatangan Ed25519 aktif yang tersedia.');
  }
  return {
    keyId: active.keyId,
    publicKeyPem: active.publicKeyPem,
    privateKeyPem: active.privateKeyPem,
    fingerprintSha256: active.fingerprintSha256,
  };
}

/**
 * Mengambil informasi publik suatu kunci berdasarkan keyId (tanpa pernah menyertakan kunci privat).
 */
export function ambilInfoKunciPublik(keyId: string): PublicSigningKeyInfo | null {
  const store = ensureInitialized();
  const found = store.keys.get(keyId);
  return found ? keInfoPublik(found) : null;
}

/**
 * Mengembalikan kunci publik aktif beserta daftar seluruh kunci (active, retired, revoked).
 * Seluruh kunci privat selalu disaring keluar.
 */
export function daftarKunciPublik(): {
  activeKey: PublicSigningKeyInfo;
  keys: PublicSigningKeyInfo[];
} {
  const store = ensureInitialized();
  const active = store.activeKeyId ? store.keys.get(store.activeKeyId) : undefined;
  if (!active) {
    throw new Error('Kunci penandatangan aktif tidak ditemukan.');
  }
  const keys = Array.from(store.keys.values())
    .map(keInfoPublik)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    activeKey: keInfoPublik(active),
    keys,
  };
}

/**
 * Rotasi kunci secara halus (graceful rotation):
 * Kunci lama ditandai 'retired' (kunci privat dihapus dari memori, kunci publik tetap dapat
 * memverifikasi bukti lama), dan pasangan kunci Ed25519 baru diaktifkan.
 */
export function rotasiKunciPenandatangan(): {
  activeKey: PublicSigningKeyInfo;
  retiredKey: PublicSigningKeyInfo | null;
} {
  const store = ensureInitialized();
  let retiredKey: PublicSigningKeyInfo | null = null;

  if (store.activeKeyId) {
    const prev = store.keys.get(store.activeKeyId);
    if (prev && prev.status === 'active') {
      prev.status = 'retired';
      prev.retiredAt = new Date().toISOString();
      delete prev.privateKeyPem;
      retiredKey = keInfoPublik(prev);
    }
  }

  const nextPair = generateSigningKeyPair('rstay-ed25519');
  const nextStored: StoredSigningKey = {
    ...nextPair,
    algorithm: 'Ed25519',
    status: 'active',
  };
  store.keys.set(nextStored.keyId, nextStored);
  store.activeKeyId = nextStored.keyId;

  return {
    activeKey: keInfoPublik(nextStored),
    retiredKey,
  };
}

/**
 * Mencabut kunci penandatangan secara fail-closed.
 * Bukti yang ditandatangani kunci 'revoked' akan ditolak saat verifikasi.
 * Bila kunci yang dicabut adalah kunci aktif, sistem otomatis menerbitkan pengganti baru.
 */
export function cabutKunciPenandatangan(
  keyId: string,
  reason: string,
):
  | {
      ok: true;
      revokedKey: PublicSigningKeyInfo;
      replacementActiveKey: PublicSigningKeyInfo | null;
    }
  | { ok: false; code: 'NOT_FOUND' | 'ALREADY_REVOKED' } {
  const store = ensureInitialized();
  const target = store.keys.get(keyId);
  if (!target) {
    return { ok: false, code: 'NOT_FOUND' };
  }
  if (target.status === 'revoked') {
    return { ok: false, code: 'ALREADY_REVOKED' };
  }

  target.status = 'revoked';
  target.revokedAt = new Date().toISOString();
  target.revokedReason = reason.trim();
  delete target.privateKeyPem;

  let replacementActiveKey: PublicSigningKeyInfo | null = null;
  if (store.activeKeyId === keyId) {
    const nextPair = generateSigningKeyPair('rstay-ed25519');
    const nextStored: StoredSigningKey = {
      ...nextPair,
      algorithm: 'Ed25519',
      status: 'active',
    };
    store.keys.set(nextStored.keyId, nextStored);
    store.activeKeyId = nextStored.keyId;
    replacementActiveKey = keInfoPublik(nextStored);
  }

  return {
    ok: true,
    revokedKey: keInfoPublik(target),
    replacementActiveKey,
  };
}

/**
 * Membersihkan state in-memory khusus untuk isolasi pengujian otomatis Vitest.
 */
export function resetKeyStoreUntukUji(): void {
  const store = ambilStore();
  store.keys.clear();
  store.activeKeyId = null;
  store.initialized = false;
}
