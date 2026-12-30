# Evaluasi Performa R-Stay `v1.0`

## 1. Tujuan dan Target

Mengukur kecepatan tampil dan kestabilan tata letak halaman R-Stay terhadap ambang *Core Web Vitals* kategori "baik":

| Metrik | Ambang baik | Arti |
| :--- | :---: | :--- |
| LCP (*Largest Contentful Paint*) | ≤ 2,5 detik | Waktu sampai elemen terbesar tampil |
| INP (*Interaction to Next Paint*) | ≤ 200 ms | Kecepatan halaman merespons interaksi |
| CLS (*Cumulative Layout Shift*) | ≤ 0,1 | Seberapa banyak isi halaman bergeser |

## 2. Metode dan Alat

| Pengukuran | Alat | Cakupan |
| :--- | :--- | :--- |
| A. Audit data lab | Lighthouse 13.9.1, mode Navigation, Chrome headless | 13 rute × Mobile dan Desktop × 3 ulangan, sebelum dan sesudah perbaikan ([lighthouse.md](lighthouse.md)) |
| B. Uji ulang rute yang berubah | Playwright 1.66.1 (Chromium), `PerformanceObserver` untuk LCP dan *layout-shift* | `/rooms/kost-001` dan `/rooms` × 3 ulangan pada kontainer produksi `https://localhost` |
| C. Lighthouse di URL publik | Lighthouse 13.9.1 lewat `npx` (tidak dipasang di proyek), mode Navigation, Chrome 159 headless | 6 rute publik × Mobile dan Desktop × 3 ulangan pada `v1.0` di Vercel |
| D. INP di URL publik | Playwright 1.66.1 (Chromium) dan *Event Timing API* (`PerformanceObserver`, ambang 16 ms) | 3 rute × Desktop dan Mobile (emulasi Moto G4, CPU 4× lebih lambat) × 3 ulangan; interaksi: mengetik, memilih saringan, mengisi formulir |

Pengukuran B dilakukan karena halaman detail kamar berubah setelah audit A (bagian ulasan ditambahkan pada `v1.0`). Pengukuran C dan D dilakukan setelah aplikasi di-deploy, pada kode `v1.0` yang sama dengan rilis (deployment dari commit `e2eb841`). Semua angka adalah **data lab**, bukan pengalaman pengguna nyata.

## 3. Kondisi

| Aspek | Pengukuran A | Pengukuran B |
| :--- | :--- | :--- |
| Tanggal | 28 Desember 2026 | 30 Desember 2026 |
| Kode | `praktikum/modul-12` setelah `9b51c2d` + Revisi 1–4 | `final/rilis-v1.0`, commit `166d1f4` |
| Server | `next build` standalone di `http://localhost:3200` | Kontainer `rstay-web` di belakang Nginx (`https://localhost`, HTTP/2, TLS) |
| Perangkat | Emulasi Mobile dan Desktop Lighthouse | Desktop 1350 × 940, tanpa pembatasan CPU atau jaringan |
| Komputer | ASUS Vivobook X1404VA, Intel Core i3-1315U, RAM 8 GB, Windows 11 | Sama |
| Data | `produk_test`, data sintetis | `rstay_db` di Docker, data sintetis |

## 4. Data

### A. Lighthouse (nilai tengah 3 ulangan, sesudah perbaikan)

| Rentang 13 rute | Mobile | Desktop |
| :--- | :---: | :---: |
| Performance | 80–90 | 95–100 |
| Accessibility | 100 | 100 |
| Best Practices | 96–100 | 96–100 |
| SEO | 100 | 100 |
| LCP | 0,8–3,7 detik | 0,3–1,5 detik |
| CLS tertinggi | 0,000 | 0,003 |
| TBT | 149–676 ms | 2–64 ms |

Rincian per rute ada di [lighthouse.md](lighthouse.md), dan setiap pengukuran di [lighthouse-results.csv](lighthouse-results.csv).

### B. Uji ulang pada `v1.0` (kontainer lokal)

| Rute | LCP ulangan 1 / 2 / 3 (ms) | LCP nilai tengah | CLS |
| :--- | :---: | :---: | :---: |
| `/rooms/kost-001` | 1208 / 688 / 596 | **688 ms** | 0 |
| `/rooms` | 700 / 556 / 292 | **556 ms** | 0 |

### C. Lighthouse di URL publik (nilai tengah 3 ulangan, 30 Desember 2026)

Sasaran https://projek-sistem-reservasi-kos.vercel.app, fungsi Vercel di `sin1`, database Neon `ap-southeast-1`, diukur dari laptop yang sama dengan pengukuran A melalui jaringan rumah.

| Rute | Mode | Perf | A11y | BP | SEO | LCP (s) | CLS | TBT (ms) |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| `/` | Desktop | 90 | 100 | 100 | 100 | 0,7 | 0,000 | 96 |
| `/` | Mobile | 87 | 100 | 100 | 100 | 2,6 | 0,000 | 410 |
| `/rooms` | Desktop | 100 | 100 | 100 | 100 | 0,4 | 0,000 | 24 |
| `/rooms` | Mobile | 92 | 100 | 100 | 100 | 2,3 | 0,026 | 340 |
| `/rooms/kost-001` | Desktop | 100 | 100 | 100 | 100 | 0,4 | 0,000 | 28 |
| `/rooms/kost-001` | Mobile | 92 | 100 | 100 | 100 | 1,7 | 0,000 | 319 |
| `/login` | Desktop | 100 | 100 | 100 | 100 | 0,5 | 0,000 | 26 |
| `/login` | Mobile | 89 | 100 | 100 | 100 | 2,2 | 0,000 | 386 |
| `/register` | Desktop | 100 | 100 | 100 | 100 | 0,5 | 0,000 | 27 |
| `/register` | Mobile | 91 | 100 | 100 | 100 | 2,1 | 0,000 | 341 |
| `/verifikasi-bukti` | Desktop | 100 | 100 | 96 | 100 | 0,3 | 0,003 | 17 |
| `/verifikasi-bukti` | Mobile | 91 | 100 | 96 | 100 | 1,0 | 0,000 | 366 |

Setiap ulangan: [lighthouse-vercel-20261230.csv](bukti/lighthouse-vercel-20261230.csv).

### D. INP di URL publik (30 Desember 2026)

| Rute | Interaksi | Desktop, ulangan 1 / 2 / 3 (ms) | Mobile, ulangan 1 / 2 / 3 (ms) |
| :--- | :--- | :-: | :-: |
| `/rooms` | Mengetik kata kunci, memilih tipe, harga, dan urutan | 64 / 64 / 64 | 48 / 48 / 64 |
| `/verifikasi-bukti` | Mengetik di kotak JSON bukti | 40 / 48 / 48 | 48 / 48 / 40 |
| `/login` | Mengisi email dan kata sandi | 32 / 32 / 24 | 40 / 40 / 32 |

INP per kunjungan diambil dari interaksi terlama, karena tiap kunjungan berisi kurang dari 50 interaksi. Data mentah: [inp-vercel-20261230.csv](bukti/inp-vercel-20261230.csv).

## 5. Interpretasi

| Metrik | Desktop | Mobile | Kesimpulan |
| :--- | :--- | :--- | :--- |
| LCP | Baik di semua rute (≤ 1,5 detik pada pengukuran A, ≤ 0,7 detik di URL publik) | Pengukuran A: 2,6–3,7 detik. Di URL publik: 1,0–2,3 detik, kecuali beranda 2,6 detik | Memenuhi di Desktop. Di Mobile, 5 dari 6 rute publik memenuhi; beranda sedikit di atas ambang |
| CLS | 0,000–0,003 | 0,000 | Memenuhi di semua rute setelah perbaikan |
| INP | 24–64 ms | 32–64 ms dengan CPU 4× lebih lambat | Memenuhi (≤ 200 ms) di semua interaksi yang diuji |

Penambahan bagian ulasan tidak menurunkan kecepatan halaman detail di Desktop: LCP tetap di bawah 1 detik dan tidak ada pergeseran tata letak, karena ulasan dirender di server bersama isi halaman.

## 6. Keterbatasan

- **INP adalah data lab**, dari interaksi skrip Playwright di satu laptop, bukan data lapangan pengguna nyata (misalnya laporan Chrome UX). Interaksi yang memicu navigasi atau login tidak diukur, dan durasi dibulatkan browser ke kelipatan 8 ms.
- Pengukuran C dan D hanya mencakup rute yang bisa dibuka tanpa login; profil dan dasbor pengelola tidak diukur di URL publik agar tidak menulis data ke database produksi.
- Jaringan rumah ikut memengaruhi angka di URL publik. Selama pengukuran sempat terjadi gangguan sesaat (satu permintaan `/rooms` lewat `curl` butuh 17,6 detik, dan `google.com` 3 detik), sehingga yang dilaporkan adalah nilai tengah 3 ulangan.
- Pengukuran B bukan Lighthouse: tanpa emulasi Mobile dan tanpa pembatasan CPU/jaringan, sehingga angkanya hanya sebanding dengan kolom Desktop pengukuran A.
- Server, database, dan browser berjalan di laptop yang sama, dan nilai berubah-ubah antar ulangan (misalnya 1208 ms vs 596 ms pada ulangan pertama yang belum ter-*cache*).
- Pengukuran A dilakukan pada kode sebelum `v1.0`. Tampilan beberapa halaman kemudian diubah lagi pada 29–30 Desember (commit `1997744`), dan hanya `/rooms` serta `/rooms/[id]` yang diukur ulang. Angka Lighthouse untuk rute lain perlu dibaca sebagai gambaran, bukan nilai akhir `v1.0`.

## 7. Daftar Perbaikan

| No | Temuan | Status |
| :-: | :--- | :--- |
| 1 | Ikon situs 1,5 MB | Diperbaiki (10 KB) |
| 2 | Isi halaman bergeser saat data dimuat (CLS hingga 0,397) | Diperbaiki (CLS ≤ 0,003) |
| 3 | Label formulir tidak terhubung dan kontras warna kurang | Diperbaiki (Accessibility 100) |
| 4 | LCP Mobile 2,6–3,7 detik | **Sebagian.** Di URL publik 5 dari 6 rute ≤ 2,3 detik; beranda masih 2,6 detik. Arah perbaikan: perkecil gambar utama dan kurangi skrip klien di beranda |
| 5 | INP belum diukur | **Ditutup.** Diukur di URL publik: 24–64 ms |
| 6 | Best Practices 96 di `/verifikasi-bukti`: konsol mencatat `401` dari `GET /api/v1/auth/me` saat pengunjung belum login | **Terbuka, prioritas rendah.** Respons 401 memang benar untuk tamu; perbaikannya memeriksa sesi tanpa menimbulkan galat di konsol |
