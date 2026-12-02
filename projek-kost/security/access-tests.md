# Laporan Uji Kontrol Akses & Keamanan Kata Sandi
**Aplikasi:** R-Stay (Sistem Manajemen & Reservasi Kos)  
**Penanda Rilis:** `sec-0.2` (Revisi Terverifikasi Kode)

---

## 1. Bukti Penggunaan Fungsi Hash Lambat (Bcryptjs) & Sesi Aman

Untuk melindungi kata sandi pengguna pada tabel `User` (`prisma/schema.prisma`), sistem menggunakan fungsi *slow hashing* **Bcryptjs (Cost Factor = 10)** di `actions/auth.ts` (`registerUserAction` & `loginUserAction`).

Contoh format hash Bcrypt pada akun uji coba sintetis (bukan data produksi):
* **Akun Uji:** `admin_uji@rstay.internal` (`ADMIN`)
* **Format Hash Tersimpan:**
  ```text
  $2b$10$14CzoI9wMq9.Dffmb2/pDua0VhroMurHjsbRL8jMcWGtkJCBDeXta
  ```
* **Penjelasan Komponen:**
  * `$2b$` — Algoritma Bcrypt.
  * `$10$` — Cost factor `10` (1.024 putaran komputasi) untuk memperlambat serangan *brute-force*.
  * Karakter berikutnya adalah *salt* unik acak per akun dan nilai *hash*.
* **Pengamanan Sesi (`lib/session.ts` & `proxy.ts`):**
  * Sesi disimpan melalui cookie `'sesi'` dengan atribut **`HttpOnly: true`**, **`SameSite: 'lax'`**, masa berlaku 24 jam (`Max-Age: 86400`), serta tanda tangan **HMAC-SHA256** (`crypto.timingSafeEqual`) yang juga divalidasi terhadap penyimpanan/pencabutan sisi server (`serverSessionMap` & `revokedSessionIds`).
* **Rujukan Risiko:** `TM-01`, `TM-02` ([threat-model.md](file:///security/threat-model.md)).

---

## 2. Matriks Hak Akses Per Peran Nyata (RBAC & ReBAC)

Peran pengguna pada database (`User.role`) adalah **`PENYEWA`** dan **`ADMIN`**, ditambah pengunjung belum login (**Tamu / *Guest***):

| Fitur / Rute / Aksi Server | Tamu (*Guest*) | Penyewa (`PENYEWA`) | Pengelola (`ADMIN`) | Rujukan Risiko |
| :--- | :---: | :---: | :---: | :---: |
| **Lihat Katalog Publik (`/rooms`, `/rooms/[id]`)** | ✅ Diizinkan | ✅ Diizinkan | ✅ Diizinkan | - |
| **Ajukan Reservasi (`createBookingAction`)** | ❌ Ditolak (Wajib Sesi) | ✅ Diizinkan (Email sesi sendiri) | ✅ Diizinkan | `TM-01`, `TM-04` |
| **Lihat Profil & Riwayat Sendiri (`/profile`, `getUserReservationsAction`)** | ❌ Dialihkan ke `/masuk` | ✅ Milik sendiri saja | ✅ Semua akun | `TM-07` |
| **Ubah Profil Pengguna Lain (`updateUserProfileDbAction`)** | ❌ Ditolak | ❌ Ditolak (ReBAC/IDOR) | ✅ Diizinkan | `TM-07` |
| **Hapus Reservasi (`deleteReservationAction`)** | ❌ Ditolak | ✅ Milik sendiri saja | ✅ Semua reservasi | `TM-07`, `TM-10` |
| **Kelola Kamar & Katalog (`/katalog/*`, `actions/room.ts`)** | ❌ Dialihkan / Ditolak | ❌ Ditolak | ✅ Diizinkan | `TM-10` |
| **Lihat & Ubah Status Semua Reservasi (`getAllReservationsAction`, `updateReservationStatusAction`)** | ❌ Ditolak | ❌ Ditolak | ✅ Diizinkan | `TM-10` |

---

## 3. Matriks Skenario Uji Kontrol Akses (Positif vs Negatif, Rasio 1 : 1)

Seluruh mekanisme penegakan di bawah mengacu langsung pada implementasi `proxy.ts`, `lib/session.ts`, `actions/auth.ts`, `actions/room.ts`, dan `actions/booking.ts`:

### 3.1. Uji Akses Positif (Aksi Sah yang Diizinkan)

| No | Skenario Uji Positif | Peran Penguji | Target Rute / Aksi Server | Perilaku Sistem yang Diharapkan |
| :-: | :--- | :--- | :--- | :--- |
| **P-1** | Pengunjung melihat katalog kamar publik | *Guest* | `GET /rooms` & `getRoomsAction()` | Berhasil menampilkan daftar kamar kos tanpa perlu login. |
| **P-2** | Penyewa mengajukan reservasi kamar aktif | `PENYEWA` | `createBookingAction` (dengan cookie `'sesi'` sah) | Reservasi tersimpan; `totalPrice` dihitung otomatis di server berdasarkan tarif `Room` di PostgreSQL. |
| **P-3** | Penyewa melihat riwayat reservasi & memperbarui profil miliknya | `PENYEWA` | `getUserReservationsAction` & `updateUserProfileDbAction` | Berhasil membaca/memperbarui data miliknya sendiri; field `password` tidak pernah dikembalikan. |
| **P-4** | Admin mengakses halaman kelola katalog & mengubah status reservasi | `ADMIN` | `/katalog/tambah`, `createRoomAction`, `updateReservationStatusAction` | Diizinkan oleh `proxy.ts` dan Server Action; status reservasi berubah (`CONFIRMED` / `CANCELLED`). |

### 3.2. Uji Akses Negatif (Aksi Tidak Sah yang Ditolak *Fail-Closed*)

| No | Skenario Uji Negatif | Peran Penguji | Aksi Terlarang yang Dicoba | Mekanisme Penolakan Sistem | Rujukan Risiko |
| :-: | :--- | :--- | :--- | :--- | :---: |
| **N-1** | Tamu mengakses rute terproteksi atau memalsukan cookie `'sesi'` | *Guest* (tanpa cookie / cookie palsu) | Akses `/katalog/tambah`, `/dashboard/penyewa`, `/profile` atau panggil `createBookingAction` | `proxy.ts` memverifikasi HMAC & menolak dengan redirect ke `/masuk`; Server Action mengembalikan `{ success: false }` (`Akses ditolak (401)`). | `TM-01`, `TM-02` |
| **N-2** | Penyewa membaca/mengubah profil atau menghapus reservasi milik penyewa lain | `PENYEWA` A → data `PENYEWA` B | Panggil `getUserReservationsAction(emailB)`, `updateUserProfileDbAction(emailB, ...)`, atau `deleteReservationAction(idB)` | Pemeriksaan kepemilikan (*ReBAC*) di `actions/auth.ts` & `actions/booking.ts` menolak permintaan (`Akses ditolak (403)` / data kosong). | `TM-07` |
| **N-3** | Penyewa mengakses rute admin atau memanggil aksi CRUD kamar & konfirmasi reservasi | `PENYEWA` | Akses `/katalog/tambah` atau panggil `createRoomAction`, `deleteRoomAction`, `updateReservationStatusAction` | `proxy.ts` mengalihkan `/katalog/*` ke `/rooms`; `wajibSesiAdmin()` & guard `ADMIN` menolak mutasi dengan pesan `Akses ditolak (403)`. | `TM-10` |
| **N-4** | Penyewa mencoba mengirim nilai total harga palsu atau status reservasi tidak sah | `PENYEWA` / `ADMIN` | Manipulasi payload booking (`duration`/`price`) atau kirim status selain `PENDING`/`CONFIRMED`/`CANCELLED` | `actions/booking.ts` mengabaikan harga input klien (menghitung ulang `roomPrice * durationNumber * (1 - discount)` di server) dan menolak status tidak valid. | `TM-04` |

---

## 4. Kesimpulan
1. **Rasio Uji Seimbang (4 : 4):** Empat skenario akses sah (*positif*) dan empat skenario akses ilegal (*negatif*) dipetakan langsung ke komponen kode riil (`proxy.ts`, `lib/session.ts`, `actions/auth.ts`, `actions/room.ts`, `actions/booking.ts`).
2. **Sesi & Kata Sandi Aman:** Kata sandi dilindungi Bcryptjs Cost `10` dan sesi memakai cookie `HttpOnly` bertanda tangan HMAC-SHA256 sehingga tahan terhadap manipulasi di DevTools maupun pencurian skrip sisi klien.
3. **RBAC & ReBAC *Fail-Closed*:** Seluruh mutasi kamar, pengelolaan seluruh reservasi, dan perubahan data pengguna lain ditolak secara tertutup di sisi server apabila sesi tidak valid atau peran/kepemilikan tidak sesuai.
