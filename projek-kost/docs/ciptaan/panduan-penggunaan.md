# Panduan Penggunaan R-Stay `v1.0`

Panduan ini menjelaskan cara menjalankan dan memakai R-Stay. Panduan teknis lengkap untuk pengembang ada di [README.md](../../README.md).

## 1. Menjalankan Aplikasi

**Prasyarat:** Docker dan Docker Compose, serta berkas `.env` yang diisi dari `.env.example`.

1. Salin `.env.example` menjadi `.env`, lalu isi kunci rahasia (`npm run generate:key` untuk kunci 32 byte).
2. Siapkan database dan data awal: `docker compose --profile setup run --rm setup`.
3. Jalankan seluruh layanan: `docker compose up -d`.
4. Buka `https://localhost` di browser.

## 2. Peran Pengguna

| Peran | Cara mendapatkan | Yang bisa dilakukan |
| :--- | :--- | :--- |
| Tamu | Tanpa login | Melihat katalog dan detail kamar |
| Penyewa | Daftar di halaman **Daftar** | Mengajukan reservasi, melihat riwayat reservasi, memberi ulasan |
| Pengelola (Admin) | Daftar dengan kode otorisasi pengelola | Mengelola kamar, reservasi, dan penghuni |

Data awal menyediakan akun sintetis untuk pengujian: penyewa `ahmad.fauzi@sintetis.ac.id` dan pengelola `admin@rstay.internal`. Kata sandinya diatur lewat `SEED_PENYEWA_PASSWORD` dan `SEED_ADMIN_PASSWORD` di `.env`.

## 3. Alur Penyewa

1. **Mencari kamar.** Buka **Katalog** (`/rooms`). Ketik nama atau lokasi, lalu saring berdasarkan tipe (Putra/Putri/Campur), harga maksimum, dan ketersediaan.
2. **Melihat detail.** Pilih kamar untuk melihat fasilitas, aturan, peta lokasi, rating, dan ulasan penyewa.
3. **Mengajukan reservasi.** Tekan **Ajukan Reservasi Sekarang**, masuk bila diminta, lalu isi tanggal mulai dan durasi (1–24 bulan). Total harga dihitung otomatis, dengan diskon 5% untuk 3 bulan, 10% untuk 6 bulan, dan 15% untuk 12 bulan.
4. **Menyimpan bukti.** Setelah pengajuan, penyewa menerima bukti reservasi bertanda tangan digital. Keaslian bukti dapat diperiksa di halaman `/verifikasi-bukti`.
5. **Memantau status.** Buka **Reservasi Saya** untuk melihat status: Menunggu Konfirmasi, Disetujui / Aktif, atau Ditolak.
6. **Memberi ulasan.** Setelah reservasi disetujui, buka halaman kamar, pilih rating 1–5, tulis ulasan 10–500 karakter, lalu tekan **Kirim Ulasan**.

## 4. Alur Pengelola

1. **Masuk** dengan akun pengelola, lalu buka **Dashboard**.
2. **Mengelola kamar.** Tambah kamar baru (nama, harga, tipe, lokasi, fasilitas, foto), ubah data, tandai Tersedia atau Penuh, atau hapus kamar.
3. **Memproses reservasi.** Setujui atau batalkan pengajuan. Satu kamar hanya dapat memiliki satu reservasi yang disetujui, dan penyewa yang disetujui otomatis tercatat sebagai penghuni.
4. **Mengelola penghuni.** Lihat data penghuni, status pembayaran, dan jatuh tempo.
5. **Mengelola kunci tanda tangan.** Pengelola dapat merotasi atau mencabut kunci penandatangan bukti reservasi bila kunci diduga bocor.

## 5. Keamanan bagi Pengguna

- Kata sandi tidak pernah disimpan dalam bentuk asli.
- Akun ditahan 15 menit setelah 5 kali gagal login.
- Mengganti kata sandi mengakhiri sesi di semua perangkat lain.
- NIK dan catatan reservasi disimpan terenkripsi.
