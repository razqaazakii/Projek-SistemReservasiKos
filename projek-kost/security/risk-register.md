# Register Risiko & Rencana Kontrol: R-Stay

## 1. Pendahuluan
Dokumen ini memetakan **lima risiko keamanan prioritas** pada aplikasi **R-Stay** berdasarkan hasil analisis STRIDE ([threat-model.md](file:///security/threat-model.md)) dan inventaris aset ([asset-inventory.md](file:///security/asset-inventory.md)). Setiap risiko dinilai berdasarkan tingkat kemungkinan (*Likelihood*) dan dampak (*Impact*) terhadap Kerahasiaan, Integritas, dan Ketersediaan (CIA).

## 2. Matriks Penilaian Risiko
* **Kemungkinan:** Tinggi (mudah dieksploitasi tanpa prasyarat rumit), Sedang (butuh kondisi atau akun tertentu), Rendah (sulit dieksploitasi).
* **Dampak:** Tinggi (kebocoran PII/e-KYC, pengambilalihan akun `ADMIN`, kerugian finansial), Sedang (gangguan operasional terbatas), Rendah (dampak minor).

## 3. Tabel Daftar Risiko Prioritas & Rencana Kontrol

| No | ID Ancaman | Risiko Prioritas | Kemungkinan | Dampak | Alasan Berdasarkan Kondisi Produk | Rencana Kontrol & Pemetaan Tahap |
| :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | TM-01 / TM-02 | **Pembobolan Akun & Pemalsuan / Pencurian Sesi** | Sedang | Tinggi | Login memakai kredensial email/sandi dan sesi cookie `'sesi'`. Jika sandi tidak di-*hash* kuat atau cookie tidak memakai `HttpOnly` dan tanda tangan server, penyerang dapat membobol atau membajak sesi `ADMIN`/`PENYEWA`. | **Kontrol (`sec-0.2`):**<br>• *Slow hashing* kata sandi menggunakan `bcryptjs` Cost Factor 10 (`$2b$10$...`).<br>• Cookie `'sesi'` bertanda tangan **HMAC-SHA256** dengan `HttpOnly: true`, `SameSite: lax`, serta validasi ke penyimpanan sesi server (`lib/session.ts`). |
| **2** | TM-04 | **Manipulasi Durasi & Nominal Harga Reservasi** | Tinggi | Tinggi | Pengajuan booking berasal dari formulir klien (`app/booking/page.tsx`). Tanpa perhitungan di sisi server, pelaku dapat memanipulasi nilai `totalPrice` sebelum diproses server. | **Kontrol (`sec-0.2`):**<br>• Validasi seluruh input formulir dengan **Zod v3** dan hitung `totalPrice = room.price * durationMonths` langsung di sisi server dari data `Room` di PostgreSQL (`actions/booking.ts`). |
| **3** | TM-07 | **Kebocoran Data Identitas e-KYC & Profil Pengguna Lain (IDOR)** | Sedang | Tinggi | Data profil (`User`), catatan e-KYC/NIK, dan daftar penghuni (`Penghuni`) bersifat sensitif (PII). Jika aksi pembaruan profil atau pembacaan data tidak memeriksa pemilik/peran, pengguna lain dapat mengintip atau mengubahnya. | **Kontrol (`sec-0.2`):**<br>• Tegakkan validasi sesi server (`bacaSesi()`), cek kepemilikan (`userId`/`email`), dan filter agar hash `password` tidak pernah dikembalikan pada response.<br>• Catatan rahasia kamar dilindungi AEAD **AES-256-GCM** dengan AAD (`lib/crypto_core.js`). |
| **4** | TM-10 | **Penyewa / Tamu Mengakses Fungsi & Rute Pengelola (`ADMIN`)** | Tinggi | Tinggi | Tanpa pembatasan RBAC di `proxy.ts` dan Server Actions (`actions/room.ts`, `actions/booking.ts`), pengguna biasa (`PENYEWA`) atau tamu dapat mengakses `/dashboard/penyewa`, `/katalog/tambah`, atau mengubah data kamar dan status reservasi. | **Kontrol (`sec-0.2`):**<br>• Terapkan gatekeeper rute di `proxy.ts` (`/katalog/:path*`, `/dashboard/:path*`, `/profile`) dengan verifikasi token sesi.<br>• Terapkan penjagaan RBAC **fail-closed** (`role === 'ADMIN'`) di seluruh Server Actions admin. |
| **5** | TM-05 | **Perubahan Data & Akses Sensitif Tanpa Jejak (*Audit Trail*)** | Tinggi | Sedang | Penghapusan/perubahan kamar atau status reservasi serta percobaan akses gagal belum terekam dalam log keamanan terpusat dengan waktu tersinkron, sehingga insiden sulit dilacak atau diaudit. | **Kontrol (`sec-0.2` & `sec-0.3`):**<br>• (`sec-0.2`) Isolasi database PostgreSQL di network internal Docker (`expose: "5432"`) & container non-root (`nextjs`).<br>• (`sec-0.3`) Implementasi *security logging* terpusat tersinkron NTP, aturan deteksi serangan, dan TLS reverse proxy. |

## 4. Kesimpulan Rencana Mitigasi
Kontrol pada risiko #1 s.d. #4 serta isolasi container pada risiko #5 diverifikasi pada **Tugas 2 (`sec-0.2`)**, sementara pengamanan lalu lintas jaringan TLS dan log terpusat beserta deteksi insiden pada risiko #5 diselesaikan pada **Tugas 3 (`sec-0.3`)**.
