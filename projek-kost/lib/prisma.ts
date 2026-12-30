import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const produksi = process.env.NODE_ENV === "production";

export const prisma =
  g.prisma ??
  new PrismaClient({
    adapter,
    // Kueri SQL hanya dicatat saat pengembangan agar log produksi tidak penuh
    log: produksi ? ["warn", "error"] : ["query", "warn", "error"],
    // Database serverless (Neon) bisa butuh beberapa detik untuk bangun;
    // batas tunggu bawaan 2 detik memicu galat P2028 saat cold start.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });

if (!produksi) g.prisma = prisma;
