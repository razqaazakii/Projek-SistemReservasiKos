# Audit Lighthouse: 13 Rute

Setiap rute diukur 3 kali per perangkat, sebelum dan sesudah perbaikan. Totalnya 78 pengukuran per tahap.

## Kondisi pengujian

| Aspek | Nilai |
| :--- | :--- |
| Tanggal | 28 Desember 2026. Sebelum: 12.33 sampai 13.01 WIB. Sesudah: 13.31 sampai 13.54 WIB |
| Lighthouse | 13.9.1, mode Navigation |
| Browser | Google Chrome 159.0.8154.113, headless, profil baru per peran, tanpa ekstensi |
| Mode server | Build produksi (`next build`, keluaran `standalone`) di `http://localhost:3200` |
| Database | `produk_test`, hanya data sintetis |
| Perangkat | Mobile dan Desktop, memakai emulasi bawaan Lighthouse |
| Komputer | ASUS Vivobook X1404VA, Intel Core i3-1315U, RAM 8 GB, Windows 11 |
| Kode | Branch `praktikum/modul-12` setelah `9b51c2d`, dengan perubahan Revisi 1 sampai 4 yang belum di-commit. Tahap sesudah ditambah perbaikan di bawah |

- **Halaman yang perlu login:** pembersihan penyimpanan Lighthouse (`Clear storage`) dimatikan agar sesi tidak hilang. Cache browser dibersihkan sebelum setiap pengukuran.
- **`/dashboard`** hanya mengalihkan ke `/dashboard/penyewa`, sehingga nilainya milik halaman tujuan.
- **`/pemesanan`** menampilkan halaman yang sama dengan `/booking`.

## Hasil

Angka yang ditulis adalah nilai tengah dari 3 pengukuran, dengan format sebelum → sesudah. Satu angka berarti nilainya tidak berubah. Data setiap pengukuran ada di [lighthouse-results.csv](lighthouse-results.csv).

| Rute | Peran | Perangkat | Performance | Accessibility | Best Practices | SEO | LCP (dtk) | CLS | TBT (ms) |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `/` | tanpa login | Mobile | 72 → 88 | 96 → 100 | 100 | 100 | 3,1 → 3,7 | 0,000 | 533 → 149 |
| `/` | tanpa login | Desktop | 99 → 100 | 96 → 100 | 100 | 100 | 0,7 → 0,8 | 0,019 → 0,000 | 47 → 19 |
| `/rooms` | tanpa login | Mobile | 65 → 89 | 100 | 100 | 100 | 7,6 → 3,0 | 0,000 | 432 → 244 |
| `/rooms` | tanpa login | Desktop | 95 → 100 | 100 | 100 | 100 | 1,6 → 0,8 | 0,000 | 58 → 23 |
| `/rooms/kost-001` | tanpa login | Mobile | 66 → 85 | 96 → 100 | 100 | 100 | 2,7 → 2,6 | 0,000 | 871 → 451 |
| `/rooms/kost-001` | tanpa login | Desktop | 97 → 100 | 96 → 100 | 100 | 100 | 1,1 → 0,6 | 0,000 | 67 → 24 |
| `/login` | tanpa login | Mobile | 75 → 88 | 98 → 100 | 100 | 100 | 2,8 → 2,6 | 0,000 | 937 → 380 |
| `/login` | tanpa login | Desktop | 100 | 98 → 100 | 100 | 100 | 0,7 → 0,6 | 0,000 | 59 → 45 |
| `/register` | tanpa login | Mobile | 59 → 80 | 95 → 100 | 100 | 100 | 10,3 → 2,7 | 0,000 | 637 → 559 |
| `/register` | tanpa login | Desktop | 92 → 100 | 95 → 100 | 100 | 100 | 1,8 → 0,6 | 0,000 | 64 → 31 |
| `/masuk` | tanpa login | Mobile | 74 → 80 | 93 → 100 | 100 | 100 | 3,0 → 2,6 | 0,000 | 691 → 676 |
| `/masuk` | tanpa login | Desktop | 96 → 100 | 93 → 100 | 100 | 100 | 1,1 → 0,7 | 0,000 | 86 → 33 |
| `/verifikasi-bukti` | tanpa login | Mobile | 79 → 90 | 100 | 96 | 100 | 0,9 → 0,8 | 0,000 | 947 → 418 |
| `/verifikasi-bukti` | tanpa login | Desktop | 100 | 100 | 96 | 100 | 0,3 | 0,003 | 53 → 58 |
| `/booking` | PENYEWA | Mobile | 83 → 86 | 98 → 100 | 100 | 100 | 0,9 → 2,8 | 0,072 → 0,000 | 649 → 401 |
| `/booking` | PENYEWA | Desktop | 87 → 100 | 98 → 100 | 100 | 100 | 0,3 → 0,7 | 0,253 → 0,002 | 90 → 34 |
| `/pemesanan` | PENYEWA | Mobile | 78 → 88 | 98 → 100 | 100 | 100 | 0,9 → 2,7 | 0,072 → 0,000 | 923 → 366 |
| `/pemesanan` | PENYEWA | Desktop | 85 → 100 | 98 → 100 | 100 | 100 | 0,3 → 0,7 | 0,253 → 0,002 | 127 → 32 |
| `/profile` | PENYEWA | Mobile | 31 → 88 | 96 → 100 | 100 | 100 | 10,3 → 2,6 | 0,397 → 0,000 | 1332 → 380 |
| `/profile` | PENYEWA | Desktop | 73 → 99 | 96 → 100 | 100 | 100 | 2,2 → 1,0 | 0,185 → 0,002 | 238 → 44 |
| `/dashboard` | ADMIN | Mobile | 68 → 87 | 98 → 100 | 100 | 100 | 1,0 → 2,9 | 0,355 → 0,000 | 595 → 351 |
| `/dashboard` | ADMIN | Desktop | 84 → 98 | 94 → 100 | 100 | 100 | 0,4 → 0,8 | 0,334 → 0,001 | 40 → 2 |
| `/dashboard/penyewa` | ADMIN | Mobile | 62 → 87 | 98 → 100 | 100 | 100 | 0,9 → 2,6 | 0,355 → 0,000 | 926 → 364 |
| `/dashboard/penyewa` | ADMIN | Desktop | 81 → 95 | 94 → 100 | 100 | 100 | 0,3 → 1,5 | 0,334 → 0,001 | 149 → 64 |
| `/katalog/tambah` | ADMIN | Mobile | 80 → 87 | 84 → 100 | 100 | 100 | 0,8 → 0,9 | 0,000 | 884 → 495 |
| `/katalog/tambah` | ADMIN | Desktop | 98 → 100 | 84 → 100 | 100 | 100 | 0,3 | 0,001 | 134 → 46 |

| Rentang 13 rute | Mobile sebelum | Mobile sesudah | Desktop sebelum | Desktop sesudah |
| :--- | :---: | :---: | :---: | :---: |
| Performance | 31–83 | 80–90 | 73–100 | 95–100 |
| Accessibility | 84–100 | 100 | 84–100 | 100 |
| Best Practices | 96–100 | 96–100 | 96–100 | 96–100 |
| SEO | 100 | 100 | 100 | 100 |
| CLS tertinggi | 0,397 | 0,000 | 0,334 | 0,003 |

## Temuan dan perbaikan

| No. | Temuan | Rute | Perbaikan |
| :---: | :--- | :--- | :--- |
| 1 | Ikon situs `app/icon.jpg` berukuran 1,5 MB (2048 x 2048 piksel) | Semua | Diperkecil menjadi 192 x 192 piksel, 10 KB |
| 2 | Isi halaman bergeser saat data selesai dimuat | `/profile`, `/dashboard/penyewa`, `/booking`, `/pemesanan` | Elemen "Memuat" dipisahkan dari isi halaman, dan ruang untuk keterangan akun disediakan sejak awal |
| 3 | Kolom isian tanpa label yang terhubung | `/katalog/tambah`, `/masuk`, serta formulir di `/profile` dan jendela dasbor | Semua label dihubungkan dengan `htmlFor` dan `id` |
| 4 | Warna teks kurang kontras (rasio 2,05 sampai 3,65, batas 4,5) | `/`, `/rooms/kost-001`, `/register`, `/profile`, `/dashboard/penyewa`, `/katalog/tambah` | Warna teks dan tombol digelapkan |
| 5 | Urutan judul melompat, antara lain `h3` pada footer | 8 rute | Diubah menjadi `h2` |
| 6 | Kartu kamar di beranda berpindah saat daftar contoh diganti data database (CLS Mobile 0,139). Baru terlihat pada audit kedua karena isi database uji berbeda | `/` | Kartu diperbarui di tempatnya. Setelah itu `/` dibangun dan diukur ulang |

## Yang masih tersisa

- **Best Practices 96 di `/verifikasi-bukti`:** pengunjung yang belum login mendapat jawaban `401` dari `/api/v1/auth/me`, dan browser mencatatnya di konsol. Tidak mengganggu fungsi halaman.
- **LCP Mobile sekitar 2,6 sampai 3,7 detik** di sebagian besar rute, sedikit di atas batas baik 2,5 detik.
- **LCP naik** di `/booking`, `/pemesanan`, dan `/dashboard/penyewa`, misalnya dari 0,9 menjadi 2,8 detik. Kemungkinan karena sebelumnya yang terhitung hanya tulisan "Memuat", sedangkan sekarang isi halamannya. Skor Performance ketiganya tetap naik.

## Keterbatasan

- Server, database, dan browser berjalan di laptop yang sama, sehingga Performance dan TBT berubah-ubah antarpengukuran. Hasil di server publik bisa berbeda.
- Kecepatan komputer pada kedua tahap setara (nilai tengah `benchmarkIndex` 1046 dan 1035), tetapi jumlah kamar di database uji sedikit berbeda.
- Lighthouse hanya memeriksa sebagian aturan aksesibilitas. Navigasi keyboard dan pembaca layar tetap perlu diuji manual.
