# Dokumen Teknis Modul 12 - Pengujian Otomatis

Nama  : Razqa Azaki
NIM   : 105224046

## 1. Strategi Pengujian

R-Stay diuji dalam tiga lapisan. Uji unit memeriksa satu bagian kecil tanpa basis data. Uji integrasi memeriksa kerja sama kode dengan PostgreSQL. Uji end-to-end (E2E) menjalankan aplikasi di peramban seperti pengguna sungguhan.

### Tabel fitur inti

| Fitur | Unit | Integrasi | E2E | Skenario negatif |
| :--- | :--- | :--- | :--- | :--- |
| Masuk dan sesi | Pencatatan log keamanan dan pengalihan halaman | Batas percobaan masuk, keluar akun, ganti kata sandi | Penyewa dan admin masuk lewat formulir | Akun ditahan setelah 5 kali salah kata sandi |
| Kelola kamar | Aturan isian kamar dan aksi tambah, ubah, serta hapus | Data kamar tersimpan dan terbaca dari basis data | Admin menambah kamar, lalu kamar tampil di katalog | Tamu ditolak 401, penyewa ditolak 403 |
| Reservasi | Batas durasi sewa dan hak akses | Aturan pemesanan dan kepemilikan data | Penyewa mencoba membuka reservasi orang lain | Permintaan ditolak 403 tanpa menampilkan data pemilik |

### Alasan pemilihan lapisan

- **Masuk dan sesi** banyak diuji di lapisan integrasi. Jumlah percobaan yang salah dan sesi yang sudah dicabut disimpan di basis data, sehingga tiruan saja tidak cukup membuktikannya.
- **Kelola kamar** banyak diuji di lapisan unit. Aturan isiannya memiliki banyak kemungkinan, misalnya nama terlalu pendek atau harga terlalu murah, dan uji unit dapat memeriksanya dengan cepat.
- **Reservasi** memakai ketiga lapisan karena menyangkut harga, ketersediaan kamar, dan data pribadi. Kesalahan pada fitur ini paling merugikan pengguna.

Jumlah uji E2E sengaja dibuat sedikit karena lapisan ini paling lambat. E2E hanya dipakai untuk alur utama dan percobaan akses tidak sah.

## 2. Konfigurasi dan Data Uji

### Project Vitest

Berkas vitest.config.mts membagi pengujian menjadi dua project:

| Project | Isi | Basis data |
| :--- | :--- | :--- |
| unit | 13 berkas, 133 uji | Tidak dipakai, diganti tiruan |
| integrasi | 6 berkas, 56 uji | PostgreSQL khusus uji |

Pilihan fileParallelism: false membuat berkas uji berjalan bergantian. Semua uji integrasi memakai basis data yang sama. Jika berjalan bersamaan, satu berkas dapat menghapus data yang sedang dipakai berkas lain sehingga hasilnya tidak menentu.

### Basis data uji dan penjaganya

Pengujian memakai basis data produk_test, terpisah dari rstay_db yang dipakai saat pengembangan. Pemisahan ini penting karena beberapa uji mengosongkan tabel sebelum mulai.

Berkas tests/setup/penjaga-db.ts memeriksa DATABASE_URL sebelum uji integrasi berjalan. Pengujian langsung berhenti jika server basis data bukan di komputer sendiri atau namanya tidak berakhiran _test. Penjaga ini sudah dicoba dengan alamat rstay_db. Hasilnya, keenam berkas integrasi berhenti dengan pesan berikut dan tidak ada uji yang dijalankan:

```text
Error: Uji dihentikan: "rstay_db" di localhost bukan basis data uji.
```

### Fixture dan seed sintetis

- **Fixture:** setiap berkas integrasi membersihkan data lama, lalu menyiapkan sendiri akun dan kamar yang dibutuhkan. Dengan cara ini, keadaan awal setiap uji selalu diketahui.
- **Seed:** prisma/seed.ts mengisi 6 kamar, 1 akun penyewa, 1 akun admin, dan 1 reservasi sebelum E2E dimulai.
- **Keamanan data:** semua nama dan email adalah rekaan. Kata sandi akun uji dibuat acak dan disimpan di .env.test, yang tidak ikut masuk Git.

### Konfigurasi Playwright

| Bagian | Kegunaan |
| :--- | :--- |
| setup project | Masuk sekali sebagai penyewa dan sekali sebagai admin sebelum uji lain dimulai |
| storageState | Menyimpan sesi kedua akun agar tidak perlu masuk berulang kali. Uji tanpa login memakai sesi kosong |
| webServer | Membangun aplikasi versi produksi, lalu menjalankannya di port 3100 dengan basis data uji |

Folder penyimpanan sesi juga dikecualikan dari Git karena berisi cookie yang masih berlaku.

## 3. Hasil Vitest

Semua uji lulus.

**npm run test:unit** (keluaran lengkap: docs/bukti/uji-unit.txt)

```text
 ✓  unit  tests/api/v1-endpoints.test.ts (27 tests) 91ms
 ✓  unit  tests/actions/security-actions.test.ts (16 tests) 78ms
 ✓  unit  tests/crypto/public-key-receipt.test.ts (16 tests) 81ms
 ✓  unit  tests/lib/security-logger.test.ts (4 tests) 38ms
 ✓  unit  tests/actions/kamar-actions.test.ts (11 tests) 24ms
 ✓  unit  tests/eksternal/cuaca.test.ts (4 tests) 24ms
 ✓  unit  tests/lib/auth-client.test.ts (4 tests) 19ms
 ✓  unit  infra/logging/deteksi.test.mjs (16 tests) 14ms
 ✓  unit  tests/lib/pii.test.ts (5 tests) 6ms
 ✓  unit  tests/lib/skema.test.ts (12 tests) 7ms
 ✓  unit  tests/lib/tanggal.test.ts (5 tests) 6ms
 ✓  unit  tests/api/cuaca.test.ts (2 tests) 5ms
 ✓  unit  tests/actions/redirect.test.ts (11 tests) 3ms

 Test Files  13 passed (13)
      Tests  133 passed (133)
   Start at  15:51:35
   Duration  4.57s (transform 584ms, setup 0ms, import 2.36s, tests 396ms, environment 1ms)
```

**npm run test:integrasi** (keluaran lengkap: docs/bukti/uji-integrasi.txt)

```text
 ✓  integrasi  tests/api/status-bukti.test.ts (5 tests) 374ms

 Test Files  6 passed (6)
      Tests  56 passed (56)
   Start at  15:54:08
   Duration  8.02s (transform 366ms, setup 62ms, import 1.79s, tests 5.22s, environment 0ms)
```

### Bukti uji berubah merah

Dua pengaman dirusak secara bergantian untuk memastikan uji benar-benar dapat menemukan masalah. Setelah dicatat, kode dikembalikan seperti semula.

| Pengaman yang dirusak | Hasil | Uji yang gagal |
| :--- | :--- | :--- |
| Pemeriksaan peran admin di lib/api/auth.ts | 3 gagal, 130 lulus | Penyewa mengubah status reservasi, penyewa mengelola kamar, dan penyewa mengelola kunci tanda tangan |
| Pemeriksaan pemilik pada halaman API detail reservasi | 2 gagal, 131 lulus | Penyewa membaca dan menghapus reservasi milik orang lain |

Contoh pesan kegagalannya:

```text
AssertionError: expected 422 to be 403
```

Angka 422 berarti penyewa sudah melewati pemeriksaan peran dan baru berhenti karena isiannya salah. Seharusnya permintaan tersebut langsung ditolak dengan 403.

Keluaran lengkap tersimpan di docs/bukti/uji-merah-peran.txt dan docs/bukti/uji-merah-pemilik.txt.

## 4. Hasil Playwright

**npm run e2e** (keluaran lengkap: docs/bukti/uji-e2e.txt)

```text
Running 7 tests using 1 worker

  ✓  1 [setup] › e2e\auth.setup.ts:9:3 › masuk sebagai penyewa (3.1s)
  ✓  2 [setup] › e2e\auth.setup.ts:9:3 › masuk sebagai admin (827ms)
  ✓  3 [chromium] › e2e\akses.spec.ts:16:3 › tanpa login › halaman tambah kamar dialihkan ke /masuk (763ms)
  ✓  4 [chromium] › e2e\akses.spec.ts:21:3 › tanpa login › POST /api/v1/rooms ditolak 401 dan kamar tidak bertambah (224ms)
  ✓  5 [chromium] › e2e\akses.spec.ts:32:3 › sebagai penyewa › peran salah: POST /api/v1/rooms ditolak 403 (265ms)
  ✓  6 [chromium] › e2e\akses.spec.ts:39:3 › sebagai penyewa › reservasi milik orang lain ditolak 403 tanpa membocorkan data (487ms)
[WebServer] Penerbitan bukti reservasi gagal: RECEIPT_SIGNING_PRIVATE_KEY wajib dikonfigurasi di lingkungan produksi.
  ✓  7 [chromium] › e2e\kamar.spec.ts:5:1 › admin menambah kamar dan kamar tampil di katalog (2.3s)
[WebServer] cuaca: gagal TypeError

  7 passed (1.1m)
```

![Laporan HTML Playwright dengan 7 uji lulus](../screenshots/modul_12/laporan-playwright.png)

### Skenario akses tidak sah

| Permintaan | Akun | Status diharapkan | Status aktual | Pemeriksaan tambahan |
| :--- | :--- | :---: | :---: | :--- |
| Membuka halaman /katalog/tambah | Tanpa login | Dialihkan ke /masuk | Dialihkan ke /masuk | Alamat akhir diperiksa |
| POST /api/v1/rooms | Tanpa login | 401 | 401 | Kamar tidak bertambah |
| POST /api/v1/rooms | Penyewa | 403 | 403 | Kamar tidak bertambah |
| GET reservasi milik admin | Penyewa | 403 | 403 | Email pemilik tidak muncul |
| DELETE reservasi milik admin | Penyewa | 403 | 403 | Pemilik masih dapat membuka reservasinya |

**Alasan pemilihan status:**

- **401** dipakai ketika pengguna belum masuk, sehingga identitasnya belum diketahui.
- **403** dipakai ketika pengguna sudah dikenal, tetapi tidak berhak melakukan tindakan tersebut.
- **404** tidak dipakai untuk data milik orang lain. Kode 403 membuat percobaan akses terlihat jelas di log keamanan. Kekurangannya, pengguna dapat mengetahui bahwa nomor reservasi itu ada. Risikonya kecil karena nomor reservasi panjang dan sulit ditebak, serta isi datanya tidak ditampilkan.

## 5. Cakupan Kode dan Audit Dependensi

### Ringkasan cakupan

Laporan dibuat dengan npm run test:cakupan (keluaran lengkap: docs/bukti/cakupan.txt).

| Ukuran | Hasil | Batas minimal |
| :--- | :---: | :---: |
| Pernyataan | 81,98% | - |
| Percabangan | 65,89% | 60% |
| Fungsi | 86,70% | - |
| Baris | 83,34% | 70% |

### Bagian yang belum tercakup

| Berkas | Cakupan baris | Penjelasan |
| :--- | :---: | :--- |
| lib/layanan/kamar.ts | 0% | Mengambil data untuk halaman katalog. Halaman ini dibuka pada uji E2E, tetapi E2E tidak dihitung dalam laporan Vitest |
| actions/session.ts | 45,83% | Beberapa jalur pada formulir tambah kamar belum diuji di Vitest. Jalur berhasilnya sudah diperiksa melalui E2E |
| actions/room.ts | 68,10% | Hak akses serta tambah, ubah, dan hapus sudah diuji. Bagian yang tersisa berupa penanganan saat basis data gagal dan beberapa fungsi pendukung |
| lib/mockData.ts, lib/data.ts, lib/serverData.ts | 0% | Data contoh dari praktikum awal, bukan fitur inti |

Angka cakupan hanya menunjukkan baris yang pernah dijalankan, bukan jaminan bahwa kodenya benar. Karena itu, uji penolakan akses tetap menjadi prioritas.

### Audit dependensi

Perintah npm audit --omit=dev --audit-level=high memeriksa paket yang dipakai aplikasi saat berjalan. Hasilnya tersimpan di docs/bukti/audit-modul-12.txt.

```text
zod  <4.6.6
Severity: high
Zod can exhaust memory while validating oversized constrained collections
fix available via npm audit fix --force
Will install zod@4.6.7, which is a breaking change

1 high severity vulnerability
```

**Tindak lanjut untuk Zod:**

- **Risiko:** data berisi daftar yang sangat panjang dapat menghabiskan memori server.
- **Keputusan:** pembaruan ditunda. Zod 4 mengubah cara penulisan aturan validasi, sedangkan seluruh formulir dan API masih memakai Zod 3.
- **Pengaman sementara:** Nginx membatasi ukuran permintaan hingga 5 MB. Data kamar yang berisi daftar fasilitas dan gambar juga baru diperiksa Zod setelah pengguna terbukti sebagai admin.
- **Rencana:** memberi batas jumlah fasilitas dan gambar, lalu berpindah ke Zod 4 dalam pekerjaan terpisah.

Pemeriksaan semua paket, termasuk alat pengembangan, menemukan 31 kerentanan: 1 kritis, 5 tinggi, dan 25 sedang. Temuan kritis berasal dari cross-spawn. Empat temuan tinggi lainnya terkait dengan Prisma sebagai alat pengembangan. Kelimanya tidak muncul pada audit paket produksi. Perintah npm audit fix --force tidak dijalankan karena dapat memasang versi utama baru yang tidak cocok dengan proyek.

### Isi .github/dependabot.yml

Dependabot memeriksa pembaruan paket setiap minggu. Folder tujuannya /projek-kost karena package.json berada di sana.

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: /projek-kost
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
```

## 6. Kendala dan Penyelesaian

| Kendala | Penyelesaian |
| :--- | :--- |
| Cakupan percabangan awalnya 56,78%, di bawah batas 60% | Menambah uji untuk aksi kelola kamar, bukan menurunkan batasnya |
| Contoh modul memakai entitas Item, sedangkan R-Stay mengelola kamar dan reservasi | Skenario disesuaikan dengan fitur R-Stay tanpa mengubah tujuannya |
| Modul mengacu pada Vitest 5, sedangkan proyek memakai versi 4.1.12 | Versi lama dipertahankan. Pembagian project ditulis dengan pengaturan extends agar konfigurasi utama tetap terbawa |
| Kunci tanda tangan bukti reservasi belum diatur pada server uji | Muncul peringatan saat E2E, tetapi reservasi tetap tersimpan. Penandatanganan bukti sudah diuji terpisah di Vitest |

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity
- **Perintah utama:** membandingkan proyek dengan Modul 12, melengkapi pengujian yang belum ada, menjalankan uji, dan menyusun dokumen ini.
- **Bagian yang digunakan:** konfigurasi Vitest dan Playwright, penjaga basis data, uji aturan isian, uji aksi kelola kamar, tiga berkas E2E, konfigurasi Dependabot, serta naskah dokumen.
- **Cara memverifikasi:** seluruh uji dijalankan pada basis data uji dan keluarannya disimpan di docs/bukti. Pemeriksaan peran dan kepemilikan juga dirusak dengan sengaja. Uji berubah merah, lalu kode dikembalikan seperti semula.
