# Evaluasi Keamanan Aplikasi — R-Stay (`v1.0`)
**Acuan Standar:** OWASP Top 10:2025, RFC 9457 (*Problem Details for HTTP APIs*), dan OpenAPI 3.1  
**Cakupan Evaluasi:** RESTful API (`/api/v1/*`), Server Actions (`actions/*`), Penjaga Rute (`proxy.ts`), Manajemen Sesi (`lib/session.ts`), Kriptografi & PII (`lib/crypto_core.js`, `lib/pii.ts`), Logging Keamanan (`lib/security-logger.ts`), serta Infrastruktur Docker (`docker-compose.yml`, `infra/`)

---

## 1. Ringkasan Arsitektur Keamanan & Autentikasi

Aplikasi **R-Stay** (`projek-kost`) menerapkan pertahanan berlapis (*defense in depth*) pada Next.js 16 App Router dan PostgreSQL (Prisma ORM):

1. **Autentikasi & Manajemen Sesi (`actions/auth.ts`, `app/api/v1/auth/*`, `lib/session.ts`):**
   - Verifikasi kredensial sisi server memakai **scrypt** (`N=2^15`, `r=8`, `p=3`, [lib/password.ts](../lib/password.ts)) dengan pesan gagal login seragam (`"Email atau password tidak valid."`) untuk mencegah enumerasi akun.
   - Sesi diterbitkan pada cookie `'sesi'` berupa token bertanda tangan **HMAC-SHA256** (`base64url(payload).signature`) yang memuat `sid`, `userId`, `email`, `role`, `pwd`, dan `exp` (24 jam / `Max-Age=86400`), diverifikasi secara waktu-konstan melalui `crypto.timingSafeEqual`. Setiap permintaan lalu dicocokkan dengan tabel `User`: role dan email memakai nilai terbaru, dan sesi ditolak bila akun dihapus atau kata sandinya sudah diganti (`pwd` adalah sidik HMAC dari hash kata sandi).
   - Login lewat formulir maupun API diperiksa oleh satu fungsi, `periksaLogin` ([lib/login.ts](../lib/login.ts)). Setelah 5 kali gagal, akun ditahan 15 menit (`429` dengan `Retry-After`). Hitungan disimpan di tabel `LoginThrottle` dengan kunci hash dari email, dikosongkan saat login berhasil, dan tidak diperpanjang oleh percobaan selama ditahan.
   - Email yang tidak terdaftar diperlakukan sama: scrypt tetap dijalankan dengan hash tiruan dan percobaannya tetap dihitung, sehingga akun tidak bisa ditebak dari waktu respons login atau dari penahanan.
   - Kata sandi baru dibatasi 8 karakter sampai 72 byte. Batas atas ini berasal dari bcrypt dan dipertahankan agar aturannya sama untuk semua akun.
   - Hash bcrypt lama diganti ke scrypt saat login berhasil, dan sesi dibuat dari hash yang baru.
   - Atribut cookie dikunci dengan `HttpOnly: true`, `SameSite: lax`, `Path=/`, `Max-Age=86400`, serta `Secure` saat `NODE_ENV === 'production'`.
   - Logout (`POST /api/v1/auth/logout`, `hapusSesiAction`) mencatat `sid` ke tabel PostgreSQL `RevokedSession` dan mengosongkan cookie klien (`Max-Age=0`), sehingga pencabutan tetap berlaku setelah server dimulai ulang. Baris yang tokennya sudah kedaluwarsa dibersihkan pada logout berikutnya. Pada `proxy.ts` dan `GET /api/v1/auth/me`, cookie basi atau tidak sah langsung dihapus dari browser agar tidak memicu pengulangan peringatan `RULE-003`.
   - Pendaftaran akun `ADMIN` melalui `registerUserAction` wajib menyertakan `adminKey` yang dicocokkan terhadap `ADMIN_REGISTRATION_KEY` (minimal 16 karakter) dengan `crypto.timingSafeEqual`.
2. **Otorisasi RBAC & ReBAC (*Fail-Closed*):**
   - Penegakan dua peran (`ADMIN`, `PENYEWA`) serta pengunjung tanpa sesi (**Tamu**) diterapkan secara konsisten di 3 lapis: batas rute `proxy.ts`, endpoint REST API via `wajibLoginApi` / `wajibAdminApi` ([lib/api/auth.ts](../lib/api/auth.ts)), dan Server Actions via `bacaSesi()`.
   - Penolakan akses atau sesi tidak valid dicatat terstruktur oleh [lib/security-logger.ts](../lib/security-logger.ts) (`catatDitolak`, `verifikasiDanCatatSesi`).
3. **Pemisahan Kunci Kriptografi & Perlindungan PII:**
   - `SESSION_SECRET` (minimal 32 karakter, wajib di produksi) dipisahkan secara tegas dari `PRODUCT_ENCRYPTION_KEY`, `CRYPTO_PEPPER`, `BACKUP_ENCRYPTION_KEY`, dan `ADMIN_REGISTRATION_KEY`.
   - Catatan internal kamar ([lib/crypto_core.js](../lib/crypto_core.js)) serta kolom data pribadi (`Reservation.notes`, `Penghuni.nik`, `Penghuni.catatan` via [lib/pii.ts](../lib/pii.ts)) dienkripsi dengan **AEAD AES-256-GCM** disertai pengikatan konteks (*AAD*).
4. **Validasi Masukan & Kontrak Error:**
   - Seluruh input body, query string, dan parameter path `[id]` divalidasi dengan **Zod v3** ([lib/validations/api.ts](../lib/validations/api.ts) & [lib/validations/](../lib/validations/)), dengan respons galat API terstandar **RFC 9457 (`application/problem+json`)** melalui [lib/api/problem.ts](../lib/api/problem.ts).
5. **Isolasi Infrastruktur & Observabilitas (`docker-compose.yml`, `infra/`):**
   - Reverse proxy Nginx (`rstay-proxy`) menjadi satu-satunya layanan yang membuka port host (`80` redirect ke `443` dengan **TLS 1.2/1.3** saja serta *rate limiting* di jalur login dan rute umum).
   - Layanan `rstay-web` (`3000`) berada di `rstay-edge-net` + `rstay-data-net`, sementara `rstay-db` (`5432`) terisolasi penuh di `rstay-data-net` (`internal: true`, tanpa akses internet dan tanpa port host).
   - Layanan pengumpul log `rstay-log` (`network_mode: none`) menyeragamkan log Nginx, aplikasi, dan PostgreSQL serta mengevaluasi aturan deteksi `RULE-001` s.d. `RULE-005`.

---

## 2. Matriks Hak Akses (RBAC) & Kontrol Kepemilikan Data (ReBAC)

### 2.1 Matriks Hak Akses Per Peran

| Resource : Aksi | Endpoint / Rute / Server Action | Tamu (*Guest*) | Penyewa (`PENYEWA`) | Pengelola (`ADMIN`) |
| :--- | :--- | :---: | :---: | :---: |
| **`kamar:baca`** | `/rooms`, `/rooms/[id]`, `GET /api/v1/rooms`, `GET /api/v1/rooms/{id}`, `getRoomsAction` | Diizinkan | Diizinkan | Diizinkan |
| **`kamar:buat`**, **`kamar:ubah`**, **`kamar:hapus`** | `POST /api/v1/rooms`, `PATCH/DELETE /api/v1/rooms/{id}`, `actions/room.ts` (`create`/`update`/`toggle`/`deleteRoomAction`, `tambahItemKatalogAction`) | Ditolak (`401`) | Ditolak (`403`) | Diizinkan |
| **`katalog:akses`** | `/katalog`, `/katalog/tambah`, `/katalog/*` (`proxy.ts`) | Redirect `307` ke `/login` | Redirect `307` ke `/rooms` | Diizinkan |
| **`dashboard:akses`** | `/dashboard/*` (`proxy.ts`) | Redirect `307` ke `/login` | Redirect `307` ke `/rooms` | Diizinkan |
| **`catatan-kamar:enkripsi`** | `encryptProductNotesAction`, `decryptProductNotesAction` | Ditolak (`401`) | Ditolak (`403`) | Diizinkan |
| **`reservasi:buat`** | `POST /api/v1/reservations`, `createBookingAction` | Ditolak (`401`) | Diizinkan (milik sendiri) | Diizinkan |
| **`reservasi:baca`** | `GET /api/v1/reservations`, `GET /api/v1/reservations/{id}`, `GET /api/v1/rooms/{id}/reservations`, `getUserReservationsAction` | Ditolak (`401`) | Milik sendiri / Ditolak `403` milik lain | Diizinkan (semua) |
| **`reservasi:ubah-status`** | `PATCH /api/v1/reservations/{id}`, `updateReservationStatusAction`, `getAllReservationsAction` | Ditolak (`401`) | Ditolak (`403`) | Diizinkan |
| **`reservasi:hapus`** | `DELETE /api/v1/reservations/{id}`, `deleteReservationAction` | Ditolak (`401`) | Milik sendiri / Ditolak `403` milik lain | Diizinkan (semua) |
| **`profil:baca`** | `GET /api/v1/auth/me`, `/profile` (`proxy.ts`) | `401` / Redirect `307` ke `/login` | Milik sendiri | Milik sendiri |
| **`profil:ubah`** | `updateUserProfileDbAction` | Ditolak (`401`) | Milik sendiri / Ditolak `403` milik lain | Diizinkan (semua) |
| **`sandi:ubah`** | `changePasswordDbAction` | Ditolak (`401`) | Milik sendiri | Milik sendiri |
| **`ulasan:baca`** | `GET /api/v1/rooms/{id}/reviews`, halaman `/rooms/[id]` | Diizinkan | Diizinkan | Diizinkan |
| **`ulasan:buat`** | `POST /api/v1/rooms/{id}/reviews`, `kirimUlasanAction` | Ditolak (`401`) | Hanya bila punya reservasi `CONFIRMED` di kamar itu, satu ulasan per kamar (`403` / `409`) | Ditolak (`403`) |
| **`eksternal:geocode`** & **`eksternal:cuaca`** | `GET /api/v1/external/geocode`, `GET /api/v1/cuaca` | Diizinkan (publik) | Diizinkan (publik) | Diizinkan (publik) |

### 2.2 Penegakan Kepemilikan Data (ReBAC) di Sisi Server

- **Pada Route Handler REST API (`/api/v1/*`):**
  - `wajibLoginApi` ([lib/api/auth.ts](../lib/api/auth.ts)) memverifikasi token cookie `'sesi'`, lalu mengambil ulang `id`, `email`, dan `role` otoritatif langsung dari tabel `User` PostgreSQL (tidak pernah memercayai `userId` atau `role` dari payload klien).
  - Pada `GET /api/v1/reservations` dan `GET /api/v1/rooms/{id}/reservations`, pengguna non-`ADMIN` otomatis dikunci dengan klausa `where: { userId: pengguna.id }`.
  - Pada `GET /api/v1/reservations/{id}` dan `DELETE /api/v1/reservations/{id}`, server memeriksa `reservation.userId !== pengguna.id` untuk non-`ADMIN`; pelanggaran mengembalikan `403 Forbidden` (RFC 9457) sekaligus mencatat kejadian `not_owner` lewat `catatDitolak()`.
- **Pada Server Actions (`actions/booking.ts` & `actions/auth.ts`):**
  - `createBookingAction` selalu mengikat email akun ke `sesi.email` untuk peran non-`ADMIN`.
  - `getUserReservationsAction`, `deleteReservationAction`, `updateUserProfileDbAction`, dan `changePasswordDbAction` memeriksa sesi aktif via `bacaSesi()` dan memverifikasi kesesuaian `sesi.email` pemilik sebelum membaca atau mengubah data.

---

## 3. Identifikasi & Evaluasi Risiko OWASP Top 10:2025

Berikut evaluasi terhadap **7 kategori OWASP Top 10:2025** yang paling relevan dengan produk R-Stay beserta alasan pemilihan mitigasinya:

### 3.1 `A01:2025` — Broken Access Control *(termasuk SSRF)*
- **Potensi Ancaman:**
  - Tamu atau `PENYEWA` memanggil mutasi kamar/reservasi (`POST/PATCH/DELETE /api/v1/rooms*`, `PATCH /api/v1/reservations/{id}`, `actions/room.ts`), mengakses `/katalog/*` atau `/dashboard/*`, atau mendaftar menjadi `ADMIN`.
  - Serangan IDOR (*Insecure Direct Object Reference*): `PENYEWA` membaca, menghapus, atau mengubah profil/reservasi milik penyewa lain.
  - *Server-Side Request Forgery* (SSRF) melalui endpoint integrasi peta dan cuaca eksternal.
- **Kontrol Mitigasi Aktual:**
  - Penegakan `wajibLoginApi` (`401`) dan `wajibAdminApi` (`403`) di seluruh Route Handler mutasi/privat, `bacaSesi()` di Server Actions, serta batas `proxy.ts` untuk `/katalog/*`, `/dashboard/*`, dan `/profile`.
  - Isolasi ReBAC di server (`where: { userId: pengguna.id }` dan verifikasi kepemilikan `reservation.userId !== pengguna.id`).
  - Pendaftaran akun `ADMIN` di `registerUserAction` wajib lolos verifikasi `ADMIN_REGISTRATION_KEY` dengan `crypto.timingSafeEqual`.
  - **Anti-SSRF:** [app/api/v1/external/geocode/route.ts](../app/api/v1/external/geocode/route.ts) mengunci URL dasar ke host tetap `https://nominatim.openstreetmap.org/search`, dan [lib/external/weather.ts](../lib/external/weather.ts) hanya memakai URL dasar dari konfigurasi server (`process.env.CUACA_API_URL`) dengan parameter yang disusun lewat `URL.searchParams`.
- **Alasan Pemilihan Mitigasi:** Kontrol di antarmuka/klien saja dapat dilewati langsung memakai `curl` atau DevTools, sehingga validasi RBAC, ReBAC, dan daftar host tujuan wajib dikunci di sisi server (*fail-closed*).
- **Bukti Implementasi & Pengujian:** `tests/api/v1-endpoints.test.ts` (401/403 RBAC & ReBAC), `tests/actions/security-actions.test.ts` (penolakan registrasi `ADMIN` tanpa kode valid & IDOR Server Actions), `tests/api/rooms.test.ts`, `tests/api/reviews.test.ts` (hak memberi ulasan), serta pentest PT-03, PT-07, PT-08, PT-12, dan PT-13 ([hasil](../security/final/pentest-results.md)).

### 3.2 `A02:2025` — Security Misconfiguration
- **Potensi Ancaman:** Cookie sesi terbaca JavaScript atau dikirim lewat HTTP polos, port database/aplikasi terbuka ke publik, atau container berjalan dengan hak akses `root` dan rahasia bawaan.
- **Kontrol Mitigasi Aktual:**
  - Cookie `'sesi'` dikunci dengan `HttpOnly: true`, `SameSite: lax`, dan `Secure` di lingkungan produksi (`lib/session.ts`).
  - Pada [docker-compose.yml](../docker-compose.yml), kredensial dan kunci wajib (`POSTGRES_PASSWORD`, `SESSION_SECRET`, `PRODUCT_ENCRYPTION_KEY`, `CRYPTO_PEPPER`) tidak memiliki fallback hardcoded (wajib disetel di `.env`).
  - Jaringan container dipisah menjadi `rstay-edge-net` dan `rstay-data-net` (`internal: true`); `rstay-web` menjalankan user non-root `nextjs` (`UID 1001`) di [Dockerfile](../Dockerfile), `cap_drop: ALL`, dan hanya Nginx `rstay-proxy` yang membuka port `80`/`443` dengan header keamanan (`HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`).
- **Alasan Pemilihan Mitigasi:** Segmentasi jaringan dan prinsip *least privilege* memastikan kompromi pada proxy atau lapisan aplikasi tidak langsung membuka port PostgreSQL `5432` ataupun `3000` dari luar host.
- **Bukti Implementasi & Pengujian:** [docker-compose.yml](../docker-compose.yml), [infra/nginx/conf.d/rstay.conf](../infra/nginx/conf.d/rstay.conf), serta hasil pemindaian port dan TLS pada folder `security/`.

### 3.3 `A04:2025` — Cryptographic Failures
- **Potensi Ancaman:** Kebocoran sandi saat basis data bocor, pemalsuan token sesi, pemakaian satu kunci untuk banyak tujuan, atau pembacaan/perusakan kolom catatan & identitas sensitif (PII).
- **Kontrol Mitigasi Aktual:**
  - Hashing kata sandi memakai scrypt dengan parameter OWASP dan salt acak per akun. Alasannya ada di [KEPUTUSAN.md](../KEPUTUSAN.md) bagian 8.
  - Token sesi ditandatangani **HMAC-SHA256** menggunakan `SESSION_SECRET` (minimal 32 karakter; wajib ada di produksi dan terpisah dari `PRODUCT_ENCRYPTION_KEY`), diverifikasi dengan `crypto.timingSafeEqual`.
  - Modul kriptografi [lib/crypto_core.js](../lib/crypto_core.js) memakai AEAD **AES-256-GCM** (nonce 96-bit CSPRNG, tag 128-bit, AAD `kamar:<roomId>`) dan menolak ciphertext kosong atau berpanjang ganjil.
  - Kolom PII database (`Reservation.notes`, `Penghuni.nik`, `Penghuni.catatan`) dienkripsi sisi server menggunakan AEAD **AES-256-GCM** dengan AAD `<kolom>:<userId>` melalui [lib/pii.ts](../lib/pii.ts).
- **Alasan Pemilihan Mitigasi:** Pemisahan kunci per domain (*key separation*) mencegah kompromi satu kunci merusak fungsi keamanan lain, sedangkan AEAD + AAD menjamin kerahasiaan sekaligus integritas agar ciphertext tidak dapat dimanipulasi atau dipindahkan antar pemilik.
- **Bukti Implementasi & Pengujian:** `__tests__/crypto_core.test.js` (14 tes Jest), `tests/lib/pii.test.ts` (7 tes), `tests/lib/password.test.ts` (7 tes), dan `tests/api/password-upgrade.test.ts` (6 tes).

### 3.4 `A05:2025` — Injection
- **Potensi Ancaman:** Injeksi SQL melalui parameter filter/ID, payload JSON cacat, atau pengiriman tipe data tak terduga ke query database.
- **Kontrol Mitigasi Aktual:**
  - Seluruh kueri database memakai **Prisma ORM** terparameterisasi (`@/lib/prisma`) tanpa string SQL mentah yang diinterpolasi dari input pengguna.
  - Seluruh JSON body, query string (`halaman`, `batas`, `type`, `status`, `q`), dan parameter path `[id]` divalidasi lebih dulu memakai **Zod v3** (`lib/validations/api.ts`, `lib/validations/*`).
- **Alasan Pemilihan Mitigasi:** Validasi skema ketat di pintu masuk menolak input di luar tipe/panjang/enum yang diizinkan sebelum menyentuh logika bisnis maupun kueri database.
- **Bukti Implementasi & Pengujian:** `tests/api/rooms.test.ts`, `tests/api/room-by-id.test.ts`, dan `tests/api/v1-endpoints.test.ts` (`400 Bad Request` untuk JSON/query/ID invalid dan `422 Unprocessable Content` untuk body gagal skema Zod).

### 3.5 `A06:2025` — Insecure Design
- **Potensi Ancaman:** Pengguna memanipulasi `totalPrice` atau mengirim `status: 'CONFIRMED'` langsung saat membuat reservasi, memesan kamar yang penuh, atau menghapus kamar yang masih berelasi.
- **Kontrol Mitigasi Aktual:**
  - Baik `POST /api/v1/reservations` maupun `createBookingAction` selalu mengabaikan nominal harga dari klien dan menghitung ulang biaya di server menggunakan `hitungTotalHarga(room.price, durationMonths)` ([lib/pricing.ts](../lib/pricing.ts): diskon 5% untuk 3 bulan, 10% untuk 6 bulan, 15% untuk 12 bulan).
  - Status awal reservasi dikunci menjadi `'PENDING'`, dan ketersediaan kamar diperiksa lebih dulu (`409 Conflict` bila `isAvailable === false`).
  - `DELETE /api/v1/rooms/{id}` memeriksa relasi reservasi/penghuni (`409 Conflict` bila masih terkait), dan `PATCH /api/v1/reservations/{id}` menyinkronkan `isAvailable` secara konsisten lewat [lib/services/room-availability.ts](../lib/services/room-availability.ts).
- **Alasan Pemilihan Mitigasi:** Aturan bisnis harga dan status merupakan invariant domain yang harus diotorisasi sepenuhnya di server agar tidak dapat diakali dari klien.
- **Bukti Implementasi & Pengujian:** `tests/api/v1-endpoints.test.ts` dan `tests/actions/security-actions.test.ts` (verifikasi diskon server, `409 Conflict` kamar penuh/berelasi, dan sinkronisasi ketersediaan kamar).

### 3.6 `A07:2025` — Authentication Failures
- **Potensi Ancaman:** Enumerasi akun saat login, kebocoran hash `password` di respons API, penggunaan ulang sesi setelah logout, pendaftaran admin tanpa izin, atau tebakan kata sandi berulang (*brute-force*).
- **Kontrol Mitigasi Aktual:**
  - `POST /api/v1/auth/login` mengembalikan `401` generik baik untuk email tak dikenal maupun sandi salah; seluruh query respons memakai `select` eksplisit sehingga kolom `password` tidak pernah terkirim keluar.
  - Token yang telah `POST /api/v1/auth/logout` masuk ke tabel `RevokedSession` dan langsung ditolak `401`; cookie tidak sah otomatis dibersihkan di `/auth/me` dan `proxy.ts`.
  - Autentikasi login/daftar web berjalan langsung di sisi server melalui Server Actions (tanpa akun demo atau kredensial di `localStorage`).
  - Reverse proxy Nginx (`infra/nginx/conf.d/rstay.conf`) menerapkan pembatasan laju (*rate limiting*) khusus pada jalur login (`login`, `masuk`, `register`, `api/v1/auth/login`).
- **Alasan Pemilihan Mitigasi:** Kombinasi *anti-enumeration*, pencabutan sesi instan di database, dan pembatasan laju di proxy memperlambat serangan *brute-force* sekaligus memutus jendela replay token pasca-logout.
- **Bukti Implementasi & Pengujian:** `tests/api/v1-endpoints.test.ts` (login sukses tanpa `password`, login gagal `401`, lifecycle `auth/me` pasca-logout `401`) dan `tests/actions/security-actions.test.ts`.

### 3.7 `A09:2025` — Security Logging and Alerting Failures & `A10:2025` — Mishandling of Exceptional Conditions
- **Potensi Ancaman:** Serangan login, pelanggaran akses, atau mutasi data tidak meninggalkan jejak audit; kegagalan database atau API eksternal membocorkan *stack trace* dan memblokir tampilan halaman.
- **Kontrol Mitigasi Aktual:**
  - **Logging & Deteksi (`A09:2025`):** [lib/security-logger.ts](../lib/security-logger.ts) menulis log keamanan JSON terstruktur (waktu UTC, `request_id`, `source_ip`, `actor`) dengan penyamaran email (`samarkanEmail`) dan penyensoran kunci sensitif (`KUNCI_TERLARANG`), diproses oleh layanan terisolasi `rstay-log` (`infra/logging/`) menggunakan aturan deteksi `RULE-001` s.d. `RULE-005`.
  - **Penanganan Kondisi Eksepsional (`A10:2025`):** Seluruh error REST API memakai **RFC 9457 (`application/problem+json`)** melalui `lib/api/problem.ts` tanpa stack trace atau rincian internal Prisma.
  - Layanan eksternal OpenStreetMap Nominatim (`GET /api/v1/external/geocode`) memakai `AbortSignal.timeout(8000)` dengan pemetaan status `404` / `502` / `504` dan ditangani oleh [RoomLocationMap.tsx](../components/rooms/RoomLocationMap.tsx).
  - Layanan eksternal Open-Meteo (`lib/external/weather.ts` & `GET /api/v1/cuaca`) memakai `AbortSignal.timeout(3000)` dan validasi `safeParse` secara *fail-safe*: mengembalikan `503 Service Unavailable` (RFC 9457) pada API, sedangkan pada UI katalog (`app/rooms/page.tsx`) komponen `<KartuCuaca />` dibungkus `<Suspense>` terpisah dengan fallback pesan peringatan amber sehingga katalog tetap berjalan.
- **Alasan Pemilihan Mitigasi:** Batas waktu ketat mencegah kegagalan pihak ketiga melumpuhkan server aplikasi, format RFC 9457 menstandarkan respons galat mesin/klien tanpa membocorkan internal, dan log terstruktur tersensor memungkinkan audit insiden tanpa menambah kebocoran PII.
- **Bukti Implementasi & Pengujian:** `tests/lib/security-logger.test.ts` (4 tes), `infra/logging/detection.test.mjs` (16 tes), `tests/api/v1-endpoints.test.ts` (Nominatim `404`/`504`), `tests/external/weather.test.ts` (4 tes), dan `tests/api/weather.test.ts` (2 tes `200`/`503`).

---

## 4. Laporan Pengujian Keamanan & Verifikasi Otomatis

### 4.1 Matriks Hasil Pengujian Keamanan Terstruktur

Seluruh skenario di bawah telah dijalankan pada suite pengujian otomatis Vitest dan Jest setelah integrasi akhir:

| No | Skenario Pengujian | Hasil yang Diharapkan | Hasil Aktual | Status |
| :-: | :--- | :--- | :--- | :-: |
| 1 | Akses tanpa sesi pada `POST`/`PATCH`/`DELETE /api/v1/rooms*`, `GET /api/v1/rooms/{id}/reservations`, dan `GET /api/v1/reservations` | Ditolak `401 Unauthorized` (`application/problem+json`) | Seluruh endpoint mengembalikan status `401` RFC 9457; `revalidateTag` tidak dipanggil | Lulus |
| 2 | Siklus sesi `/api/v1/auth/me`: tanpa cookie, setelah login, dan setelah `POST /api/v1/auth/logout` | Tanpa sesi -> `401`; login sah -> `200` (tanpa field `password`, cookie `HttpOnly`); pasca-logout -> `401` | Urutan `401` -> `200` -> `401` terverifikasi; cookie dicabut saat logout | Lulus |
| 3 | Login dengan password salah (`POST /api/v1/auth/login`) | Ditolak `401` dengan pesan generik anti-enumerasi | Mengembalikan `401` `"Email atau password tidak valid."` dalam format `application/problem+json` | Lulus |
| 4 | Akses peran tidak sesuai (`PENYEWA` memanggil `POST`/`PATCH`/`DELETE /api/v1/rooms*` atau `PATCH /api/v1/reservations/{id}`) | Ditolak `403 Forbidden` (RFC 9457) | Seluruh mutasi admin oleh `PENYEWA` ditolak dengan status `403` | Lulus |
| 5 | Akses peran tidak sesuai pada Server Actions (`PENYEWA` memanggil `tambahItemKatalogAction`, `encryptProductNotesAction`, `decryptProductNotesAction`) | Ditolak dengan `{ success: false }` berisi kode `(403)` | Ditolak oleh penjaga sesi `ADMIN` sebelum operasi DB/kriptografi berjalan | Lulus |
| 6 | Akses objek pengguna lain / IDOR (`PENYEWA` membaca `GET /api/v1/reservations/{id}`, menghapus `DELETE`, atau memanggil `getUserReservationsAction`/`deleteReservationAction`/`updateUserProfileDbAction` milik pengguna lain) | Ditolak `403 Forbidden`; `GET /api/v1/reservations` hanya memfilter `where: { userId }` milik pemanggil | Penolakan `403` terverifikasi di API dan Server Actions; daftar reservasi terisolasi per `userId` | Lulus |
| 7 | Pendaftaran `ADMIN` tanpa `adminKey` atau dengan `adminKey` salah (`registerUserAction`) | Ditolak tanpa membuat akun di database; hanya lulus dengan `ADMIN_REGISTRATION_KEY` valid | Pendaftaran tanpa/salah kode ditolak tanpa panggilan `prisma.user.create`; kode sah tersimpan dengan hash `$scrypt$` | Lulus |
| 8 | Validasi masukan & anti-injeksi: query invalid (`halaman=0`, `batas=100`), ID `< 4` karakter, JSON rusak, dan body gagal Zod (`name: ""`, enum salah, `{}`) | Ditolak `400 Bad Request` atau `422 Unprocessable Content` (`application/problem+json`) | Status `400` dan `422` RFC 9457 tepat sesuai kontrak; `revalidateTag` tidak dipanggil | Lulus |
| 9 | Integritas desain reservasi (`POST /api/v1/reservations` & `createBookingAction`): kalkulasi harga server + kamar penuh | `totalPrice` dihitung ulang di server via `hitungTotalHarga` (diskon 5% 3 bln), status `PENDING`, kamar penuh -> `409 Conflict` | `totalPrice` cocok hasil `hitungTotalHarga` server; kamar `isAvailable: false` mengembalikan `409` | Lulus |
| 10 | Penanganan kegagalan layanan eksternal (`GET /api/v1/external/geocode` & `GET /api/v1/cuaca`) | Timeout Nominatim -> `504`; alamat kosong -> `404`; gangguan/timeout/payload rusak Open-Meteo -> `ambilCuaca()` return `null` dan `/api/v1/cuaca` -> `503` RFC 9457 | Status `404`, `504`, dan `503` (`application/problem+json`) terverifikasi tanpa membocorkan error mentah | Lulus |
| 11 | Perlindungan PII (`lib/pii.ts`) & mesin deteksi log (`lib/security-logger.ts`, `infra/logging/`) | Roundtrip AES-256-GCM + AAD valid, tampering/tukar pemilik ditolak; penyamaran email & aturan `RULE-001`–`RULE-005` berjalan | 7 tes `pii.test.ts`, 4 tes `security-logger.test.ts`, dan 16 tes `detection.test.mjs` lulus seluruhnya | Lulus |
| 12 | Kriptografi inti & AEAD (`__tests__/crypto_core.test.js`) | 10 skenario AEAD AES-256-GCM, termasuk penolakan ciphertext yang diubah, ganjil, atau kosong, serta tag, kunci, dan AAD yang salah | 14 dari 14 tes Jest lulus | Lulus |

### 4.2 Analisis Hasil Pengujian

Pada kode `v1.0` (30 Desember 2026), seluruh **258 pengujian Vitest (26 berkas uji)**, **14 pengujian Jest (1 suite)**, dan **26 pengujian Playwright** lulus tanpa ada kasus yang gagal atau dilewati:
- Pada pengujian autentikasi dan kontrol akses (`v1-endpoints.test.ts` dan `security-actions.test.ts`), setiap jalur tanpa sesi menghasilkan `401`, setiap pelanggaran peran atau lintas kepemilikan menghasilkan `403`, dan sesi yang telah dicabut lewat `/auth/logout` langsung tidak dapat dipakai ulang.
- Isolasi basis data uji `produk_test` pada suite integrasi `rooms.test.ts` dan `room-by-id.test.ts` memastikan pengujian kontrak API berjalan terhadap PostgreSQL sungguhan tanpa memengaruhi data pengembangan.
- Validasi statis kontrak OpenAPI melalui Redocly CLI menyatakan berkas [docs/api/openapi.yaml](./api/openapi.yaml) valid (0 error; 1 peringatan wajar `operation-4xx-response` pada `GET /api/v1/cuaca` karena endpoint tidak menerima parameter klien).

### 4.3 Perintah Verifikasi Otomatis

| Suite Pengujian | Perintah (`package.json`) | Cakupan Utama | Hasil Aktual Terverifikasi |
| :--- | :--- | :--- | :--- |
| **Vitest (API, Eksternal, Actions, & Keamanan)** | `npm run test:run` | Berkas uji di `tests/**` + `infra/logging/detection.test.mjs` (kontrak REST `/api/v1`, integrasi `produk_test`, RBAC/ReBAC, ulasan, Open-Meteo, Nominatim, `pii.ts`, `security-logger.ts`, aturan deteksi) | **26 berkas, 258 tes lulus** |
| **Jest (Kriptografi Inti & AEAD)** | `npm run test:crypto` | `__tests__/crypto_core.test.js` (token, HMAC, kanonikalisasi JSON, 10 skenario AEAD AES-256-GCM) | **1 suite, 14 tes lulus** |
| **OpenAPI 3.1 Linter** | `npx @redocly/cli lint docs/api/openapi.yaml` | Validasi spesifikasi OpenAPI 3.1 termasuk `cookieAuth`, parameter, skema, dan respons RFC 9457 | **Valid (0 error)** |
| **TypeScript & ESLint** | `npx tsc --noEmit && npm run lint` | Pemeriksaan tipe ketat TypeScript 5 dan aturan lint Next.js | **Lolos (kode keluar 0)** |

---

### 4.4 Uji Penetrasi `v1.0`

Uji penetrasi terbatas *grey-box* dijalankan 29–30 Desember 2026 terhadap kontainer lokal sesuai [izin](../security/final/pentest-scope.md). PT-01 s.d. PT-16 dan PT-18 lulus; tidak ada celah baru. Celah pustaka berskor High atau Critical ada di `zod` (satu-satunya yang ikut berjalan di aplikasi, dimitigasi), npm bawaan image Docker, dan alat pengembangan; semuanya diterima dengan alasan tertulis dan perbaikannya dijadwalkan (RP-01, RP-09, RP-10). Rincian, skor CVSS, dan matriks risiko → kontrol → bukti ada di [pentest-results.md](../security/final/pentest-results.md). Ringkasan evaluasi ada di [evaluasi/keamanan.md](evaluasi/keamanan.md).

---

### 4.5 Deployment Vercel dan Docker

Kontrol jaringan (Nginx, TLS, firewall, batas laju per IP), aturan deteksi, dan backup diuji pada deployment Docker lokal. Di Vercel, TLS dan firewall diatur Vercel, batas laju per IP Nginx dan aturan deteksi tidak berjalan, dan log keamanan aplikasi tercatat di *Runtime Logs* Vercel (event `authz.denied` dan `input.validation_failed` terlihat pada 30 Desember 2026). Kontrol akses, kriptografi, dan penahanan akun berjalan sama di kedua deployment karena berada di kode aplikasi. Rincian: [README](../README.md#deployment-produksi-vercel-dan-neon).

## 5. Keterbatasan Implementasi & Risiko Residual (`v1.0`)

| No | Keterbatasan / Risiko Residual | Dampak Saat Ini | Rencana Perbaikan |
| :-: | :--- | :--- | :--- |
| 1 | Daftar sesi yang dicabut (`RevokedSession`) ikut kembali ke isi backup saat database dipulihkan. | Sesi yang logout setelah backup dibuat bisa berlaku lagi hingga token kedaluwarsa (maks. 24 jam). | Setelah restore, ganti `SESSION_SECRET` dengan `scripts/rotate-session-secret.sh` agar semua sesi lama ditolak. |
| 2 | Penahanan per akun bisa disalahgunakan: siapa pun yang tahu email seseorang dapat membuat akun itu ditahan 15 menit, berulang kali. MFA belum ada. | Pemilik akun bisa terganggu saat masuk, tetapi sesi yang sudah aktif tidak terpengaruh. Sandi yang bocor masih cukup untuk masuk. | Tambahkan *Multi-Factor Authentication* (MFA) untuk akun `ADMIN`. Saat insiden, `scripts/reset-password.ts` mengganti sandi sekaligus membuka penahanan. |
| 3 | Lingkungan lokal memakai sertifikat TLS *self-signed* (`infra/tls/generate-cert.sh`). | Browser menampilkan peringatan sertifikat lokal; tidak cocok untuk publik internet. | Gunakan sertifikat CA tepercaya (misalnya **Let's Encrypt**) saat deployment dengan domain publik. |
| 4 | Sebagian PII di tabel `User` (`name`, `email`, `phone`) masih disimpan sebagai teks polos untuk kebutuhan login & kueri. | Kebocoran salinan database masih menampakkan kontak dasar penyewa (meski `nik`, `catatan`, dan `Reservation.notes` sudah terenkripsi AES-256-GCM). | Terapkan enkripsi untuk nomor telepon dan *blind index* (HMAC) untuk pencarian `email`. |
| 5 | Eksekusi `scripts/backup-db.sh` masih dijalankan manual dan arsip berada di host yang sama; belum ada rotasi versi kunci PII otomatis. | RPO harian bergantung pada kedisiplinan operator, dan rotasi `PRODUCT_ENCRYPTION_KEY` setelah ada data perlu migrasi. | Jadwalkan backup otomatis (cron/Task Scheduler) dengan salinan *off-site* serta tambahkan penanda versi kunci (`keyId`) pada format ciphertext. |
