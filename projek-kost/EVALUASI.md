# Evaluasi Fungsional dan Keamanan: R-Stay (Versi Awal)

| | |
| :--- | :--- |
| **Aplikasi** | R-Stay, sistem reservasi kos |
| **Penyusun** | Razqa Azaki - 105224046 

## 1. Ringkasan hasil

Dari 25 skenario, 12 lulus dan 13 gagal. Dari 8 uji kritis, 5 lulus dan 3 gagal.

| Kelompok | Jumlah | Lulus | Gagal |
| :--- | :-: | :-: | :-: |
| Fungsional (F) | 12 | 6 | 6 |
| Keamanan (K) | 13 | 6 | 7 |
| **Total** | **25** | **12** | **13** |

17 skenario adalah uji negatif, yaitu uji yang mengirim masukan atau tindakan yang seharusnya ditolak.

- **Yang sudah kuat:** login, perhitungan harga, pemisahan data antar penyewa, pembatasan hak admin, dan tanda tangan bukti reservasi.
- **Yang paling lemah:** aturan bisnis reservasi dan status keamanan yang hanya disimpan di memori server. Satu kamar bisa disetujui untuk dua penyewa, dan kunci yang sudah dicabut aktif lagi setelah server dinyalakan ulang.

## 2. Lingkungan dan cara uji

- Aplikasi dijalankan sebagai build produksi dari salinan kode commit di atas, dengan PostgreSQL 18 sementara dan data sintetis. Database asli tidak dipakai.
- F-01 sampai F-11 dan K-01 sampai K-10 serta K-13 diuji dengan permintaan HTTP ke server, lalu isi database diperiksa.
- K-11 dan K-12 memanggil Server Action langsung terhadap PostgreSQL. Hanya cookie peramban yang ditiru. F-09 dan F-10 juga diulang dengan cara ini.
- F-12 dijalankan dengan prisma migrate deploy pada database kosong, lalu seeding.
- Akun uji: Penyewa A, Penyewa B, dan Admin.

**Batasan:** Nginx tidak dijalankan, sehingga batas laju login di proxy tidak ikut diuji. Tampilan di peramban juga belum diuji dengan klik langsung.

## 3. Skenario dan hasil

### 3.1 Fungsional

| ID | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| :-- | :--- | :--- | :--- | :-: |
| F-01 | Melihat katalog, detail, paginasi, dan filter kamar | Halaman `200`; data sesuai filter; kueri salah `400`; kamar tidak ada `404` | Sesuai. Filter Putri hanya berisi kamar Putri | LULUS |
| F-02 | Login tiga akun dan membuka profil | `200`; cookie `HttpOnly`, `Secure`, `SameSite`; password tidak ikut terkirim | Sesuai | LULUS |
| F-03 ★ | Memesan 3 bulan sambil mengirim `totalPrice: 1`, `status: CONFIRMED`, dan `userId` orang lain | Server menghitung sendiri: Rp1.750.000 × 3 − 5% = Rp4.987.500; status `PENDING`; pemilik tetap A | `201`, Rp4.987.500, `PENDING`, pemilik A | LULUS |
| F-04 | Admin menyetujui lalu membatalkan reservasi | Kamar menjadi penuh, pemesan lain ditolak `409`, lalu tersedia lagi | Sesuai | LULUS |
| F-05 | Menerbitkan bukti digital, memverifikasi, lalu merotasi kunci | Bukti `VALID`, dan bukti lama tetap `VALID` setelah rotasi | Sesuai | LULUS |
| F-06 (−) | Durasi 0 dan 25 bulan, tanggal acak, kamar tidak ada, JSON rusak | Ditolak `422`, `404`, atau `400` | `422`, `422`, `422`, `404`, `400` | LULUS |
| F-07 (−) | Memesan lewat API dengan tanggal masuk 1 Januari 2020 dan `null` | Ditolak `422`, sama seperti formulir | `201` untuk keduanya. Nilai `null` tersimpan sebagai 1 Januari 1970 | **GAGAL** |
| F-08 (−) | Penyewa yang sama memesan kamar yang sama dua kali lewat API | Pesanan kedua ditolak `409`, sama seperti formulir | Keduanya `201`; ada 2 reservasi aktif | **GAGAL** |
| F-09 (−) | Admin menyetujui dua penyewa untuk satu kamar | Persetujuan kedua ditolak `409` | Keduanya berhasil, lewat API maupun aksi dasbor. Dua reservasi `CONFIRMED` di satu kamar | **GAGAL** |
| F-10 ★ | Menghapus reservasi yang sudah `CONFIRMED` | Kamar tersedia lagi | Reservasi terhapus, tetapi kamar tetap penuh. Pemesan baru ditolak `409`. Terjadi di API dan aksi dasbor | **GAGAL** |
| F-11 | Admin menyetujui reservasi lewat API | Data penghuni dibuat, sama seperti lewat dasbor | Lewat dasbor 1 baris `Penghuni`; lewat API 0 baris | **GAGAL** |
| F-12 | Memasang database kosong dari berkas migrasi | Semua tabel terbentuk dan seeding berhasil | Seeding gagal: tabel `public.User` tidak ada | **GAGAL** |

### 3.2 Keamanan

| ID | Skenario | Hasil yang diharapkan | Hasil aktual | Status |
| :-- | :--- | :--- | :--- | :-: |
| K-01 | Akses tanpa cookie, dengan cookie acak, dan dengan token yang perannya diubah menjadi ADMIN | 401; halaman dasbor dialihkan ke /masuk | Semua 401; dasbor dialihkan | LULUS |
| K-02 | Penyewa B membaca, mengambil bukti, dan menghapus reservasi milik A | 403, data A tetap ada | Semua 403; data tetap ada; daftar B hanya berisi miliknya | LULUS |
| K-03 | Penyewa menambah dan menghapus kamar, menyetujui pesanan sendiri, serta merotasi dan mencabut kunci | 403 | Lima tindakan ditolak 403, dasbor dialihkan ke /rooms | LULUS |
| K-04 | Mengubah harga dan status pada bukti, memakai algoritma none, dan menandatangani dengan kunci lain | Bukti ditolak | INVALID_SIGNATURE; algoritma none ditolak 422 | LULUS |
| K-05 | Memakai ulang token setelah logout | 401 | 401 selama server belum dinyalakan ulang (lihat K-09) | LULUS |
| K-06 | Injeksi SQL pada email, password, dan ID; membaca catatan langsung di database | Ditolak; catatan tidak terbaca | 422, 401, 400; catatan tersimpan terenkripsi | LULUS |
| K-07 | 30 kali login salah berturut-turut langsung ke aplikasi | Percobaan mulai dibatasi 429 | Semua 401, tanpa jeda atau penguncian akun | **GAGAL** |
| K-08 | Memverifikasi bukti CONFIRMED setelah reservasinya dibatalkan, lalu dihapus | Pemeriksa diberi tahu bahwa status sudah berubah | Tetap VALID tanpa peringatan | **GAGAL** |
| K-09 | Memakai token yang sudah logout setelah server dinyalakan ulang | 401 | 200, sesi hidup lagi | **GAGAL** |
| K-10 | Mencabut kunci tanda tangan, menyalakan ulang server, lalu memverifikasi bukti lama | Tetap KEY_REVOKED | Sebelum restart KEY_REVOKED, sesudahnya VALID dan kunci active lagi. Bukti sah dari kunci hasil rotasi justru KEY_NOT_FOUND | **GAGAL** |
| K-11 | Mengganti password saat akun terbuka di perangkat lain | Sesi lain dicabut | Sesi lain tetap sah | **GAGAL** |
| K-12 | Menurunkan peran admin menjadi penyewa, lalu mengambil semua reservasi dengan sesi lama | Ditolak 403 | Berhasil, semua data reservasi terkirim | **GAGAL** |
| K-13 | Membandingkan waktu login gagal untuk email terdaftar dan tidak terdaftar | Waktunya hampir sama | Median 63,3 ms dan 5,1 ms (25 percobaan) | **GAGAL** |

### 3.3 Pemeriksaan otomatis yang sudah ada

| Pemeriksaan | Hasil |
| :--- | :--- |
| Vitest | 115 dari 120 lulus, 5 gagal (lihat T-14) |
| Jest (kriptografi) | 17 dari 17 lulus |
| TypeScript, ESLint, dan build produksi | Lulus |

## 4. Daftar uji kritis dan alasannya

Sebuah uji disebut kritis bila kegagalannya langsung merugikan uang, membuat kamar salah dialokasikan, membuka data orang lain, atau meruntuhkan kontrol keamanan utama.

| ID | Uji kritis | Alasan | Hasil |
| :-- | :--- | :--- | :-: |
| F-03 | Harga dihitung server | Harga dari klien bisa dipalsukan sehingga pemilik kos rugi langsung | LULUS |
| F-09 | Satu kamar untuk satu penyewa | Ini janji utama sistem reservasi. Bila gagal, dua orang merasa berhak atas kamar yang sama | **GAGAL** |
| F-10 | Kamar kosong bisa dipesan lagi | Kamar kosong yang terlihat penuh menghilangkan pendapatan tanpa ada peringatan | **GAGAL** |
| K-01 | Sesi tidak bisa dipalsukan | Semua kontrol akses bergantung pada sesi | LULUS |
| K-02 | Data antar penyewa terpisah | Kebocoran data pribadi berdampak pada privasi pengguna dan kepercayaan | LULUS |
| K-03 | Fungsi admin hanya untuk admin | Penyewa bisa menyetujui pesanannya sendiri atau menghapus kamar | LULUS |
| K-04 | Bukti palsu ditolak | Bukti dipakai sebagai dasar tagihan dan hak sewa | LULUS |
| K-10 | Kunci yang dicabut tetap dicabut | Pencabutan adalah pertahanan terakhir saat kunci bocor. Bila batal sendiri, bukti palsu diterima lagi | **GAGAL** |

## 5. Temuan

| No | Temuan | Asal uji | Tingkat | Penyebab di kode |
| :-- | :--- | :-: | :-: | :--- |
| T-01 | Satu kamar bisa disetujui untuk dua penyewa | F-09 | Tinggi | PATCH di app/api/v1/reservations/[id]/route.ts dan updateReservationStatusAction tidak memeriksa reservasi CONFIRMED lain |
| T-02 | Pencabutan dan rotasi kunci hilang setelah restart | K-10 | Tinggi | Daftar kunci ada di memori. Kunci dari environment selalu dimuat sebagai active (lib/crypto/key-manager.ts:135) |
| T-03 | Kamar tetap penuh setelah reservasi yang disetujui dihapus | F-10 | Tinggi | DELETE dan deleteReservationAction tidak memanggil `sinkronkanKetersediaanKamar |
| T-04 | API menerima pesanan ganda | F-08 | Sedang | Pemeriksaan duplikat hanya ada di actions/booking.ts |
| T-05 | API menerima tanggal lampau dan null | F-07 | Sedang | z.coerce.date tanpa batas minimal (lib/skema.ts:91) |
| T-06 | Admin yang perannya diturunkan masih punya akses, paling lama 24 jam | K-12 | Sedang | Server Action dan proxy.ts membaca peran dari token, bukan database |
| T-07 | Ganti password tidak mencabut sesi lain | K-11 | Sedang | changePasswordDbAction hanya memperbarui hash |
| T-08 | Token yang sudah logout hidup lagi setelah restart | K-09 | Sedang | revokedSessionIds ada di memori (lib/session.ts:34) |
| T-09 | Bukti reservasi yang batal tetap dinyatakan valid | K-08 | Sedang | Verifikasi hanya memeriksa tanda tangan, bukan status terkini |
| T-10 | Aplikasi tidak membatasi login salah | K-07 | Sedang | Pembatasan hanya ada di Nginx dan berbasis alamat IP |
| T-11 | Persetujuan lewat API tidak membuat data penghuni | F-11 | Sedang | Pembuatan Penghuni hanya ada di aksi dasbor |
| T-12 | Berkas migrasi tertinggal dari skema | F-12 | Sedang | Hanya ada satu migrasi, tanpa tabel User dan Penghuni. README dan Docker memakai prisma db push, sehingga masalah ini tidak terlihat |
| T-13 | Email terdaftar bisa ditebak dari waktu respons | K-13 | Rendah | bcrypt.compare dilewati bila email tidak ada (auth/login/route.ts:37) |
| T-14 | 5 uji otomatis gagal karena tanggal kedaluwarsa | Vitest | Rendah | Data uji memakai tanggal tetap 2026-12-20 yang kini sudah lewat |

T-02, T-08, dan T-10 sebelumnya sudah dicatat sebagai keterbatasan di KEPUTUSAN.md dan docs/keamanan.md. Uji ini membuktikan dampaknya.

**Pola penyebab:**

1. API dan Server Action menulis aturan bisnis masing-masing, sehingga aturannya berbeda (T-04, T-05, T-11).
2. Status keamanan disimpan di memori atau token, bukan database (T-02, T-06, T-07, T-08).
3. Perubahan reservasi dan ketersediaan kamar tidak diproses sebagai satu kesatuan (T-01, T-03).

## 6. Rencana perbaikan

| Prioritas | Perbaikan | Temuan | Uji ulang dinyatakan lulus bila |
| :-: | :--- | :-: | :--- |
| 1 | Satukan aturan reservasi API dan Server Action dalam satu layanan. Persetujuan memakai transaksi database yang mengunci baris kamar | T-01, T-04, T-05, T-11 | F-07 422; F-08 dan F-09 409, F-11 membuat 1 penghuni |
| 1 | Hitung ulang ketersediaan kamar saat reservasi dihapus, dalam transaksi yang sama | T-03 | F-10: kamar tersedia dan bisa dipesan lagi |
| 1 | Simpan kunci publik dan status kunci di PostgreSQL. Kunci berstatus dicabut tidak boleh dimuat sebagai aktif | T-02 | K-10 tetap KEY_REVOKED, dan bukti dari kunci hasil rotasi tetap VALID |
| 2 | Simpan sesi di PostgreSQL, cabut semua sesi lain saat password diganti, dan baca peran dari database | T-06, T-07, T-08 | K-09 dan K-11 401, K-12 403 |
| 2 | Tampilkan status reservasi terkini pada hasil verifikasi bukti | T-09 | K-08 memberi peringatan bahwa reservasi sudah batal |
| 2 | Tambahkan pembatasan login per akun di aplikasi | T-10 | K-07 menghasilkan 429 |
| 2 | Buat migrasi yang sesuai dengan skema, lalu pakai prisma migrate deploy | T-12 | F-12 berhasil pada database kosong |
| 3 | Jalankan bcrypt dengan hash tiruan bila email tidak ada, dan pakai tanggal relatif pada data uji | T-13, T-14 | Selisih K-13 kecil; seluruh uji Vitest lulus |
