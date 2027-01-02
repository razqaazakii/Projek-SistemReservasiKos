# Sistem Reservasi Kos - Dokumentasi Proyek

## R-Stay `v1.0`

R-Stay adalah aplikasi web untuk mencari kamar kos, mengajukan reservasi sewa bulanan, dan memberi ulasan, serta untuk mengelola kamar, reservasi, dan penghuni bagi pemilik kos. Rilis `v1.0` dipakai bersama untuk mata kuliah Pengembangan Aplikasi Web, Keamanan dan Komputasi Siber, serta Kriptografi.

| Aspek | Keterangan |
| :--- | :--- |
| Versi | `v1.0` (tag Git `v1.0`) |
| URL publik | https://projek-sistem-reservasi-kos.vercel.app/ |
| Teknologi | Next.js 16, React 19, PostgreSQL 16, Prisma 7, Nginx, Docker Compose |
| Kontrak API | [docs/api/openapi.yaml](./docs/api/openapi.yaml) (OpenAPI 3.1, versi `1.0.0`) |
| CI | [.github/workflows/ci.yml](../.github/workflows/ci.yml): lint, pemeriksaan tipe, Vitest, Jest, dan build |

### Masalah dan pengguna

| Pengguna | Masalah | Yang disediakan R-Stay |
| :--- | :--- | :--- |
| Calon penyewa (mahasiswa atau pekerja) | Informasi kos tersebar di grup pesan tanpa harga, fasilitas, dan ketersediaan yang pasti (M-01) | Katalog dengan pencarian dan saringan tipe serta harga (KEB-01, KEB-02) |
| Calon penyewa | Pemesanan lewat chat tanpa bukti tertulis; nominal bisa berubah (M-02) | Reservasi dengan harga dihitung server dan bukti reservasi bertanda tangan Ed25519 (KEB-06) |
| Pemilik atau pengelola kos (`ADMIN`) | Data kamar, pemesanan, dan penghuni dicatat manual; terjadi pemesanan ganda (M-03) | Dasbor pengelola kamar dan reservasi; satu kamar hanya satu reservasi disetujui (KEB-03 s.d. KEB-06) |
| Calon penyewa | Tidak ada ulasan yang bisa dipercaya (M-04) | Ulasan hanya dari penyewa dengan reservasi `CONFIRMED` (KEB-07) |

Tujuan perlindungan utama: kerahasiaan dan keutuhan data penghuni serta catatan reservasi, keamanan akun, dan keaslian bukti reservasi. Aktor, prioritas, dan kriteria penerimaan lengkap ada di [docs/kebutuhan.md](./docs/kebutuhan.md).

### Dokumen utama

| Dokumen | Isi |
| :--- | :--- |
| [docs/kebutuhan.md](./docs/kebutuhan.md) | Masalah pengguna, aktor, prioritas, dan kriteria penerimaan KEB-01 sampai KEB-07 |
| [docs/arsitektur.md](./docs/arsitektur.md) | Arsitektur, keputusan rancangan, dan kontrak antarmuka |
| [docs/keterlacakan.md](./docs/keterlacakan.md) | Kebutuhan → fitur → kriptografi → kontrol → uji → hasil |
| [docs/evaluasi/](./docs/evaluasi/) | Evaluasi fungsionalitas, performa, dan keamanan |
| [security/final/](./security/final/) | Izin dan hasil pentest, kebijakan keamanan, MITRE ATT&CK |
| [KEPUTUSAN.md](./KEPUTUSAN.md), [EVALUASI.md](./EVALUASI.md) | Keputusan dan evaluasi kriptografi |
| [CHANGELOG.md](./CHANGELOG.md), [AI_LOG.md](./AI_LOG.md) | Riwayat perubahan dan catatan penggunaan AI |
| [docs/folder-structure.md](./docs/folder-structure.md) | Struktur folder dan berkas repositori |

### Cara memasang

Prasyarat: Git, Node.js 22 atau lebih baru (CI memakai 24), Docker yang menyala, dan PostgreSQL lokal untuk uji integrasi.

```bash
git clone https://github.com/razqaazakii/Projek-SistemReservasiKos.git
cd Projek-SistemReservasiKos
git checkout v1.0
cd projek-kost
npm ci
npx prisma generate
```

### Pengujian

Dijalankan dari klon bersih `v1.0` di folder `projek-kost`. Skenario, hasil, uji kritis, dan uji ulang ada di [EVALUASI.md](./EVALUASI.md).

```bash
# Semua uji kriptografi tanpa .env (database dan kunci sementara dibuat otomatis)
npm run uji:kripto

# Uji unit dan integrasi: salin .env.test.example ke .env.test, isi DATABASE_URL
# ke database lokal yang namanya berakhiran _test, lalu:
npm run db:test
npm run test:run
npm run test:crypto
npx tsc --noEmit
npm run lint
npm run build
```

### Cara menjalankan

#### Docker (deployment lokal)

1. Salin `.env.example` menjadi `.env`, lalu isi setiap kunci. Kunci 32 byte dibuat dengan `npm run generate:key`, dan kunci tanda tangan bukti reservasi dengan `npm run generate:signing-key`. Compose menolak berjalan bila kunci wajib kosong.
2. Buat sertifikat TLS lokal: `bash infra/tls/generate-cert.sh`.
3. Siapkan database dan data contoh: `docker compose --profile setup run --rm setup`.
4. Jalankan layanan: `docker compose up -d`, lalu buka `https://localhost`. Peringatan sertifikat muncul karena sertifikatnya *self-signed*.

Hanya Nginx yang membuka port ke host (80 dialihkan ke 443). Rincian jaringan dan kontainer ada di [docs/arsitektur.md](./docs/arsitektur.md#35-kontainer-docker).

#### Deployment produksi (Vercel dan Neon)

| Aspek | Keterangan |
| :--- | :--- |
| URL | https://projek-sistem-reservasi-kos.vercel.app/ (HTTPS dan HSTS dari Vercel) |
| Aplikasi | Vercel, *Root Directory* `projek-kost`, branch produksi `final/rilis-v1.0` |
| Region fungsi | `sin1` (Singapura), dipatok di [vercel.json](./vercel.json) |
| Basis data | Neon PostgreSQL, region `ap-southeast-1` (Singapura) |
| Koneksi basis data | Aplikasi memakai alamat *pooler* Neon (host berakhiran `-pooler`) dengan `sslmode=verify-full`; migrasi memakai alamat langsung |

Langkah konfigurasi:

1. Buat project Neon di region `ap-southeast-1`. Dari menu **Connect**, salin dua alamat: alamat langsung dan alamat dengan *Connection pooling* aktif.
2. Terapkan migrasi dan data contoh dari laptop dengan alamat **langsung** (bukan *pooler*):
   ```bash
   DATABASE_URL="<alamat langsung Neon>" npx prisma migrate deploy
   DATABASE_URL="<alamat langsung Neon>" npm run seed
   ```
3. Impor repositori ke Vercel dengan *Root Directory* `projek-kost`.
4. Isi *Environment Variables* (Production) sesuai [.env.example](./.env.example): `DATABASE_URL` (alamat *pooler*), `SESSION_SECRET`, `PRODUCT_ENCRYPTION_KEY`, `CRYPTO_PEPPER`, `ADMIN_REGISTRATION_KEY`, `RECEIPT_SIGNING_PRIVATE_KEY`, `RECEIPT_SIGNING_KEY_ID`, `NEXT_PUBLIC_APP_URL` (URL Vercel), dan `CUACA_API_URL`. Nilainya tidak pernah disimpan di repositori.
5. Push ke branch produksi. Vercel membangun dan men-deploy ulang otomatis.

Perbedaan dengan deployment Docker lokal di atas:

| Kontrol | Docker lokal | Vercel |
| :--- | :--- | :--- |
| TLS dan HSTS | Nginx (`infra/nginx/`), TLS 1.2/1.3 | Diatur Vercel |
| Batas laju login per IP | Nginx, 5 POST per menit | Tidak ada; yang berlaku penahanan akun 15 menit setelah 5 kali gagal di aplikasi |
| Firewall dan pemindaian port | `infra/firewall/ufw-rules.sh` | Diatur Vercel; hanya HTTPS yang terbuka |
| Log keamanan | `lib/security-logger.ts` ke `rstay-log` | `lib/security-logger.ts` ke *Runtime Logs* Vercel |
| Aturan deteksi dan peringatan | `infra/logging/` (RULE-001 s.d. RULE-005) | Tidak berjalan |
| Backup dan pemulihan | `scripts/backup-db.sh`, `scripts/restore-drill.sh` | Fitur pemulihan Neon |

Karena itu, bukti uji jaringan, deteksi, dan pemulihan KKS berasal dari deployment Docker lokal, sedangkan uji fungsi di URL publik tercatat di [docs/evaluasi/](./docs/evaluasi/).

### Akun uji sintetis

Data contoh membuat dua akun sintetis. Keduanya bukan milik orang sungguhan.

| Peran | Email | Kata sandi |
| :--- | :--- | :--- |
| Penyewa | `ahmad.fauzi@sintetis.ac.id` | Nilai `SEED_PENYEWA_PASSWORD` di `.env` |
| Pengelola (`ADMIN`) | `admin@rstay.internal` | Nilai `SEED_ADMIN_PASSWORD` di `.env` |

Bila kedua variabel itu kosong, seed membuat kata sandi acak dan mencetaknya sekali di terminal. Kata sandi tidak pernah disimpan di repositori.

### Keterbatasan

Rincian dampak, alasan, dan arah perbaikan setiap butir ada di [docs/keterlacakan.md](./docs/keterlacakan.md) bagian 5.

| Jenis | Keterbatasan |
| :--- | :--- |
| Diketahui, belum ditangani | Enkripsi kolom belum terikat ke ID reservasi (RS-01); backup memakai AES-CBC tanpa autentikasi (RS-02); lalu lintas antar-container tidak dienkripsi (RS-03); semua kunci berada di `.env` server yang sama, belum di KMS (RS-04); `PRODUCT_ENCRYPTION_KEY` belum bisa dirotasi otomatis (RS-05); nama, email, dan telepon tersimpan sebagai teks biasa (RS-06); verifikasi bukti membandingkan status, bukan harga atau tanggal terkini (RS-07) |
| Di luar model ancaman | Server atau akun pengelola yang sudah dikuasai penyerang (RS-08); perangkat pengguna yang terkena malware (RS-09); komputer kuantum skala besar yang dapat memalsukan Ed25519 (RS-10) |
| Batas pengujian | Uji membuktikan pemakaian pustaka, bukan keamanan algoritmanya (RS-11); pemeriksaan statis hanya mencakup `lib`, `actions`, dan `app/api` (RS-12); selisih waktu respons login hanya diukur dengan sampel kecil (RS-13) |
| Deployment | Di Vercel, batas laju per IP Nginx, aturan deteksi, dan backup skrip tidak berjalan (lihat tabel perbedaan di atas) |

### Kontribusi

R-Stay memberi calon penyewa dan pengelola kos satu tempat untuk katalog, reservasi, dan ulasan, dengan bukti reservasi yang keasliannya dapat diperiksa siapa pun tanpa akun.

| Kejadian | Tanpa R-Stay (chat dan catatan manual) | R-Stay `v1.0` | Bukti uji |
| :--- | :--- | :--- | :--- |
| Nominal pada bukti reservasi diubah | Tidak terlihat | Ditolak `INVALID_SIGNATURE` | KR-12 |
| Bukti dibuat dengan kunci yang sudah dicabut | Tidak ada mekanisme | Ditolak, juga setelah server dinyalakan ulang | KR-14 |
| Salinan database bocor | Data penghuni dan catatan terbaca | NIK dan catatan berupa ciphertext AES-256-GCM; sandi berupa hash scrypt | KR-02, KR-03, KR-04, KR-07 |
| Token sesi diubah atau dipakai setelah logout | — | Ditolak | KR-09, KR-10 |
| Dua penyewa disetujui untuk kamar yang sama | Pemesanan ganda | Hanya satu yang bisa disetujui, juga saat bersamaan; pesanan ganda dari penyewa yang sama ditolak `409` | `tests/api/reservation-rules.test.ts` (F-08, F-09) |
| Ulasan dari orang yang tidak pernah menyewa | Tidak bisa dibedakan | Ditolak `403` | `tests/api/reviews.test.ts` |

### Sumber dan alat bantu

- Pustaka: Next.js, React, Prisma, `pg`, Zod, React Hook Form, lucide-react, dan Tailwind CSS. Versi dan lisensinya ada di [ATTRIBUTION.md](./ATTRIBUTION.md).
- Kriptografi memakai modul bawaan Node.js `node:crypto` (berbasis OpenSSL); tidak ada algoritma yang ditulis sendiri.
- Standar: FIPS 197 dan NIST SP 800-38D (AES-256-GCM), FIPS 180-4 dan RFC 2104 (SHA-256, HMAC), RFC 7914 (scrypt), RFC 8032 (Ed25519), RFC 9457 (format galat API), OWASP Top 10:2025, dan MITRE ATT&CK.
- Layanan data: OpenStreetMap Nominatim dan Open-Meteo. Aset: foto kamar dari Unsplash, font Poppins, dan gambar beranda buatan Google Antigravity (lihat bagian 7).
- Alat bantu AI: Google Antigravity dan Claude Code. Bagian yang dibantu dan cara memeriksanya dicatat di [AI_LOG.md](./AI_LOG.md).

## Arsip Dokumentasi Tugas

Bagian di bawah ini adalah dokumentasi per tugas dan milestone sebelum `v1.0`, disimpan sebagai riwayat.

**Mata Kuliah: Kriptografi**

Susunan folder dan daftar nama berkas yang diganti: [docs/folder-structure.md](./docs/folder-structure.md).

## 1. Informasi Pengembang

| Field    | Keterangan  |
| :------- | :---------- |
| **Nama** | Razqa Azaki |
| **NIM**  | 105224046   |

## 2. Kebutuhan Kriptografi

### Tabel Kebutuhan Keamanan

Tabel ini memetakan data penting di dalam aplikasi beserta perlindungan spesifik yang harus diterapkan untuk menjaga keamanannya. Keterkaitannya dengan kode, hasil uji, dan risiko sisa ada di [docs/keterlacakan.md](./docs/keterlacakan.md).

| No  | Data / Aset yang Dilindungi | Tujuan Keamanan                                                                          | Komponen Kriptografi          | Prioritas |
| :-: | :-------------------------- | :--------------------------------------------------------------------------------------- | :---------------------------- | :-------: |
|  1  | Password pengguna           | Kerahasiaan: Password asli tidak boleh disimpan di pangkalan data (database).            | scrypt dengan salt acak per akun (`lib/password.ts`) |  Tinggi   |
|  2  | Integritas data reservasi   | Integritas: Mencegah data transaksi diubah secara diam-diam oleh pihak ketiga.           | HMAC-SHA256                                                                                        |  Tinggi   |
|  3  | Token sesi autentikasi      | Autentikasi: Token tidak dapat dipalsukan dan cookie tidak terbaca skrip klien.          | Cookie `HttpOnly` bertanda tangan HMAC-SHA256 (`lib/session.ts`); `randomBytes(48)` di utilitas   |  Tinggi   |
|  4  | Objek data reservasi (JSON) | Integritas: Mendeteksi perubahan sekecil apa pun pada struktur data.                     | SHA-256 (Kanonikalisasi JSON) & AEAD AES-256-GCM (`encryptProductData` + AAD)                      | Menengah  |
|  5  | Salt (Garam) pembangkit hash| Keacakan: Setiap pengguna harus memiliki pelindung hash yang unik dan tidak terprediksi. | CSPRNG `randomBytes(16)` per kata sandi (`lib/password.ts`)                                                  | Menengah  |

---

## 3. Rancangan Komponen

### Komponen 1: Pengelolaan Password

Berfungsi untuk mengamankan password pengguna agar tidak bisa dibaca oleh siapa pun, termasuk oleh pengembang aplikasi.

- **Masukan (Input):** Teks password asli. Salt selalu dibuat oleh sistem.
- **Proses:** `hashSandi()` di [lib/password.ts](./lib/password.ts) memakai **scrypt** (RFC 7914) bawaan `node:crypto` dengan parameter OWASP: `N=2^15`, `r=8`, `p=3`, sekitar 32 MB memori per hash.
- **Keluaran (Output):** `$scrypt$ln=15,r=8,p=3$<salt>$<hash>`, disimpan di kolom `User.password`.
- **Representasi Data:** Salt 16 byte dan hash 32 byte dalam base64url. Parameternya ikut disimpan, sehingga bisa dinaikkan tanpa merusak hash lama.
- **Sumber Keacakan:** `crypto.randomBytes` (CSPRNG sistem operasi).
- **Hash bcrypt lama:** masih bisa dibaca, lalu diganti ke scrypt saat pemiliknya berhasil login.

### Komponen 2: Pembangkit Token Sesi

Pada modul utilitas `lib/crypto_core.js`, `generateSessionToken()` membangkitkan token acak untuk kebutuhan uji kriptografi, sedangkan sesi aplikasi web aktif dikelola di `lib/session.ts` melalui cookie `HttpOnly` bertanda tangan HMAC-SHA256.

- **Utilitas (`lib/crypto_core.js`):** Menerima panjang target (bawaan 96 karakter hex / 48 bytes) memakai `crypto.randomBytes(48)` (384-bit entropy).
- **Sesi Aplikasi Web (`lib/session.ts`):** Menerbitkan payload `{ sid, userId, email, role, exp }` yang ditandatangani **HMAC-SHA256** menggunakan `SESSION_SECRET`, diverifikasi `crypto.timingSafeEqual()`, serta disimpan pada cookie `'sesi'` (`HttpOnly: true`, `SameSite: lax`, `Max-Age: 86400`).

### Komponen 3: Integritas Data (HMAC-SHA256 & AEAD AES-256-GCM)

- **Utilitas HMAC Reservasi (`generateBookingMac` di `lib/crypto_core.js`):** Mengunci string data menggunakan **HMAC-SHA256** (64 karakter hex) dan diverifikasi dengan `crypto.timingSafeEqual`. Saat ini fungsi ini tersedia sebagai modul utilitas dan diuji di Jest (belum disambungkan langsung ke alur penyimpanan tabel `Reservation`).
- **Enkripsi Produk (`encryptProductData` / `decryptProductData`):** Melindungi kerahasiaan sekaligus integritas catatan internal kamar (`encryptProductNotesAction` / `decryptProductNotesAction` di `actions/room.ts`) menggunakan **AEAD AES-256-GCM** dengan nonce 96-bit CSPRNG, tag otentikasi 128-bit, dan pengikatan konteks AAD `kamar:<roomId>`.

### Komponen 4: Pembuatan Sidik Jari Objek (Kanonikalisasi JSON)

Berfungsi pada modul utilitas `lib/crypto_core.js` (`hashReservationData`) untuk memastikan struktur dan isi objek data (JSON) menghasilkan sidik jari yang konsisten (diuji pada unit test Jest).

- **Masukan (Input):** Objek data (JSON).
- **Proses:** Mengurutkan kunci objek sesuai abjad (*canonical JSON*) lalu memprosesnya dengan SHA-256.
- **Keluaran (Output):** Teks hexadecimal sepanjang 64 karakter (deterministik).
- **Sumber Keacakan:** Tidak menggunakan nilai acak.

### Alur Kerja Registrasi & Login

**Alur Aplikasi Web Aktual (`actions/auth.ts` & `/api/v1/auth/login`):**
1. Saat pendaftaran (`registerUserAction`), password di-hash dengan **scrypt** dan salt acak per akun (`lib/password.ts`).
2. Saat login (`loginUserAction` / `POST /api/v1/auth/login`), `periksaLogin` di `lib/login.ts` mencocokkan password dan membandingkan hasilnya dengan `crypto.timingSafeEqual`. Akun ditahan 15 menit setelah 5 kali gagal.
3. Jika cocok, server menerbitkan cookie `'sesi'` (`HttpOnly`, `SameSite=Lax`) bertanda tangan **HMAC-SHA256** melalui `lib/session.ts`.

**Alur Simulasi Modul Utilitas (`lib/crypto_core.js` pada Pengujian Jest):**
1. `generateSessionToken()` menguji pembangkitan token CSPRNG 96 karakter hex beserta validasi formatnya (`validateTokenFormat`).

## 4. Skenario Pengujian (Testing Scenarios)

Uji kriptografi berada di `__tests__/crypto_core.test.js` (Jest) dan di folder `tests/` (Vitest).

### Kategori Pengujian

Sistem diuji dengan empat cara untuk memastikan ketahanannya:

| Kategori                              | Deskripsi                                                                                                                                                      |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Skenario Positif (Happy Path)**     | Menguji kondisi ideal di mana sistem harus bekerja dengan benar saat menerima masukan data yang valid (contoh: login dengan password yang benar berhasil masuk). |
| **Skenario Negatif (Error Handling)** | Menguji pertahanan sistem saat diserang dengan data yang salah, kosong, atau berbahaya (contoh: login dengan password yang salah atau dimanipulasi harus ditolak). |
| **Skenario Batas (Edge Case)**        | Menguji perilaku sistem saat menghadapi situasi ekstrem di ujung batas toleransi (contoh: menguji password sepanjang 1 karakter hingga 1.000 karakter, atau memakai karakter simbol/emoji). |
| **Skenario Vektor (Test Vector)**     | Menguji konsistensi hitungan algoritma. Sistem harus mampu menghasilkan nilai perhitungan matematis yang selalu cocok dan konsisten secara universal.           |

### Cara Menjalankan Pengujian

**Semua uji kriptografi, satu perintah dari klon bersih.** Syaratnya Node.js 22 atau lebih baru dan Docker yang menyala; `.env` tidak diperlukan:

```bash
npm ci
npm run uji:kripto
```

Perintah ini membuat database dan kunci sementara, menampilkan hasil 18 skenario, lalu membersihkannya. Penjelasan tiap skenario ada di [EVALUASI.md](./EVALUASI.md).

Untuk uji Jest saja: `npm run test:crypto`.

---

## 5. Hasil Pengujian (Jest — `crypto_core.test.js`)

Dijalankan dengan perintah: `npm run test:crypto`. Uji kata sandi berada di `tests/lib/password.test.ts` dan `tests/api/password-upgrade.test.ts` (Vitest).

### Ringkasan Hasil

| Test Suite          | Total | Passed | Failed |
| :------------------ | :---: | :----: | :----: |
| crypto_core.test.js |  14   |   14   |   0    |

### Detail Per Kelompok Uji

|  No   | Kelompok Uji                                                                 | Jumlah Test |          Hasil           |
| :---: | :--------------------------------------------------------------------------- | :---------: | :----------------------: |
|   1   | Kriptografi Kos-Kosan (Dasar): Token Sesi, HMAC, Kanonikalisasi               |      4      |         4 Passed         |
|   2   | Tugas 2 — Enkripsi Terautentikasi AEAD AES-256-GCM (`encryptProductData` / `Aead`) |     10      |        10 Passed         |
| **Total** |                                                                          |   **14**    | **14 Passed / 0 Failed** |

### Daftar Lengkap Test Case (14 Uji Jest)

#### Kelompok 1: Kriptografi Dasar (4 Test)

| Test                                                               | Hasil |
| :----------------------------------------------------------------- | :---: |
| Token sesi memiliki format hex yang sesuai dan unik                | Pass  |
| Verifikasi HMAC valid dari data reservasi                          | Pass  |
| Verifikasi HMAC gagal jika data dimodifikasi (Tampering)           | Pass  |
| Urutan isi data (JSON) terbalik tetap menghasilkan hash yang sama  | Pass  |

#### Kelompok 2: AEAD AES-256-GCM (10 Skenario)

| Test                                                                                    | Hasil |
| :-------------------------------------------------------------------------------------- | :---: |
| Skenario 1 (Positif): Enkripsi & dekripsi data produk berhasil dan identik (Roundtrip)  | Pass  |
| Skenario 2 (Negatif): Modifikasi ciphertext (Tampering) ditolak dan gagal tertutup       | Pass  |
| Skenario 3 (Negatif): Modifikasi authentication tag ditolak dan gagal tertutup           | Pass  |
| Skenario 4 (Negatif): Penggunaan kunci yang salah ditolak dan gagal tertutup             | Pass  |
| Skenario 5 (Negatif): Modifikasi AAD (Context Swapping) ditolak                         | Pass  |
| Skenario 6: Enkripsi teks yang sama menghasilkan Nonce (IV) dan Ciphertext unik         | Pass  |
| Skenario 7: Validasi masukan menolak kunci, IV, atau tag yang tidak valid               | Pass  |
| Skenario 7b (Negatif): ciphertext berpanjang ganjil, kosong, atau bukan hex ditolak     | Pass  |
| Skenario 7c (Negatif): plaintext kosong ditolak saat enkripsi                           | Pass  |
| Skenario 8: Serialisasi portabel string dapat didekripsi dengan sukses                  | Pass  |


## 6. Catatan Keputusan Desain

### Keputusan Desain dan Evaluasi

- **Status Sandi Klasik:** Sandi klasik (seperti Caesar atau Vigenere) hanya ditandai sebagai bahan pembelajaran dasar dan tidak digunakan sebagai perlindungan produk karena sangat rentan diretas.

- **Pemilihan Pustaka:** Menggunakan modul bawaan Node.js (`crypto`) karena stabil, tidak memberatkan proyek (zero-dependency), dan menggunakan sistem keamanan bawaan OS yang berstandar internasional.

- **Encoding vs Enkripsi/Hashing:** Sistem membedakan kedua fungsi ini dengan tegas:
  - *Encoding* (contoh: format hex) hanya untuk mengubah wujud data agar mudah disimpan, bukan untuk mengamankan isi data.
  - *Enkripsi/Hashing* (scrypt, AEAD AES-256-GCM, HMAC-SHA256, dan SHA-256) digunakan khusus untuk melindungi kerahasiaan dan integritas data.

- **Pencegahan Timing Attack:** Hash scrypt dan MAC dibandingkan dengan `crypto.timingSafeEqual()`. Untuk email yang tidak terdaftar, scrypt tetap dihitung terhadap hash tiruan, sehingga durasi respons tidak menunjukkan apakah sebuah akun ada.

# Dokumentasi Tugas 1 (Milestone 1) — Antarmuka Pengguna & Komponen Reusable

**Tahapan Proyek:** Milestone 1 (Perancangan Antarmuka, Komponen Reusable, & Validasi Sisi Klien)

> Path berkas di bagian ini sesuai tag `v0.1`. Setelah itu folder ditata ulang (lokasi sekarang ada di [docs/folder-structure.md](docs/folder-structure.md)), `lib/mockData.ts` dihapus, dan formulir reservasi kini berada langsung di `app/booking/page.tsx`, sehingga `components/ReservationForm.tsx` dihapus pada `v1.0`.

## 1. Konsep & Perencanaan Produk

### A. Identitas Produk
- **Nama Produk:** **R-Stay** (*Smart & Inclusive Boarding House Reservation System*)
- **Domain Aplikasi:** Layanan Sistem Informasi & Reservasi Kamar Kos Modern

### B. Latar Belakang & Permasalahan yang Diselesaikan
Mencari tempat tinggal kos bagi mahasiswa perantau sering kali menemui berbagai kendala nyata:
1. **Informasi Tidak Terstandarisasi:** Informasi ketersediaan kamar, harga, dan fasilitas sering kali tidak sesuai dengan apa yang diiklankan sehingga calon penghuni ragu untuk datang langsung.
2. **Formulir yang Membingungkan:** Antarmuka pemesanan pada sistem konvensional kerap kali rumit, memiliki ukuran teks kecil, dan kurang ramah bagi pengguna lanjut usia (orang tua/wali calon mahasiswa).
3. **Kurangnya Transparansi Biaya:** Tidak adanya kalkulasi instan untuk potongan diskon sewa jangka panjang (paket 3, 6, atau 12 bulan).

### C. Tujuan & Solusi
**R-Stay** hadir sebagai platform reservasi kos terpusat yang menyajikan katalog kamar interaktif dengan transparansi spesifikasi, ukuran kamar, jenis listrik, dan fasilitas kamar mandi, mengadopsi prinsip desain ramah semua kalangan (*inclusive & elderly-friendly UI*) dengan tipografi yang jelas, tombol berukuran nyaman untuk disentuh (*touch target* memadai), dan kontras warna tinggi, serta menyediakan formulir pengajuan reservasi dengan umpan balik instan (*real-time client-side validation*) dan kalkulasi harga transparan.

### D. Sasaran Pengguna
1. **Calon Penghuni Utama:** Mahasiswa baru maupun mahasiswa tingkat lanjut yang merantau dan membutuhkan kamar kos di sekitar area kampus.
2. **Orang Tua / Wali Mahasiswa:** Pengguna yang membutuhkan kepastian fasilitas, keamanan kos, dan alur pemesanan yang sederhana tanpa navigasi berbelit-belit.
3. **Pengelola Kos:** Pemilik kos yang membutuhkan pratinjau administrasi data penghuni kamar.

## 2. Struktur Halaman Aplikasi & Alur Navigasi

Aplikasi telah mengimplementasikan 5 rute halaman utama yang saling terhubung dalam satu kesatuan alur pengguna (*user flow*):

| No | Halaman | Rute (*Route*) | Peran & Fungsi Utama |
| :-: | :--- | :--- | :--- |
| 1 | **Beranda (*Landing Page*)** | `/` (`app/page.tsx`) | Menampilkan *hero section*, pengenalan nilai unggulan R-Stay, sorotan unit kamar pilihan (*featured rooms*), keunggulan fasilitas, dan FAQ interaktif. |
| 2 | **Katalog Kamar** | `/rooms` (`app/rooms/page.tsx`) | Menampilkan daftar seluruh kamar kos, dilengkapi bilah pencarian lokasi/nama serta filter tipe kos (Putra, Putri, Campur) dan rentang harga. |
| 3 | **Detail Kamar** | `/rooms/[id]` (`app/rooms/[id]/page.tsx`) | Menyajikan informasi komprehensif satu kamar spesifik (dimensi ruangan, tipe kasur, daya listrik, kamar mandi, aturan kos, galeri foto, dan tombol pemesanan langsung). |
| 4 | **Formulir Reservasi** | `/booking` (`app/booking/page.tsx`) | Halaman formulir pengajuan sewa kos dengan validasi formulir sisi klien, pemilihan durasi sewa, diskon otomatis, dan tanda bukti konfirmasi pemesanan. |
| 5 | **Dashboard Penyewa** | `/dashboard/penyewa` (`app/dashboard/penyewa/page.tsx`) | Halaman administrasi daftar penghuni kos aktif, status pembayaran, mutasi kamar, dan pencatatan deposit sewa. |

### Bukti Akses & Navigasi Halaman
![Bukti Akses dan Navigasi Halaman](<./assets/fotoAkses&Navigasi Halaman.png>)

## 3. Komponen Antarmuka Reusable

Untuk menjaga modularitas, konsistensi visual, dan prinsip DRY (*Don't Repeat Yourself*), sistem dibangun menggunakan komponen antarmuka yang dapat digunakan ulang:

| No | Nama Komponen | Berkas (*File Path*) | Deskripsi & Fleksibilitas Penggunaan |
| :-: | :--- | :--- | :--- |
| 1 | **Navbar** | `components/Navbar.tsx` | Navigasi utama responsif di seluruh halaman aplikasi. Mendukung menu *drawer mobile*, indikator status rute aktif, serta tautan cepat ke reservasi dan profil. |
| 2 | **Footer** | `components/Footer.tsx` | Footer standar di bagian bawah setiap halaman. Memuat navigasi tautan penting, kontak WhatsApp resmi, email pengelola, dan informasi hak cipta. |
| 3 | **RoomCard** | `components/RoomCard.tsx` | Kartu unit kamar modular. Menerima props data kamar (`Room`) untuk merender foto, nama, lokasi, harga bulanan, lencana tipe, dan tombol navigasi aksi. |
| 4 | **InputField** | `components/InputField.tsx` | Elemen formulir fleksibel yang mendukung input bertipe `text`, `email`, `tel`, `date`, `select`, dan `textarea`. Dilengkapi integrasi label aksesibel, pesan error, dan teks bantuan. |
| 5 | **Button** | `components/Button.tsx` | Komponen tombol dengan varian visual (`primary`, `secondary`, `outline`), variasi ukuran (`sm`, `md`, `lg`), dan status *disabled/loading*. |
| 6 | **Badge** | `components/Badge.tsx` | Lencana label status kategori kos (`putra`, `putri`, `campur`, `available`, `unavailable`) dengan penataan palet warna semantik. |
| 7 | **ReservationForm** | `components/ReservationForm.tsx` | Formulir reservasi kamar modular yang dapat disematkan di modal maupun halaman khusus, lengkap dengan kalkulator biaya sewa otomatis. |

## 4. Implementasi Formulir & Validasi Sisi Klien (*Client-Side Validation*)

Formulir reservasi diimplementasikan pada `app/booking/page.tsx` dan `components/ReservationForm.tsx` dengan kriteria validasi ketat sebelum formulir dapat dikirim:

### Aturan Validasi Field:
1. **Nama Lengkap (`fullName`):**
   - Wajib diisi (*required*).
   - Panjang karakter minimal 3 karakter untuk mencegah masukan tidak valid atau singkatan sembarangan.
2. **Alamat Email (`email`):**
   - Wajib diisi (*required*).
   - Memeriksa pola ekspresi reguler (*RegEx RFC*) `^[^\s@]+@[^\s@]+\.[^\s@]+$` agar format alamat email valid (contoh: `nama@domain.com`).
3. **Nomor WhatsApp (`whatsapp`):**
   - Wajib diisi (*required*).
   - Memvalidasi nomor telepon seluler Indonesia dengan pola `^(\+62|62|0)8[1-9][0-9]{7,10}$` (panjang 10–13 digit angka).
4. **Tanggal Mulai Masuk (`checkInDate`):**
   - Wajib dipilih (*required*).
   - Validasi logika tanggal: Nilai tanggal yang dipilih tidak boleh berada di masa lalu (*past date*) dibandingkan tanggal hari ini.
5. **Durasi Sewa (`duration`):**
   - Wajib dipilih paket durasi (1 bulan, 3 bulan, 6 bulan, atau 12 bulan).
   - Sistem secara otomatis menghitung diskon sewa (5% untuk 3 bulan, 10% untuk 6 bulan, dan 15% untuk 12 bulan) dan menampilkan rincian total estimasi biaya sebelum pengiriman.

### Bukti Pengujian Formulir

#### A. Skenario Input Tidak Valid (Pesan Error Sisi Klien Muncul)
![Skenario Input Tidak Valid](./assets/fotoSkenarionInputTidakValid.png)

#### B. Skenario Input Valid (Formulir Terisi Lengkap & Berhasil Diajukan)
![Skenario Input Valid](./assets/fotoSkenarionInputValid.png)

## 5. Pemanfaatan Mock Data

Untuk mensimulasikan data asli sebelum integrasi database pada Milestone 2, data unit kos dikelola terpusat pada `data/roomsData.ts` dan di-reexport melalui `lib/mockData.ts`:
- **Jumlah Unit Data:** 6 unit kamar kos dengan variasi tipe (*Putra*, *Putri*, *Campur*).
- **Struktur Atribut (`types/room.ts`):**
  - `id`: Kode pengenal unik unit kamar (misal: `kost-001`).
  - `name`: Nama kamar kos.
  - `price`: Tarif sewa bulanan dalam angka murni (misal: `1500000`).
  - `location`: Lokasi geografis kos (misal: `Kebayoran Lama, Jakarta Selatan`).
  - `type`: Tipe penghuni (`'Putra' | 'Putri' | 'Campur'`).
  - `facilities`: Array fasilitas kamar (misal: AC, WiFi Cepat, Kasur Springbed, Meja Belajar).
  - `specs`: Rincian teknis (dimensi kamar, jenis listrik, tipe kamar mandi).
  - `isAvailable`: Status ketersediaan kamar (`boolean`).
  - `imageUrl`: Tautan gambar representatif kamar.

## 6. Desain Responsif & Tata Letak Multi-Perangkat

Antarmuka dibangun dengan sistem *mobile-first* menggunakan utility class Tailwind CSS untuk memastikan kenyamanan di tiga ukuran layar:

| Ukuran Layar | Breakpoint | Perilaku Tata Letak Antarmuka |
| :--- | :---: | :--- |
| **Layar Ponsel (*Mobile*)** | `<= 640px` (`sm`) | Navigasi atas dialihkan menjadi tombol menu *collapsible/drawer*. Tata letak katalog kamar dan formulir ditumpuk vertikal 1 kolom. Tombol dan field form menggunakan ukuran minimal `44px`–`48px` untuk kemudahan ketukan jari. |
| **Layar Tablet** | `768px` (`md`) | Grid katalog kamar menyesuaikan menjadi 2 kolom. Bilah navigasi menampilkan menu utama horizontal. Form reservasi memanfaatkan pembagian baris ganda untuk field tanggal dan durasi. |
| **Layar Desktop** | `>= 1024px` (`lg` / `xl`) | Grid katalog kamar tampil maksimal dalam 3 kolom. Pada halaman pemesanan, antarmuka terbagi menjadi layout 2 kolom berdampingan (*split-view*): kolom kiri untuk formulir pemesanan dan kolom kanan untuk ringkasan rincian kamar terpilih yang melayang (*sticky card*). |

### Bukti Tampilan Responsif

#### 1. Hasil Screenshot Ponsel (Mobile)
![Hasil Screenshot Ponsel](./assets/fotoUkuranPonsel.png)

#### 2. Hasil Screenshot Tablet
![Hasil Screenshot Tablet](./assets/fotoUkuranTablet.png)

#### 3. Hasil Screenshot Desktop
![Hasil Screenshot Desktop](./assets/fotoUkuranDekstop.png)

## 7. Aksesibilitas Web & Laporan Lighthouse

Aplikasi dirancang mengikuti prinsip WCAG 2.1 Level AA. Audit otomatis tidak menggantikan uji keyboard dan pembaca layar:
- **HTML Semantik:** Penggunaan tag `<header>`, `<nav>`, `<main>`, `<section>`, `<aside>`, dan `<footer>` secara hierarkis.
- **Label Formulir & Aksesibilitas:** Input formulir memakai `<label>` melalui atribut `htmlFor` dan `id`, serta didukung `aria-describedby` untuk pesan helper/error.
- **Kontras Warna Tinggi:** Rasio kontras teks utama (*Navy Blue* `#1E3A8A` dan *Slate 900* `#0F172A` di atas latar belakang putih `#FFFFFF` / `#F8FAFC`) melampaui batas minimal 4.5:1 (mencapai > 7:1).
- **Akses Navigasi Keyboard:** Semua elemen interaktif memiliki status fokus visual yang jelas (`focus:ring-2 focus:ring-blue-500`).
- **Atribut Gambar:** Setiap elemen gambar Next.js `<Image>` memuat teks deskriptif alternatif (`alt`).

### Ringkasan Audit Lighthouse (28 Desember 2026)
13 rute diuji pada build produksi, masing-masing 3 kali untuk Mobile dan Desktop, dengan Lighthouse 13.9.1 dan Chrome 159. Skor per rute, kondisi uji, dan perbaikannya ada di [docs/evaluasi/lighthouse.md](docs/evaluasi/lighthouse.md).

| Kategori | Mobile sebelum | Mobile sesudah | Desktop sebelum | Desktop sesudah |
| :--- | :---: | :---: | :---: | :---: |
| Performance | 31–83 | 80–90 | 73–100 | 95–100 |
| Accessibility | 84–100 | 100 | 84–100 | 100 |
| Best Practices | 96–100 | 96–100 | 96–100 | 96–100 |
| SEO | 100 | 100 | 100 | 100 |

### Bukti Audit Lighthouse Accessibility Sebelumnya (Beranda dan `/booking`)
![Hasil Audit Lighthouse Accessibility](./assets/fotoAccessbility.png)

## 9. Panduan Menjalankan Proyek Secara Lokal

Pastikan komputer Anda telah terpasang **Node.js** (versi 18.18 atau lebih baru) dan **npm**.

1. **Kloning Repository:**
   ```bash
   git clone https://github.com/razqaazakii/Projek-SistemReservasiKos.git
   cd Projek-SistemReservasiKos/projek-kost
   ```

2. **Instalasi Seluruh Dependensi:**
   ```bash
   npm install
   ```

3. **Menjalankan Server Pengembangan (*Development Server*):**
   ```bash
   npm run dev
   ```
   Buka peramban dan akses alamat: `http://localhost:3000`.

4. **Verifikasi Tipe Data TypeScript:**
   ```bash
   npx tsc --noEmit
   ```

5. **Memeriksa & Membangun Bundle Produksi (*Build Verification*):**
   ```bash
   npm run build
   ```

6. **Menjalankan Seluruh Unit Test Kriptografi:**
   ```bash
   npm run test:crypto
   ```

# Dokumentasi Tugas 2 (Milestone 2) - Integrasi Logika Server & Database PostgreSQL 3NF

## 1. Ringkasan Perkembangan (Changelog v0.1 → v0.2)
Perbandingan evolusi arsitektur dari antarmuka statis (*Milestone 1*) menuju aplikasi terintegrasi server dan database (*Milestone 2*):
| Komponen Fitur | Versi v0.1 (Milestone 1) | Versi v0.2 (Milestone 2) |
| :--- | :--- | :--- |
| **Penyimpanan Data** | Array statis di memori peramban | **PostgreSQL lokal via Prisma ORM 7** |
| **Model Data** | Struktur data lepas tanpa relasi | **3 Entitas Relasional 3NF** (`User`, `Room`, `Reservation`) |
| **Operasi Data** | State lokal peramban | **CRUD Penuh** (Kamar Kos & Reservasi) di UI Admin & Publik |
| **Validasi Formulir** | Validasi peramban (HTML5 & RegExp) | **Validasi Server Berlapis Zod 3** (Sintaksis & Semantik) |
| **Mutasi Data** | React State murni | **Next.js 16 Server Actions (`'use server'`)** dengan `revalidatePath` |
| **Manajemen Sesi** | Tanpa sesi pengguna | **Cookie `HttpOnly` bertanda tangan HMAC-SHA256** (`lib/session.ts`) & daftar pencabutan sesi |

## 2. Arsitektur Basis Data Relasional & Diagram ERD (3NF)

Aplikasi R-Stay mengimplementasikan skema basis data relasional **Third Normal Form (3NF)** yang menghubungkan 3 entitas utama:

![Diagram Entitas Relasional R-Stay](./public/modul_6/ERD.png)

### Bukti Pemenuhan Kaidah Normalisasi (3NF):
1. **1NF (First Normal Form):** Seluruh atribut bernilai atomik (tunggal) dan tidak ada pengulangan kelompok kolom (*repeating groups*).
2. **2NF (Second Normal Form):** Memenuhi 1NF dan seluruh atribut non-kunci bergantung secara fungsional penuh pada Primary Key masing-masing tabel (`id`).
3. **3NF (Third Normal Form):** Memenuhi 2NF dan tidak memiliki ketergantungan transitif. Akun pengguna (`User`), inventaris kamar kos (`Room`), dan transaksi sewa (`Reservation`) dipisahkan ke tabel tersendiri serta dihubungkan secara bersih lewat Foreign Key (`userId`, `roomId`) dengan aturan integritas referensial `onDelete: Cascade`.

## 3. Implementasi Logika Server & Keamanan

Fitur *back-end* utama yang dibangun pada Milestone 2:
- **Next.js Server Actions (`'use server'`):**
  - Mutasi kamar kos: `createRoomAction` (tambah), `updateRoomAction` (ubah), `deleteRoomAction` (hapus kamar sekaligus reservasi anak secara atomik melalui `prisma.$transaction`).
  - Mutasi transaksi reservasi: `createBookingAction` dengan pembaruan cache rute via `revalidatePath`.
- **Validasi Server Berlapis (Zod 3):**
  - **Sintaksis:** Validasi tipe, panjang karakter nama/deskripsi, rentang nominal harga sewa (minimal Rp 100.000), serta pilihan opsi durasi sewa valid (1, 3, 6, 12 bulan).
  - **Semantik:** Verifikasi aturan bisnis ke basis data PostgreSQL sebelum operasi tulis, seperti pengecekan keunikan nama/slug kamar kos untuk mencegah duplikasi.
- **Manajemen Sesi & Keamanan Cookie:**
  - Token sesi bertanda tangan **HMAC-SHA256** (`sid`, `userId`, `email`, `role`, `exp`) yang diverifikasi `crypto.timingSafeEqual`, dicocokkan dengan akun di database, dan dilengkapi daftar pencabutan di tabel `RevokedSession` (`lib/session.ts`).
  - Atribut keamanan cookie: `HttpOnly: true`, `SameSite: "lax"`, `Path: "/"`, dan masa berlaku 24 jam (`Max-Age: 86400`).
  - Pembatasan akses rute terlindungi (`/katalog/*`, `/dashboard/*`, `/profile`) via boundary `proxy.ts`.

## 4. Ringkasan Pengujian Sistem (10 Skenario Uji)

* **Tingkat Kelulusan:** 10 dari 10 skenario lulus (**100%**, melampaui target minimal 90%).
* **Cakupan Pengujian:** 8 Skenario Operasi CRUD (Kamar & Reservasi) dan 2 Skenario Integritas Relasi & Transaksi Basis Data.

| No | Skenario Pengujian | Kategori | Hasil yang Diharapkan | Status |
| :-: | :--- | :--- | :--- | :-: |
| 1 | Tambah kamar dengan data lengkap & sah | CRUD - Create | Kamar baru berhasil disimpan ke PostgreSQL dan langsung tampil di katalog | Lulus |
| 2 | Tambah kamar dengan nama/slug duplikat | Validasi Semantik | Server menolak kueri dengan penanganan kode `P2002` (*Unique constraint*) | Lulus |
| 3 | Tambah kamar dengan judul kosong (bypass klien) | Validasi Zod | Ditolak server sebelum kueri dieksekusi (*"Judul minimal 3 karakter"*) | Lulus |
| 4 | Perbarui deskripsi & harga sewa kamar | CRUD - Update | Data baru berhasil tersimpan dan langsung ter-render pada rute `/rooms/[id]` | Lulus |
| 5 | Ubah data kamar dengan ID yang tidak terdaftar | CRUD - Update | Prisma menangkap ketiadaan data via kode `P2025` (*Record not found*) | Lulus |
| 6 | Akses rute detail dengan ID fiktif (`/rooms/999`) | CRUD - Read | Menampilkan halaman antarmuka 404 ramah pengguna via fungsi `notFound()` | Lulus |
| 7 | Hapus kamar beserta riwayat reservasi | Relasi & Transaksi | Data kamar dan relasi reservasi terkait terhapus tuntas via `prisma.$transaction` | Lulus |
| 8 | Simulasi transaksi gagal (Rollback) | Relasi & Transaksi | Seluruh mutasi di-*rollback* saat perintah kedua gagal, data tetap utuh | Lulus |
| 9 | Reservasi dengan durasi tidak sah (0 / 24 bulan) | Validasi Zod | Ditolak server via skema Zod (*"Durasi sewa harus 1, 3, 6, atau 12 bulan"*) | Lulus |
| 10 | Reservasi kedua oleh penyewa sama di unit sama | Relasi & Constraint | Ditolak sistem untuk mencegah reservasi ganda aktif pada unit kamar yang sama | Lulus |

**Bukti Penolakan Validasi Sisi Server (3 Kasus Utama):**
1. Penolakan nama duplikat melalui penanganan kode galat Prisma `P2002`.
2. Penolakan durasi sewa di luar aturan skema Zod (misal: 0 atau 24 bulan).
3. Penolakan formulir kosong saat validasi peramban dilewati paksa (`noValidate`).

## 5. Panduan Menjalankan Aplikasi Secara Lokal (Setup & Installation)

Panduan langkah demi langkah untuk menjalankan aplikasi R-Stay dari awal di lingkungan lokal:
### Prasyarat Sistem:
- **Node.js:** Versi 18.18 atau lebih baru (disarankan Node.js 20+)
- **PostgreSQL:** Layanan database aktif (port default: `5432` atau `5433`)
- **Git**
---
### Langkah-Langkah Menjalankan Aplikasi:
#### 1. Kloning Repositori & Masuk ke Folder Proyek
```bash
git clone https://github.com/razqaazakii/Projek-SistemReservasiKos.git
cd Projek-SistemReservasiKos/projek-kost
```
#### 2. Instalasi Seluruh Dependensi
```bash
npm install
```
#### 3. Konfigurasi Lingkungan (`.env`)
Salin berkas template lingkungan `.env.example` menjadi `.env`:
```bash
# Windows PowerShell:
Copy-Item .env.example .env
# Atau di Linux / macOS / Git Bash:
cp .env.example .env
```
Buka berkas `.env` lalu sesuaikan `DATABASE_URL` dengan akun PostgreSQL lokal Anda:
```env
# Format: postgresql://<USER>:<PASSWORD>@<HOST>:<PORT>/<DATABASE>?schema=public
DATABASE_URL="postgresql://postgres:password_anda@localhost:5432/rstay_db?schema=public"
```
*(Opsional)* Bangkitkan kunci enkripsi simetris data produk baru jika dibutuhkan:
```bash
npm run generate:key
```
Salin hasil kode hex ke variabel `PRODUCT_ENCRYPTION_KEY` di dalam `.env`.
#### 4. Sinkronisasi Skema Basis Data & Prisma Client
Eksekusi sinkronisasi struktur tabel ke database PostgreSQL lokal dan generate client:
```bash
# Buat semua tabel di database kosong dari berkas migrasi
npx prisma migrate deploy
# Generate Prisma Client terbaru
npx prisma generate
```
Jika database lama dibuat dengan `npx prisma db push`, `migrate deploy` berhenti dengan galat `P3005`. Cadangkan database, lalu bandingkan dengan skema (perintah ini hanya membaca):
```bash
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```
Lanjutkan hanya bila keluarannya cuma menyebut `ReservationStatus` dan kolom `status`. Jangan menjalankan SQL itu atau `db push`, karena keduanya menghapus isi kolom `status`:
```bash
npx prisma migrate resolve --applied 20261025183624_init_milestone2
npx prisma migrate resolve --applied 20261226000000_selaraskan_skema
npx prisma migrate deploy
```
#### 5. Pengisian Data Awal (*Database Seeding*)
Isi database dengan data katalog kamar kos awal dan akun pengguna sintetis:
```bash
npm run seed
```
*(Atau gunakan perintah: `npx tsx prisma/seed.ts`)*
#### 6. Jalankan Server Pengembangan
```bash
npm run dev
```
Buka peramban (*browser*) dan akses aplikasi pada tautan: **`http://localhost:3000`**

# Dokumentasi Tugas 3 (Milestone 3 — v0.3): Integrasi API, Autentikasi, Otorisasi, dan Keamanan Produk Web

## 1. Ringkasan Perkembangan (`v0.2` → `v0.3`) & Arsitektur Aplikasi

Versi **`v0.3`** melanjutkan basis data PostgreSQL 3NF dan Server Actions dari `v0.2` dengan menambahkan antarmuka RESTful API v1, integrasi dua layanan eksternal, strategi caching Next.js 16, kontrol akses berlapis, serta pengujian otomatis menyeluruh:

| Aspek | Versi `v0.2` (Milestone 2) | Versi `v0.3` (Milestone 3) |
| :--- | :--- | :--- |
| **Antarmuka Layanan** | Server Actions internal | **10 endpoint RESTful API v1** (`/api/v1/*`) terdokumentasi di [docs/api/openapi.yaml](./docs/api/openapi.yaml) |
| **Format Kesalahan API** | Pesan error aksi internal | **Problem Details RFC 9457** (`application/problem+json`) via [lib/api/problem.ts](./lib/api/problem.ts) |
| **Integrasi Eksternal** | Belum ada | **OpenStreetMap Nominatim** (`/api/v1/external/geocode`) & **Open-Meteo Forecast API** (`/api/v1/cuaca`) dengan timeout, validasi Zod, anti-SSRF, dan fallback UI |
| **Strategi Cache** | `revalidatePath` dasar | **Cache Components Next.js 16** (`cacheLife("hours")`, `cacheTag("kamar")`, `revalidateTag("kamar", "max")`) + `<Suspense>` untuk suhu real-time |
| **Autentikasi & Otorisasi** | Cookie sesi dasar & `proxy.ts` awal | Sesi `HttpOnly` HMAC-SHA256 (`SESSION_SECRET` terpisah), pencabutan token, kode otorisasi `ADMIN_REGISTRATION_KEY`, **RBAC (`PENYEWA` vs `ADMIN`) & ReBAC** di 3 lapis |
| **Perlindungan Data & Log** | AEAD catatan produk | Enkripsi AEAD kolom PII ([lib/pii.ts](./lib/pii.ts)), log keamanan tersensor ([lib/security-logger.ts](./lib/security-logger.ts)), serta isolasi Docker + Nginx TLS 1.2/1.3 |
| **Pengujian Otomatis** | 14 uji Jest kriptografi | **231 uji Vitest** (API, integrasi DB `produk_test`, layanan eksternal, keamanan Server Actions, PII, kata sandi, logging) + **14 uji Jest** |

## 2. Desain RESTful API v1 & Alasan Desain

### 2.1 Daftar Endpoint RESTful API (`/api/v1`)

| Metode & Path | Otorisasi / Peran | Status Code | Ringkasan Fungsi |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/login` | Publik (`security: []`) | `200`, `400`, `401`, `422`, `429` | Autentikasi scrypt, menerbitkan cookie `'sesi'` `HttpOnly` HMAC-SHA256, mengembalikan profil tanpa `password`. |
| `POST /api/v1/auth/logout` | Publik (`security: []`) | `200`, `400` | Mencatat sesi ke tabel `RevokedSession` dan mengosongkan cookie klien (`Max-Age=0`). |
| `GET /api/v1/auth/me` | Wajib Login | `200`, `401` | Mengembalikan profil pengguna terautentikasi; menghapus cookie basi bila tidak sah. |
| `GET /api/v1/rooms` | Publik (`security: []`) | `200`, `400` | Daftar kamar kos berpaginasi (`halaman`, `batas` 1–50, filter `type`: `Putra`/`Putri`/`Campur`). |
| `POST /api/v1/rooms` | Khusus `ADMIN` | `201` (`Location`), `400`, `401`, `403`, `409`, `422` | Menambah unit kamar baru, menghasilkan `slug`, dan membatalkan tag cache `"kamar"`. |
| `GET /api/v1/rooms/{id}` | Publik (`security: []`) | `200`, `400`, `404` | Mengambil detail satu kamar berdasarkan `id` CUID atau `slug`. |
| `PATCH /api/v1/rooms/{id}` | Khusus `ADMIN` | `200`, `400`, `401`, `403`, `404`, `409`, `422` | Mengubah sebagian field kamar (`minProperties: 1`) dan membatalkan tag cache `"kamar"`. |
| `DELETE /api/v1/rooms/{id}` | Khusus `ADMIN` | `204`, `400`, `401`, `403`, `404`, `409` | Menghapus kamar bila tidak memiliki relasi reservasi atau penghuni (`409` bila masih terkait). |
| `GET /api/v1/rooms/{id}/reservations` | Wajib Login (ReBAC) | `200`, `400`, `401`, `404` | Daftar reservasi pada kamar terkait (`ADMIN`: semua; `PENYEWA`: hanya miliknya sendiri). |
| `GET /api/v1/reservations` | Wajib Login (ReBAC) | `200`, `400`, `401` | Daftar reservasi berpaginasi dan filter `status` (`ADMIN`: semua; `PENYEWA`: filter `userId` sendiri). |
| `POST /api/v1/reservations` | Wajib Login | `201` (`Location`), `400`, `401`, `404`, `409`, `422` | Membuat reservasi `PENDING`; `totalPrice` dihitung ulang di server (`hitungTotalHarga`) dan `notes` dienkripsi AEAD. |
| `GET /api/v1/reservations/{id}` | Pemilik / `ADMIN` | `200`, `400`, `401`, `403`, `404` | Detail reservasi; mengembalikan `403` jika `PENYEWA` mengakses milik pengguna lain. |
| `PATCH /api/v1/reservations/{id}` | Khusus `ADMIN` | `200`, `400`, `401`, `403`, `404`, `409`, `422` | Mengubah status reservasi (`PENDING` → `CONFIRMED`/`CANCELLED`, `CONFIRMED` → `CANCELLED`; selain itu `409`), menyinkronkan `isAvailable`, dan membatalkan cache `"kamar"`. |
| `DELETE /api/v1/reservations/{id}` | Pemilik / `ADMIN` | `200`, `400`, `401`, `403`, `404` | Menghapus reservasi; mengembalikan `403` jika `PENYEWA` menghapus milik pengguna lain. |
| `GET /api/v1/external/geocode` | Publik (`security: []`) | `200`, `400`, `404`, `502`, `504` | Proxy server ke OpenStreetMap Nominatim untuk memverifikasi koordinat dan tautan peta alamat kos. |
| `GET /api/v1/cuaca` | Publik (`security: []`) | `200` (`no-store`), `503` | Mengambil suhu terkini (`suhuC`, `waktu`) di sekitar area kampus dari Open-Meteo. |

### 2.2 Alasan Desain API & Kontrak OpenAPI

1. **Hierarki Resource & Dukungan CUID/Slug:** Resource utama dibagi ke `/rooms` dan `/reservations`, ditambah sub-resource `/rooms/{id}/reservations`. Parameter `[id]` mendukung baik CUID database maupun `slug` ramah URL, serta divalidasi minimal 4 karakter (`skemaId`).
2. **Standar Problem Details RFC 9457:** Seluruh respons kesalahan melalui `lib/api/problem.ts` menggunakan `Content-Type: application/problem+json` dengan field `type`, `title`, `status`, `detail`, dan `errors` (per field) sehingga klien dan pengujian otomatis menerima format yang konsisten tanpa membocorkan *stack trace* atau detail Prisma.
3. **Pemisahan Status HTTP yang Presisi:**
   - `400 Bad Request`: JSON tidak dapat di-parse, parameter query invalid (`halaman=0`, `batas > 50`, `q < 3`), atau format `[id]` tidak sah.
   - `422 Unprocessable Content`: struktur JSON valid tetapi melanggar skema bisnis **Zod v3** (`skemaKamarBaru`, `skemaKamarUbah`, `skemaReservasiBaru`, `skemaLoginApi`).
   - `409 Conflict`: pelanggaran kondisi domain, seperti kamar penuh saat dipesan, slug duplikat (`P2002`), atau penghapusan kamar yang masih berelasi dengan reservasi/penghuni.
4. **Kontrak OpenAPI 3.1:** Seluruh spesifikasi, skema `cookieAuth`, parameter paginasi, contoh respons, dan RFC 9457 terdokumentasi di [docs/api/openapi.yaml](./docs/api/openapi.yaml) dan tervalidasi dengan `npx @redocly/cli lint docs/api/openapi.yaml`.

## 3. Integrasi Layanan Eksternal & Kondisi Antarmuka

R-Stay mengintegrasikan dua layanan eksternal gratis langsung ke alur utama produk (keduanya dijalankan di sisi server untuk mencegah kebocoran konfigurasi dan serangan SSRF):

1. **OpenStreetMap Nominatim (`GET /api/v1/external/geocode` → `components/rooms/RoomLocationMap.tsx`):**
   - **Fungsi Produk:** Membantu calon penghuni memverifikasi alamat kos pada halaman detail kamar `/rooms/[id]` menjadi koordinat lintang/bujur serta tautan peta OpenStreetMap dan Google Maps.
   - **Pengaman & Penanganan Kegagalan:** Host tujuan dikunci ke `https://nominatim.openstreetmap.org/search`, menyertakan header `User-Agent` akademik, dibatasi timeout `AbortSignal.timeout(8000)`, serta memetakan status `idle`, *loading spinner* (`"Menghubungi layanan peta OpenStreetMap Nominatim..."`), hasil `200`, alamat tidak ditemukan (`404`), dan error `502`/`504` dengan tombol **Coba Lagi**.

2. **Open-Meteo Forecast API (`lib/external/weather.ts` & `GET /api/v1/cuaca` → `components/weather/WeatherCard.tsx`):**
   - **Fungsi Produk:** Menampilkan suhu udara terkini di sekitar lokasi kos pada halaman katalog `/rooms` dan endpoint `/api/v1/cuaca` (`Cache-Control: no-store`).
   - **Pengaman & Penanganan Kegagalan:** Base URL diambil dari `CUACA_API_URL` (default `https://api.open-meteo.com/v1/forecast`), timeout `AbortSignal.timeout(3000)`, dan payload divalidasi skema Zod `safeParse`. Fungsi `ambilCuaca()` bersifat *fail-safe* (mengembalikan `null` saat gagal tanpa memutus render katalog). Pada API, `null` menghasilkan `503 Service Unavailable` RFC 9457; pada halaman `/rooms`, `<KartuCuaca />` dibungkus `<Suspense>` sendiri sehingga kondisi loading (`app/rooms/loading.tsx` / fallback `"Memuat suhu kampus…"`) dan kondisi gagal sebagian (kotak amber `"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."`) tetap menjaga daftar kamar berfungsi normal.

### Bukti Kondisi Antarmuka (Loading, Normal, Sebagian, & Galat)

| Kondisi Antarmuka | Tangkapan Layar |
| :--- | :--- |
| **Memuat (`loading.tsx` & `<Suspense>`)** | ![Kondisi Memuat](<./assets/modul_9/Kondisi Memuat.png>) |
| **Normal (Katalog & Cuaca Berhasil)** | ![Kondisi Normal](<./assets/modul_9/Kondisi Normal.png>) |
| **Sebagian (Layanan Cuaca Gagal, Katalog Tetap Tampil)** | ![Kondisi Sebagian Layanan Cuaca Gagal](<./assets/modul_9/Kondisi Sebagian Layanan cuaca gagal,.png>) |
| **Galat (`app/rooms/error.tsx`)** | ![Kondisi Galat Error Boundary](<./assets/modul_9/Kondisi Galat - Error Boundary.png>) |

---

## 4. Autentikasi, Otorisasi, & Evaluasi Keamanan

Aplikasi menegakkan autentikasi berbasis cookie `'sesi'` `HttpOnly` bertanda tangan **HMAC-SHA256** (kata sandi di-hash scrypt, masa berlaku 24 jam, pencabutan sesi saat logout, serta pemisahan kunci `SESSION_SECRET` dari `PRODUCT_ENCRYPTION_KEY`) dan dua peran pengguna (`PENYEWA` dan `ADMIN`, ditambah Tamu) beserta kontrol kepemilikan data (**ReBAC**).

Seluruh matriks hak akses (`Tamu`, `PENYEWA`, `ADMIN`), pemetaan **7 kategori OWASP Top 10:2025** beserta alasan mitigasi, laporan pengujian keamanan 12 skenario, dan risiko residual untuk Final Project terdokumentasi lengkap pada **[docs/keamanan.md](./docs/keamanan.md)**.

## 5. Laporan Pengujian Otomatis (Vitest & Jest)

### 5.1 Ringkasan Eksekusi Pengujian Terkini

| Suite & Perintah | Cakupan Berkas Uji | Hasil Aktual |
| :--- | :--- | :--- |
| `npm run test:run` (Vitest) | 16 berkas unit (termasuk `tests/lib/password.test.ts`, `tests/lib/pii.test.ts`, `tests/crypto/public-key-receipt.test.ts`, `infra/logging/detection.test.mjs`) dan 8 berkas integrasi terhadap `produk_test` (termasuk `aturan-reservasi`, `batas-login`, `upgrade-sandi`, `status-bukti`) | **24 berkas, 231 tes lulus (0 gagal)** |
| `npm run test:crypto` (Jest) | `__tests__/crypto_core.test.js` (token, HMAC, kanonikalisasi JSON, 10 skenario AEAD AES-256-GCM) | **1 suite, 14 tes lulus (0 gagal)** |
| `npx @redocly/cli lint docs/api/openapi.yaml` | Validasi spesifikasi OpenAPI 3.1 + RFC 9457 | **Valid (0 error, 1 warning wajar 4XX pada `/cuaca`)** |

### 5.2 Sampel Keterlacakan Pengujian Endpoint & Keamanan

| Endpoint / Skenario | Hasil yang Diharapkan | Hasil Aktual | Status |
| :--- | :--- | :--- | :-: |
| `GET /api/v1/rooms` (normal & paginasi invalid) | `200` dengan `data` & `meta`; query `halaman=0` / `batas=100` -> `400` RFC 9457 | Mengembalikan `200` sesuai skema OpenAPI dan `400` `application/problem+json` | Lulus |
| `POST /api/v1/rooms` (`ADMIN` valid, JSON rusak, Zod invalid, tanpa sesi, `PENYEWA`) | `ADMIN` valid -> `201` + header `Location` + `revalidateTag("kamar", "max")`; tanpa sesi -> `401`; `PENYEWA` -> `403`; JSON rusak -> `400`; Zod gagal -> `422` | Seluruh status kode, header `Location`, dan pemanggilan/penahanan `revalidateTag` terpenuhi | Lulus |
| `GET`/`PATCH`/`DELETE /api/v1/rooms/{id}` | `GET` valid -> `200`, ID < 4 karakter -> `400`, ID hilang -> `404`; `PATCH` -> `200` / `422`; `DELETE` bersih -> `204`, masih berelasi -> `409` | Seluruh skenario normal dan error pada DB uji `produk_test` & mock berjalan tepat | Lulus |
| `GET /api/v1/rooms/{id}/reservations` | Tanpa sesi -> `401`; `PENYEWA` hanya melihat reservasi dengan `userId` miliknya | Penolakan `401` dan isolasi query `where: { userId }` terverifikasi | Lulus |
| `POST /api/v1/auth/login`, `GET /auth/me`, `POST /auth/logout` | Login valid -> `200` (tanpa `password`, cookie `HttpOnly`); sandi salah -> `401`; `/auth/me` pasca-logout -> `401` | Siklus lengkap `401` -> `200` -> `401` serta respons bebas `password` lulus | Lulus |
| `GET`/`POST /api/v1/reservations` & `GET`/`PATCH`/`DELETE /api/v1/reservations/{id}` | Tanpa sesi -> `401`; `POST` menghitung `totalPrice` di server & menolak kamar penuh `409`; `PENYEWA` akses milik orang lain -> `403`; `PATCH` hanya `ADMIN` + sinkronisasi `isAvailable` | Seluruh skenario ReBAC (`403`), kalkulasi harga server, `409`, dan sinkronisasi kamar lulus | Lulus |
| `GET /api/v1/external/geocode` | Alamat valid -> `200`; `q < 3` karakter -> `400`; hasil kosong -> `404`; timeout Nominatim -> `504` | Seluruh status `200`, `400`, `404`, dan `504` RFC 9457 lulus | Lulus |
| `GET /api/v1/cuaca` & `ambilCuaca()` | Respons Open-Meteo valid -> `200` + `Cache-Control: no-store`; status `503`/format rusak/timeout -> `ambilCuaca()` return `null` & endpoint -> `503` RFC 9457 | 4 uji modul `external/weather` dan 2 uji endpoint `/api/v1/cuaca` lulus seluruhnya | Lulus |
| Server Actions keamanan (`registerUserAction`, `createBookingAction`, `updateUserProfileDbAction`, `deleteReservationAction`, enkripsi catatan) | Tolak pendaftaran `ADMIN` tanpa/salah `ADMIN_REGISTRATION_KEY`; tolak booking tanpa sesi / kamar penuh; tolak aksi `ADMIN` oleh `PENYEWA`; tolak IDOR lintas pengguna | 16 uji pada `tests/actions/security-actions.test.ts` lulus seluruhnya | Lulus |

## 6. Konfigurasi Lingkungan & Panduan Menjalankan / Menguji `v0.3`

Salin [`.env.example`](./.env.example) menjadi `.env` (dan `.env.local` / `.env.test` sesuai kebutuhan uji) tanpa pernah melakukan commit berkas rahasia:

| Variabel (`.env.example`) | Fungsi |
| :--- | :--- |
| `DATABASE_URL` | String koneksi PostgreSQL aplikasi (`rstay_db` pada dev, `produk_test` pada `.env.test`) |
| `SESSION_SECRET` | Kunci rahasia 256-bit untuk tanda tangan HMAC-SHA256 cookie sesi (`npm run generate:key`) |
| `PRODUCT_ENCRYPTION_KEY` | Kunci AES-256-GCM terpisah untuk catatan kamar dan enkripsi kolom PII (`npm run generate:key`) |
| `CRYPTO_PEPPER` | Kunci HMAC untuk menyamarkan email di log keamanan, minimal 32 karakter (`npm run generate:key`) |
| `ADMIN_REGISTRATION_KEY` | Kode otorisasi pendaftaran akun `ADMIN` (minimal 16 karakter acak) |
| `POSTGRES_PASSWORD`, `BACKUP_ENCRYPTION_KEY` | Password database & kunci enkripsi arsip backup untuk skrip/container Docker |
| `CUACA_API_URL`, `CUACA_API_KEY` | URL endpoint Open-Meteo (default `https://api.open-meteo.com/v1/forecast`); key cadangan |

### Perintah Menjalankan & Memverifikasi Proyek (`projek-kost`)

```bash
# 1. Jalankan server pengembangan
npm run dev

# 2. Verifikasi tipe TypeScript dan linting
npx tsc --noEmit
npm run lint

# 3. Jalankan seluruh suite pengujian Vitest (API, eksternal, actions, PII, log deteksi)
npm run test:run

# 4. Jalankan semua uji kriptografi (butuh Docker, tanpa .env)
npm run uji:kripto

# 5. Validasi kontrak OpenAPI 3.1
npx @redocly/cli lint docs/api/openapi.yaml

# 6. Bangun aplikasi produksi (Next.js standalone)
npm run build
```

## 7. Lisensi dan Atribusi

Hak cipta (c) 2026 Razqa Azaki. Semua hak dilindungi. Kode ini hanya boleh dipakai untuk penilaian akademik, sesuai [LICENSE](./LICENSE). Pustaka, gambar, dan data pihak ketiga tercantum di [ATTRIBUTION.md](./ATTRIBUTION.md).

Aset gambar:

| Aset | Sumber | Keterangan |
| :--- | :--- | :--- |
| `public/rstay-exterior.png` (gambar bangunan di beranda) | Dibuat penyusun dengan **Google Antigravity** | Gambar buatan AI, bukan foto kos sungguhan dan bukan bagian ciptaan yang diklaim penyusun |
| Foto kamar di katalog (6 foto) | Unsplash | Unsplash License, dimuat dari `images.unsplash.com` |
