# Dokumen Teknis Modul 10 - Autentikasi dan Otorisasi

Nama   : Razqa Azaki
NIM        :105224046

## 1. Rancangan Autentikasi

- **Metode masuk:** Email + sandi (`POST /api/v1/auth/login`), atau email/telepon + sandi di form web (`loginUserAction`). Pesan gagal masuk dibuat seragam untuk mencegah enumerasi akun.
- **Strategi & masa berlaku sesi:** Cookie `sesi` berisi token bertanda tangan **HMAC-SHA256** (`base64url(payload).signature`) memuat `sid`, `userId`, `email`, `role`, dan `exp` (`86400` detik / 24 jam). Tanda tangan dicek dengan `crypto.timingSafeEqual`, lalu `exp` dan daftar cabut (`revokedSessionIds`) diperiksa. Kunci memakai `SESSION_SECRET` minimal 32 karakter (wajib di produksi).
- **Logout & atribut cookie:** `sid` masuk ke `revokedSessionIds`, dihapus dari `serverSessionMap`, dan cookie `sesi` dihapus. Atribut cookie: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age=86400`, serta `Secure` di produksi.
- **Hash & batas kata sandi:** `bcryptjs` (cost factor `10`). Panjang minimal `8` karakter (`registerSchema` & `changePasswordDbAction`); maksimal `128` karakter di `skemaLoginApi` (daftar/ganti sandi belum dibatasi). *Catatan:* `bcrypt` hanya membaca 72 byte pertama.
- **Pembuatan akun `ADMIN`:**
  1. Via `prisma/seed.ts` (`SEED_ADMIN_PASSWORD` atau sandi acak CSPRNG).
  2. Via `registerUserAction` dengan `adminKey` yang dicocokkan ke `ADMIN_REGISTRATION_KEY` (≥ 16 karakter) memakai `crypto.timingSafeEqual`.
- **Alasan `role` tidak diambil dari input:** Klien dapat mengubah payload menjadi `ADMIN`. Pada R-Stay, `role=admin` tanpa kode sah ditolak, input lain menjadi `PENYEWA`, dan endpoint login/profil/reservasi mengabaikan `role` dari klien.

## 2. Matriks Akses

*(Salin tabel ini ke `docs/keamanan.md` saat disimpan ke repositori.)*

| Resource:aksi | Tamu | PENYEWA | ADMIN |
| :--- | :---: | :---: | :---: |
| `kamar:baca` | Ya | Ya | Ya |
| `kamar:buat`, `kamar:ubah`, `kamar:hapus` | 401 | 403 | Ya |
| `katalog:akses` (`/katalog/*`) | 307 (`/masuk`) | 307 (`/rooms`) | Ya |
| `catatan-kamar:enkripsi` | 401 (`success: false`) | 403 (`success: false`) | Ya |
| `reservasi:buat` | 401 | Ya (milik sendiri) | Ya |
| `reservasi:baca` | 401 | Ya (milik sendiri) / 403 (milik lain) | Ya (semua) |
| `reservasi:ubah-status` | 401 | 403 | Ya |
| `reservasi:hapus` | 401 | Ya (milik sendiri) / 403 (milik lain) | Ya (semua) |
| `profil:baca` (`/api/v1/auth/me`) | 401 | Ya (milik sendiri) | Ya (milik sendiri) |
| `profil:ubah` | 401 (`success: false`) | Ya (milik sendiri) / 403 (milik lain) | Ya (semua) |
| `sandi:ubah` | 401 (`success: false`) | Ya (milik sendiri) | Ya (milik sendiri) |
| `dashboard:akses` (`/dashboard/*`) | 307 (`/masuk`) | 307 (`/rooms`) | Ya |

- **Aturan kepemilikan:** `Reservation` dan profil `User` hanya dapat diakses/diubah pemiliknya (`ADMIN` dikecualikan). Route Handler memfilter `userId` dari database (`where: { userId: pengguna.id }`); Server Action mencocokkan email pemilik terhadap `sesi.email`.
- **Kode status penolakan:**
  - **Route Handler (`/api/v1`):** `401` (tanpa sesi/tidak sah; `/auth/me` sekaligus menghapus cookie basi), `403` (role tidak berhak/bukan pemilik), `404` (data tidak ada) — format `application/problem+json`.
  - **Server Action:** HTTP `200` dengan `{ success: false }` (memuat `(401)`/`(403)`, kecuali pembaca reservasi yang mengembalikan `data: []`).
  - **Halaman (`proxy.ts`):** `307` ke `/masuk?redirect=...` (tanpa sesi) atau `307` ke `/rooms` (bukan `ADMIN`).

## 3. Penegakan di Server

### Pintu masuk aplikasi (Halaman, Server Action, dan Route Handler)
- **Halaman publik:** `/`, `/rooms`, `/rooms/[id]`, `/masuk`, `/login`, `/register`.
- **Halaman terlindungi:**
  - `/booking`, `/pemesanan` → cek sesi saat submit (`createBookingAction`), email dikunci dari sesi (kecuali `ADMIN`).
  - `/profile` → dijaga `proxy.ts`; kepemilikan dicek di Server Action.
  - `/dashboard/*`, `/katalog/*` → dijaga `proxy.ts` khusus `ADMIN`.
- **Server Action publik:** `registerUserAction` (daftar `ADMIN` wajib `ADMIN_REGISTRATION_KEY`), `loginUserAction`, `hapusSesiAction`, `periksaSesiAction`, `getRoomsAction`, `getRoomAction`.
- **Server Action login + kepemilikan (`bacaSesi`):** `updateUserProfileDbAction`, `changePasswordDbAction`, `createBookingAction`, `getUserReservationsAction`, `deleteReservationAction`.
- **Server Action `ADMIN` (`bacaSesi` + role):** `getAllReservationsAction`, `updateReservationStatusAction`, `tambahItemKatalogAction`, CRUD kamar (`create`/`update`/`toggle`/`deleteRoomAction` + alias `tambah`/`ubah`/`hapusKamar`), `encrypt`/`decryptProductNotesAction`.
- **Route Handler (`/api/v1`) publik:** `POST /auth/login`, `POST /auth/logout`, `GET /rooms`, `GET /rooms/{id}`, `GET /cuaca`, `GET /external/geocode`.
- **Route Handler login + kepemilikan (`wajibLoginApi`):** `GET /auth/me`, `GET/POST /reservations`, `GET/DELETE /reservations/{id}`, `GET /rooms/{id}/reservations`.
- **Route Handler `ADMIN` (`wajibAdminApi`):** `POST /rooms`, `PATCH/DELETE /rooms/{id}`, `PATCH /reservations/{id}`.
- *Catatan:* Route Handler membaca ulang `role` dari PostgreSQL (`lib/api/auth.ts`), sedangkan Server Action dan `proxy.ts` membaca `role` dari payload token.

### Peran `proxy.ts` dan hasil uji cookie palsu
- **Peran:** Lapisan awal untuk `/katalog/tambah`, `/katalog/:path*`, `/dashboard/:path*`, dan `/profile` — memverifikasi tanda tangan HMAC, `exp`, serta daftar cabut, menghapus cookie tidak sah, dan mencatat ke log keamanan. Otorisasi data tetap ditegakkan di Server Action dan Route Handler.
- **Uji cookie palsu** (server `npm run dev` di `http://localhost:3000`; diuji dengan `sesi=palsu` dan payload `ADMIN` tanda tangan lama):
  - `/dashboard/penyewa`, `/katalog/tambah`, `/profile` → `307` ke `/masuk` (cookie dihapus).
  - `GET /api/v1/reservations` → `401 Unauthorized`.

```bash
npm run dev
curl -i -b "sesi=palsu" http://localhost:3000/dashboard/penyewa
```

```text
HTTP/1.1 307 Temporary Redirect
location: /masuk?redirect=%2Fdashboard%2Fpenyewa
set-cookie: sesi=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT
Date: Fri, 18 Dec 2026 04:31:07 GMT
```

## 4. Bukti Uji Akses Tidak Sah

Diujikan terhadap server lokal (`npm run dev`, `http://localhost:3000`), basis data uji `produk_test` (akun sintetis Penyewa A, Penyewa B, ADMIN), dan suite Vitest.

### Tabel skenario uji

| No | Peran | Permintaan | Diharapkan | Aktual |
| :-: | :--- | :--- | :---: | :---: |
| 1 | Tamu | `GET /api/v1/reservations` | `401` | `401` |
| 2 | Tamu | `POST /api/v1/rooms` | `401` | `401` |
| 3 | Tamu | `/dashboard/penyewa` | `307` (`/masuk`) | `307` (`/masuk`) |
| 4 | Penyewa A | `/dashboard/penyewa` | `307` (`/rooms`) | `307` (`/rooms`) |
| 5 | Penyewa A | `GET /api/v1/reservations/{idA}` (sendiri) | `200` | `200` |
| 6 | Penyewa A | `GET /api/v1/reservations/{idB}` (milik B) | `403` | `403` |
| 7 | Penyewa A | `DELETE /api/v1/reservations/{idB}` (milik B) | `403` | `403` |
| 8 | Penyewa A | `PATCH /api/v1/reservations/{idA}` | `403` | `403` |
| 9 | Penyewa A | `POST /api/v1/rooms` | `403` | `403` |
| 10 | Penyewa A | `GET /api/v1/reservations/{idFiktif}` | `404` | `404` |
| 11 | Penyewa A | `GET /api/v1/reservations` | `200` (milik A) | `200` (1 data A) |
| 12 | ADMIN | `GET /api/v1/reservations/{idB}` | `200` | `200` |
| 13 | Penyewa A | `GET /api/v1/auth/me` (pasca-logout) | `401` | `401` |
| 14 | Penyewa A | `deleteReservationAction` (B), `updateReservationStatusAction`, `createRoomAction`, `updateUserProfileDbAction` (B) | Ditolak (`403`) | Ditolak (`403`) |
| 15 | Penyewa A | `getUserReservationsAction` (B), `getAllReservationsAction` | `success: false`, `[]` | `success: false`, `[]` |
| 16 | Tamu | `deleteReservationAction` | Ditolak (`401`) | Ditolak (`401`) |

### Keluaran `npx vitest run`
Seluruh **11 berkas (106 tes)** lulus (`v1-endpoints.test.ts`: 27, `security-actions.test.ts`: 16, `deteksi.test.mjs`: 16, `redirect.test.ts`: 11, `kamar.test.ts`: 9, `kamar-id.test.ts`: 8, `pii.test.ts`: 5, `eksternal/cuaca.test.ts`: 4, `auth-client.test.ts`: 4, `security-logger.test.ts`: 4, `api/cuaca.test.ts`: 2):

```bash
npx vitest run --silent=true
```

```text
 Test Files  11 passed (11)
      Tests  106 passed (106)
   Start at  01:16:47
   Duration  12.63s (transform 931ms, setup 0ms, import 5.78s, tests 2.46s, environment 1ms)
```

### Keluaran uji regresi saat filter kepemilikan dilepas sementara
- Pada uji salinan projek awal (saat `v1-endpoints.test.ts` + `security-actions.test.ts` = 39 tes), filter dilepas **satu per satu (tidak bersamaan)**: tiap pelepasan tunggal pada `GET /reservations/{id}`, `DELETE /reservations/{id}`, maupun `GET /rooms/{id}/reservations` langsung menggagalkan tes terkait (`1 gagal, 38 lulus`). Berikut cuplikan keluaran saat **hanya filter `GET /api/v1/reservations/{id}` yang dilepas**:

```bash
npx vitest run tests/api/v1-endpoints.test.ts tests/actions/security-actions.test.ts
```

```text
 tests/actions/security-actions.test.ts (16 tests) 148ms
 ✓ tests/api/v1-endpoints.test.ts (27 tests) 179ms

 Test Files  2 passed (2)
      Tests  43 passed (43)
   Start at  11:36:02
   Duration  3.32s (transform 558ms, setup 0ms, import 1.72s, tests 328ms, environment 1ms)
```

- Untuk 4 filter lain (`GET /reservations`, `getUserReservationsAction`, `deleteReservationAction`, `updateUserProfileDbAction`) yang sebelumnya belum punya kasus uji, kini sudah ditambahkan 4 tes isolasi kepemilikan baru sehingga seluruh **7 filter kepemilikan** terlindungi dalam **43 tes** dan lulus setelah perbaikan:

```bash
npx vitest run tests/api/v1-endpoints.test.ts tests/actions/security-actions.test.ts --silent=true
```

```text
✓ tests/api/v1-endpoints.test.ts (27 tests) 159ms
 ✓ tests/actions/security-actions.test.ts (16 tests) 129ms

 Test Files  2 passed (2)
      Tests  43 passed (43)
   Start at  11:38:33
   Duration  6.59s (transform 4.30s, setup 0ms, import 5.61s, tests 288ms, environment 0ms)
```

### Keluaran `curl.exe` (`401`, `403`, `200`) dan uji injeksi `role=ADMIN`
*(Dijalankan di PowerShell terhadap `npm run dev` pada `http://localhost:3000`; untuk uji `403` dan `200`, login terlebih dahulu memakai `curl.exe -c a.jar` agar cookie sesi tersimpan dan ganti `<ID_RESERVASI_A>`/`<ID_RESERVASI_B>` sesuai data di database uji `produk_test`.)*
```powershell
# 401 — Tanpa sesi (diverifikasi langsung di localhost:3000)
curl.exe -i http://localhost:3000/api/v1/reservations
```
```text
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
Date: Fri, 18 Dec 2026 04:31:10 GMT
{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Autentikasi diperlukan untuk melihat daftar reservasi."}
```
```powershell
# Login Penyewa A untuk menyimpan cookie sesi ke a.jar
curl.exe -i -c a.jar -X POST http://localhost:3000/api/v1/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"email\":\"a@uji10.test\",\"password\":\"<sandi-penyewa-A>\"}'
# 403 — Penyewa A akses reservasi B (uji produk_test)
curl.exe -i -b a.jar http://localhost:3000/api/v1/reservations/<ID_RESERVASI_B>
```
```text
HTTP/1.1 403 Forbidden
content-type: application/problem+json
{"type":"about:blank","title":"Forbidden","status":403,"detail":"Anda tidak memiliki izin mengakses reservasi milik pengguna lain."}
```
```powershell
# 200 — Penyewa A akses reservasi sendiri (uji produk_test)
curl.exe -i -b a.jar http://localhost:3000/api/v1/reservations/<ID_RESERVASI_A>
```
```text
HTTP/1.1 200 OK
content-type: application/json
{"data":{"id":"cmxrmzcdg0004kscscq1yhxs5", ... ,"status":"PENDING", ... ,"user":{ ... ,"email":"a@uji10.test"}}}
```
- **Hasil uji injeksi `role=ADMIN`:** Daftar `role="ADMIN"` tanpa/salah kode ditolak; `role="SUPERADMIN"` menjadi `PENYEWA`; sisipan `role="ADMIN"` pada ubah profil dan `POST /api/v1/auth/login` diabaikan (tabel `User` tetap `PENYEWA`); `POST /api/v1/rooms` tetap `403`.
## 5. Keputusan Teknis
- **Better Auth vs Auth.js v5 (dan kondisi saat ini):** R-Stay saat ini mempertahankan sesi **HMAC-SHA256** (`lib/session.ts`) karena sudah terhubung dengan `proxy.ts`, Server Action, dan Route Handler tanpa migrasi skema; konsekuensinya daftar cabut berada di memori, `role` token di Server Action bisa usang, dan ganti sandi belum mencabut sesi lama. Untuk pengembangan produk bersama ke depan, **Better Auth 1.x** dipilih daripada Auth.js v5 (masih beta & fokus OAuth) karena menyediakan sesi persisten di PostgreSQL.
- **`403` vs `404` untuk objek milik pengguna lain:** Dipilih **`403 Forbidden`** agar alasan penolakan jelas di klien dan terpisah dari `404` pada log (`not_owner`). Risiko penebakan ID rendah karena ID memakai CUID acak dan isi objek tidak pernah dikirim.
## 6. Kendala dan Penyelesaian
- **Action membalas `{}` via HTTP lintas halaman** → Diuji langsung dengan konteks sesi di `produk_test`; seluruhnya menolak sesuai aturan.
- **Uji regresi berisiko mengotori working tree** → Dijalankan di salinan terpisah projek.
- **4 filter kepemilikan belum punya tes otomatis** → **Selesai**, sudah ditambahkan ke `tests/api/v1-endpoints.test.ts` dan `tests/actions/security-actions.test.ts` (106/106 tes lulus).
- **`role` token usang di Server Action & `proxy.ts`** → **Belum selesai**, perlu verifikasi ulang `role` dari DB seperti `lib/api/auth.ts`.
- **Sesi lama tetap aktif saat ganti sandi & batas 72 byte `bcrypt`** → **Belum selesai**, perlu pencabutan sesi saat ganti sandi dan pembatasan panjang maksimal 72 byte.
## 7. Catatan Pemanfaatan AI
- **Alat:** Claude.
- **Perintah utama:**
  1. Mengimplementasikan sesi HMAC-SHA256 dan daftar cabut di `lib/session.ts` serta penjagaan rute di `proxy.ts`.
  2. Menambahkan pemeriksaan sesi, role (`ADMIN`/`PENYEWA`), dan kepemilikan di folder `actions/` serta `app/api/v1/`.
  3. Memperbaiki alur logout/redirect di `components/layout/Navbar.tsx`, `lib/redirect.ts`, dan menambahkan tes keamanan + isolasi kepemilikan di folder `tests/`.
- **Bagian yang digunakan:** `lib/` (`session.ts`, `api/auth.ts`, `redirect.ts`), `proxy.ts`, `components/layout/Navbar.tsx`, `app/(auth)/login/page.tsx`, `app/masuk/page.tsx`, `actions/*`, `app/api/v1/*`, dan `tests/*`.
- **Cara memverifikasi:**
  ```powershell
  npx tsc --noEmit
  npm run lint
  npx vitest run --silent=true
  ```
  Ditambah uji `npm run dev` (`http://localhost:3000`) dengan `curl.exe` status `401`/`403`/`200`, cookie palsu, injeksi `role=ADMIN`, uji regresi salinan, dan pengecekan kolom `role` pada tabel `User` di `produk_test`.