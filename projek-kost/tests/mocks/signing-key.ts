/** Tiruan tabel SigningKey di memori, cukup untuk kueri yang dipakai lib/crypto/key-manager.ts. */
type Baris = Record<string, unknown> & { keyId: string };

export function buatTabelSigningKey() {
  const baris = new Map<string, Baris>();
  const cari = (where: Record<string, unknown>) =>
    [...baris.values()].find((b) => Object.entries(where).every(([k, v]) => b[k] === v));

  return {
    baris,
    findUnique: async ({ where }: { where: Record<string, unknown> }) => cari(where) ?? null,
    findFirst: async ({ where }: { where: Record<string, unknown> }) => cari(where) ?? null,
    findMany: async () => [...baris.values()].reverse(),
    create: async ({ data }: { data: Baris }) => {
      const b = {
        privateKeyEnc: null,
        retiredAt: null,
        revokedAt: null,
        revokedReason: null,
        createdAt: new Date(),
        ...data,
      };
      baris.set(b.keyId, b);
      return b;
    },
    update: async ({ where, data }: { where: { keyId: string }; data: object }) => {
      const b = { ...baris.get(where.keyId)!, ...data };
      baris.set(where.keyId, b);
      return b;
    },
  };
}
