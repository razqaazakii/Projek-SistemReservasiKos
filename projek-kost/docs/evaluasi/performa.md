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
| A. Audit data lab | Lighthouse 13.9.1, mode Navigation, Chrome headless | 13 rute × Mobile dan Desktop × 3 ulangan, sebelum dan sesudah perbaikan ([lighthouse.md](../evaluation/lighthouse.md)) |
| B. Uji ulang rute yang berubah | Playwright 1.66.1 (Chromium), `PerformanceObserver` untuk LCP dan *layout-shift* | `/rooms/kost-001` dan `/rooms` × 3 ulangan pada kontainer produksi `https://localhost` |
| C. INP di URL publik | Data lapangan atau pengukuran interaksi di URL publik | **Belum dilakukan** (lihat bagian 6) |

Pengukuran B dilakukan karena halaman detail kamar berubah setelah audit A (bagian ulasan ditambahkan pada `v1.0`). Lighthouse tidak dipasang di proyek, dan menambah alat baru belum disetujui, sehingga uji ulang memakai Playwright yang sudah ada.

## 3. Kondisi

| Aspek | Pengukuran A | Pengukuran B |
| :--- | :--- | :--- |
| Tanggal | 28 Desember 2026 | 30 Desember 2026 |
| Kode | `praktikum/modul-12` setelah `9b51c2d` + Revisi 1–4 | `final/rilis-v1.0`, commit `314408a` |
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

Rincian per rute ada di [lighthouse.md](../evaluation/lighthouse.md), dan setiap pengukuran di [lighthouse-results.csv](../evaluation/lighthouse-results.csv).

### B. Uji ulang pada `v1.0`

| Rute | LCP ulangan 1 / 2 / 3 (ms) | LCP nilai tengah | CLS |
| :--- | :---: | :---: | :---: |
| `/rooms/kost-001` | 1208 / 688 / 596 | **688 ms** | 0 |
| `/rooms` | 700 / 556 / 292 | **556 ms** | 0 |

## 5. Interpretasi

| Metrik | Desktop | Mobile | Kesimpulan |
| :--- | :--- | :--- | :--- |
| LCP | Baik di semua rute (≤ 1,5 detik), termasuk halaman detail setelah ulasan ditambahkan (688 ms) | 2,6–3,7 detik di sebagian besar rute, sedikit di atas ambang 2,5 detik | Memenuhi di Desktop; belum memenuhi di emulasi Mobile |
| CLS | 0,000–0,003 | 0,000 | Memenuhi di semua rute setelah perbaikan |
| INP | Belum diukur | Belum diukur | TBT Desktop ≤ 64 ms menunjukkan beban skrip ringan, tetapi TBT bukan pengganti INP |

Penambahan bagian ulasan tidak menurunkan kecepatan halaman detail di Desktop: LCP tetap di bawah 1 detik dan tidak ada pergeseran tata letak, karena ulasan dirender di server bersama isi halaman.

## 6. Keterbatasan

- **INP belum diukur.** INP membutuhkan interaksi nyata di URL publik; aplikasi belum di-deploy. Pengukuran ditambahkan setelah URL publik tersedia.
- Pengukuran B bukan Lighthouse: tanpa emulasi Mobile dan tanpa pembatasan CPU/jaringan, sehingga angkanya hanya sebanding dengan kolom Desktop pengukuran A.
- Server, database, dan browser berjalan di laptop yang sama, dan nilai berubah-ubah antar ulangan (misalnya 1208 ms vs 596 ms pada ulangan pertama yang belum ter-*cache*).
- Pengukuran A dilakukan pada kode sebelum `v1.0`. Tampilan beberapa halaman kemudian diubah lagi pada 29–30 Desember (commit `c62c1dc`), dan hanya `/rooms` serta `/rooms/[id]` yang diukur ulang. Angka Lighthouse untuk rute lain perlu dibaca sebagai gambaran, bukan nilai akhir `v1.0`.

## 7. Daftar Perbaikan

| No | Temuan | Status |
| :-: | :--- | :--- |
| 1 | Ikon situs 1,5 MB | Diperbaiki (10 KB) |
| 2 | Isi halaman bergeser saat data dimuat (CLS hingga 0,397) | Diperbaiki (CLS ≤ 0,003) |
| 3 | Label formulir tidak terhubung dan kontras warna kurang | Diperbaiki (Accessibility 100) |
| 4 | LCP Mobile 2,6–3,7 detik | **Terbuka.** Arah perbaikan: perkecil gambar utama dan kurangi skrip klien di halaman awal |
| 5 | INP belum diukur | **Terbuka**, menunggu URL publik |
