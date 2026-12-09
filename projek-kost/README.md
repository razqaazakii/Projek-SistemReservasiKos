# Sistem Reservasi Kos - Dokumentasi Proyek

**Mata Kuliah: Kriptografi**

---

## 1. Informasi Pengembang

| Field    | Keterangan  |
| :------- | :---------- |
| **Nama** | Razqa Azaki |
| **NIM**  | 105224046   |

---

## 2. Kebutuhan Kriptografi

### Tabel Kebutuhan Keamanan

Tabel ini memetakan data penting di dalam aplikasi beserta perlindungan spesifik yang harus diterapkan untuk menjaga keamanannya.

| No  | Data / Aset yang Dilindungi | Tujuan Keamanan                                                                          | Komponen Kriptografi          | Prioritas |
| :-: | :-------------------------- | :--------------------------------------------------------------------------------------- | :---------------------------- | :-------: |
|  1  | Password pengguna           | Kerahasiaan: Password asli tidak boleh disimpan di pangkalan data (database).            | `bcryptjs` (Cost 10) untuk login; `lib/crypto_core.js` SHA-256 + Salt + Pepper untuk uji utilitas |  Tinggi   |
|  2  | Integritas data reservasi   | Integritas: Mencegah data transaksi diubah secara diam-diam oleh pihak ketiga.           | HMAC-SHA256                                                                                        |  Tinggi   |
|  3  | Token sesi autentikasi      | Autentikasi: Token tidak dapat dipalsukan dan cookie tidak terbaca skrip klien.          | Cookie `HttpOnly` bertanda tangan HMAC-SHA256 (`lib/session.ts`); `randomBytes(48)` di utilitas   |  Tinggi   |
|  4  | Objek data reservasi (JSON) | Integritas: Mendeteksi perubahan sekecil apa pun pada struktur data.                     | SHA-256 (Kanonikalisasi JSON) & AEAD AES-256-GCM (`encryptProductData` + AAD)                      | Menengah  |
|  5  | Salt (Garam) pembangkit hash| Keacakan: Setiap pengguna harus memiliki pelindung hash yang unik dan tidak terprediksi. | CSPRNG `randomBytes(32)` / salt bawaan `bcryptjs`                                                  | Menengah  |

---

## 3. Rancangan Komponen

### Komponen 1: Pengelolaan Password

Berfungsi untuk mengamankan password pengguna agar tidak bisa dibaca oleh siapa pun, termasuk oleh pengembang aplikasi.

- **Masukan (Input):** Teks password asli dan salt (opsional).
- **Proses:** Pada modul utilitas `lib/crypto_core.js`, sistem membuat nilai acak (salt) lalu menggabungkannya dengan password asli dan pepper untuk di-hash menggunakan **SHA-256** (sementara autentikasi akun aplikasi di `actions/auth.ts` & `/api/v1/auth/login` memakai *slow hashing* **`bcryptjs` Cost Factor 10**).
- **Keluaran (Output):** Nilai hash SHA-256 (64 karakter hex) dan salt (pada utilitas), atau hash modular `$2b$10$...` (pada akun database).
- **Representasi Data:** Disimpan dalam format teks hexadecimal agar aman dan mudah dimasukkan ke dalam pangkalan data.
- **Sumber Keacakan:** Menggunakan `crypto.randomBytes` dari Node.js yang mengambil nilai acak langsung dari mesin sistem operasi (CSPRNG).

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
1. Saat pendaftaran (`registerUserAction`), password pengguna di-hash menggunakan *slow hashing* **`bcryptjs` (Cost Factor 10)** sehingga menghasilkan format `$2b$10$...` dengan salt acak per akun.
2. Saat login (`loginUserAction` / `POST /api/v1/auth/login`), password diverifikasi terhadap hash `bcryptjs` di PostgreSQL via `bcrypt.compare`.
3. Jika cocok, server menerbitkan cookie `'sesi'` (`HttpOnly`, `SameSite=Lax`) bertanda tangan **HMAC-SHA256** melalui `lib/session.ts`.

**Alur Simulasi Modul Utilitas (`lib/crypto_core.js` pada Pengujian Jest):**
1. `generateSalt()` + `hashPassword()` menguji hashing SHA-256 + salt + pepper beserta `verifyPassword()` (`timingSafeEqual`).
2. `generateSessionToken()` menguji pembangkitan token CSPRNG 96 karakter hex beserta validasi formatnya (`validateTokenFormat`).

## 4. Skenario Pengujian (Testing Scenarios)

Pengujian sistem berada di dalam berkas `__tests__/crypto_core.test.js` dan dieksekusi secara otomatis menggunakan perangkat lunak **Jest**.

### Kategori Pengujian

Sistem diuji dengan empat cara untuk memastikan ketahanannya:

| Kategori                              | Deskripsi                                                                                                                                                      |
| :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Skenario Positif (Happy Path)**     | Menguji kondisi ideal di mana sistem harus bekerja dengan benar saat menerima masukan data yang valid (contoh: login dengan password yang benar berhasil masuk). |
| **Skenario Negatif (Error Handling)** | Menguji pertahanan sistem saat diserang dengan data yang salah, kosong, atau berbahaya (contoh: login dengan password yang salah atau dimanipulasi harus ditolak). |
| **Skenario Batas (Edge Case)**        | Menguji perilaku sistem saat menghadapi situasi ekstrem di ujung batas toleransi (contoh: menguji password sepanjang 1 karakter hingga 1.000 karakter, atau memakai karakter simbol/emoji). |
| **Skenario Vektor (Test Vector)**     | Menguji konsistensi hitungan algoritma. Sistem harus mampu menghasilkan nilai perhitungan matematis yang selalu cocok dan konsisten secara universal.           |

### Cara Menjalankan Pengujian

```bash
# Menjalankan seluruh pengujian otomatis
npx jest crypto_core.test.js
```

---

## 5. Hasil Pengujian (Jest — `crypto_core.test.js`)

Dijalankan dengan perintah: `npm test` (atau `npx jest __tests__/crypto_core.test.js`)

### Ringkasan Hasil

| Test Suite          | Total | Passed | Failed |
| :------------------ | :---: | :----: | :----: |
| crypto_core.test.js |  14   |   14   |   0    |

### Detail Per Kelompok Uji

|  No   | Kelompok Uji                                                                 | Jumlah Test |          Hasil           |
| :---: | :--------------------------------------------------------------------------- | :---------: | :----------------------: |
|   1   | Kriptografi Kos-Kosan (Dasar): Token Sesi, Password SHA-256, HMAC, Kanonikalisasi |      6      |         6 Passed         |
|   2   | Tugas 2 — Enkripsi Terautentikasi AEAD AES-256-GCM (`encryptProductData` / `Aead`) |      8      |         8 Passed         |
| **Total** |                                                                          |   **14**    | **14 Passed / 0 Failed** |

---

### Daftar Lengkap Test Case (14 Uji Jest)

#### Kelompok 1: Kriptografi Dasar (6 Test)

| Test                                                               | Hasil |
| :----------------------------------------------------------------- | :---: |
| Token sesi memiliki format hex yang sesuai dan unik                | Pass  |
| Verifikasi password yang benar harus berhasil                      | Pass  |
| Verifikasi password yang salah harus ditolak                       | Pass  |
| Verifikasi HMAC valid dari data reservasi                          | Pass  |
| Verifikasi HMAC gagal jika data dimodifikasi (Tampering)           | Pass  |
| Urutan isi data (JSON) terbalik tetap menghasilkan hash yang sama  | Pass  |

#### Kelompok 2: AEAD AES-256-GCM (8 Skenario)

| Test                                                                                    | Hasil |
| :-------------------------------------------------------------------------------------- | :---: |
| Skenario 1 (Positif): Enkripsi & dekripsi data produk berhasil dan identik (Roundtrip)  | Pass  |
| Skenario 2 (Negatif): Modifikasi ciphertext (Tampering) ditolak dan gagal tertutup       | Pass  |
| Skenario 3 (Negatif): Modifikasi authentication tag ditolak dan gagal tertutup           | Pass  |
| Skenario 4 (Negatif): Penggunaan kunci yang salah ditolak dan gagal tertutup             | Pass  |
| Skenario 5 (Negatif): Modifikasi AAD (Context Swapping) ditolak                         | Pass  |
| Skenario 6: Enkripsi teks yang sama menghasilkan Nonce (IV) dan Ciphertext unik         | Pass  |
| Skenario 7: Validasi masukan menolak kunci, IV, atau tag yang tidak valid               | Pass  |
| Skenario 8: Serialisasi portabel string dapat didekripsi dengan sukses                  | Pass  |


## 6. Catatan Keputusan Desain

### Keputusan Desain dan Evaluasi

- **Status Sandi Klasik:** Sandi klasik (seperti Caesar atau Vigenere) hanya ditandai sebagai bahan pembelajaran dasar dan tidak digunakan sebagai perlindungan produk karena sangat rentan diretas.

- **Pemilihan Pustaka:** Menggunakan modul bawaan Node.js (`crypto`) karena stabil, tidak memberatkan proyek (zero-dependency), dan menggunakan sistem keamanan bawaan OS yang berstandar internasional.

- **Encoding vs Enkripsi/Hashing:** Sistem membedakan kedua fungsi ini dengan tegas:
  - *Encoding* (contoh: format hex) hanya untuk mengubah wujud data agar mudah disimpan, bukan untuk mengamankan isi data.
  - *Enkripsi/Hashing* (algoritma `bcryptjs`, AEAD AES-256-GCM, HMAC-SHA256, dan SHA-256) digunakan khusus untuk melindungi kerahasiaan dan integritas data.

- **Pencegahan Timing Attack:** Validasi login dan MAC diproses menggunakan `crypto.timingSafeEqual()` agar peretas tidak bisa menebak password berdasarkan durasi respons dari server.

# Dokumentasi Tugas 1 (Milestone 1) — Antarmuka Pengguna & Komponen Reusable

**Tahapan Proyek:** Milestone 1 (Perancangan Antarmuka, Komponen Reusable, & Validasi Sisi Klien)

---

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

---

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

---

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

---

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

---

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

---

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

---

## 7. Aksesibilitas Web & Laporan Lighthouse

Aplikasi dirancang dengan kepatuhan terhadap prinsip WCAG 2.1 Level AA untuk menjamin aksesibilitas:
- **HTML Semantik:** Penggunaan tag `<header>`, `<nav>`, `<main>`, `<section>`, `<aside>`, dan `<footer>` secara hierarkis.
- **Label Formulir & Aksesibilitas:** Seluruh input formulir memiliki `<label>` terkait melalui atribut `htmlFor` dan `id`, serta didukung `aria-describedby` untuk pesan helper/error.
- **Kontras Warna Tinggi:** Rasio kontras teks utama (*Navy Blue* `#1E3A8A` dan *Slate 900* `#0F172A` di atas latar belakang putih `#FFFFFF` / `#F8FAFC`) melampaui batas minimal 4.5:1 (mencapai > 7:1).
- **Akses Navigasi Keyboard:** Semua elemen interaktif memiliki status fokus visual yang jelas (`focus:ring-2 focus:ring-blue-500`).
- **Atribut Gambar:** Setiap elemen gambar Next.js `<Image>` memuat teks deskriptif alternatif (`alt`).

### Ringkasan Kondisi Pengujian Lighthouse:
- **Halaman yang Diuji:** `http://localhost:3000` (Halaman Beranda) & `http://localhost:3000/booking` (Halaman Formulir)
- **Skor Aksesibilitas (Lighthouse Accessibility):** **≥ 95** (Melampaui target minimal 85)
- **Mode Pengujian:** Navigation (Default)
- **Perangkat yang Diemulasikan:** Desktop & Moto G Power (Mobile)
- **Peramban (*Browser*):** Google Chrome (Versi Terbaru)

### Bukti Hasil Audit Lighthouse Accessibility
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
   npm test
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

![Diagram Entitas Relasional R-Stay](./assets/modul_6/ERD.png)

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
  - Token sesi bertanda tangan **HMAC-SHA256** (`sid`, `userId`, `email`, `role`, `exp`) yang diverifikasi `crypto.timingSafeEqual`, dilengkapi dukungan `serverSessionMap` dan daftar pencabutan (`revokedSessionIds`) di memori server (`lib/session.ts`).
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
# Sinkronisasi tabel skema ke database PostgreSQL
npx prisma db push
# Generate Prisma Client terbaru
npx prisma generate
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