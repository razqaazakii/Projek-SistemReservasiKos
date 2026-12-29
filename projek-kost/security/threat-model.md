# Threat Model (STRIDE): R-Stay

## 1. Pendahuluan
Dokumen *Threat Model* ini menguraikan analisis ancaman keamanan siber pada produk **R-Stay** (`projek-kost`) menggunakan metodologi **STRIDE** (*Spoofing, Tampering, Repudiation, Information Disclosure, Denial of Service, Elevation of Privilege*). Seluruh ancaman diturunkan langsung dari Diagram Aliran Data ([dfd.md](dfd.md)) dan inventaris aset ([asset-inventory.md](asset-inventory.md)) sesuai implementasi aktual aplikasi.

## 2. Tabel Analisis Ancaman STRIDE (10 Ancaman)

| No | ID Ancaman | Elemen DFD Terdampak | Kategori STRIDE | Aset Terdampak | Deskripsi Spesifik Ancaman pada Produk R-Stay |
| :---: | :---: | :--- | :--- | :--- | :--- |
| **1** | TM-01 | PR-01 (Autentikasi Pengguna) | **S**poofing | AST-01 (Password Hash scrypt) | Penyerang melakukan serangan *brute-force* atau *credential stuffing* pada form `/login` (`loginUserAction`) untuk menebak kata sandi akun `ADMIN` atau `PENYEWA`. |
| **2** | TM-02 | PR-01 & TB-01 (Cookie `'sesi'`) | **S**poofing | AST-02 (Sesi Cookie `'sesi'`) | Penyerang memanfaatkan atribut cookie non-`HttpOnly` melalui celah XSS atau memodifikasi nilai cookie `'sesi'` di DevTools untuk menyamar sebagai pengguna lain tanpa login yang sah. |
| **3** | TM-03 | DS-02 & PR-02 (Enkripsi Produk) | **T**ampering | AST-06 (Catatan Kamar AES-256-GCM) | Penyerang memodifikasi bit ciphertext catatan rahasia kamar atau melakukan *context-swap* antar kamar (`roomId` berbeda) untuk mengelabui informasi harga/syarat internal pengelola. |
| **4** | TM-04 | PR-03 (Pengajuan Reservasi) | **T**ampering | AST-05 (Data & Nominal `Reservation`) | Penyewa mencegat request formulir `/booking` (`createBookingAction`) dan memanipulasi nilai harga sewa atau durasi agar `totalPrice` yang tersimpan di tabel `Reservation` jauh lebih murah dari tarif asli kamar. |
| **5** | TM-05 | PR-02 & PR-03 (Mutasi Data Kos) | **R**epudiation | AST-05 & AST-06 (Data Kamar & Reservasi) | Pengguna mengubah status reservasi (`CONFIRMED`/`CANCELLED`) atau menghapus data kamar/penghuni tanpa adanya *audit trail* terpusat yang merekam waktu tersinkron, aktor, dan aksi yang dijalankan. |
| **6** | TM-06 | PR-01 & PR-03 (Log Aktivitas) | **R**epudiation | AST-02 & AST-05 (Sesi & Transaksi) | Pengguna dapat menyangkal telah melakukan login atau pengajuan/pembatalan reservasi karena sistem belum menyimpan log keamanan terstruktur di sisi server yang mengaitkan `sessionId`/`userId` dengan permintaan HTTP. |
| **7** | TM-07 | DS-01 & DS-02 (Data Identitas & Reservasi) | **I**nformation Disclosure | AST-03 & AST-04 (Data e-KYC/KTP & Profil) | Penyewa atau pihak tanpa izin mengakses data profil, daftar penghuni, atau detail identitas penyewa lain (IDOR) melalui Server Action atau rute UI yang belum memvalidasi kepemilikan (`userId`) dan peran `ADMIN`. |
| **8** | TM-08 | TB-01 → TB-02 (Lalu Lintas Jaringan) | **I**nformation Disclosure | AST-01 & AST-02 (Kredensial & Cookie Sesi) | Pengelola atau penyewa mengakses R-Stay lewat jaringan publik tanpa enkripsi TLS/HTTPS sehingga kredensial login dan cookie `'sesi'` rentan disadap, atau API membocorkan hash `password` di respons profil. |
| **9** | TM-09 | PR-01 & PR-02 (Akses Rute & DB) | **D**enial of Service | AST-06 & AST-08 (Server Next.js & PostgreSQL) | Penyerang membanjiri rute `/login`, `/rooms`, atau aksi mutasi secara berulang tanpa pembatasan laju (*rate limiting*) hingga koneksi PostgreSQL jenuh dan layanan lambat/tidak responsif. |
| **10** | TM-10 | PR-02 & PR-03 (Dasbor & Kelola Kos) | **E**levation of Privilege | AST-08 (Server Actions & Rute Admin) | Pengguna berrole `PENYEWA` atau tamu tanpa sesi mengakses URL `/dashboard/penyewa`, `/katalog/tambah`, atau memanggil aksi admin (`createRoomAction`, `updateReservationStatusAction`, `getAllReservationsAction`) secara langsung (*Broken Access Control*). |

---

## 3. Kesimpulan Pemodelan Ancaman
Kesepuluh ancaman di atas diturunkan langsung dari komponen nyata R-Stay (`actions/auth.ts`, `actions/room.ts`, `actions/booking.ts`, `lib/session.ts`, `lib/crypto_core.js`, `proxy.ts`, dan PostgreSQL 3NF). Lima ancaman berdampak paling kritis dipilih ke dalam [risk-register.md](risk-register.md) pada `sec-0.1`, lalu TM-08 dan TM-09 ditambahkan pada `sec-0.3` sehingga register memuat tujuh risiko prioritas untuk dimitigasi bertahap pada **Tugas 2 (`sec-0.2`)** dan **Tugas 3 (`sec-0.3`)**.
