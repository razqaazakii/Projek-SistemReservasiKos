# Changelog

## [1.0.0] — 31 Desember 2026 (tag `v1.0`)

Tindak lanjut saran dosen untuk tugas Kriptografi, Pengembangan Aplikasi Web, dan Keamanan Komputasi dan Siber.

### Fitur
- Ulasan kamar tersimpan di database (KEB-07): model `Review`, `GET`/`POST /api/v1/rooms/{id}/reviews`, dan Server Action `kirimUlasanAction`. Hanya penyewa dengan reservasi `CONFIRMED` di kamar itu yang boleh mengulas, satu ulasan per kamar. Formulir ulasan tidak lagi menampilkan pesan sukses palsu.
- Halaman detail kamar menampilkan ulasan dan rata-rata rating dari database, bukan angka tetap 4,8.

### Kontrak API dan CI
- OpenAPI naik ke `1.0.0` dan memuat endpoint ulasan.
- GitHub Actions menjalankan lint, pemeriksaan tipe, Vitest (dengan PostgreSQL), Jest, dan build pada setiap push dan pull request.

### Dokumentasi
- `docs/kebutuhan.md`: masalah pengguna, aktor, prioritas MoSCoW, dan kriteria penerimaan terukur.
- `docs/arsitektur.md`, tabel KEB di `docs/keterlacakan.md`, dan `docs/evaluasi/` (fungsionalitas, performa, keamanan).
- `security/risk-register.md` mengaitkan risiko ke aset, memberi skor dan level, serta memuat TM-08 dan TM-09 (revisi Tugas 1 KKS).
- Hasil pentest PT-01 s.d. PT-18 dengan skor CVSS dan matriks risiko → kontrol → bukti; bukti uji ulang rahasia, enkripsi PII, pemulihan, dan deteksi pada kode `v1.0`.

### Keamanan
- Kata sandi memakai scrypt, bukan bcrypt. Hash bcrypt lama diganti otomatis saat login berhasil.
- Ciphertext AES-256-GCM berpanjang ganjil atau kosong ditolak. Sebelumnya satu digit hex tambahan dibuang diam-diam dan dekripsi tetap berhasil.
- Nilai terenkripsi yang rusak tampil sebagai `[data tidak dapat dibuka]`, tidak lagi berisiko tampil sebagai teks lama.
- Catatan yang diganti teks biasa langsung di database juga ditolak. **Sebelum memperbarui**, enkripsi data lama dengan `npx tsx scripts/encrypt-pii.ts --apply`; tanpa itu catatan lama tidak tampil.
- Kamar dibatasi 30 fasilitas dan 10 gambar. Batas diperiksa sebelum validasi isi, untuk mengurangi dampak celah `zod` GHSA-mrhx-c7xc-m3w5.
- *Content Security Policy* dipasang di semua halaman. Gambar luar hanya dari `images.unsplash.com`.
- Peringatan kritis akun diambil alih muncul lagi: 4 kali gagal lalu berhasil login dari IP yang sama.
- Deteksi diuji ulang di Docker dari kode rilis akhir: RULE-002, RULE-003, dan RULE-004 terpicu tanpa peringatan palsu dari pelaku sah. Simulasi insiden akun dibobol ditangani sesuai playbook dan ditutup 6 menit 49 detik setelah peringatan ([laporan](security/final/incident-simulation-v1.0.md)).

### Deployment dan perbaikan setelah evaluasi
- Aplikasi di-deploy ke Vercel dengan database Neon (`ap-southeast-1`). [`vercel.json`](vercel.json) mematok region fungsi ke `sin1` agar satu wilayah dengan database.
- Galat `500` sesekali (Prisma `P2028`) di `GET /api/v1/rooms` diperbaiki: pembacaan daftar kamar, reservasi, dan ulasan memakai `Promise.all`; batas tunggu transaksi tulis 10 detik; log kueri SQL hanya aktif saat pengembangan.
- Halaman login disatukan ke `/login`; `/masuk` dialihkan permanen.
- Halaman `/verifikasi-bukti` sempat ditautkan dari navbar dan footer, lalu tautannya dicabut lagi karena halaman berisi istilah kriptografi yang membingungkan penyewa awam. Sebagai gantinya, halaman dibuka dari tempat yang sesuai perannya: tombol "Kunci & Verifikasi Bukti" di dashboard pengelola dan tautan "Cek keaslian bukti" pada setiap reservasi di Reservasi Saya, yang langsung memilih reservasi tersebut. Tampilannya disederhanakan (ringkasan isi bukti, data JSON disembunyikan, tombol Masuk untuk tamu).
- Hasil Lighthouse dipindah dari `docs/evaluation/` ke `docs/evaluasi/`.
- Dihapus karena tidak dipakai: `lib/mockData.ts`, `lib/data.ts`, `lib/serverData.ts`, `components/ui/SecurityBadge.tsx`, `components/rooms/ReservationForm.tsx` (formulir Milestone 1 yang sudah digantikan `app/booking/page.tsx`), berkas ekspor gabungan `components/index.ts` dan `types/index.ts`, serta 10 gambar yang tidak dirujuk.

### Pengujian
- `npm run uji:kripto` menjalankan semua uji kriptografi dari klon bersih tanpa `.env`, dengan database dan kunci sementara.
- Uji penyimpanan, rotasi, dan pencabutan kunci tanda tangan terhadap PostgreSQL.
- Uji sapuan bit untuk AES-256-GCM dan Ed25519, sapuan karakter token sesi, dan pemeriksaan statis algoritma lemah.

### Diperbaiki
- Data `Penghuni` ikut dihapus dalam transaksi yang sama saat reservasi yang disetujui dibatalkan atau dihapus.
- Status reservasi hanya boleh maju: `PENDING` ke `CONFIRMED` atau `CANCELLED`, dan `CONFIRMED` ke `CANCELLED`. Selain itu ditolak `409`. Status yang sama tetap diterima.
- Status dibaca setelah kamar dikunci, sehingga dua permintaan bersamaan tidak bisa menghidupkan reservasi yang sudah batal.
- Menolak pesanan `PENDING` tidak lagi membuka kamar yang ditutup pengelola.
- Docker meneruskan `RECEIPT_SIGNING_PRIVATE_KEY` ke container web. Sebelumnya penerbitan bukti reservasi gagal `500`. Compose menolak berjalan bila kunci itu kosong.
- Data contoh: kamar `kost-001` yang reservasinya sudah disetujui kini tertutup dan punya data `Penghuni`.

### Tampilan
- Warna utama biru diganti terakota yang senada dengan kayu di foto kos, termasuk logo di halaman, dan latar menjadi putih hangat. Palet diatur di `app/globals.css`.
- Pilihan peran di pendaftaran dirancang ulang: ikon di atas, tinggi sama, dan tanda centang pada pilihan aktif.
- Tulisan pendaftaran dibuat sesuai kenyataan: tidak ada OCR atau hubungan ke Dukcapil, NIK hanya diperiksa formatnya dan tidak disimpan.
- Tombol "Ajukan Reservasi" di menu atas diganti "Reservasi Saya" untuk penyewa dan "Dashboard" untuk admin.
- Formulir reservasi tidak lagi memilih kamar pertama secara otomatis, dan pilihan kamar tidak hilang saat pengguna harus masuk dulu.
- Isi otomatis NIK dan nama di pendaftaran dihapus; pendaftar mengetik datanya sendiri.
- Dashboard pengelola ditata ulang: ringkasan angka, tabel seragam dengan ikon, saringan status reservasi, dialog konfirmasi, dan tampilan kartu di HP.
- Beranda disusun ulang: pencarian singkat, keunggulan, cara memesan, tiga kamar pilihan dari database, lalu FAQ. Daftar lengkap hanya ada di katalog.
- Katalog mendapat saringan harga dan ketersediaan serta urutan harga; suhu kampus menjadi satu baris kecil.
- Browser menyimpan email, bukan nama, sebagai username akun; halaman masuk hanya meminta email.
- Label tipe kos dibuat netral. Warna label hanya dipakai untuk status kamar.
- Kartu kamar menampilkan tipe kos yang benar. Sebelumnya semua kartu berlabel "Kos Campur". Tesnya ada di `e2e/rooms.spec.ts`.

### Aksesibilitas dan performa
- Audit Lighthouse 13 rute sebelum dan sesudah perbaikan: [docs/evaluasi/lighthouse.md](docs/evaluasi/lighthouse.md).
- Ikon situs diperkecil dari 1,5 MB menjadi 10 KB.
- Isi profil, dasbor, formulir pemesanan, dan beranda tidak lagi bergeser saat dimuat.
- Label formulir, kontras teks, dan urutan judul diperbaiki.
- `/booking` memberi tahu pengunjung yang belum masuk, dengan tautan ke halaman login.
- Petunjuk kata sandi di profil dan pendaftaran kini menulis minimal 8 karakter, sesuai aturannya.

### Susunan berkas
- Nama folder dan berkas diseragamkan ke bahasa Inggris. Daftarnya ada di [docs/folder-structure.md](docs/folder-structure.md). Logika program tidak berubah.

### Database
- Migrasi `20261230000000_ulasan_kamar`: tabel `Review` dengan indeks unik `(userId, roomId)` dan `CHECK` rating 1–5.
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

## Versi sebelumnya

Ringkasan dari tag yang sudah ada. Rincian per milestone ada di bagian "Arsip Dokumentasi Tugas" pada [README.md](README.md).

### [0.3.0] — 20 sampai 22 Desember 2026 (tag `v0.3`, `crypto-v0.3`, `sec-0.3`)
- `v0.3` (Pengembangan Aplikasi Web, Milestone 3): 10 endpoint RESTful API v1 dengan OpenAPI, galat RFC 9457, integrasi OpenStreetMap Nominatim dan Open-Meteo, Cache Components Next.js 16, RBAC dan ReBAC, 231 uji Vitest dan 14 uji Jest.
- `crypto-v0.3` (Kriptografi, Tugas 3): tanda tangan digital Ed25519 untuk bukti reservasi dan manajemen kunci (rotasi dan pencabutan).
- `sec-0.3` (Keamanan Komputasi dan Siber, Tugas 3): keamanan jaringan, perlindungan data, deteksi, dan respons insiden.

### [0.2.0] — 8 November sampai 2 Desember 2026 (tag `PemWebv0.2`, `v0.2`, `sec-0.2`)
- `PemWebv0.2` dan `v0.2` (Milestone 2): PostgreSQL dengan Prisma, tiga entitas 3NF (`User`, `Room`, `Reservation`), CRUD kamar dan reservasi lewat Server Actions, validasi server dengan Zod, dan sesi cookie `HttpOnly` bertanda tangan HMAC-SHA256.
- `sec-0.2` (revisi Tugas 2): kontrol akses *fail-closed*, sesi `HttpOnly` HMAC, dan `docker-compose`.

### [0.1.0] — 1 sampai 2 Desember 2026 (tag `v0.1`, `sec-0.1`)
- `v0.1` (Milestone 1): antarmuka web responsif dan aksesibel dengan data statis.
- `sec-0.1` (revisi Tugas 1): dokumen *threat modeling* dan inventaris aset.

