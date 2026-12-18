// Memutar ulang events.jsonl dengan berkas aturan tertentu, untuk membandingkan hasil sebelum dan sesudah tuning.
// node infra/logging/putar-ulang.mjs <events.jsonl> infra/logging/aturan/awal.json
import { readFileSync } from 'node:fs';
import { MesinDeteksi } from './mesin-deteksi.mjs';

const [, , berkasLog, berkasAturan] = process.argv;
if (!berkasAturan) {
  console.error('Pemakaian: node infra/logging/putar-ulang.mjs <events.jsonl> <aturan.json>');
  process.exit(2);
}
const mesin = new MesinDeteksi(JSON.parse(readFileSync(berkasAturan, 'utf8')), (a) => console.log(JSON.stringify(a)));
readFileSync(berkasLog, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map((b) => JSON.parse(b))
  .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
  .forEach((k) => mesin.proses(k));
