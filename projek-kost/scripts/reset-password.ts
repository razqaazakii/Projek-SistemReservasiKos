/**
 * Mengganti password satu akun dari server saat insiden (langkah eradication di playbook).
 * Password dibaca dari environment NEW_PASSWORD agar tidak muncul di daftar proses atau riwayat shell.
 *
 *   docker compose --profile setup run --rm --build -e NEW_PASSWORD setup npx tsx scripts/reset-password.ts <email>
 *
 * Sesi yang sudah terbit tidak ikut mati. Cabut dengan scripts/rotate-session-secret.sh.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const sandi = process.env.NEW_PASSWORD ?? '';
  if (!email) throw new Error('Pemakaian: reset-password.ts <email>');
  if (sandi.length < 12) throw new Error('NEW_PASSWORD minimal 12 karakter.');
  const { count } = await prisma.user.updateMany({
    where: { email },
    data: { password: await bcrypt.hash(sandi, 10) },
  });
  if (count !== 1) throw new Error('Akun tidak ditemukan.');
  console.log('Password akun berhasil diganti.');
}

main()
  .catch((e) => {
    console.error('Gagal:', e instanceof Error ? e.message : 'galat tidak dikenal');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
