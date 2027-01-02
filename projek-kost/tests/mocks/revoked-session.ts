/** Tiruan tabel RevokedSession di memori, cukup untuk kueri yang dipakai lib/session.ts. */
export function buatTabelRevokedSession() {
  const baris = new Map<string, { sid: string; expiresAt: Date }>();

  return {
    baris,
    findUnique: async ({ where }: { where: { sid: string } }) => baris.get(where.sid) ?? null,
    createMany: async ({ data }: { data: { sid: string; expiresAt: Date } }) => {
      if (baris.has(data.sid)) return { count: 0 };
      baris.set(data.sid, data);
      return { count: 1 };
    },
    deleteMany: async () => ({ count: 0 }),
  };
}
