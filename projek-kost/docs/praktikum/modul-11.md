# Dokumen Teknis Modul 11 - Pengujian dan Mitigasi OWASP Top 10

Nama/NIM   : Razqa Azaki / 105224046
Repositori : https://github.com/razqaazakii/Projek-SistemReservasiKos

## 1. Pernyataan Batas Etis dan Lingkungan Uji

- **Batas etis:** Pengujian hanya dijalankan pada server lokal (http://localhost:3000 dan stack Docker lokal https://localhost) memakai data sintetis, tanpa mengakses sistem produksi maupun data pribadi nyata.
- **Lingkungan uji:** Next.js 16.4.6, PostgreSQL, dan Prisma ORM 7.10.1. Autentikasi memakai sesi HMAC-SHA256 buatan sendiri (lib/session.ts) dan bcryptjs ^3.0.3 (belum memakai Better Auth maupun Auth.js).
- **Akun sintetis:** ahmad.fauzi@sintetis.ac.id (PENYEWA) dan admin@rstay.internal (ADMIN) dari prisma/seed.ts, serta akun uji Vitest (penyewa@example.com, lain@example.com, admin@example.com).

## 2. Matriks Akses dan Uji Akses Tidak Sah

### Matriks akses (ringkasan diperbarui dari Modul 10)

| Resource:aksi | Tamu | PENYEWA | ADMIN |
| :--- | :---: | :---: | :---: |
| kamar:baca | Ya | Ya | Ya |
| kamar:buat, kamar:ubah, kamar:hapus | 401 | 403 | Ya |
| reservasi:buat | 401 | Ya (milik sendiri) | Ya |
| reservasi:baca, reservasi:hapus | 401 | Milik sendiri / 403 (milik lain) | Semua |
| reservasi:ubah-status (PATCH /api/v1/reservations/{id}) | 401 | 403 | Ya |
| profil:baca (/api/v1/auth/me) | 401 | Milik sendiri | Milik sendiri |
| dashboard:akses, katalog:akses | 307 (/masuk) | 307 (/rooms) | Ya |

*(Catatan: matriks lengkap dari Modul 10 perlu disalin ke docs/keamanan.md.)*

### Uji IDOR (akses lintas pemilik pada reservasi)
- **Penyesuaian produk:** R-Stay menguji endpoint /api/v1/reservations/{id} (bukan /api/items). Penolakan akses lintas pemilik memakai kode 403 Forbidden (bukan 404) agar tercatat jelas sebagai not_owner di log keamanan.
- **Sebelum perbaikan (saat filter kepemilikan dilepas sementara pada uji salinan):** Permintaan membaca reservasi milik pengguna lain masih lolos karena pembatasan userId tidak aktif.
- **Sesudah perbaikan (kode aktif):**
  - GET dan DELETE reservasi milik pengguna lain ditolak dengan 403 Forbidden (application/problem+json).
  - PATCH /api/v1/reservations/{id} oleh PENYEWA ditolak dengan 403 Forbidden melalui wajibAdminApi.

### Keluaran npx vitest run (v1-endpoints.test.ts dan security-actions.test.ts)

```powershell
npx vitest run tests/api/v1-endpoints.test.ts tests/actions/security-actions.test.ts
```

```text
 ✓ tests/actions/security-actions.test.ts (16 tests) 148ms
 ✓ tests/api/v1-endpoints.test.ts (27 tests) 179ms

 Test Files  2 passed (2)
      Tests  43 passed (43)
   Start at  11:36:02
   Duration  3.32s (transform 558ms, setup 0ms, import 1.72s, tests 328ms, environment 1ms)
```

## 3. Analisis dan Mitigasi Injection (A05)

### SQL Injection
- **Kondisi kode:** Seluruh kueri database memakai Prisma ORM terparameterisasi dan validasi Zod v3 (lib/skema.ts). Tidak ada penggunaan $queryRaw maupun $executeRaw di proyek.
- **Perbandingan pola rentan vs perbaikan aktif (app/api/v1/rooms/[id]/route.ts):**
  - *Pola rentan (tidak dipakai di proyek):* menyusun string SQL mentah dengan prisma.$queryRawUnsafe, sehingga payload seperti ' OR '1'='1 dapat mengubah logika kueri.
  - *Penerapan aman di proyek:* parameter id diperiksa dulu dengan skemaId (huruf, angka, garis bawah, atau tanda hubung, panjang 4–64 karakter), lalu diteruskan ke prisma.room.findFirst. Payload ' OR '1'='1 langsung ditolak dengan status 400 Bad Request sebelum menyentuh database.
  - *Bukti sebelum:* Belum diuji lewat endpoint rentan karena kode sejak awal tidak memakai SQL mentah.

### Cross-Site Scripting (XSS)
- **Kondisi kode:** Komponen antarmuka tidak memakai dangerouslySetInnerHTML. Seluruh teks input pengguna dirender lewat JSX React yang otomatis mengubah karakter khusus HTML menjadi teks biasa.
- **Sebelum perbaikan (dialog XSS):** Belum dilampirkan (memerlukan simulasi sementara dangerouslySetInnerHTML untuk memunculkan dialog alert).
- **Sesudah perbaikan (tampilan teks aman):**

![Tampilan payload XSS aman setelah perbaikan](../screenshots/modul_11/modul-11-xss-sesudah.png)

Payload &lt;img src=x onerror="alert('XSS')"&gt; ditampilkan apa adanya sebagai teks di bagian filter pencarian tanpa memicu dialog JavaScript.

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### Header keamanan dan Content-Security-Policy (CSP)
- **Kondisi saat ini:** Skrip cek-header.mjs serta header CSP belum dipasang di next.config.ts maupun proxy.ts. Header keamanan yang sudah aktif baru berjalan di Nginx (infra/nginx/conf.d/rstay.conf), yaitu Strict-Transport-Security, X-Content-Type-Options: nosniff, X-Frame-Options: DENY, dan Referrer-Policy: strict-origin-when-cross-origin.
- **Keluaran cek-header.mjs sebelum dan sesudah:** Belum tersedia karena skrip cek-header.mjs dan aturan headers() pada next.config.ts belum dibuat.
- **Rancangan CSP dan alasannya:**
  default-src 'self'; img-src 'self' https://images.unsplash.com data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'
  *Alasan:* Membatasi sumber skrip hanya dari domain aplikasi sendiri ('self'), tetap mengizinkan foto kamar dari images.unsplash.com, serta mencegah penyematan halaman dalam iframe (clickjacking).

### Audit secrets dan npm audit
- **Pemeriksaan secrets (gitleaks v8.30.1, security/secrets-scan-report.txt):** Pemindaian awal menemukan 7 indikasi pada riwayat commit, terdiri atas 6 false positive (placeholder dan kunci uji) dan 1 kunci nyata pada riwayat lama KEPUTUSAN.md (commit d3c4e838). Kunci tersebut sudah diganti placeholder, dirotasi di .env lokal, dan hasil pemindaian ulang dengan .gitleaks.toml bersih (no leaks found).
- **Keluaran npm audit:**
  - *Sebelum:* Next.js 16.4.2 tercatat memiliki kerentanan tingkat sedang, lalu diperbarui ke versi 16.4.6 di package.json.
  - *Sesudah (npm audit --omit=dev):*
    ```text
    # npm audit report
    zod  <4.6.6
    Severity: high
    Zod can exhaust memory while validating oversized constrained collections - https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
    fix available via `npm audit fix --force`
    Will install zod@4.6.7, which is a breaking change
    1 high severity vulnerability
    ```
  - **Triase temuan zod:** Proyek tetap memakai Zod ^3.25.76 karena seluruh skema bergantung pada API Zod v3 sesuai aturan proyek (AGENTS.md). Risiko diterima sementara karena ukuran input daftar dan batas paginasi pada API sudah dibatasi oleh skema validasi.

## 5. Autentikasi dan Log (A07, A09)

### Delapan percobaan login berulang (Rate Limiting)
- **Sebelum (akses langsung ke Next.js localhost:3000):** Belum ada pembatas laju di aplikasi sehingga 8 percobaan login gagal beruntun seluruhnya dibalas 401.
- **Sesudah (melalui Nginx infra/nginx/conf.d/rstay.conf dengan aturan limit_req zone=login burst=4 nodelay):** Pada uji scripts/test-rate-limit.sh sebanyak 20 percobaan (security/rate-limit-report.txt), tercatat 5 kali HTTP 401 lalu 15 kali HTTP 429. Untuk 8 percobaan berurutan, hasilnya menjadi 5 kali 401 diikuti 3 kali 429 (401, 401, 401, 401, 401, 429, 429, 429).

### Contoh baris log keamanan (lib/security-logger.ts dan security/bukti-deteksi/events-aturan-awal.jsonl)
- **Login gagal (auth.login.failed):**
  ```json
  {"ts":"2026-12-15T15:05:46.387Z","source":"app","level":"warn","event":"auth.login.failed","request_id":"10ea57669cdcfb22b25298c0c7f5ddc7","source_ip":"172.28.90.21","method":"POST","path":"/api/v1/auth/login","user_agent":"rstay-simulasi/1.0","status_code":401,"reason":"bad_password","target":"a***@sintetis.ac.id","target_ref":"abd27c4febb6c85a"}
  ```
- **Akses ditolak (authz.denied):**
  ```json
  {"ts":"2026-12-15T15:06:05.706Z","source":"app","level":"warn","event":"authz.denied","request_id":"6511e07571af7a8060c591e8ff642e8b","source_ip":"172.28.90.23","method":"GET","path":"/api/v1/reservations","user_agent":"rstay-simulasi/1.0","reason":"unauthenticated","status_code":401}
  ```
- **Data yang sengaja tidak dicatat:** Kata sandi, secret, token sesi, cookie, header authorization, NIK, foto KTP, catatan reservasi, dan nomor WhatsApp langsung disensor oleh filter KUNCI_TERLARANG. Alamat email disamarkan (a***@domain), sedangkan ID akun/sesi diubah menjadi penanda HMAC (target_ref/session_ref).

## 6. Ringkasan Risiko

- **Tautan tabel OWASP Top 10:2025:** [docs/keamanan.md](../keamanan.md) (memuat 7 kategori: A01, A02, A04, A05, A06, A07, serta A09/A10).
- **Risiko yang belum ditutup:**
  1. Header keamanan dan Content-Security-Policy belum ditambahkan ke next.config.ts.
  2. Pembaruan zod ke versi 4 masih ditunda demi menjaga kompatibilitas kode Zod v3.
  3. Pembatasan laju login baru aktif di Nginx, belum ada di level aplikasi Next.js (localhost:3000).
  4. Daftar cabut sesi masih tersimpan di memori proses (terhapus saat server restart) dan perubahan kata sandi belum mencabut sesi lama.

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity.
- **Perintah utama:** Mencocokkan kondisi kode proyek terhadap kebutuhan pengujian OWASP Top 10:2025, menyusun panduan pengambilan tangkapan layar XSS, dan merapikan isi dokumen teknis ini.
- **Bagian yang digunakan:** Pemeriksaan next.config.ts, lib/security-logger.ts, infra/nginx/conf.d/rstay.conf, berkas bukti di folder security/, berkas uji di folder tests/, serta penyusunan naskah dokumen.
- **Cara memverifikasi:** Membaca langsung berkas proyek terkait, menjalankan npm audit --omit=dev serta npx vitest run tests/api/v1-endpoints.test.ts tests/actions/security-actions.test.ts, dan menguji tampilan payload XSS langsung di peramban pada http://localhost:3000.
