# Evaluasi Fungsional dan Keamanan: R-Stay

| | |
| :--- | :--- |
| **Aplikasi** | R-Stay, sistem reservasi kos |
| **Penyusun** | Razqa Azaki - 105224046 |
| **Versi** | `v1.0` (1.0.0). Hasil versi awal disimpan di [Lampiran A](#lampiran-a-evaluasi-versi-awal) |
| **Lingkungan** | Node.js 24 (laptop penyusun v24.21.0, CI 24), PostgreSQL 16 (`postgres:16-alpine`), Next.js 16.4.6, Vitest 4.1.12, Jest 30.5.2, Playwright 1.66.1 |
| **Perintah** | `npm run uji:kripto` (skenario KR), `npm run test:run`, `npm run test:crypto`, `npm run e2e` |

## 1. Ringkasan

| | Versi awal | Sekarang |
| :--- | :-: | :-: |
| 25 skenario fungsional dan keamanan | 12 lulus, 13 gagal | 13 yang gagal sudah diperbaiki dan lulus uji ulang |
| 18 skenario kriptografi (KR), 12 di antaranya uji negatif | Belum ada | 18 lulus (100%) |
| 9 uji kritis kriptografi | Belum ada | 9 lulus |

Kedua belas skenario yang sudah lulus sejak awal tidak diulang secara manual. Perilakunya dijaga oleh uji otomatis di bagian 5.

## 2. Menjalankan uji kriptografi

Syaratnya Node.js 22 atau lebih baru dan Docker yang menyala. Tidak perlu `.env`:

```bash
npm ci
npm run uji:kripto
```

Perintah kedua membuat PostgreSQL sementara dan kunci acak, menjalankan semua uji, menampilkan hasil per skenario, lalu menghapus database itu. Kode keluarnya `0` hanya bila semua lulus. Lama uji 1 sampai 4 menit, tergantung laptop.

## 3. Skenario kriptografi

Kolom **Jenis** menandai uji fungsional dan uji negatif (masukan atau tindakan yang seharusnya ditolak). Kolom **Kritis** menandai uji kritis. ID-nya sama dengan yang tampil di terminal.

| ID | Skenario | Jenis | Kritis | Yang diharapkan | Hasil |
| :-- | :--- | :--- | :-: | :--- | :-: |
| KR-01 | Data terenkripsi dibuka kembali | Fungsional | Tidak | Isi sama persis | LULUS |
| KR-02 | Ciphertext, tag, atau nonce diubah, termasuk sapuan setiap bit, atau diganti teks biasa | Negatif: ciphertext dimodifikasi | Ya | Selalu ditolak | LULUS |
| KR-03 | Kunci salah atau tidak ada | Negatif: kunci salah | Ya | Ditolak, data tidak disimpan sebagai teks biasa | LULUS |
| KR-04 | Ciphertext dipindah ke pengguna, kolom, kamar, atau kunci lain | Negatif: konteks (AAD) berbeda | Ya | Ditolak karena AAD berbeda | LULUS |
| KR-05 | Teks yang sama dienkripsi dua kali | Fungsional | Tidak | Nonce dan ciphertext berbeda | LULUS |
| KR-06 | Masukan enkripsi cacat atau kosong | Negatif: masukan rusak | Tidak | Ditolak | LULUS |
| KR-07 | Hash kata sandi | Fungsional | Ya | scrypt dengan parameter yang didokumentasikan; sandi salah ditolak | LULUS |
| KR-08 | Akun lama dengan hash bcrypt login | Fungsional | Tidak | Hash diganti scrypt, sesi tetap sah | LULUS |
| KR-09 | Token sesi diubah, termasuk sapuan setiap karakter | Negatif: token dimodifikasi | Ya | Selalu ditolak | LULUS |
| KR-10 | Sesi dipakai setelah logout atau ganti sandi | Negatif: sesi yang dicabut dipakai ulang | Ya | Ditolak, juga setelah server dinyalakan ulang | LULUS |
| KR-11 | Bukti reservasi diterbitkan dan diverifikasi | Fungsional | Tidak | Tanda tangan sah, kunci privat tidak terkirim | LULUS |
| KR-12 | Isi atau tanda tangan bukti dipalsukan, termasuk sapuan 512 bit | Negatif: tanda tangan tidak sah | Ya | Selalu ditolak | LULUS |
| KR-13 | Kunci tanda tangan dirotasi | Fungsional | Tidak | Bukti lama tetap sah | LULUS |
| KR-14 | Bukti dari kunci yang dicabut | Negatif: kunci dicabut | Ya | Ditolak, juga setelah server dinyalakan ulang | LULUS |
| KR-15 | Bukti lama setelah reservasi batal atau dihapus | Negatif: status reservasi berubah | Tidak | Pemeriksa diberi tahu statusnya berubah | LULUS |
| KR-16 | Fungsi kunci dan bukti diakses tanpa hak atau dengan masukan salah | Negatif: akses tanpa hak | Ya | Ditolak `401`, `403`, `404`, `409`, `400`, atau `422` | LULUS |
| KR-17 | Log keamanan diperiksa | Negatif: rahasia di log | Tidak | Tidak memuat rahasia | LULUS |
| KR-18 | Pemeriksaan statis kode | Negatif: algoritma lemah | Tidak | Tidak ada MD5, SHA-1, DES, RC4, ECB, CBC, atau `Math.random` di kode keamanan | LULUS |

### Alasan uji kritis

Uji kritis dipilih dari yang bila gagal langsung meruntuhkan tujuan perlindungan.

| Tujuan | Uji kritis | Akibat bila gagal |
| :--- | :--- | :--- |
| Kerahasiaan dan keutuhan catatan reservasi serta data penghuni | KR-02, KR-03, KR-04 | Data pribadi terbaca atau berubah tanpa ketahuan |
| Keamanan akun | KR-07, KR-09, KR-10 | Akun orang lain, termasuk pengelola, bisa diambil alih |
| Keaslian bukti reservasi | KR-12, KR-14, KR-16 | Bukti palsu diterima sebagai dasar tagihan |

### Teknik tambahan dan keterbatasannya

| Teknik | Cakupan | Yang tidak dibuktikan |
| :--- | :--- | :--- |
| Sapuan bit | Semua bit nonce, tag, ciphertext, konteks, dan tanda tangan Ed25519 | Perubahan beberapa bit sekaligus. Sapuan juga tidak membuktikan AES, scrypt, atau Ed25519 itu sendiri aman |
| Mutasi isi | Setiap kolom bukti dan setiap karakter token sesi, satu nilai pengganti untuk masing-masing | Semua kemungkinan nilai lain |
| Pemeriksaan statis | Pola teks di `lib`, `actions`, dan `app/api` | Algoritma lemah di dalam pustaka, atau yang namanya disusun saat program berjalan |

Uji alur bukti memakai tabel kunci tiruan di memori. Penyimpanan kunci yang sebenarnya diuji terpisah terhadap PostgreSQL di [`key-storage.test.ts`](tests/crypto/key-storage.test.ts), termasuk pencabutan setelah server dinyalakan ulang dan rotasi bersamaan.

Kaitan tiap uji dengan kebutuhan, beserta risiko sisanya, ada di [docs/keterlacakan.md](docs/keterlacakan.md).

## 4. Temuan, perbaikan, dan uji ulang

Prioritas 1 dikerjakan lebih dulu karena menyangkut uji kritis versi awal.

| Temuan | Prioritas | Perbaikan | Uji ulang | Hasil |
| :--- | :-: | :--- | :--- | :-: |
| T-01 Satu kamar untuk dua penyewa | 1 | Kamar dikunci dalam transaksi database | F-09: persetujuan kedua `409`, juga saat bersamaan | LULUS |
| T-02 Pencabutan kunci hilang setelah restart | 1 | Status kunci disimpan di PostgreSQL | K-10 = KR-14 | LULUS |
| T-03 Kamar tetap penuh setelah dihapus | 1 | Ketersediaan dihitung dalam transaksi yang sama | F-10: kamar terbuka lagi lewat API dan dasbor | LULUS |
| T-04 Pesanan ganda | 1 | API dan formulir memakai satu layanan | F-08: pesanan kedua `409` | LULUS |
| T-05 Tanggal lampau diterima | 1 | Tanggal diperiksa di skema API | F-07: `422` | LULUS |
| T-06 Admin yang diturunkan masih punya akses | 2 | Peran dibaca dari database | K-12: ditolak di aksi, API, dan halaman | LULUS |
| T-07 Ganti sandi tidak mencabut sesi lain | 2 | Token diikat ke hash sandi | K-11 = KR-10 | LULUS |
| T-08 Token logout hidup lagi | 2 | Sesi yang dicabut disimpan di PostgreSQL | K-09 = KR-10 | LULUS |
| T-09 Bukti batal tetap dinyatakan sah | 2 | Status terkini ikut diperiksa | K-08 = KR-15 | LULUS |
| T-10 Login salah tidak dibatasi | 2 | Akun ditahan 15 menit setelah 5 kali gagal | K-07: `429` pada percobaan ke-6 | LULUS |
| T-11 Data penghuni tidak dibuat lewat API | 1 | Satu layanan untuk API dan dasbor | F-11: tepat satu data penghuni | LULUS |
| T-12 Migrasi tertinggal dari skema | 2 | Berkas migrasi dilengkapi | F-12: migrasi berhasil di database kosong setiap `uji:kripto` dijalankan; seeding diuji lewat `npm run db:uji` | LULUS |
| T-13 Email bisa ditebak dari waktu login | 3 | Hash tiruan dijalankan untuk email yang tidak terdaftar | K-13: uji memastikan scrypt tetap berjalan. Selisih waktu belum diukur ulang pada kode akhir | LULUS |
| T-14 Lima uji gagal karena tanggal | 3 | Tanggal uji dibuat relatif | Seluruh Vitest lulus | LULUS |

Uji fungsionalnya ada di [`reservation-rules.test.ts`](tests/api/reservation-rules.test.ts), [`login-limit.test.ts`](tests/api/login-limit.test.ts), [`session-and-ownership.test.ts`](tests/api/session-and-ownership.test.ts), dan [`receipt-status.test.ts`](tests/api/receipt-status.test.ts).

### Temuan baru selama perbaikan

| Temuan | Perbaikan | Uji ulang |
| :--- | :--- | :--- |
| Ciphertext berpanjang ganjil tetap bisa dibuka karena digit terakhir dibuang diam-diam | Format diperiksa ketat sebelum dekripsi | KR-06 |
| Penahanan akun (T-10) membuat peringatan kritis "akun diambil alih" tidak bisa muncul lagi | Ambang peringatan kritis disesuaikan menjadi 4 | `infra/logging/detection.test.mjs` |
| Catatan terenkripsi yang diganti teks biasa di database tetap ditampilkan | Teks biasa ditolak saat dibaca. Tes barunya gagal pada kode lama dan lulus pada kode baru | KR-02 |

Temuan kedua adalah contoh perbaikan yang memengaruhi kontrol lain, dan baru terlihat saat keduanya diperiksa bersama.

### Uji lama yang berubah

| Uji | Keputusan |
| :--- | :--- |
| Uji bcrypt di Jest (17 menjadi 14 tes) | Uji kata sandi pindah ke Vitest karena hash diganti scrypt. Pembacaan hash bcrypt lama tetap diuji (KR-07, KR-08) |
| Batas waktu tes Vitest | Dinaikkan dari 5 menjadi 30 detik karena satu uji scrypt sempat melewatinya saat memori laptop penuh. Isi pemeriksaannya tetap |
| Catatan lama yang belum terenkripsi tetap terbaca | Dibalik menjadi ditolak, karena perilaku itu membuka celah penggantian teks biasa |
| Peringatan kritis setelah 5 kegagalan | Uji lama dipertahankan, lalu ditambah kasus 4 kegagalan yang benar-benar bisa terjadi |

### Uji bahwa perbaikan tidak membuka kelemahan baru

- Penahanan akun tidak membedakan email terdaftar dan tidak terdaftar, serta tidak bisa dilewati dengan percobaan bersamaan.
- Penggantian hash bcrypt tidak menimpa sandi yang diganti pada saat bersamaan.
- Pembatalan dan persetujuan bersamaan tidak menghidupkan reservasi yang sudah batal.
- Bukti yang dipalsukan tidak membuka status reservasi atau data pribadi (KR-15).

## 5. Seluruh uji otomatis

| Pemeriksaan | Hasil |
| :--- | :--- |
| `npm run uji:kripto` | 18 dari 18 skenario, 9 dari 9 uji kritis, 89 dari 89 tes. Klon bersih tanpa `.env` dengan Docker lulus 18 dari 18 (30 Desember 2026, 79 detik), sebelum 6 tes terakhir ditambahkan. Klon bersih branch `revisi` commit `156c132` lulus 18 dari 18 skenario, 9 dari 9 kritis, dan 89 dari 89 tes (30 Desember 2026, 206 detik termasuk `npm ci`); Docker tidak menyala sehingga skrip memakai database uji dari `.env.test` |
| `npm run test:run` (Vitest) | 258 dari 258 lulus |
| `npm run test:crypto` (Jest) | 14 dari 14 lulus |
| `npm run e2e` (Playwright) | 26 dari 26 lulus (diulang 30 Desember 2026 setelah perbaikan login dan tautan) |
| TypeScript dan ESLint | Lulus |

Angka ini berasal dari kode sebelum rilis dan diulang pada tag `v1.0`.

# Lampiran A. Evaluasi Versi Awal

Bagian ini tidak diubah selain penomoran dan penanda jenis uji, supaya bisa dibandingkan dengan hasil akhir.

### A1. Ringkasan hasil

Dari 25 skenario, 12 lulus dan 13 gagal. Dari 8 uji kritis, 5 lulus dan 3 gagal.

| Kelompok | Jumlah | Lulus | Gagal |
| :--- | :-: | :-: | :-: |
| Fungsional (F) | 12 | 6 | 6 |
| Keamanan (K) | 13 | 6 | 7 |
| **Total** | **25** | **12** | **13** |

17 skenario adalah uji negatif, yaitu uji yang mengirim masukan atau tindakan yang seharusnya ditolak.

- **Yang sudah kuat:** login, perhitungan harga, pemisahan data antar penyewa, pembatasan hak admin, dan tanda tangan bukti reservasi.
- **Yang paling lemah:** aturan bisnis reservasi dan status keamanan yang hanya disimpan di memori server. Satu kamar bisa disetujui untuk dua penyewa, dan kunci yang sudah dicabut aktif lagi setelah server dinyalakan ulang.

### A2. Lingkungan dan cara uji

- Aplikasi dijalankan sebagai build produksi dari salinan kode commit versi awal, dengan PostgreSQL 18 sementara dan data sintetis. Database asli tidak dipakai.
- F-01 sampai F-11 dan K-01 sampai K-10 serta K-13 diuji dengan permintaan HTTP ke server, lalu isi database diperiksa.
- K-11 dan K-12 memanggil Server Action langsung terhadap PostgreSQL. Hanya cookie peramban yang ditiru. F-09 dan F-10 juga diulang dengan cara ini.
- F-12 dijalankan dengan prisma migrate deploy pada database kosong, lalu seeding.
- Akun uji: Penyewa A, Penyewa B, dan Admin.

**Batasan:** Nginx tidak dijalankan, sehingga batas laju login di proxy tidak ikut diuji. Tampilan di peramban juga belum diuji dengan klik langsung.

### A3. Skenario dan hasil

#### A3.1 Fungsional

| ID | Skenario | Jenis | Kritis | Hasil yang diharapkan | Hasil aktual | Status |
| :-- | :--- | :--- | :-: | :--- | :--- | :-: |
| F-01 | Melihat katalog, detail, paginasi, dan filter kamar | Fungsional | Tidak | Halaman `200`; data sesuai filter; kueri salah `400`; kamar tidak ada `404` | Sesuai. Filter Putri hanya berisi kamar Putri | LULUS |
| F-02 | Login tiga akun dan membuka profil | Fungsional | Tidak | `200`; cookie `HttpOnly`, `Secure`, `SameSite`; password tidak ikut terkirim | Sesuai | LULUS |
| F-03 | Memesan 3 bulan sambil mengirim `totalPrice: 1`, `status: CONFIRMED`, dan `userId` orang lain | Fungsional | Ya | Server menghitung sendiri: Rp1.750.000 × 3 − 5% = Rp4.987.500; status `PENDING`; pemilik tetap A | `201`, Rp4.987.500, `PENDING`, pemilik A | LULUS |
| F-04 | Admin menyetujui lalu membatalkan reservasi | Fungsional | Tidak | Kamar menjadi penuh, pemesan lain ditolak `409`, lalu tersedia lagi | Sesuai | LULUS |
| F-05 | Menerbitkan bukti digital, memverifikasi, lalu merotasi kunci | Fungsional | Tidak | Bukti `VALID`, dan bukti lama tetap `VALID` setelah rotasi | Sesuai | LULUS |
| F-06 | Durasi 0 dan 25 bulan, tanggal acak, kamar tidak ada, JSON rusak | Negatif | Tidak | Ditolak `422`, `404`, atau `400` | `422`, `422`, `422`, `404`, `400` | LULUS |
| F-07 | Memesan lewat API dengan tanggal masuk 1 Januari 2020 dan `null` | Negatif | Tidak | Ditolak `422`, sama seperti formulir | `201` untuk keduanya. Nilai `null` tersimpan sebagai 1 Januari 1970 | **GAGAL** |
| F-08 | Penyewa yang sama memesan kamar yang sama dua kali lewat API | Negatif | Tidak | Pesanan kedua ditolak `409`, sama seperti formulir | Keduanya `201`; ada 2 reservasi aktif | **GAGAL** |
| F-09 | Admin menyetujui dua penyewa untuk satu kamar | Negatif | Ya | Persetujuan kedua ditolak `409` | Keduanya berhasil, lewat API maupun aksi dasbor. Dua reservasi `CONFIRMED` di satu kamar | **GAGAL** |
| F-10 | Menghapus reservasi yang sudah `CONFIRMED` | Fungsional | Ya | Kamar tersedia lagi | Reservasi terhapus, tetapi kamar tetap penuh. Pemesan baru ditolak `409`. Terjadi di API dan aksi dasbor | **GAGAL** |
| F-11 | Admin menyetujui reservasi lewat API | Fungsional | Tidak | Data penghuni dibuat, sama seperti lewat dasbor | Lewat dasbor 1 baris `Penghuni`; lewat API 0 baris | **GAGAL** |
| F-12 | Memasang database kosong dari berkas migrasi | Fungsional | Tidak | Semua tabel terbentuk dan seeding berhasil | Seeding gagal: tabel `public.User` tidak ada | **GAGAL** |

#### A3.2 Keamanan

| ID | Skenario | Jenis | Kritis | Hasil yang diharapkan | Hasil aktual | Status |
| :-- | :--- | :--- | :-: | :--- | :--- | :-: |
| K-01 | Akses tanpa cookie, dengan cookie acak, dan dengan token yang perannya diubah menjadi ADMIN | Negatif | Ya | 401; halaman dasbor dialihkan ke /masuk | Semua 401; dasbor dialihkan | LULUS |
| K-02 | Penyewa B membaca, mengambil bukti, dan menghapus reservasi milik A | Negatif | Ya | 403, data A tetap ada | Semua 403; data tetap ada; daftar B hanya berisi miliknya | LULUS |
| K-03 | Penyewa menambah dan menghapus kamar, menyetujui pesanan sendiri, serta merotasi dan mencabut kunci | Negatif | Ya | 403 | Lima tindakan ditolak 403, dasbor dialihkan ke /rooms | LULUS |
| K-04 | Mengubah harga dan status pada bukti, memakai algoritma none, dan menandatangani dengan kunci lain | Negatif | Ya | Bukti ditolak | INVALID_SIGNATURE; algoritma none ditolak 422 | LULUS |
| K-05 | Memakai ulang token setelah logout | Negatif | Tidak | 401 | 401 selama server belum dinyalakan ulang (lihat K-09) | LULUS |
| K-06 | Injeksi SQL pada email, password, dan ID; membaca catatan langsung di database | Negatif | Tidak | Ditolak; catatan tidak terbaca | 422, 401, 400; catatan tersimpan terenkripsi | LULUS |
| K-07 | 30 kali login salah berturut-turut langsung ke aplikasi | Negatif | Tidak | Percobaan mulai dibatasi 429 | Semua 401, tanpa jeda atau penguncian akun | **GAGAL** |
| K-08 | Memverifikasi bukti CONFIRMED setelah reservasinya dibatalkan, lalu dihapus | Negatif | Tidak | Pemeriksa diberi tahu bahwa status sudah berubah | Tetap VALID tanpa peringatan | **GAGAL** |
| K-09 | Memakai token yang sudah logout setelah server dinyalakan ulang | Negatif | Tidak | 401 | 200, sesi hidup lagi | **GAGAL** |
| K-10 | Mencabut kunci tanda tangan, menyalakan ulang server, lalu memverifikasi bukti lama | Negatif | Ya | Tetap KEY_REVOKED | Sebelum restart KEY_REVOKED, sesudahnya VALID dan kunci active lagi. Bukti sah dari kunci hasil rotasi justru KEY_NOT_FOUND | **GAGAL** |
| K-11 | Mengganti password saat akun terbuka di perangkat lain | Negatif | Tidak | Sesi lain dicabut | Sesi lain tetap sah | **GAGAL** |
| K-12 | Menurunkan peran admin menjadi penyewa, lalu mengambil semua reservasi dengan sesi lama | Negatif | Tidak | Ditolak 403 | Berhasil, semua data reservasi terkirim | **GAGAL** |
| K-13 | Membandingkan waktu login gagal untuk email terdaftar dan tidak terdaftar | Negatif | Tidak | Waktunya hampir sama | Median 63,3 ms dan 5,1 ms (25 percobaan) | **GAGAL** |

#### A3.3 Pemeriksaan otomatis yang sudah ada

| Pemeriksaan | Hasil |
| :--- | :--- |
| Vitest | 115 dari 120 lulus, 5 gagal (lihat T-14) |
| Jest (kriptografi) | 17 dari 17 lulus |
| TypeScript, ESLint, dan build produksi | Lulus |

### A4. Daftar uji kritis dan alasannya

Sebuah uji disebut kritis bila kegagalannya langsung merugikan uang, membuat kamar salah dialokasikan, membuka data orang lain, atau meruntuhkan kontrol keamanan utama.

| ID | Uji kritis | Alasan | Hasil |
| :-- | :--- | :--- | :-: |
| F-03 | Harga dihitung server | Harga dari klien bisa dipalsukan sehingga pemilik kos rugi langsung | LULUS |
| F-09 | Satu kamar untuk satu penyewa | Ini janji utama sistem reservasi. Bila gagal, dua orang merasa berhak atas kamar yang sama | **GAGAL** |
| F-10 | Kamar kosong bisa dipesan lagi | Kamar kosong yang terlihat penuh menghilangkan pendapatan tanpa ada peringatan | **GAGAL** |
| K-01 | Sesi tidak bisa dipalsukan | Semua kontrol akses bergantung pada sesi | LULUS |
| K-02 | Data antar penyewa terpisah | Kebocoran data pribadi berdampak pada privasi pengguna dan kepercayaan | LULUS |
| K-03 | Fungsi admin hanya untuk admin | Penyewa bisa menyetujui pesanannya sendiri atau menghapus kamar | LULUS |
| K-04 | Bukti palsu ditolak | Bukti dipakai sebagai dasar tagihan dan hak sewa | LULUS |
| K-10 | Kunci yang dicabut tetap dicabut | Pencabutan adalah pertahanan terakhir saat kunci bocor. Bila batal sendiri, bukti palsu diterima lagi | **GAGAL** |

### A5. Temuan

| No | Temuan | Asal uji | Tingkat | Penyebab di kode |
| :-- | :--- | :-: | :-: | :--- |
| T-01 | Satu kamar bisa disetujui untuk dua penyewa | F-09 | Tinggi | PATCH di app/api/v1/reservations/[id]/route.ts dan updateReservationStatusAction tidak memeriksa reservasi CONFIRMED lain |
| T-02 | Pencabutan dan rotasi kunci hilang setelah restart | K-10 | Tinggi | Daftar kunci ada di memori. Kunci dari environment selalu dimuat sebagai active (lib/crypto/key-manager.ts:135) |
| T-03 | Kamar tetap penuh setelah reservasi yang disetujui dihapus | F-10 | Tinggi | DELETE dan deleteReservationAction tidak memanggil `sinkronkanKetersediaanKamar |
| T-04 | API menerima pesanan ganda | F-08 | Sedang | Pemeriksaan duplikat hanya ada di actions/booking.ts |
| T-05 | API menerima tanggal lampau dan null | F-07 | Sedang | z.coerce.date tanpa batas minimal (lib/skema.ts:91) |
| T-06 | Admin yang perannya diturunkan masih punya akses, paling lama 24 jam | K-12 | Sedang | Server Action dan proxy.ts membaca peran dari token, bukan database |
| T-07 | Ganti password tidak mencabut sesi lain | K-11 | Sedang | changePasswordDbAction hanya memperbarui hash |
| T-08 | Token yang sudah logout hidup lagi setelah restart | K-09 | Sedang | revokedSessionIds ada di memori (lib/session.ts:34) |
| T-09 | Bukti reservasi yang batal tetap dinyatakan valid | K-08 | Sedang | Verifikasi hanya memeriksa tanda tangan, bukan status terkini |
| T-10 | Aplikasi tidak membatasi login salah | K-07 | Sedang | Pembatasan hanya ada di Nginx dan berbasis alamat IP |
| T-11 | Persetujuan lewat API tidak membuat data penghuni | F-11 | Sedang | Pembuatan Penghuni hanya ada di aksi dasbor |
| T-12 | Berkas migrasi tertinggal dari skema | F-12 | Sedang | Hanya ada satu migrasi, tanpa tabel User dan Penghuni. README dan Docker memakai prisma db push, sehingga masalah ini tidak terlihat |
| T-13 | Email terdaftar bisa ditebak dari waktu respons | K-13 | Rendah | bcrypt.compare dilewati bila email tidak ada (auth/login/route.ts:37) |
| T-14 | 5 uji otomatis gagal karena tanggal kedaluwarsa | Vitest | Rendah | Data uji memakai tanggal tetap 2026-12-20 yang kini sudah lewat |

T-02, T-08, dan T-10 sebelumnya sudah dicatat sebagai keterbatasan di KEPUTUSAN.md dan docs/keamanan.md. Uji ini membuktikan dampaknya.

**Pola penyebab:**

1. API dan Server Action menulis aturan bisnis masing-masing, sehingga aturannya berbeda (T-04, T-05, T-11).
2. Status keamanan disimpan di memori atau token, bukan database (T-02, T-06, T-07, T-08).
3. Perubahan reservasi dan ketersediaan kamar tidak diproses sebagai satu kesatuan (T-01, T-03).

### A6. Rencana perbaikan

| Prioritas | Perbaikan | Temuan | Uji ulang dinyatakan lulus bila |
| :-: | :--- | :-: | :--- |
| 1 | Satukan aturan reservasi API dan Server Action dalam satu layanan. Persetujuan memakai transaksi database yang mengunci baris kamar | T-01, T-04, T-05, T-11 | F-07 422; F-08 dan F-09 409, F-11 membuat 1 penghuni |
| 1 | Hitung ulang ketersediaan kamar saat reservasi dihapus, dalam transaksi yang sama | T-03 | F-10: kamar tersedia dan bisa dipesan lagi |
| 1 | Simpan kunci publik dan status kunci di PostgreSQL. Kunci berstatus dicabut tidak boleh dimuat sebagai aktif | T-02 | K-10 tetap KEY_REVOKED, dan bukti dari kunci hasil rotasi tetap VALID |
| 2 | Simpan sesi di PostgreSQL, cabut semua sesi lain saat password diganti, dan baca peran dari database | T-06, T-07, T-08 | K-09 dan K-11 401, K-12 403 |
| 2 | Tampilkan status reservasi terkini pada hasil verifikasi bukti | T-09 | K-08 memberi peringatan bahwa reservasi sudah batal |
| 2 | Tambahkan pembatasan login per akun di aplikasi | T-10 | K-07 menghasilkan 429 |
| 2 | Buat migrasi yang sesuai dengan skema, lalu pakai prisma migrate deploy | T-12 | F-12 berhasil pada database kosong |
| 3 | Jalankan bcrypt dengan hash tiruan bila email tidak ada, dan pakai tanggal relatif pada data uji | T-13, T-14 | Selisih K-13 kecil; seluruh uji Vitest lulus |
