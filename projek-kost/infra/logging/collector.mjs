// Agregator log R-Stay: membaca log Nginx, aplikasi, dan PostgreSQL dari volume read-only,
// menyimpannya ke events.jsonl, lalu menjalankan aturan deteksi dan menulis alerts.jsonl.
import { appendFileSync, closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { MesinDeteksi } from './detection-engine.mjs';
import { normalisasi } from './normalizer.mjs';

const MASUK = process.env.LOG_MASUK ?? '/log/masuk';
const PUSAT = process.env.LOG_PUSAT ?? '/log/pusat';
const JEDA_MS = 500;
const MAKS_BACA = 4 * 1024 * 1024;
const MAKS_BERKAS = 100 * 1024 * 1024;

const SUMBER = [
  ['nginx', `${MASUK}/proxy/access.jsonl`],
  ['app', `${MASUK}/web/security.jsonl`],
  ['postgres', `${MASUK}/db/postgresql.json`],
];
const BERKAS_POSISI = `${PUSAT}/posisi.json`;
const posisi = existsSync(BERKAS_POSISI) ? JSON.parse(readFileSync(BERKAS_POSISI, 'utf8')) : {};

const aturan = JSON.parse(readFileSync(process.env.BERKAS_ATURAN ?? 'rules/active.json', 'utf8'));
const mesin = new MesinDeteksi(aturan, (a) => {
  const baris = JSON.stringify({ ...a, detected_at: new Date().toISOString() });
  simpan('alerts.jsonl', `${baris}\n`);
  console.log(baris);
});

function simpan(nama, isi) {
  const berkas = `${PUSAT}/${nama}`;
  if (existsSync(berkas) && statSync(berkas).size > MAKS_BERKAS) renameSync(berkas, `${berkas}.1`);
  appendFileSync(berkas, isi);
}

/** Baris utuh yang baru sejak pembacaan terakhir. Baris yang belum selesai ditulis ditunggu. */
function bacaBaru(berkas) {
  if (!existsSync(berkas)) return [];
  const fd = openSync(berkas, 'r');
  try {
    const { size, ino } = fstatSync(fd);
    let { offset = 0, ino: inoLama = ino } = posisi[berkas] ?? {};
    if (ino !== inoLama || size < offset) offset = 0; // berkas diganti atau dikosongkan
    const penyangga = Buffer.alloc(Math.min(size - offset, MAKS_BACA));
    const n = readSync(fd, penyangga, 0, penyangga.length, offset);
    let akhir = penyangga.lastIndexOf(10, n - 1) + 1;
    if (akhir === 0 && n === MAKS_BACA) akhir = n; // satu baris raksasa: lewati agar tidak macet
    posisi[berkas] = { offset: offset + akhir, ino };
    return penyangga.subarray(0, akhir).toString('utf8').split('\n').filter(Boolean);
  } finally {
    closeSync(fd);
  }
}

function putaran() {
  const baru = SUMBER.flatMap(([sumber, berkas]) =>
    bacaBaru(berkas).map((baris) => normalisasi(sumber, baris)),
  ).filter(Boolean);
  if (!baru.length) return;
  baru.sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
  simpan('events.jsonl', baru.map((k) => `${JSON.stringify(k)}\n`).join(''));
  writeFileSync(BERKAS_POSISI, JSON.stringify(posisi));
  for (const k of baru) mesin.proses(k);
}

console.log(JSON.stringify({ ts: new Date().toISOString(), event: 'log.collector.start', versi_aturan: aturan.versi }));
setInterval(() => {
  try {
    putaran();
    writeFileSync('/tmp/hidup', '');
  } catch (galat) {
    console.error('Agregator gagal membaca log:', galat.message);
  }
}, JEDA_MS);
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(0));
