/**
 * Mengenkripsi baris lama yang masih teks polos: Reservation.notes, Penghuni.nik, Penghuni.catatan.
 * Aman diulang; baris yang sudah terenkripsi dilewati. Buat backup dulu: bash scripts/backup-db.sh
 *
 *   npx tsx scripts/encrypt-pii.ts            hanya menghitung
 *   npx tsx scripts/encrypt-pii.ts --apply    menulis perubahan
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { enkripsiPii, sudahTerenkripsi } from '../lib/pii';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const terapkan = process.argv.includes('--apply');
const polos = (nilai: string | null): nilai is string => nilai !== null && !sudahTerenkripsi(nilai);

async function main() {
  const [reservasi, penghuni] = await Promise.all([
    prisma.reservation.findMany({ select: { id: true, userId: true, notes: true } }),
    prisma.penghuni.findMany({ select: { id: true, userId: true, nik: true, catatan: true } }),
  ]);
  const r = reservasi.filter((b) => polos(b.notes));
  const p = penghuni.filter((b) => polos(b.nik) || polos(b.catatan));
  console.log(`Teks polos: ${r.length} reservasi, ${p.length} penghuni.`);
  if (!terapkan) {
    console.log('Belum ada yang diubah. Tambahkan --apply untuk mengenkripsi.');
    return;
  }

  await prisma.$transaction([
    ...r.map((b) =>
      prisma.reservation.update({
        where: { id: b.id },
        data: { notes: enkripsiPii('Reservation.notes', b.userId, b.notes!) },
      }),
    ),
    ...p.map((b) =>
      prisma.penghuni.update({
        where: { id: b.id },
        data: {
          ...(polos(b.nik) ? { nik: enkripsiPii('Penghuni.nik', b.userId, b.nik) } : {}),
          ...(polos(b.catatan) ? { catatan: enkripsiPii('Penghuni.catatan', b.userId, b.catatan) } : {}),
        },
      }),
    ),
  ]);
  console.log('Selesai dienkripsi.');
}

main()
  .catch((e) => {
    console.error('Gagal:', e instanceof Error ? e.message : 'galat tidak dikenal');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
