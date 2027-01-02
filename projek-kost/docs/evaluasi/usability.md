# Evaluasi Usability: System Usability Scale (SUS)

> **Status: menunggu data responden.** Bagian bertanda *(diisi penyusun)* dilengkapi setelah survei selesai. Angka di dokumen ini tidak boleh dikarang.

## 1. Metode

| Aspek | Keterangan |
| :--- | :--- |
| Instrumen | System Usability Scale (Brooke, 1996), versi bahasa Indonesia hasil adaptasi Sharfina dan Santoso (2016) |
| Skala | Likert 1–5: 1 = sangat tidak setuju, 5 = sangat setuju |
| Sasaran | Aplikasi `v1.0` di https://projek-sistem-reservasi-kos.vercel.app/ |
| Responden | *(diisi penyusun: jumlah dan kriteria, misalnya mahasiswa yang pernah mencari kos)*. Disarankan minimal 5 orang; makin banyak makin stabil |
| Data | Jawaban tanpa nama di [sus-responden.csv](sus-responden.csv). Tidak ada nama, NIM, email, atau nomor telepon |
| Perhitungan | `node scripts/hitung-sus.mjs` |

## 2. Prosedur

1. Responden membuka URL publik di perangkatnya sendiri dan login dengan akun penyewa uji yang diberikan penyusun (data sintetis).
2. Responden mengerjakan tugas berikut tanpa dibantu:
   1. Mencari kamar bertipe Putri dengan harga di bawah Rp 2.000.000.
   2. Membuka detail salah satu kamar dan membaca fasilitas serta ulasannya.
   3. Mengajukan reservasi 3 bulan untuk kamar yang tersedia.
   4. Melihat reservasi yang baru diajukan di halaman profil.
   5. Di halaman Reservasi Saya, menekan tautan **Cek keaslian bukti** pada reservasi tersebut, lalu memeriksa keaslian bukti reservasi.
3. Setelah selesai, responden mengisi 10 pernyataan SUS di bawah.
4. Penyusun menyalin jawaban ke `sus-responden.csv`, satu baris per responden, lalu menjalankan skrip.

## 3. Pernyataan SUS

| No | Pernyataan | Sifat |
| :-: | :--- | :-: |
| 1 | Saya berpikir akan menggunakan sistem ini lagi. | Positif |
| 2 | Saya merasa sistem ini rumit untuk digunakan. | Negatif |
| 3 | Saya merasa sistem ini mudah digunakan. | Positif |
| 4 | Saya membutuhkan bantuan dari orang lain atau teknisi dalam menggunakan sistem ini. | Negatif |
| 5 | Saya merasa fitur-fitur sistem ini berjalan dengan semestinya. | Positif |
| 6 | Saya merasa ada banyak hal yang tidak konsisten (tidak serasi) pada sistem ini. | Negatif |
| 7 | Saya merasa orang lain akan memahami cara menggunakan sistem ini dengan cepat. | Positif |
| 8 | Saya merasa sistem ini membingungkan. | Negatif |
| 9 | Saya merasa tidak ada hambatan dalam menggunakan sistem ini. | Positif |
| 10 | Saya perlu membiasakan diri terlebih dahulu sebelum menggunakan sistem ini. | Negatif |

Skor per responden: pernyataan ganjil bernilai jawaban − 1, pernyataan genap bernilai 5 − jawaban, lalu jumlahnya dikali 2,5. Hasilnya 0–100. Skor ini bukan persentase.

## 4. Hasil

*(diisi penyusun: tempel keluaran `node scripts/hitung-sus.mjs`)*

| Ukuran | Nilai |
| :--- | :--- |
| Jumlah responden | *(diisi)* |
| Rata-rata skor SUS | *(diisi)* |
| Median | *(diisi)* |
| Simpangan baku | *(diisi)* |
| Rentang | *(diisi)* |

## 5. Interpretasi

Skor rata-rata ditafsirkan dengan skala Bangor, Kortum, dan Miller (2009). Rata-rata umum SUS sekitar 68.

| Skor | Peringkat kata sifat |
| :--- | :--- |
| ≥ 85 | Excellent |
| 73–84 | Good |
| 52–72 | OK |
| 39–51 | Poor |
| < 39 | Awful |

| Skor | Penerimaan | | Skor | Nilai huruf |
| :--- | :--- | --- | :--- | :-: |
| ≥ 71 | Acceptable | | ≥ 81 | A |
| 51–70 | Marginal | | 74–80 | B |
| < 51 | Not acceptable | | 68–73 | C |
| | | | 51–67 | D |
| | | | < 51 | F |

*(diisi penyusun: posisi skor R-Stay pada tabel, pernyataan dengan skor terendah, dan keluhan responden saat mengerjakan tugas)*

## 6. Keterbatasan

- Responden dipilih penyusun sendiri (*convenience sampling*), sehingga hasilnya belum mewakili semua calon penyewa.
- Jumlah responden kecil, sehingga rata-rata bisa berubah besar bila ada satu responden ekstrem.
- Responden memakai akun uji dan data sintetis, bukan pengalaman menyewa kos sungguhan.
- Peran pengelola (`ADMIN`) tidak dievaluasi karena akunnya tidak dibagikan kepada responden.

## 7. Temuan dan Perbaikan

*(diisi penyusun: masalah usability dari survei, prioritas, dan perbaikannya)*

| No | Temuan | Prioritas | Perbaikan |
| :-: | :--- | :-: | :--- |
| | | | |
