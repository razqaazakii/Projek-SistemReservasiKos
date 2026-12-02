# Evaluasi Keamanan Aplikasi — R-Stay (`v0.3`)
**Acuan Standar:** OWASP Top 10:2025, RFC 9457 (*Problem Details for HTTP APIs*), dan OpenAPI 3.1  
**Cakupan Evaluasi:** RESTful API (`/api/v1/*`), Server Actions (`actions/*`), Penjaga Rute (`proxy.ts`), Manajemen Sesi (`lib/session.ts`), dan Kriptografi (`lib/crypto_core.js`)

---

## 1. Ringkasan Arsitektur Keamanan
Aplikasi **R-Stay** (`projek-kost`) menerapkan pertahanan berlapis (*defense in depth*) pada Next.js App Router dan PostgreSQL (Prisma ORM):
1. **Autentikasi & Manajemen Sesi:** Verifikasi kredensial sisi server berbasis *slow hashing* `bcryptjs` (Cost Factor `10`) serta sesi cookie `'sesi'` dengan atribut `HttpOnly: true`, `SameSite: lax`, dan tanda tangan **HMAC-SHA256** (`crypto.timingSafeEqual`) yang juga mendukung pencabutan sesi (*revocation*) saat logout ([lib/session.ts](../lib/session.ts)).
2. **Otorisasi RBAC & ReBAC (*Fail-Closed*):** Pembatasan peran `ADMIN` dan `PENYEWA` serta kepemilikan sumber daya (*ownership* `userId`/`email`) di level `proxy.ts`, Server Actions (`actions/auth.ts`, `actions/room.ts`, `actions/booking.ts`), dan Route Handler `/api/v1/*` ([lib/api/auth.ts](../lib/api/auth.ts)).
3. **Validasi Masukan & Kontrak Error:** Validasi ketat dengan **Zod v3** ([lib/skema.ts](../lib/skema.ts)) dan standarisasi seluruh galat REST API memakai format **RFC 9457** (`application/problem+json`) melalui [lib/api/problem.ts](../lib/api/problem.ts).
4. **Kriptografi & Isolasi Infrastruktur:** Catatan internal produk dilindungi **AEAD AES-256-GCM** dengan context binding AAD ([lib/crypto_core.js](../lib/crypto_core.js)), serta isolasi layanan database PostgreSQL di jaringan internal Docker ([docker-compose.yml](../docker-compose.yml)).

---

## 2. Pemetaan & Evaluasi OWASP Top 10:2025

Berikut hasil evaluasi terhadap **7 kategori OWASP Top 10:2025** yang paling relevan dengan produk R-Stay:

### 2.1 `A01:2025` — Broken Access Control *(termasuk SSRF)*
* **Potensi Risiko:**
  * Pengguna tanpa login atau penyewa (`PENYEWA`) mencoba membuat, mengubah, atau menghapus data kamar kos (`/api/v1/rooms*`, `actions/room.ts`), atau menyetujui/menolak reservasi (`PATCH /api/v1/reservations/{id}`, `updateReservationStatusAction`).
  * Serangan IDOR: `PENYEWA` A membaca/menghapus reservasi milik `PENYEWA` B atau mengubah profil akun lain.
  * *Server-Side Request Forgery* (SSRF) apabila parameter URL tujuan pada endpoint integrasi eksternal dapat dikendalikan oleh klien.
* **Kontrol yang Diterapkan:**
  * Penegakan helper `wajibLoginApi` (`401 Unauthorized`) dan `wajibAdminApi` (`403 Forbidden`) pada `POST /api/v1/rooms`, `PATCH/DELETE /api/v1/rooms/{id}`, `GET /api/v1/rooms/{id}/reservations`, dan `GET/POST/PATCH/DELETE /api/v1/reservations*`.
  * Isolasi kepemilikan (*ReBAC*): `PENYEWA` hanya dapat melihat atau menghapus reservasi dengan `userId` sesuai sesi server aktif.
  * Penjagaan *fail-closed* serupa ditegakkan di `actions/room.ts` (`wajibSesiAdmin()`), `actions/booking.ts`, `actions/auth.ts` (`updateUserProfileDbAction`), serta boundary `proxy.ts` untuk `/katalog/*`, `/dashboard/*`, dan `/profile`.
  * **Mitigasi SSRF:** [app/api/v1/external/geocode/route.ts](../app/api/v1/external/geocode/route.ts) mengunci host tujuan ke URL statis `https://nominatim.openstreetmap.org/search`; klien hanya mengirim parameter pencarian teks `q` yang sudah divalidasi Zod.
* **Bukti Pengujian:** Suite Vitest ([tests/api/v1-endpoints.test.ts](../tests/api/v1-endpoints.test.ts)) menguji penolakan `401` tanpa sesi / cookie palsu, `403` saat `PENYEWA` mencoba mutasi kamar atau `PATCH` status reservasi, `403` akses `GET` & `DELETE` reservasi lintas pengguna, serta verifikasi filter `where: { userId }`.
* **Risiko Tersisa (*Residual Risk*):** Halaman UI lama (`/login`, `/register`) masih menyimpan metadata tampilan klien di `localStorage` (`lib/auth.ts`) sebagai fallback akun demo lokal; namun seluruh mutasi data dan akses API di sisi server tetap bergantung penuh pada cookie `'sesi'` `HttpOnly` yang terverifikasi.

### 2.2 `A02:2025` — Security Misconfiguration
* **Potensi Risiko:** Cookie sesi terbaca lewat JavaScript browser (`httpOnly: false`), password database fallback tertulis di `docker-compose.yml`, atau port database terbuka ke jaringan publik.
* **Kontrol yang Diterapkan:**
  * Cookie `'sesi'` dikunci dengan `httpOnly: true`, `sameSite: 'lax'`, dan `secure: process.env.NODE_ENV === 'production'`.
  * Fallback password default dihapus dari `docker-compose.yml` (`${POSTGRES_PASSWORD:?...}`), container aplikasi berjalan sebagai user non-root `nextjs` (`UID 1001`) di [Dockerfile](../Dockerfile), dan PostgreSQL hanya di-`expose` pada port `5432` di network internal `rstay-internal-net`.
* **Risiko Tersisa:** Terminasi TLS (HTTPS port `443` via reverse proxy) dan pembatasan firewall host belum diaktifkan langsung di `docker-compose.yml` saat ini (disiapkan terpisah pada tahap infrastruktur keamanan jaringan).

### 2.3 `A04:2025` — Cryptographic Failures
* **Potensi Risiko:** Kebocoran kata sandi plaintext bila database diretas, pemalsuan isi cookie sesi, atau modifikasi ciphertext/pemindahan konteks (*context-swap*) pada catatan internal kamar.
* **Kontrol yang Diterapkan:**
  * Hashing password memakai `bcryptjs` Cost Factor `10` (`$2b$10$...`).
  * Payload cookie sesi ditandatangani **HMAC-SHA256** dan diverifikasi secara waktu-konstan (`crypto.timingSafeEqual`).
  * Catatan rahasia kamar dilindungi AEAD **AES-256-GCM** dengan nonce 96-bit CSPRNG, tag otentikasi 128-bit, serta context binding AAD `kamar:<roomId>` (`lib/crypto_core.js`).
* **Bukti Pengujian:** Suite Jest ([__tests__/crypto_core.test.js](../__tests__/crypto_core.test.js), 14 skenario) memverifikasi roundtrip AES-256-GCM, penolakan tampering ciphertext/tag, penolakan pertukaran AAD, serta verifikasi password & HMAC.
* **Risiko Tersisa:** Di lingkungan produksi, variabel `SESSION_SECRET` wajib diisi melalui `.env` (jika kosong sistem gagal tertutup). Di lingkungan pengembangan lokal tanpa `SESSION_SECRET`, kunci HMAC jatuh kembali ke `PRODUCT_ENCRYPTION_KEY` atau kunci acak per proses.

### 2.4 `A05:2025` — Injection
* **Potensi Risiko:** Injeksi SQL melalui parameter filter/ID atau pengiriman tipe data tak terduga ke query database.
* **Kontrol yang Diterapkan:**
  * Seluruh akses database menggunakan query terparameterisasi **Prisma ORM** (`@/lib/prisma`) tanpa string SQL mentah terinterpolasi.
  * Seluruh input JSON body, query string, dan parameter path `[id]` divalidasi terlebih dahulu menggunakan **Zod v3** (`lib/skema.ts` dan `lib/validations/*`).
* **Bukti Pengujian:** Suite Vitest menguji penolakan `400 Bad Request` untuk format `id` tidak valid dan parameter paginasi/geocode cacat, serta `422 Unprocessable Content` untuk body yang gagal validasi Zod.

### 2.5 `A06:2025` — Insecure Design
* **Potensi Risiko:** Penyerang mengirim nilai `totalPrice` rendah atau status `CONFIRMED` langsung saat membuat reservasi untuk mengakali biaya sewa.
* **Kontrol yang Diterapkan:**
  * Baik pada `POST /api/v1/reservations` maupun `createBookingAction`, nilai `totalPrice` **selalu dihitung ulang di sisi server** dari tarif `room.price` di PostgreSQL.
  * Status awal reservasi dikunci menjadi `'PENDING'` dan ketersediaan kamar (`isAvailable`) dicek terlebih dahulu (`409 Conflict` bila penuh).
* **Bukti Pengujian:** Vitest memverifikasi `prisma.reservation.create` menerima `totalPrice = room.price * durationMonths` dan `status: 'PENDING'` milik `userId` sesi aktif, serta menolak kamar penuh dengan `409 Conflict`.

### 2.6 `A07:2025` — Authentication Failures
* **Potensi Risiko:** Enumerasi akun saat login gagal, kebocoran hash `password` pada respons API/Server Action, sesi kedaluwarsa/logout tetap dipakai ulang, atau kondisi balapan cookie saat login UI.
* **Kontrol yang Diterapkan:**
  * `POST /api/v1/auth/login` mengembalikan pesan galat generik `401` (`"Email atau password tidak valid."`) baik untuk email tak ditemukan maupun sandi salah.
  * Seluruh query profil, `findUserByEmailAction`, dan reservasi memakai `select` eksplisit sehingga `user.password` tidak pernah ikut terkirim ke klien.
  * Halaman login ([app/(auth)/login/page.tsx](../app/%28auth%29/login/page.tsx)) kini memverifikasi kredensial database langsung via `loginUserAction` di sisi server dan menunggu sesi server sebelum navigasi ke rute terproteksi `proxy.ts`.
  * Token sesi memiliki masa berlaku (`exp` 24 jam) dan dicatat ke `revokedSessionIds` + dihapus dari `serverSessionMap` saat `POST /api/v1/auth/logout`.
* **Bukti Pengujian:** Vitest memverifikasi respons login & `/auth/me` bebas `password`, cookie memiliki flag `HttpOnly`, dan token yang sudah `POST /api/v1/auth/logout` langsung ditolak `401` bila dipakai ulang.
* **Risiko Tersisa:** Belum tersedia pembatasan laju (*rate limiting*) atau penguncian akun sementara terhadap percobaan login berulang (*brute-force*) di level aplikasi.

### 2.7 `A09:2025` — Security Logging and Alerting Failures & `A10:2025` — Mishandling of Exceptional Conditions
* **Kontrol yang Diterapkan (`A10:2025`):**
  * Seluruh error API `/api/v1/*` dikembalikan secara konsisten menggunakan **RFC 9457 (`application/problem+json`)** melalui [lib/api/problem.ts](../lib/api/problem.ts) (`400`, `401`, `403`, `404`, `409`, `422`, `502`, `504`) tanpa pernah membocorkan stack trace, struktur tabel Prisma, atau respons error mentah pihak ketiga.
  * Integrasi layanan eksternal OpenStreetMap Nominatim memakai batas waktu `AbortSignal.timeout(8000)` sehingga gangguan layanan pihak ketiga menghasilkan `504 Gateway Timeout` / `502 Bad Gateway` yang bersih dan ditangani oleh komponen UI [CekLokasiPeta.tsx](../components/rooms/CekLokasiPeta.tsx).
* **Bukti Pengujian:** Vitest memverifikasi respons RFC 9457 (`application/problem+json`) pada skenario query invalid (`400`), alamat tidak ditemukan (`404`), dan simulasi timeout Nominatim (`504`).
* **Risiko Tersisa (`A09:2025`):** Aplikasi baru mencatat galat ke output konsol standar (`console.error`/`console.warn`); pencatatan log keamanan terpusat terstruktur beserta mekanisme peringatan insiden aktif belum dipasang di tahap Milestone 3 ini dan menjadi prioritas pada penguatan operasional berikutnya.

---

## 3. Matriks Ringkas Verifikasi Keamanan Otomatis

| Suite Pengujian | Perintah | Cakupan Utama |
| :--- | :--- | :--- |
| **Vitest REST API & Keamanan** | `npm run test:api` | Validasi Zod (`400`/`422`), `401` tanpa sesi/pasca-logout, `403` RBAC (`PENYEWA` vs `ADMIN`) & ReBAC lintas user (`GET`/`DELETE`), kalkulasi harga server, isolasi data kamar/reservasi, serta timeout layanan eksternal (`504`). |
| **Jest Kriptografi** | `npm test` | Integritas & kerahasiaan AEAD **AES-256-GCM** (roundtrip, tampering ciphertext/tag/AAD), verifikasi password, dan tanda tangan HMAC. |
| **OpenAPI Linter** | `npx @redocly/cli lint docs/api/openapi.yaml` | Validasi kontrak OpenAPI 3.1 termasuk `securitySchemes.cookieAuth` dan respons error RFC 9457 ([openapi.yaml](./api/openapi.yaml)). |
