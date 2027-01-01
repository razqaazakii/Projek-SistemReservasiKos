# Evaluasi Fungsionalitas R-Stay `v1.0`

## 1. Tujuan dan Target

Mengukur apakah kebutuhan fungsional KEB-01 sampai KEB-07 terpenuhi, berdasarkan kriteria penerimaan di [kebutuhan.md](../kebutuhan.md) bagian 4. Target: **≥ 80%** dari 26 kriteria lulus, dan seluruh kebutuhan berprioritas *Must* terpenuhi.

## 2. Metode

Setiap kriteria dipetakan ke minimal satu uji otomatis yang memeriksa hasilnya secara langsung. Sebuah kriteria **lulus** bila semua uji yang dipetakan lulus. Sebuah kebutuhan **terpenuhi** bila semua kriterianya lulus.

| Jenis uji | Alat | Yang diperiksa |
| :--- | :--- | :--- |
| Uji unit dan integrasi | Vitest 4.1.12, PostgreSQL `produk_test` | Server Actions, REST API, aturan bisnis, dan batasan database |
| Uji ujung ke ujung (E2E) | Playwright 1.66.1, Chromium | Alur pengguna lewat browser pada build produksi |
| Uji penetrasi | Skrip Node.js + Playwright terhadap kontainer Docker | Kriteria akses (401/403) dari luar aplikasi ([pentest-results.md](../../security/final/pentest-results.md)) |
| Pemeriksaan HTML | `curl` ke `https://localhost` | Isi halaman detail yang tidak diperiksa langsung oleh E2E |

## 3. Kondisi Pengujian

| Aspek | Nilai |
| :--- | :--- |
| Tanggal | 30 Desember 2026 |
| Kode | `final/rilis-v1.0`, commit `166d1f4` |
| Komputer | ASUS Vivobook X1404VA, Intel Core i3-1315U, RAM 8 GB, Windows 11 |
| Runtime | Node.js 24.21.0, PostgreSQL lokal untuk `produk_test`, Docker untuk kontainer produksi |
| Data | Hanya data sintetis dari `prisma/seed.ts` dan akun uji buatan |

## 4. Data Hasil

Perintah: `npm run test:run` → **258/258 lulus (26 berkas)**; `npm run e2e` → **26/26 lulus**.

| Kriteria | Bukti | Hasil |
| :--- | :--- | :-: |
| KEB-01.1 Katalog menampilkan kamar dari database | [rooms.spec.ts](../../e2e/rooms.spec.ts) "kartu kamar menampilkan tipe kos…", "katalog menyaring…" | Lulus |
| KEB-01.2 Pencarian tanpa membedakan huruf besar/kecil | [rooms.spec.ts](../../e2e/rooms.spec.ts) "beranda … membuka katalog sesuai pencarian" (kata kunci `malang` menemukan lokasi Malang) | Lulus |
| KEB-01.3 Saringan tipe dan harga | [rooms.spec.ts](../../e2e/rooms.spec.ts) (tipe Putra; harga ≤ Rp 1.500.000) | Lulus |
| KEB-01.4 Pesan saat tidak ada hasil | [rooms.spec.ts](../../e2e/rooms.spec.ts) ("Kamar tidak ditemukan") | Lulus |
| KEB-01.5 Paginasi API dan 400 untuk nilai di luar rentang | [rooms.test.ts](../../tests/api/rooms.test.ts) (`halaman=0`, `batas=100`) | Lulus |
| KEB-02.1 Detail menampilkan fasilitas, ukuran, harga, aturan, status | HTML `/rooms/kost-001` memuat harga, bagian Fasilitas, Peraturan, ukuran, dan status; [navigation.spec.ts](../../e2e/navigation.spec.ts) membuka halaman detail | Lulus |
| KEB-02.2 Rata-rata rating dan ulasan dari database | [reviews.test.ts](../../tests/api/reviews.test.ts) (rata-rata 3,5 dari dua ulasan); pentest PT-10 menampilkan ulasan di halaman detail | Lulus |
| KEB-02.3 ID tidak ada → 404 | [room-by-id.test.ts](../../tests/api/room-by-id.test.ts) | Lulus |
| KEB-03.1 Admin menyimpan kamar valid dan tampil di katalog | [rooms.spec.ts](../../e2e/rooms.spec.ts) "admin menambah kamar…"; [room-actions.test.ts](../../tests/actions/room-actions.test.ts) | Lulus |
| KEB-03.2 Input tidak valid ditolak per kolom (422) | [room-actions.test.ts](../../tests/actions/room-actions.test.ts) (isian tidak valid); [room-by-id.test.ts](../../tests/api/room-by-id.test.ts) (422) | Lulus |
| KEB-03.3 Tamu 401, Penyewa 403 | [access.spec.ts](../../e2e/access.spec.ts); [room-actions.test.ts](../../tests/actions/room-actions.test.ts); PT-08 | Lulus |
| KEB-04.1 Ubah data dan status Tersedia/Penuh | [dashboard.spec.ts](../../e2e/dashboard.spec.ts) (mengedit); [room-actions.test.ts](../../tests/actions/room-actions.test.ts) (harga, ketersediaan) | Lulus |
| KEB-04.2 Kamar Penuh tidak dapat dipesan | [security-actions.test.ts](../../tests/actions/security-actions.test.ts) "menolak pengajuan reservasi jika kamar … penuh"; [reservation-rules.test.ts](../../tests/api/reservation-rules.test.ts) | Lulus |
| KEB-04.3 Tamu 401, Penyewa 403 | [room-by-id.test.ts](../../tests/api/room-by-id.test.ts); PT-08 | Lulus |
| KEB-05.1 Hapus kamar lalu 404 | [room-by-id.test.ts](../../tests/api/room-by-id.test.ts) (`204` lalu `404`); [dashboard.spec.ts](../../e2e/dashboard.spec.ts) | Lulus |
| KEB-05.2 Tamu 401, Penyewa 403 | [room-actions.test.ts](../../tests/actions/room-actions.test.ts) "ditolak untuk tamu dan penyewa"; PT-08 | Lulus |
| KEB-06.1 Reservasi 1–24 bulan tersimpan PENDING | [api-schema.test.ts](../../tests/lib/api-schema.test.ts) (batas durasi); [v1-endpoints.test.ts](../../tests/api/v1-endpoints.test.ts) (201); PT-11 (status `PENDING`) | Lulus |
| KEB-06.2 `totalPrice` dihitung server | [v1-endpoints.test.ts](../../tests/api/v1-endpoints.test.ts); [security-actions.test.ts](../../tests/actions/security-actions.test.ts); PT-11 | Lulus |
| KEB-06.3 Reservasi aktif ganda → 409 | [reservation-rules.test.ts](../../tests/api/reservation-rules.test.ts) "pesanan ganda ditolak 409, juga saat dikirim bersamaan" | Lulus |
| KEB-06.4 Status hanya maju | [reservation-rules.test.ts](../../tests/api/reservation-rules.test.ts) "transisi mundur ditolak 409" | Lulus |
| KEB-06.5 Hanya melihat milik sendiri; tamu 401 | [session-and-ownership.test.ts](../../tests/api/session-and-ownership.test.ts); [access.spec.ts](../../e2e/access.spec.ts); PT-06, PT-07 | Lulus |
| KEB-07.1 Penyewa berhak menyimpan ulasan dan tampil | [reviews.test.ts](../../tests/api/reviews.test.ts) (201, Server Action); PT-10 | Lulus |
| KEB-07.2 Rating/komentar di luar batas → 422 | [reviews.test.ts](../../tests/api/reviews.test.ts); [review-schema.test.ts](../../tests/lib/review-schema.test.ts) | Lulus |
| KEB-07.3 Tamu 401; bukan penyewa kamar atau Admin 403 | [reviews.test.ts](../../tests/api/reviews.test.ts) | Lulus |
| KEB-07.4 Satu ulasan per kamar → 409 | [reviews.test.ts](../../tests/api/reviews.test.ts) | Lulus |
| KEB-07.5 Rata-rata dari ulasan tersimpan | [reviews.test.ts](../../tests/api/reviews.test.ts) | Lulus |

### Rekap per kebutuhan

| Kebutuhan | Prioritas | Kriteria lulus | Status |
| :--- | :---: | :---: | :--- |
| KEB-01 Katalog & pencarian | Must | 5/5 | Terpenuhi |
| KEB-02 Detail kamar | Must | 3/3 | Terpenuhi |
| KEB-03 Pendaftaran kamar | Must | 3/3 | Terpenuhi |
| KEB-04 Pembaruan kamar | Must | 3/3 | Terpenuhi |
| KEB-05 Penghapusan kamar | Should | 2/2 | Terpenuhi |
| KEB-06 Reservasi | Must | 5/5 | Terpenuhi |
| KEB-07 Ulasan & rating | Could | 5/5 | Terpenuhi |
| **Total** | | **26/26 (100%)** | |

## 5. Interpretasi

Seluruh 26 kriteria lulus (100%), melampaui target 80%, dan keenam kebutuhan *Must* terpenuhi. Kriteria yang berkaitan dengan akses (401/403) dan harga diperiksa dua kali: oleh uji otomatis di dalam aplikasi dan oleh pentest dari luar, sehingga hasilnya tidak bergantung pada satu jenis uji saja.

KEB-07 baru terpenuhi pada `v1.0`. Sebelumnya formulir ulasan hanya menampilkan pesan sukses tanpa menyimpan apa pun, dan rating di halaman detail adalah angka tetap 4,8.

## 6. Keterbatasan

- Uji E2E hanya berjalan di Chromium desktop; Firefox, Safari, dan perangkat seluler belum diuji otomatis.
- KEB-02.1 diperiksa dari isi HTML dan pembukaan halaman, bukan dengan memeriksa setiap kolom satu per satu di E2E.
- Semua uji memakai data sintetis dan berjalan di satu laptop. Perilaku dengan data besar dan banyak pengguna bersamaan belum diukur.
- Kriteria penerimaan disusun oleh pengembang yang sama dengan penguji.

## 7. Daftar Perbaikan

| No | Temuan | Perbaikan pada `v1.0` |
| :-: | :--- | :--- |
| 1 | Ulasan tidak tersimpan (pesan sukses palsu) | Model `Review`, API, Server Action, dan tampilan ulasan dari database (commit `87e6de9`, [migrasi](../../prisma/migrations/20261230000000_ulasan_kamar/migration.sql)) |
| 2 | Rating di halaman detail berupa angka tetap | Diganti rata-rata dari database; tampil "Belum ada ulasan" bila kosong |
| 3 | Kebutuhan belum punya kriteria terukur | Kriteria penerimaan KEB-01.1 sampai KEB-07.5 ditambahkan ke [kebutuhan.md](../kebutuhan.md) |
| 4 | Uji peran "akun turun dari ADMIN" kadang melewati batas waktu 5 detik | Batas waktu tes dinaikkan ke 30 detik |
| 5 | Di URL publik, `GET /api/v1/rooms` sesekali mengembalikan `500` dengan galat Prisma `P2028` (*Unable to start a transaction in the given time*), ditemukan 30 Desember 2026 dari log Vercel | Penyebabnya fungsi Vercel berjalan di `iad1` (AS) sedangkan Neon di `ap-southeast-1` (Singapura), ditambah batas tunggu transaksi 2 detik saat database baru bangun. Region fungsi dipatok ke `sin1` lewat [`vercel.json`](../../vercel.json); tiga pembacaan daftar (kamar, reservasi, ulasan) memakai `Promise.all` alih-alih transaksi; batas tunggu transaksi tulis dinaikkan ke 10 detik dan log kueri SQL dimatikan di produksi ([`lib/prisma.ts`](../../lib/prisma.ts)). Uji ulang lokal: Vitest 258/258. Uji ulang di URL publik setelah redeploy: fungsi berjalan di `sin1::sin1`, 30 dari 30 permintaan `GET /api/v1/rooms` berstatus 200 dengan median 0,32 detik (sebelumnya 1,36–4,06 detik dan satu `500`) ([bukti](bukti/uji-ulang-vercel-20261230.txt)) |
| 6 | Ada dua halaman login (`/login` dan `/masuk`); proxy mengarahkan ke `/masuk`, navbar ke `/login` | `/masuk` dihapus dan dialihkan permanen ke `/login` dengan parameter `redirect` tetap terbawa ([`next.config.ts`](../../next.config.ts)); proxy, uji sesi, dan uji e2e disesuaikan |
| 7 | Halaman verifikasi bukti reservasi (`/verifikasi-bukti`) tidak punya tautan dari halaman mana pun | Sempat ditautkan dari navbar ("Cek Bukti") dan footer. Tautan itu dicabut lagi karena halaman berisi istilah kriptografi yang membingungkan penyewa awam. Sebagai gantinya, pengelola membukanya dari tombol "Kunci & Verifikasi Bukti" di dashboard, dan penyewa dari tautan "Cek keaslian bukti" pada setiap reservasi di Reservasi Saya |
