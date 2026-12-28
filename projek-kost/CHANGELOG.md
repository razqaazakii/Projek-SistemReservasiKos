# Changelog

## Belum dirilis (menuju `v1.0`)

Tindak lanjut saran dosen untuk tugas Kriptografi, Pengembangan Aplikasi Web, dan Keamanan Komputasi dan Siber.

### Keamanan
- Kata sandi memakai scrypt, bukan bcrypt. Hash bcrypt lama diganti otomatis saat login berhasil.
- Ciphertext AES-256-GCM berpanjang ganjil atau kosong ditolak. Sebelumnya satu digit hex tambahan dibuang diam-diam dan dekripsi tetap berhasil.
- Nilai terenkripsi yang rusak tampil sebagai `[data tidak dapat dibuka]`, tidak lagi berisiko tampil sebagai teks lama.

### Diperbaiki
- Data `Penghuni` ikut dihapus dalam transaksi yang sama saat reservasi yang disetujui dibatalkan atau dihapus.
- Status reservasi hanya boleh maju: `PENDING` ke `CONFIRMED` atau `CANCELLED`, dan `CONFIRMED` ke `CANCELLED`. Selain itu ditolak `409`. Status yang sama tetap diterima.
- Status dibaca setelah kamar dikunci, sehingga dua permintaan bersamaan tidak bisa menghidupkan reservasi yang sudah batal.
- Menolak pesanan `PENDING` tidak lagi membuka kamar yang ditutup pengelola.
- Docker meneruskan `RECEIPT_SIGNING_PRIVATE_KEY` ke container web. Sebelumnya penerbitan bukti reservasi gagal `500`. Compose menolak berjalan bila kunci itu kosong.
- Data contoh: kamar `kost-001` yang reservasinya sudah disetujui kini tertutup dan punya data `Penghuni`.

### Aksesibilitas dan performa
- Audit Lighthouse 13 rute sebelum dan sesudah perbaikan: [docs/evaluation/lighthouse.md](docs/evaluation/lighthouse.md).
- Ikon situs diperkecil dari 1,5 MB menjadi 10 KB.
- Isi profil, dasbor, formulir pemesanan, dan beranda tidak lagi bergeser saat dimuat.
- Label formulir, kontras teks, dan urutan judul diperbaiki.
- `/booking` memberi tahu pengunjung yang belum masuk, dengan tautan ke halaman login.
- Label ganti kata sandi di profil kini menulis minimal 8 karakter, sesuai aturannya.

### Susunan berkas
- Nama folder dan berkas diseragamkan ke bahasa Inggris. Daftarnya ada di [docs/folder-structure.md](docs/folder-structure.md). Logika program tidak berubah.

### Database
- `Reservation.status` menjadi enum PostgreSQL `ReservationStatus` (migrasi `20261228000000_enum_status_reservasi`).
- Service `setup` di Docker memakai `prisma migrate deploy`, bukan `db push`. Volume lama: lihat [infra/README.md](infra/README.md).

### Dihapus
- `hashPassword` dan `verifyPassword` (SHA-256) serta `hashPasswordBcrypt` dan `verifyPasswordBcrypt` dari `lib/crypto_core.js`. Keempatnya hanya dipakai tes.

### Perubahan pada tes lama

| Tes | Perubahan | Alasan |
| :--- | :--- | :--- |
| Jest: verifikasi password benar dan salah (2) | Dihapus | Menguji fungsi SHA-256 yang sudah tidak ada. Diganti `tests/lib/password.test.ts` untuk fungsi yang benar-benar dipakai login |
| Jest: `CRYPTO_PEPPER` kosong atau pendek (3) | Dihapus | Hanya menguji penolakan di fungsi yang dihapus. `CRYPTO_PEPPER` kini hanya dipakai log keamanan |
| `v1-endpoints`: `CONFIRMED` ke `PENDING` | Diharapkan `409`, dulu `200` | Tes lama mengesahkan perubahan status mundur, yang ternyata sebuah kesalahan |
| `batas-login`: bcrypt cost 10 untuk email tak terdaftar | Memeriksa hash tiruan scrypt | Tujuannya sama, algoritmanya berganti |
| `security-actions`: format hash pendaftaran `ADMIN` | Mengharapkan `$scrypt$`, dulu `$2b$` | Algoritmanya berganti |

Jest berubah dari 17 menjadi 14 tes (5 dihapus, 2 ditambah). Vitest berubah dari 189 menjadi 211 tes.
