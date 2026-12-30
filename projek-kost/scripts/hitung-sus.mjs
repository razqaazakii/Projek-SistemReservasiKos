// Menghitung skor System Usability Scale (SUS) dari jawaban responden.
//
// Pemakaian: node scripts/hitung-sus.mjs [berkas.csv]
// Bawaan: docs/evaluasi/sus-responden.csv
//
// Format CSV: baris pertama judul kolom, lalu satu baris per responden:
//   responden,p1,p2,p3,p4,p5,p6,p7,p8,p9,p10
//   R01,4,2,5,1,4,2,5,1,4,2
// Setiap jawaban bilangan bulat 1 (sangat tidak setuju) sampai 5 (sangat setuju).
// Kolom setelah p10 (misalnya peran atau tanggal) diabaikan.
//
// Rumus Brooke (1996): pernyataan ganjil (positif) bernilai jawaban - 1,
// pernyataan genap (negatif) bernilai 5 - jawaban; jumlahnya dikali 2,5.
import { readFileSync } from 'node:fs';

const berkas = process.argv[2] ?? 'docs/evaluasi/sus-responden.csv';

/** Skor SUS 0–100 untuk sepuluh jawaban 1–5. */
export function skorSus(jawaban) {
  if (jawaban.length !== 10) throw new Error(`butuh 10 jawaban, ada ${jawaban.length}`);
  const total = jawaban.reduce((jumlah, nilai, i) => {
    if (!Number.isInteger(nilai) || nilai < 1 || nilai > 5) {
      throw new Error(`jawaban p${i + 1} harus 1–5, bukan "${nilai}"`);
    }
    return jumlah + (i % 2 === 0 ? nilai - 1 : 5 - nilai);
  }, 0);
  return total * 2.5;
}

/** Tafsiran skor rata-rata menurut Bangor, Kortum, dan Miller (2009). */
export function tafsir(skor) {
  const peringkat = skor >= 85 ? 'Excellent' : skor >= 73 ? 'Good' : skor >= 52 ? 'OK' : skor >= 39 ? 'Poor' : 'Awful';
  const terima = skor >= 71 ? 'Acceptable' : skor >= 51 ? 'Marginal' : 'Not acceptable';
  const nilai = skor >= 81 ? 'A' : skor >= 74 ? 'B' : skor >= 68 ? 'C' : skor >= 51 ? 'D' : 'F';
  return { peringkat, terima, nilai };
}

function utama() {
  const baris = readFileSync(berkas, 'utf8')
    .split(/\r?\n/)
    .map((b) => b.trim())
    .filter((b) => b && !b.startsWith('#'));
  const data = baris.slice(1);
  if (data.length === 0) {
    console.error(`Belum ada jawaban responden di ${berkas}.`);
    process.exit(1);
  }

  const skor = data.map((b, n) => {
    const kolom = b.split(',').map((k) => k.trim());
    try {
      return { id: kolom[0], skor: skorSus(kolom.slice(1, 11).map(Number)) };
    } catch (e) {
      console.error(`Baris ${n + 2} (${kolom[0]}): ${e.message}`);
      process.exit(1);
    }
  });

  const nilai = skor.map((s) => s.skor);
  const rata = nilai.reduce((a, b) => a + b, 0) / nilai.length;
  const urut = [...nilai].sort((a, b) => a - b);
  const tengah = urut.length % 2 ? urut[(urut.length - 1) / 2] : (urut[urut.length / 2 - 1] + urut[urut.length / 2]) / 2;
  const sd = Math.sqrt(nilai.reduce((a, b) => a + (b - rata) ** 2, 0) / Math.max(nilai.length - 1, 1));
  const t = tafsir(rata);

  console.log('| Responden | Skor SUS |\n| :--- | ---: |');
  for (const s of skor) console.log(`| ${s.id} | ${s.skor.toFixed(1)} |`);
  console.log(`\nJumlah responden : ${nilai.length}`);
  console.log(`Rata-rata        : ${rata.toFixed(1)}`);
  console.log(`Median           : ${tengah.toFixed(1)}`);
  console.log(`Simpangan baku   : ${sd.toFixed(1)}`);
  console.log(`Rentang          : ${urut[0].toFixed(1)}–${urut.at(-1).toFixed(1)}`);
  console.log(`Tafsiran         : ${t.peringkat}, ${t.terima}, nilai ${t.nilai}`);
}

utama();
