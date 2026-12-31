// Menjalankan semua uji kriptografi R-Stay dengan satu perintah: npm run uji:kripto
//
// Syarat: npm ci dan Docker menyala. Tidak membutuhkan .env.
// PostgreSQL sementara dan semua kunci dibuat acak, lalu dibuang setelah selesai.
// Tanpa Docker, database uji dari .env.test dipakai bila berkas itu ada.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const IMAGE = 'postgres:16-alpine';
const acak = () => crypto.randomBytes(32).toString('hex');

const UJI_VITEST = [
  'tests/crypto/',
  'tests/lib/pii.test.ts',
  'tests/lib/password.test.ts',
  'tests/lib/security-logger.test.ts',
  'tests/api/password-upgrade.test.ts',
  'tests/api/receipt-status.test.ts',
  'tests/api/session-and-ownership.test.ts',
];

// ID, skenario, uji negatif, uji kritis, pola nama tes. Daftar yang sama dijelaskan di EVALUASI.md.
const SKENARIO = [
  ['KR-01', 'Data terenkripsi bisa dibuka kembali dengan utuh', 0, 0, /Skenario [18]\b|roundtrip berhasil/],
  ['KR-02', 'Ciphertext, tag, atau nonce diubah, atau diganti teks biasa', 1, 1, /Skenario [23] |diganti teks biasa|Sapuan bit AES-256-GCM setiap bit (nonce|tag|ciphertext)/],
  ['KR-03', 'Kunci salah atau tidak ada', 1, 1, /Skenario 4 |kunci yang salah|gagal tertutup tanpa kunci/],
  ['KR-04', 'Ciphertext dipindah ke pengguna, kolom, kamar, atau kunci lain', 1, 1, /Skenario 5 |dipindah ke pengguna|bit konteks \(AAD\)|terikat pada ID kuncinya/],
  ['KR-05', 'Teks yang sama menghasilkan nonce dan ciphertext berbeda', 0, 0, /Skenario 6:/],
  ['KR-06', 'Masukan enkripsi cacat atau kosong', 1, 0, /Skenario 7[bc: ]|berformat cacat|menyimpan teks kosong/],
  ['KR-07', 'Kata sandi di-hash scrypt sesuai parameter', 0, 1, /Hash kata sandi \(scrypt\)/],
  ['KR-08', 'Hash bcrypt lama diganti scrypt saat login', 0, 0, /Upgrade hash bcrypt/],
  ['KR-09', 'Token sesi diubah atau dipalsukan', 1, 1, /Sapuan karakter token|token ADMIN milik akun|ID sesi saja/],
  ['KR-10', 'Sesi dipakai lagi setelah logout atau ganti sandi', 1, 1, /token yang sudah logout|cookie lama ditolak/],
  ['KR-11', 'Bukti reservasi diterbitkan dan diverifikasi', 0, 0, /Bagian A .* [124]\. /],
  ['KR-12', 'Isi atau tanda tangan bukti dipalsukan', 1, 1, /Bagian A .* [567]\. |Sapuan bit tanda tangan/],
  ['KR-13', 'Rotasi kunci: bukti lama tetap sah', 0, 0, /Bagian B .* (8|9|16)\. |bukti lama tetap sah setelah rotasi|rotasi bersamaan/],
  ['KR-14', 'Bukti dari kunci yang dicabut, juga setelah server dinyalakan ulang', 1, 1, /Bagian B .* (10|15)\. |kunci yang dicabut tetap ditolak/],
  ['KR-15', 'Bukti lama setelah reservasi dibatalkan atau dihapus', 1, 0, /Verifikasi bukti terhadap status/],
  ['KR-16', 'Fungsi kunci dan bukti diakses tanpa hak atau dengan masukan salah', 1, 1, /Bagian A .* 3\. |Bagian B .* (11|12|13)\. /],
  ['KR-17', 'Log keamanan tidak memuat rahasia', 1, 0, /security-logger/],
  ['KR-18', 'Pemeriksaan statis: tidak ada algoritma lemah', 1, 0, /Pemeriksaan statis/],
];

const jalankan = (perintah, argumen, opsi = {}) =>
  spawnSync(perintah, argumen, { cwd: AKAR, encoding: 'utf8', ...opsi });
/** Menjalankan alat dari node_modules. Yang disimpan hanya akhir keluarannya, untuk pesan galat. */
const modul = (berkas, argumen, env) =>
  new Promise((selesai) => {
    let akhir = '';
    const simpan = (d) => (akhir = (akhir + d).slice(-3000));
    const p = spawn(process.execPath, [path.join('node_modules', berkas), ...argumen], { cwd: AKAR, env });
    p.stdout.on('data', simpan);
    p.stderr.on('data', simpan);
    p.on('error', (e) => selesai({ status: -1, akhir: e.message }));
    p.on('close', (status) => selesai({ status, akhir }));
  });

function gagal(pesan, rincian = '') {
  console.error(`GALAT: ${pesan}${rincian ? `\n${rincian}` : ''}`);
  process.exitCode = 2;
}

const wadah = `rstay-uji-kripto-${process.pid}`;
let wadahDibuat = false;
const hapusWadah = () => {
  if (!wadahDibuat) return;
  wadahDibuat = false;
  jalankan('docker', ['rm', '-f', '-v', wadah]);
};
for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, () => {
    hapusWadah();
    process.exit(130);
  });
}

/** Mengembalikan DATABASE_URL untuk uji, atau null bila tidak ada database yang bisa dipakai. */
function siapkanDatabase() {
  if (jalankan('docker', ['info']).status !== 0) {
    if (!existsSync(path.join(AKAR, '.env.test'))) return null;
    process.loadEnvFile(path.join(AKAR, '.env.test'));
    console.log('Docker tidak menyala. Memakai database uji dari .env.test.');
    return process.env.DATABASE_URL ?? null;
  }

  console.log(`Menyiapkan PostgreSQL sementara (${IMAGE}) ...`);
  const sandi = acak();
  const mulai = jalankan('docker', [
    'run', '-d', '--name', wadah, '--tmpfs', '/var/lib/postgresql/data',
    '-e', 'POSTGRES_PASSWORD', '-e', 'POSTGRES_DB=kripto_test',
    '-p', '127.0.0.1::5432', IMAGE,
  ], { env: { ...process.env, POSTGRES_PASSWORD: sandi } });
  // Container bisa sudah terbentuk walaupun gagal dijalankan
  wadahDibuat = true;
  if (mulai.status !== 0) throw new Error(`PostgreSQL sementara gagal dibuat.\n${mulai.stderr}`);

  const batas = Date.now() + 60_000;
  // -h 127.0.0.1: server sementara saat inisialisasi hanya melayani soket, jadi tidak dianggap siap
  while (jalankan('docker', ['exec', wadah, 'pg_isready', '-h', '127.0.0.1', '-d', 'kripto_test']).status !== 0) {
    if (Date.now() > batas) throw new Error('PostgreSQL sementara tidak siap dalam 60 detik.');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  }
  const port = jalankan('docker', ['port', wadah, '5432/tcp']).stdout.trim().split(':').at(-1);
  return `postgresql://postgres:${sandi}@127.0.0.1:${port}/kripto_test?schema=public`;
}

function bacaHasil(berkas) {
  if (!existsSync(berkas)) return [];
  return JSON.parse(readFileSync(berkas, 'utf8')).testResults.flatMap((f) =>
    // Berkas yang gagal dimuat tidak punya tes, tetapi tetap harus dihitung gagal
    f.assertionResults.length
      ? f.assertionResults.map((t) => ({ nama: `${path.basename(f.name)} ${t.fullName}`, lulus: t.status === 'passed' }))
      : [{ nama: `${path.basename(f.name)} (berkas gagal dimuat)`, lulus: false }],
  );
}

function tampilkan(tes) {
  const terpakai = new Set();
  const baris = SKENARIO.map(([id, nama, negatif, kritis, pola]) => {
    const cocok = tes.filter((t) => pola.test(t.nama));
    cocok.forEach((t) => terpakai.add(t));
    const lulus = cocok.filter((t) => t.lulus).length;
    return { id, nama, negatif, kritis, lulus, jumlah: cocok.length, ok: cocok.length > 0 && lulus === cocok.length };
  });

  console.log('\nHASIL UJI KRIPTOGRAFI R-STAY\n');
  for (const b of baris) {
    const tanda = `${(b.negatif ? 'negatif' : 'fungsional').padEnd(10)} ${(b.kritis ? 'kritis' : '').padEnd(6)}`;
    console.log(`${b.ok ? 'LULUS' : 'GAGAL'}  ${b.id} ${tanda} ${b.nama} [${b.lulus}/${b.jumlah} tes]`);
  }

  const lain = tes.filter((t) => !terpakai.has(t));
  const gagalTes = tes.filter((t) => !t.lulus);
  const ok = baris.filter((b) => b.ok);
  const kritis = baris.filter((b) => b.kritis);
  console.log(`\nSkenario : ${ok.length}/${baris.length} lulus (${baris.filter((b) => b.negatif).length} uji negatif)`);
  console.log(`Kritis   : ${kritis.filter((b) => b.ok).length}/${kritis.length} lulus`);
  console.log(`Tes      : ${tes.length - gagalTes.length}/${tes.length} lulus, ${lain.length} di antaranya uji pendukung di luar skenario`);
  gagalTes.forEach((t) => console.log(`  gagal: ${t.nama}`));
  return ok.length === baris.length && gagalTes.length === 0;
}

const keluaran = mkdtempSync(path.join(tmpdir(), 'rstay-kripto-'));
try {
  if (!existsSync(path.join(AKAR, 'node_modules/vitest'))) throw new Error('Jalankan "npm ci" terlebih dahulu.');

  const databaseUrl = siapkanDatabase();
  if (!databaseUrl) throw new Error('Nyalakan Docker Desktop, atau siapkan .env.test sesuai .env.test.example.');

  const { privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    SESSION_SECRET: acak(),
    CRYPTO_PEPPER: acak(),
    PRODUCT_ENCRYPTION_KEY: acak(),
    ADMIN_REGISTRATION_KEY: acak(),
    RECEIPT_SIGNING_PRIVATE_KEY: Buffer.from(privateKey).toString('base64'),
    RECEIPT_SIGNING_KEY_ID: '',
  };

  for (const argumen of [['generate'], ['migrate', 'deploy']]) {
    const hasil = await modul('prisma/build/index.js', argumen, env);
    if (hasil.status !== 0) throw new Error(`prisma ${argumen.join(' ')} gagal.\n${hasil.akhir}`);
  }

  console.log('Menjalankan uji (1 sampai 4 menit, tergantung laptop) ...');
  const hasilJest = path.join(keluaran, 'jest.json');
  const hasilVitest = path.join(keluaran, 'vitest.json');
  const proses = await Promise.all([
    modul('jest/bin/jest.js', ['--json', `--outputFile=${hasilJest}`], env),
    modul('vitest/vitest.mjs', ['run', ...UJI_VITEST, '--reporter=json', `--outputFile=${hasilVitest}`], env),
  ]);
  const tes = [...bacaHasil(hasilJest), ...bacaHasil(hasilVitest)];
  const semuaLulus = tampilkan(tes);
  const prosesGagal = proses.filter((p) => p.status !== 0);
  if (prosesGagal.length && semuaLulus) {
    prosesGagal.forEach((p) => console.error(p.akhir));
  }
  process.exitCode = semuaLulus && !prosesGagal.length ? 0 : 1;
} catch (e) {
  gagal(e.message);
} finally {
  hapusWadah();
  rmSync(keluaran, { recursive: true, force: true });
}
