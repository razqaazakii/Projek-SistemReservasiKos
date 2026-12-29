# Dokumen Kebutuhan Perangkat Lunak (SRS)
## Projek: R-Stay (Sistem Manajemen & Reservasi Kos)

Dokumen ini memuat masalah pengguna, aktor, dan daftar kebutuhan fungsional R-Stay beserta prioritas dan kriteria penerimaan yang terukur. Dokumen ini menjadi acuan implementasi API dan antarmuka, serta dasar evaluasi fungsionalitas pada rilis `v1.0`.

## 1. Masalah Pengguna

| ID | Pengguna | Masalah | Dampak |
| :--- | :--- | :--- | :--- |
| **M-01** | Calon penyewa (mahasiswa/pekerja) | Informasi kos tersebar di grup pesan dan media sosial, tanpa harga, fasilitas, dan ketersediaan yang pasti. | Waktu habis untuk bertanya satu per satu dan survei ke lokasi yang ternyata sudah penuh. |
| **M-02** | Calon penyewa | Pemesanan dilakukan lewat chat tanpa bukti tertulis, dan nominal sewa bisa berubah saat negosiasi. | Tidak ada kepastian status pesanan dan rawan sengketa harga. |
| **M-03** | Pemilik/pengelola kos | Data kamar, pemesanan, dan penghuni dicatat manual di buku atau spreadsheet. | Status kamar tidak mutakhir, pemesanan ganda pada kamar yang sama, dan data penghuni sulit dicari. |
| **M-04** | Calon penyewa | Tidak ada ulasan dari penghuni sebelumnya yang bisa dipercaya. | Keputusan menyewa hanya berdasarkan foto dari pemilik. |

## 2. Aktor

| Aktor | Deskripsi | Hak Akses |
| :--- | :--- | :--- |
| **Publik** | Pengunjung yang belum login. | Melihat katalog dan detail kamar, mendaftar akun. |
| **Penyewa** (`PENYEWA`) | Pengguna terdaftar yang mencari dan menyewa kamar. | Semua hak Publik, mengajukan reservasi, melihat reservasi miliknya, memberi ulasan pada kamar yang pernah disewanya. |
| **Admin / Pemilik** (`ADMIN`) | Pengelola kos. Akun hanya bisa dibuat dengan kode otorisasi `ADMIN_REGISTRATION_KEY`. | Mengelola kamar, menyetujui atau membatalkan reservasi, dan mengelola data penghuni. |

## 3. Daftar Kebutuhan Fungsional

Prioritas memakai metode **MoSCoW**: *Must* (wajib ada agar produk bisa dipakai), *Should* (penting, tetapi produk masih berfungsi tanpanya), *Could* (nilai tambah).

| ID Kebutuhan | Nama Kebutuhan | Deskripsi Fungsional | Aktor | Masalah | Prioritas |
| :--- | :--- | :--- | :--- | :---: | :---: |
| **KEB-01** | Katalog & Pencarian Kamar Kos | Pengguna dapat melihat daftar seluruh kamar kos, memfilter berdasarkan tipe (Putra/Putri/Campur), dan mencari berdasarkan lokasi atau harga. | Publik / Penyewa | M-01 | Must |
| **KEB-02** | Detail Kamar Kos | Pengguna dapat melihat rincian fasilitas, spesifikasi ukuran, harga bulanan, aturan kos, ketersediaan, serta ulasan pada kamar tertentu. | Publik / Penyewa | M-01, M-04 | Must |
| **KEB-03** | Pendaftaran Kamar Baru | Pemilik kos atau admin dapat mendaftarkan unit kamar baru beserta foto, harga sewa, fasilitas, dan deskripsi ke sistem database. | Admin / Pemilik | M-03 | Must |
| **KEB-04** | Pembaruan Data & Ketersediaan Kamar | Pemilik kos atau admin dapat memperbarui informasi kamar atau mengubah status ketersediaan kamar (Tersedia / Penuh). | Admin / Pemilik | M-03 | Must |
| **KEB-05** | Penghapusan Unit Kamar Kos | Pemilik kos atau admin dapat menghapus unit kamar kos yang sudah tidak beroperasi dari sistem database. | Admin / Pemilik | M-03 | Should |
| **KEB-06** | Pengajuan Reservasi Sewa | Penyewa dapat mengajukan pemesanan sewa kamar kos dengan menentukan tanggal mulai sewa dan durasi sewa bulanan. | Penyewa | M-02, M-03 | Must |
| **KEB-07** | Pemberian Ulasan & Rating | Penyewa yang telah menempati kos dapat mengirimkan ulasan kepuasan dan rating bintang (1 - 5). | Penyewa | M-04 | Could |

## 4. Kriteria Penerimaan

Setiap kriteria dapat diperiksa dengan hasil lulus atau gagal. Sebuah kebutuhan dinyatakan **terpenuhi** bila seluruh kriterianya lulus.

### KEB-01 – Katalog & Pencarian Kamar Kos
| ID | Kriteria |
| :--- | :--- |
| KEB-01.1 | Halaman `/rooms` menampilkan seluruh kamar dari database dengan nama, harga per bulan, tipe, lokasi, dan status ketersediaan. |
| KEB-01.2 | Pencarian kata kunci mencocokkan nama atau lokasi kamar tanpa membedakan huruf besar dan kecil. |
| KEB-01.3 | Saringan tipe hanya menampilkan kamar bertipe Putra, Putri, atau Campur sesuai pilihan; saringan harga hanya menampilkan kamar dengan harga ≤ batas yang dipilih. |
| KEB-01.4 | Bila tidak ada kamar yang cocok, halaman menampilkan pesan kosong, bukan halaman galat. |
| KEB-01.5 | `GET /api/v1/rooms` mendukung paginasi `halaman` (≥ 1) dan `batas` (1–50); nilai di luar rentang ditolak dengan status **400**. |

### KEB-02 – Detail Kamar Kos
| ID | Kriteria |
| :--- | :--- |
| KEB-02.1 | Halaman `/rooms/{id}` menampilkan fasilitas, ukuran, harga bulanan, aturan, dan status ketersediaan kamar. |
| KEB-02.2 | Halaman menampilkan rata-rata rating dan daftar ulasan yang tersimpan di database untuk kamar tersebut. |
| KEB-02.3 | ID kamar yang tidak ada menghasilkan halaman tidak ditemukan; `GET /api/v1/rooms/{id}` mengembalikan **404**. |

### KEB-03 – Pendaftaran Kamar Baru
| ID | Kriteria |
| :--- | :--- |
| KEB-03.1 | Admin dapat menyimpan kamar baru dengan nama 3–100 karakter, harga Rp 100.000–Rp 100.000.000, tipe yang valid, lokasi ≥ 5 karakter, dan minimal 1 fasilitas; kamar langsung tampil di katalog. |
| KEB-03.2 | Input yang melanggar aturan di atas ditolak dengan pesan galat per kolom (API: **400**). |
| KEB-03.3 | Tamu ditolak dengan **401** dan Penyewa ditolak dengan **403**; tidak ada data yang tersimpan. |

### KEB-04 – Pembaruan Data & Ketersediaan Kamar
| ID | Kriteria |
| :--- | :--- |
| KEB-04.1 | Admin dapat mengubah data kamar dan status Tersedia/Penuh; perubahan tampil di katalog setelah halaman dimuat ulang. |
| KEB-04.2 | Kamar berstatus Penuh tidak dapat dipesan. |
| KEB-04.3 | Tamu ditolak dengan **401** dan Penyewa dengan **403**. |

### KEB-05 – Penghapusan Unit Kamar Kos
| ID | Kriteria |
| :--- | :--- |
| KEB-05.1 | Admin dapat menghapus kamar; kamar tidak lagi tampil di katalog dan `GET /api/v1/rooms/{id}` mengembalikan **404**. |
| KEB-05.2 | Tamu ditolak dengan **401** dan Penyewa dengan **403**. |

### KEB-06 – Pengajuan Reservasi Sewa
| ID | Kriteria |
| :--- | :--- |
| KEB-06.1 | Penyewa yang login dapat mengajukan reservasi dengan tanggal mulai dan durasi 1–24 bulan; reservasi tersimpan berstatus `PENDING`. |
| KEB-06.2 | `totalPrice` dihitung di server dari harga kamar di database dan diskon tetap (5% untuk 3 bulan, 10% untuk 6 bulan, 15% untuk 12 bulan); nilai yang dikirim klien diabaikan. |
| KEB-06.3 | Penyewa tidak dapat mengajukan reservasi kedua yang masih aktif untuk kamar yang sama (**409**). |
| KEB-06.4 | Status hanya boleh maju: `PENDING` → `CONFIRMED`/`CANCELLED`, `CONFIRMED` → `CANCELLED`; transisi lain ditolak (**409**). |
| KEB-06.5 | Penyewa hanya melihat reservasi miliknya; tamu yang mengajukan reservasi ditolak dengan **401**. |

### KEB-07 – Pemberian Ulasan & Rating
| ID | Kriteria |
| :--- | :--- |
| KEB-07.1 | Penyewa yang memiliki reservasi `CONFIRMED` pada kamar tersebut dapat mengirim rating bilangan bulat 1–5 dan komentar 10–500 karakter; ulasan tersimpan di database dan tampil di halaman detail kamar. |
| KEB-07.2 | Rating di luar 1–5 atau komentar di luar 10–500 karakter ditolak dengan pesan galat (API: **400**). |
| KEB-07.3 | Tamu ditolak dengan **401**; pengguna yang tidak pernah menyewa kamar tersebut atau berperan Admin ditolak dengan **403**. |
| KEB-07.4 | Satu penyewa hanya dapat memberi satu ulasan per kamar; ulasan kedua ditolak dengan **409**. |
| KEB-07.5 | Rata-rata rating di halaman detail dihitung dari ulasan yang tersimpan. |

## 5. Target Evaluasi
Evaluasi fungsionalitas `v1.0` dinyatakan berhasil bila **≥ 80%** kriteria penerimaan di atas lulus, dengan seluruh kebutuhan berprioritas *Must* terpenuhi.
