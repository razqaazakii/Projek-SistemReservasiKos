# Register Risiko & Rencana Kontrol: R-Stay

## 1. Pendahuluan
Dokumen ini memetakan **tujuh risiko keamanan prioritas** pada aplikasi **R-Stay** berdasarkan hasil analisis STRIDE ([threat-model.md](threat-model.md)) dan inventaris aset ([asset-inventory.md](asset-inventory.md)). Setiap risiko dikaitkan dengan aset yang terdampak (AST-xx), dinilai berdasarkan kemungkinan (*Likelihood*) dan dampak (*Impact*) terhadap Kerahasiaan, Integritas, dan Ketersediaan (CIA), lalu diberi skor agar urutan prioritasnya punya dasar yang jelas.

Lima risiko pertama dipilih pada `sec-0.1`. TM-08 (penyadapan jaringan) dan TM-09 (*Denial of Service*) masuk register pada `sec-0.3`, saat kontrol jaringannya mulai dikerjakan.

## 2. Metode Penilaian Risiko

### 2.1 Skala Kemungkinan dan Dampak

| Nilai | Kemungkinan (K) | Dampak (D) |
| :---: | :--- | :--- |
| **3 – Tinggi** | Mudah dieksploitasi tanpa prasyarat rumit, cukup dengan alat umum (DevTools, Burp, skrip sederhana). | Kebocoran PII/e-KYC, pengambilalihan akun `ADMIN`, atau kerugian finansial. |
| **2 – Sedang** | Butuh kondisi atau akun tertentu, misalnya sudah login sebagai `PENYEWA`. | Gangguan operasional terbatas atau data non-sensitif berubah. |
| **1 – Rendah** | Sulit dieksploitasi karena sudah ada kontrol berlapis. | Dampak minor dan mudah dipulihkan. |

### 2.2 Skor dan Level Risiko
**Skor = K × D** (rentang 1–9).

| Skor | Level | Tindakan |
| :---: | :--- | :--- |
| 9 | **Sangat Tinggi** | Wajib ditangani lebih dulu sebelum fitur dirilis. |
| 6 | **Tinggi** | Ditangani pada tahap keamanan berikutnya. |
| 3–4 | **Sedang** | Dipantau, kontrol tambahan bila sumber daya ada. |
| 1–2 | **Rendah** | Diterima dan dicatat. |

## 3. Tabel Risiko Prioritas & Rencana Kontrol

Urutan berdasarkan skor awal (sebelum kontrol), lalu berdasarkan dampak. Seluruh risiko dimiliki oleh **Razqa Azaki** karena produk dikerjakan perorangan; kolom Pemilik menyebut peran yang dijalankan.

| No | ID Ancaman | Risiko Prioritas | Aset Terdampak | K | D | Skor / Level Awal | Alasan Berdasarkan Kondisi Produk | Rencana Kontrol & Pemetaan Tahap | Pemilik |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| **1** | TM-10 | **Penyewa / Tamu Mengakses Fungsi & Rute Pengelola (`ADMIN`)** | AST-08 (Server Actions & rute admin), AST-06 (data kamar) | Tinggi (3) | Tinggi (3) | **9 – Sangat Tinggi** | Tanpa pembatasan RBAC di `proxy.ts` dan Server Actions (`actions/room.ts`, `actions/booking.ts`), pengguna biasa (`PENYEWA`) atau tamu dapat mengakses `/dashboard/penyewa`, `/katalog/tambah`, atau mengubah data kamar dan status reservasi. Pendaftaran akun `ADMIN` juga belum dibatasi. | **Kontrol (`sec-0.2`, diperkuat `sec-0.3`):**<br>• Gatekeeper rute di `proxy.ts` (`/katalog/:path*`, `/dashboard/:path*`, `/profile`) dengan verifikasi token sesi.<br>• RBAC **fail-closed** (`role === 'ADMIN'`) di seluruh Server Actions kamar (`wajibSesiAdmin()`) dan API (`wajibAdminApi()`).<br>• Pendaftaran `ADMIN` wajib `ADMIN_REGISTRATION_KEY` yang dibandingkan dengan `timingSafeEqual` (`actions/auth.ts`).<br>• Peran dibaca ulang dari database setiap request (`lib/session.ts`). | Pengembang aplikasi |
| **2** | TM-04 | **Manipulasi Durasi & Nominal Harga Reservasi** | AST-05 (data reservasi & nominal transaksi) | Tinggi (3) | Tinggi (3) | **9 – Sangat Tinggi** | Pengajuan booking berasal dari formulir klien (`app/booking/page.tsx`). Tanpa perhitungan di sisi server, pelaku dapat memanipulasi nilai `totalPrice` sebelum diproses server. | **Kontrol (`sec-0.2`):**<br>• Validasi seluruh input formulir dengan **Zod v3** dan hitung `totalPrice = round(room.price * durationMonths * (1 - diskon))` di sisi server dari data `Room` di PostgreSQL. Diskon hanya dari daftar tetap: 5% untuk 3 bulan, 10% untuk 6 bulan, dan 15% untuk 12 bulan (`hitungTotalHarga` di [lib/pricing.ts](../lib/pricing.ts), dipakai API dan formulir lewat `lib/services/reservation.ts`). | Pengembang aplikasi |
| **3** | TM-08 | **Penyadapan Kredensial & Cookie Sesi di Jaringan** | AST-01 (kredensial), AST-02 (cookie sesi), AST-13 (sertifikat TLS) | Tinggi (3) | Tinggi (3) | **9 – Sangat Tinggi** | Pengguna mengakses R-Stay lewat jaringan publik. Tanpa TLS, kata sandi saat login dan cookie `'sesi'` terkirim dalam teks biasa dan dapat disadap di Wi-Fi publik. | **Kontrol (`sec-0.3`):**<br>• Reverse proxy Nginx hanya menerima **TLS 1.2/1.3** dengan cipher ECDHE + AEAD (*forward secrecy*), HTTP dialihkan 301 ke HTTPS, dan header HSTS (`infra/nginx/conf.d/rstay.conf`).<br>• Cookie sesi diberi atribut `Secure` di produksi (`lib/session.ts`). | Operator server |
| **4** | TM-01 / TM-02 | **Pembobolan Akun & Pemalsuan / Pencurian Sesi** | AST-01 (password hash), AST-02 (cookie sesi) | Sedang (2) | Tinggi (3) | **6 – Tinggi** | Login memakai kredensial email/sandi dan sesi cookie `'sesi'`. Jika sandi tidak di-*hash* kuat atau cookie tidak memakai `HttpOnly` dan tanda tangan server, penyerang dapat membobol atau membajak sesi `ADMIN`/`PENYEWA`. | **Kontrol (`sec-0.2`):**<br>• *Slow hashing* kata sandi menggunakan `bcryptjs` Cost Factor 10, diganti **scrypt** pada `v1.0` ([lib/password.ts](../lib/password.ts)).<br>• Cookie `'sesi'` bertanda tangan **HMAC-SHA256** dengan `HttpOnly: true`, `SameSite: lax`, serta validasi ke penyimpanan sesi server (`lib/session.ts`).<br>**(`sec-0.3`):** batas laju login di proxy (5 permintaan POST/menit per IP). | Pengembang aplikasi |
| **5** | TM-07 | **Kebocoran Data Identitas e-KYC & Profil Pengguna Lain (IDOR)** | AST-03 (NIK & metadata KTP), AST-04 (profil & kontak) | Sedang (2) | Tinggi (3) | **6 – Tinggi** | Data profil (`User`), catatan e-KYC/NIK, dan daftar penghuni (`Penghuni`) bersifat sensitif (PII). Jika aksi pembaruan profil atau pembacaan data tidak memeriksa pemilik/peran, pengguna lain dapat mengintip atau mengubahnya. | **Kontrol (`sec-0.2`):**<br>• Tegakkan validasi sesi server (`bacaSesi()`), cek kepemilikan (`userId`/`email`), dan filter agar hash `password` tidak pernah dikembalikan pada response.<br>• Catatan rahasia kamar dilindungi AEAD **AES-256-GCM** dengan AAD (`lib/crypto_core.js`).<br>**(`sec-0.3`):** enkripsi kolom NIK dan catatan. | Administrator database |
| **6** | TM-05 | **Perubahan Data & Akses Sensitif Tanpa Jejak (*Audit Trail*)** | AST-05 (reservasi), AST-06 (basis data), AST-11 (log keamanan) | Tinggi (3) | Sedang (2) | **6 – Tinggi** | Penghapusan/perubahan kamar atau status reservasi serta percobaan akses gagal belum terekam dalam log keamanan terpusat dengan waktu tersinkron, sehingga insiden sulit dilacak atau diaudit. | **Kontrol (`sec-0.2` & `sec-0.3`):**<br>• (`sec-0.2`) Isolasi database PostgreSQL di network internal Docker (`expose: "5432"`) & container non-root (`nextjs`).<br>• (`sec-0.3`) *Security logging* terpusat tersinkron NTP, aturan deteksi serangan, dan TLS reverse proxy. | Operator server |
| **7** | TM-09 | **Denial of Service pada Rute Login, Katalog, dan Aksi Mutasi** | AST-06 (PostgreSQL), AST-08 (server Next.js), AST-12 (backup) | Tinggi (3) | Sedang (2) | **6 – Tinggi** | Rute `/login`, `/rooms`, dan aksi mutasi dapat dibanjiri request berulang tanpa pembatasan laju hingga koneksi PostgreSQL jenuh dan layanan tidak responsif. Data tidak bocor, tetapi layanan berhenti sementara. | **Kontrol (`sec-0.3`):**<br>• Nginx membatasi laju (20 request/detik per IP), jumlah koneksi (50 per IP, dijawab 429), dan waktu tunggu sebelum beban sampai ke Next.js dan PostgreSQL (`infra/nginx/nginx.conf`).<br>• Backup terenkripsi dengan prosedur restore yang sudah diuji ([backup-restore-report.md](backup-restore-report.md)). | Operator server |

## 4. Ancaman yang Tidak Masuk Prioritas
Dua ancaman dari [threat-model.md](threat-model.md) tidak dimasukkan ke tabel di atas karena skornya lebih rendah.

| ID Ancaman | Aset Terdampak | K | D | Skor / Level | Alasan |
| :---: | :--- | :---: | :---: | :---: | :--- |
| TM-03 *Tampering* ciphertext catatan kamar | AST-06 | Rendah (1) | Sedang (2) | **2 – Rendah** | AES-256-GCM sudah memeriksa tag autentikasi dan AAD `roomId`, sehingga ciphertext yang diubah atau ditukar antar kamar otomatis ditolak saat dekripsi. |
| TM-06 *Repudiation* login & reservasi | AST-02, AST-05 | Sedang (2) | Sedang (2) | **4 – Sedang** | Ditangani bersama TM-05: log keamanan terpusat mencatat `userId` dan referensi sesi untuk setiap login dan mutasi. |

## 5. Status Setelah Kontrol (Risiko Residual)
Status terkini, dengan alasan dan bukti di [risk-analysis-sec-0.3.md](risk-analysis-sec-0.3.md):

| ID Ancaman | Skor Awal | K Residual | D Residual | Skor / Level Residual | Status |
| :---: | :---: | :---: | :---: | :---: | :--- |
| TM-10 | 9 | Rendah (1) | Tinggi (3) | **3 – Sedang** | Turun di `sec-0.2`: RBAC *fail-closed*. Pendaftaran `ADMIN` dibatasi kunci rahasia setelah `sec-0.2` |
| TM-04 | 9 | Rendah (1) | Tinggi (3) | **3 – Sedang** | Turun di `sec-0.2`: harga dihitung di server |
| TM-08 | 9 | Rendah (1) | Tinggi (3) | **3 – Sedang** | Turun di `sec-0.3`: hanya TLS 1.2/1.3 |
| TM-01 / TM-02 | 6 | Rendah (1) | Tinggi (3) | **3 – Sedang** | Turun di `sec-0.3`: TLS, cookie `Secure`, batas laju login |
| TM-07 | 6 | Rendah (1) | Tinggi (3) | **3 – Sedang** | Turun di `sec-0.2`: ReBAC. `sec-0.3` menambah enkripsi kolom catatan dan NIK |
| TM-05 | 6 | Rendah (1) | Sedang (2) | **2 – Rendah** | Turun di `sec-0.3`: log keamanan terpusat dan lima aturan deteksi |
| TM-09 | 6 | Sedang (2) | Sedang (2) | **4 – Sedang** | Turun di `sec-0.3`: batas laju dan koneksi di proxy, restore teruji |

Dampak tidak ikut turun karena kontrol hanya mempersulit serangan; bila tetap berhasil, kerugiannya sama. TM-09 masih Sedang karena serangan dari banyak alamat IP sekaligus tetap mungkin. Risiko residual Sedang dan Rendah diterima untuk rilis `v1.0` dan dipantau lewat log keamanan.

### Perubahan menuju `v1.0`
Penilaian residual di atas tidak berubah, tetapi kontrolnya diperkuat:
- **TM-01 / TM-02:** kata sandi memakai scrypt, akun ditahan 15 menit setelah 5 kali gagal login, dan ganti kata sandi mengakhiri semua sesi lama.
- **TM-04:** status reservasi hanya boleh maju dan dibatasi enum PostgreSQL.
- **TM-07:** ciphertext data pribadi yang rusak ditolak, tidak ditampilkan.
- **TM-10:** token `ADMIN` milik akun yang sudah diturunkan menjadi `PENYEWA` langsung ditolak di action, API, dan halaman, karena peran dibaca dari database (diuji di `tests/api/session-and-ownership.test.ts`).

## 6. Kesimpulan
Tiga risiko berskor 9 (TM-10, TM-04, TM-08) dan empat risiko berskor 6 (TM-01/02, TM-07, TM-05, TM-09) diprioritaskan. Kontrol TM-10, TM-04, TM-01/02, dan TM-07 diterapkan pada **Tugas 2 (`sec-0.2`)**. **Tugas 3 (`sec-0.3`)** menambahkan TLS, segmentasi jaringan, firewall, dan backup teruji untuk TM-08 dan TM-09 (Bagian A), lalu log keamanan terpusat, deteksi, dan respons insiden untuk TM-05 (Bagian B). Setelah kontrol, tidak ada risiko yang tersisa di level Tinggi atau Sangat Tinggi.
