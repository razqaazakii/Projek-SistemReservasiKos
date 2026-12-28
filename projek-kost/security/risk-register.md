# Register Risiko & Rencana Kontrol: R-Stay

## 1. Pendahuluan
Dokumen ini memetakan **lima risiko keamanan prioritas** pada aplikasi **R-Stay** berdasarkan hasil analisis STRIDE ([threat-model.md](threat-model.md)) dan inventaris aset ([asset-inventory.md](asset-inventory.md)). Setiap risiko dinilai berdasarkan tingkat kemungkinan (*Likelihood*) dan dampak (*Impact*) terhadap Kerahasiaan, Integritas, dan Ketersediaan (CIA).

## 2. Matriks Penilaian Risiko
* **Kemungkinan:** Tinggi (mudah dieksploitasi tanpa prasyarat rumit), Sedang (butuh kondisi atau akun tertentu), Rendah (sulit dieksploitasi).
* **Dampak:** Tinggi (kebocoran PII/e-KYC, pengambilalihan akun `ADMIN`, kerugian finansial), Sedang (gangguan operasional terbatas), Rendah (dampak minor).

## 3. Tabel Daftar Risiko Prioritas & Rencana Kontrol

| No | ID Ancaman | Risiko Prioritas | Kemungkinan | Dampak | Alasan Berdasarkan Kondisi Produk | Rencana Kontrol & Pemetaan Tahap |
| :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | TM-01 / TM-02 | **Pembobolan Akun & Pemalsuan / Pencurian Sesi** | Sedang | Tinggi | Login memakai kredensial email/sandi dan sesi cookie `'sesi'`. Jika sandi tidak di-*hash* kuat atau cookie tidak memakai `HttpOnly` dan tanda tangan server, penyerang dapat membobol atau membajak sesi `ADMIN`/`PENYEWA`. | **Kontrol (`sec-0.2`):**<br>• *Slow hashing* kata sandi menggunakan `bcryptjs` Cost Factor 10, diganti **scrypt** pada `v1.0` ([lib/password.ts](../lib/password.ts)).<br>• Cookie `'sesi'` bertanda tangan **HMAC-SHA256** dengan `HttpOnly: true`, `SameSite: lax`, serta validasi ke penyimpanan sesi server (`lib/session.ts`). |
| **2** | TM-04 | **Manipulasi Durasi & Nominal Harga Reservasi** | Tinggi | Tinggi | Pengajuan booking berasal dari formulir klien (`app/booking/page.tsx`). Tanpa perhitungan di sisi server, pelaku dapat memanipulasi nilai `totalPrice` sebelum diproses server. | **Kontrol (`sec-0.2`):**<br>• Validasi seluruh input formulir dengan **Zod v3** dan hitung `totalPrice = round(room.price * durationMonths * (1 - diskon))` di sisi server dari data `Room` di PostgreSQL. Diskon hanya dari daftar tetap: 5% untuk 3 bulan, 10% untuk 6 bulan, dan 15% untuk 12 bulan (`hitungTotalHarga` di [lib/pricing.ts](../lib/pricing.ts), dipakai API dan formulir lewat `lib/services/reservation.ts`). |
| **3** | TM-07 | **Kebocoran Data Identitas e-KYC & Profil Pengguna Lain (IDOR)** | Sedang | Tinggi | Data profil (`User`), catatan e-KYC/NIK, dan daftar penghuni (`Penghuni`) bersifat sensitif (PII). Jika aksi pembaruan profil atau pembacaan data tidak memeriksa pemilik/peran, pengguna lain dapat mengintip atau mengubahnya. | **Kontrol (`sec-0.2`):**<br>• Tegakkan validasi sesi server (`bacaSesi()`), cek kepemilikan (`userId`/`email`), dan filter agar hash `password` tidak pernah dikembalikan pada response.<br>• Catatan rahasia kamar dilindungi AEAD **AES-256-GCM** dengan AAD (`lib/crypto_core.js`). |
| **4** | TM-10 | **Penyewa / Tamu Mengakses Fungsi & Rute Pengelola (`ADMIN`)** | Tinggi | Tinggi | Tanpa pembatasan RBAC di `proxy.ts` dan Server Actions (`actions/room.ts`, `actions/booking.ts`), pengguna biasa (`PENYEWA`) atau tamu dapat mengakses `/dashboard/penyewa`, `/katalog/tambah`, atau mengubah data kamar dan status reservasi. | **Kontrol (`sec-0.2`):**<br>• Terapkan gatekeeper rute di `proxy.ts` (`/katalog/:path*`, `/dashboard/:path*`, `/profile`) dengan verifikasi token sesi.<br>• Terapkan penjagaan RBAC **fail-closed** (`role === 'ADMIN'`) di seluruh Server Actions admin. |
| **5** | TM-05 | **Perubahan Data & Akses Sensitif Tanpa Jejak (*Audit Trail*)** | Tinggi | Sedang | Penghapusan/perubahan kamar atau status reservasi serta percobaan akses gagal belum terekam dalam log keamanan terpusat dengan waktu tersinkron, sehingga insiden sulit dilacak atau diaudit. | **Kontrol (`sec-0.2` & `sec-0.3`):**<br>• (`sec-0.2`) Isolasi database PostgreSQL di network internal Docker (`expose: "5432"`) & container non-root (`nextjs`).<br>• (`sec-0.3`) Implementasi *security logging* terpusat tersinkron NTP, aturan deteksi serangan, dan TLS reverse proxy. |

## 4. Status Setelah `sec-0.3`
Tabel di atas adalah penilaian awal sebelum kontrol. Status terkini, dengan alasan dan bukti di [risk-analysis-sec-0.3.md](risk-analysis-sec-0.3.md):

| ID Ancaman | Kemungkinan | Dampak | Status |
| :---: | :---: | :---: | :--- |
| TM-01 / TM-02 | Rendah | Tinggi | Turun di `sec-0.3`: TLS, cookie `Secure`, batas laju login |
| TM-04 | Rendah | Tinggi | Turun di `sec-0.2`: harga dihitung di server |
| TM-07 | Rendah | Tinggi | Turun di `sec-0.2`: ReBAC. `sec-0.3` menambah enkripsi kolom catatan dan NIK |
| TM-10 | Rendah | Tinggi | Turun di `sec-0.2`: RBAC *fail-closed* |
| TM-05 | Rendah | Sedang | Turun di `sec-0.3`: log keamanan terpusat dan lima aturan deteksi |
| TM-08 | Rendah | Tinggi | Turun di `sec-0.3`: hanya TLS 1.2/1.3 |
| TM-09 | Sedang | Sedang | Turun di `sec-0.3`: batas laju dan koneksi di proxy, restore teruji |

### Perubahan menuju `v1.0`
Penilaian di atas tidak berubah, tetapi kontrolnya diperkuat:
- **TM-01 / TM-02:** kata sandi memakai scrypt, akun ditahan 15 menit setelah 5 kali gagal login, dan ganti kata sandi mengakhiri semua sesi lama.
- **TM-04:** status reservasi hanya boleh maju dan dibatasi enum PostgreSQL.
- **TM-07:** ciphertext data pribadi yang rusak ditolak, tidak ditampilkan.

## 5. Kesimpulan
Kontrol risiko #1 s.d. #4 diterapkan pada **Tugas 2 (`sec-0.2`)**. **Tugas 3 (`sec-0.3`)** menambahkan TLS, segmentasi jaringan, firewall, dan backup teruji (Bagian A), lalu log keamanan terpusat, deteksi, dan respons insiden untuk risiko #5 (Bagian B).
