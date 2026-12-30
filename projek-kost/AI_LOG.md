# AI_LOG.md - Catatan Penggunaan AI

Dokumen ini mencatat riwayat pemanfaatan AI selama pengembangan sistem website **R-Stay (Sistem Reservasi Kos)**.

## 2026-10-13 · Antigravity
- Tujuan: Memperbaiki error TypeScript, integrasi formulir reservasi, serta mengatasi kerusakan sintaks JSX pada dashboard penyewa kos.
- Prompt ringkas: "Perbaiki error TypeScript dan sintaks JSX pada components/ReservationForm.tsx dan app/dashboard/penyewa/page.tsx"
- Bagian yang dipakai: Logika form reservasi, interface data Room & Tenant, serta penataan hierarki DOM JSX (`components/ReservationForm.tsx`, `app/dashboard/penyewa/page.tsx`, `types/dashboard.ts`, `lib/mockData.ts`).
- Yang diubah: 
  1. Menghubungkan re-export `@/lib/mockData` dari `@/data/roomsData` dan memberikan tipe eksplisit `(r: Room)` serta `(room: Room)` pada callback pencarian kamar kos.
  2. Menutup card wrapper tabel (`rounded-xl bg-white overflow-hidden`) yang sebelumnya tidak tertutup sehingga elemen modal terjebak di dalam tabel, serta menyeimbangkan tag pembuka dan penutup `<div>`.
  3. Melengkapi seluruh nilai default properti form agar sesuai dengan kontrak tipe data `Omit<Tenant, "id">` pada operasi tambah penyewa.
  4. Menghilangkan kelas CSS Tailwind yang bertabrakan (`bg-white` vs `bg-blue-50/40`) serta menstandarisasi kelas sembarang ke `rounded-xl`.
- Cara memeriksa: Menjalankan `npx tsc --noEmit` (lolos tanpa error), menjalankan build produksi Next.js `npm run build` (berhasil mengompilasi 18 rute statis/prerendered), dan menguji interaktivitas modal tambah/edit penyewa di peramban.


## 2026-11-01 · Antigravity (Tugas 2 / Milestone 2)
- Tujuan: Merancang arsitektur database relasional PostgreSQL dengan normalisasi Third Normal Form (3NF), integrasi Prisma ORM 7, implementasi Server Actions Next.js 16 (`'use server'`), validasi skema formulir Zod 4, dan manajemen sesi berbasis HTTP Cookie.
- Prompt ringkas: "Buatkan skema database 3NF dengan Prisma, Server Actions untuk booking dan katalog, validasi formulir dengan useActionState Modul 5, dan dokumentasi teknis Milestone 2."
- Bagian yang dipakai: `prisma/schema.prisma`, `prisma/seed.ts`, `actions/booking.ts`, `actions/room.ts`, `lib/session.ts`, `lib/validations/booking.ts`, `app/booking/page.tsx`, `docs/MILESTONE_2.md`.
- Yang diubah:
  1. Merancang 4 entitas relasional 3NF (`User`, `Room`, `Reservation`, `Penghuni`) yang menghilangkan anomali insersi dan redundansi data.
  2. Mengimplementasikan Server Actions (`createBookingAction`, `getRoomsAction`, `getRoomAction`) yang menangani validasi semantik, auto-linking akun, kalkulasi diskon, dan auto-registrasi penyewa.
  3. Memperbaiki komponen formulir pemesanan kamar `app/booking/page.tsx` menggunakan `useActionState`, `aria-invalid`, `aria-describedby`, dan pengembalian `{ galat, pesan, nilai }` agar isian formulir tidak hilang saat validasi gagal.
  4. Menyusun dokumentasi teknis komprehensif Milestone 2 (`docs/MILESTONE_2.md`).
- Cara memeriksa: Menjalankan `npx tsc --noEmit` (0 error), `npm run lint` (0 error), `npm test` (26/26 unit test lulus), dan `npm run build` (berhasil mengompilasi 21 rute halaman produksi).


## 2026-11-08 · Antigravity (Tugas 2 Kriptografi — Enkripsi Terautentikasi & Integritas Data)
- Tujuan: Mengimplementasikan mekanisme Enkripsi Terautentikasi (AEAD) berbasis AES-256-GCM untuk melindungi kerahasiaan dan integritas data produk kos, mengkaji teori dan alasan pemilihan algoritma, memecahkan masalah serangan pemalsuan bit (*bit-flipping*) dan penukaran konteks (*context-swap*), merancang penanganan kunci CSPRNG di luar repositori yang gagal tertutup (*fail-closed*), menyusun dokumen KEPUTUSAN.md murni teknis, serta memverifikasi ketiadaan kebocoran rahasia dengan data sintetis.
- Prompt ringkas:
  1. "Bagaimana menerapkan Enkripsi Terautentikasi (AEAD) AES-256-GCM pada data produk kos dengan 4 parameter (panjang kunci, nonce/IV unik, AAD, dan tag otentikasi) menggunakan modul bawaan node:crypto yang bersifat gagal tertutup?"
  2. "Mekanisme enkripsi ini sebenarnya dipilih berdasarkan teori apa? Mengapa bukan enkripsi biasa seperti AES-CBC, AES-ECB, atau ChaCha20, dan apa bedanya fungsi integritas MAC tag dengan enkripsi kerahasiaan murni?"
  3. "Kunci PRODUCT_ENCRYPTION_KEY didapat dari mana dan bagaimana cara kerjanya? Mengapa wajib dibangkitkan dengan CSPRNG dan disimpan di luar repositori (.env)?"
  4. "Periksa apakah ada kunci privat, token, password, atau data pribadi yang bocor di repositori, serta bersihkan dokumen KEPUTUSAN.md agar murni alur Kebutuhan -> Mekanisme -> Alasan tanpa memasukkan tabel rubrik penilaian dosen."
- Bagian yang dipakai: `lib/crypto_core.js`, `lib/crypto_core.d.ts`, `actions/room.ts`, `__tests__/crypto_core.test.js`, `KEPUTUSAN.md`, `README.md`, `.env.example`, `.env`, `.gitignore`, `package.json`.
- Yang diubah (Masalah yang Dipecahkan & Teori yang Diterapkan):
  1. **Mengatasi Kerentanan Manipulasi Data (*Bit-Flipping Attack*) melalui Teori Single-Pass AEAD:**  
     Menjawab masalah di mana enkripsi konvensional (seperti CBC atau CTR tanpa MAC) hanya menjaga kerahasiaan tetapi tidak kebal dari perubahan isi data oleh penyerang. Diimplementasikan fungsi `encryptProductAead` dan `decryptProductAead` berbasis AES-256-GCM yang secara simultan mengunci kerahasiaan dan menghitung *Authentication Tag* 128-bit GMAC dalam 1 putaran efisien (*single-pass*), memanfaatkan akselerasi hardware AES-NI pada CPU.
  2. **Mencegah Serangan Pemindahan Konteks (*Context-Swap / Cut-and-Paste Attack*) menggunakan AAD:**  
     Memecahkan masalah keamanan bisnis reservasi di mana penyerang berpotensi menyalin ciphertext sah dari kamar kos bertarif murah ke kamar bertarif mahal. Solusinya, identitas kamar (`kamar:roomId`) diikat sebagai *Additional Authenticated Data* (AAD) yang ikut divalidasi oleh Galois MAC sehingga proses dekripsi akan langsung menolak jika ciphertext dipindahkan ke kamar lain.
  3. **Manajemen Kunci Kriptografi Berkekuatan Tinggi (CSPRNG) & Gagal Tertutup (*Fail-Closed*):**  
     Menghilangkan risiko penggunaan kunci lemah atau *hardcoded*. Dibuat fungsi dan skrip `npm run generate:key` menggunakan `crypto.randomBytes(32)` (256-bit entropy dari kernel OS). Kunci dipisahkan ke file `.env` lokal di luar git, sedangkan file `.env.example` diproteksi hanya memakai string sintetis. Pada fungsi dekripsi, diterapkan arsitektur gagal tertutup di mana kesalahan tag, modifikasi ciphertext, atau kunci salah langsung melempar galat tertutup dan sama sekali tidak membocorkan *plaintext* parsial.
  4. **Pembersihan Dokumen KEPUTUSAN.md & Penyusunan Matriks Uji Otomatis:**  
     Memperbaiki dokumen keputusan teknis agar murni menyajikan arsitektur $\text{kebutuhan} \rightarrow \text{mekanisme} \rightarrow \text{alasan}$ sesuai permintaan soal (menghilangkan tabel meta rubrik penilaian), serta melengkapi berkas uji `__tests__/crypto_core.test.js` dengan 8 skenario komprehensif yang menguji kondisi positif dan penolakan berbagai kondisi tidak sah.
  5. **Audit Keamanan Repositori & Penerapan Data Sintetis (*Zero-Leakage*):**  
     Memastikan repositori GitHub bersih dari data pribadi (PII), password asli, maupun sertifikat kunci privat (`*.pem`/`*.key`), dengan mengaudit bahwa database seeder (`prisma/seed.ts`), mock data, dan unit test murni menggunakan nama, email, dan nomor telepon sintetis.
- Cara memeriksa:
  1. Menjalankan `npm test` untuk membuktikan 14/14 skenario uji lulus (termasuk verifikasi bahwa modifikasi data, tag, AAD, dan kunci salah ditolak secara tepat).
  2. Menjalankan `npm run generate:key` untuk memverifikasi pembangkitan kunci acak 64 karakter hex.
  3. Menjalankan `npx tsc --noEmit` untuk memastikan kesesuaian tipe data TypeScript pada Server Actions.
  4. Menjalankan `git check-ignore .env` dan `git ls-files .env` untuk memvalidasi bahwa kunci rahasia tidak pernah terlacak ke repositori publik.


## 2026-12-22 · Antigravity (Tugas 3 Kriptografi — Integrasi Tanda Tangan Digital Kunci Publik Ed25519 & Manajemen Kunci)
- **Alat:** Google Antigravity
- **Tujuan:** Mengintegrasikan mekanisme tanda tangan digital kunci publik Ed25519 (`node:crypto`) ke alur utama reservasi R-Stay (Bagian A) serta membangun fitur manajemen siklus hidup kunci multi-versi (`active` / `retired` / `revoked`) termasuk penanganan kompromi kunci, antarmuka verifikasi `/verifikasi-bukti`, dokumentasi `KEPUTUSAN.md`, kontrak OpenAPI, dan 14 pengujian otomatis Vitest (Bagian B).
- **Prompt ringkas:**
  1. "Integrasikan Tugas 3 Kriptografi (kunci publik di alur utama & fitur kriptografi beserta pengelolaan kunci dan `KEPUTUSAN.md`) pada branch `feat/crypto-tugas-3`."
  2. "Audit kesesuaian pengerjaan Tugas 3 Kriptografi terhadap seluruh kriteria Rubrik R3 Revisi Final (`A1`–`B4`), lalu perbaiki agar memenuhi seluruh indikator 100%."
- **Bagian yang dipakai dan diubah:**
  - `lib/crypto/key-manager.ts`: pembangkitan pasangan kunci Ed25519 CSPRNG, pemuatan env `RECEIPT_SIGNING_PRIVATE_KEY` (`fail-closed` di produksi), sidik jari SHA-256 SPKI, registry multi-versi, rotasi halus (`retired`), serta pencabutan & penggantian otomatis kunci aktif (`revoked`).
  - `lib/crypto/receipt-signature.ts`: kanonikalisasi JSON alfabetis, penandatanganan & verifikasi Ed25519 (`crypto.sign(null, ...)` / `crypto.verify(null, ...)`), dan penolakan *fail-closed* termasuk pemeriksaan ketidakcocokan sidik jari SHA-256 (`KEY_FINGERPRINT_MISMATCH`).
  - `app/api/v1/reservations/route.ts`, `app/api/v1/reservations/[id]/route.ts`, `app/api/v1/reservations/[id]/receipt/route.ts`, `app/api/v1/reservations/verify-receipt/route.ts`: integrasi penerbitan & verifikasi bukti reservasi bertanda tangan pada alur utama dengan RBAC/ReBAC.
  - `app/api/v1/crypto/public-key/route.ts`, `app/api/v1/crypto/keys/route.ts`, `app/api/v1/crypto/keys/rotate/route.ts`, `app/api/v1/crypto/keys/revoke/route.ts`: publikasi kunci publik (tanpa kunci privat) dan endpoint manajemen kunci khusus `ADMIN`.
  - `app/verifikasi-bukti/page.tsx`: halaman antarmuka verifikasi bukti, simulasi manipulasi data, daftar kunci publik, dan panel rotasi/pencabutan kunci `ADMIN` (termasuk pesan `KEY_FINGERPRINT_MISMATCH`).
  - `lib/skema.ts`, `docs/api/openapi.yaml`, `.env.example`, `package.json`: skema validasi Zod v3, dokumentasi kontrak RESTful API RFC 9457 (termasuk enum `KEY_FINGERPRINT_MISMATCH`), placeholder env kosong, dan skrip `generate:signing-key`.
  - `KEPUTUSAN.md`: pembaruan Bagian 4–7 (rancangan berbasis kebutuhan, ancaman, asumsi & batas keamanan, parameter resmi RFC 8032, tabel peran kunci + pembuat + keaslian sidik jari SHA-256, perbandingan alternatif + konsekuensi + pemicu peninjauan ulang + ukuran bukti uji, penanganan kompromi kunci, matriks 14 uji, dan keluaran nyata pengujian otomatis).
  - `tests/crypto/public-key-receipt.test.ts`: 14 pengujian otomatis Vitest (7 Bagian A termasuk 4 uji negatif & `KEY_FINGERPRINT_MISMATCH`; 7 Bagian B termasuk kompromi kunci & uji manfaat sebelum vs sesudah fitur).
- **Cara memeriksa:**
  1. `npx vitest run --reporter=verbose tests/crypto/public-key-receipt.test.ts` (14/14 lulus).
  2. `npm run test:crypto` (17/17 lulus setelah pemulihan `__tests__/crypto_core.test.js`).
  3. `npx tsc --noEmit` (0 error).
  4. `npm run lint` (0 error).
  5. `npx @redocly/cli lint docs/api/openapi.yaml` (0 error).
  6. Memeriksa `git status` dan `.gitignore` untuk memastikan tidak ada berkas `.env`, kunci privat, atau data pribadi yang terlacak di repositori.

## 2026-12-29 · Claude Code (Final Project — Tampilan dan Alur Pengguna)
- **Alat:** Claude Code (Anthropic)
- **Tujuan:** Merapikan tampilan dan alur R-Stay sebelum rilis `v1.0`, 28 sampai 29 Desember 2026.
- **Prompt ringkas:**
  1. "Ketika berada di beranda ke katalog kamar itu tidak ada perbedaan ... coba anda berikan sarannya seperti apa."
  2. "Unit Terverifikasi ... ini maksudnya apa, coba anda baca kayaknya kurang deh."
  3. "Setelah mendaftar ... yang muncul tidak sesuai dengan yang diminta seperti email atau nomor telepon tadi malah yang disimpannya nama, coba anda cek logikanya ya."
- **Bagian yang dipakai dan diubah:**
  - `app/page.tsx`, `app/rooms/`, `components/rooms/`: beranda dibedakan dari katalog, serta saringan harga dan ketersediaan.
  - `app/dashboard/penyewa/page.tsx`, `components/dashboard/`: dasbor pengelola dipecah menjadi komponen.
  - `app/(auth)/`, `app/masuk/page.tsx`: browser menyimpan email, bukan nama, sebagai username.
  - `e2e/`: uji browser untuk navigasi, pendaftaran, katalog, dan dasbor.
- **Keputusan penyusun:**
  - Menolak pilihan warna toska yang sudah dicoba dan meminta warna yang senada dengan foto depan.
  - Meminta klaim "Unit Terverifikasi" diganti karena tidak sesuai kenyataan.
  - Menemukan sendiri salah simpan nama sebagai username saat mencoba pendaftaran.
- **Cara memeriksa:** penyusun mencoba halaman di browser, lalu `npm run e2e` (26/26 lulus pada 30 Desember 2026).


## 2026-12-30 · Claude Code (Final Project — Keamanan dan Kriptografi)
- **Alat:** Claude Code (Anthropic)
- **Tujuan:** Menyiapkan pengujian keamanan, memperbaiki temuannya, dan menyediakan satu perintah untuk semua uji kriptografi, 29 sampai 30 Desember 2026.
- **Prompt ringkas:**
  1. "Ini kerjakan ya, kerjakan berdasarkan urutan dari keamanan dan komputasi siber, kriptografi, dan pengembangan aplikasi website."
  2. "Ya, perbaiki" untuk celah `zod`, peringatan akun diambil alih, dan CSP.
  3. "Ya, perbaiki" untuk catatan terenkripsi yang bisa diganti teks biasa.
- **Bagian yang dipakai dan diubah:**
  - `lib/validations/list.ts`: jumlah fasilitas dan gambar dibatasi sebelum validasi isi (GHSA-mrhx-c7xc-m3w5).
  - `infra/logging/`: ambang peringatan kritis akun diambil alih menjadi 4.
  - `next.config.ts`: *Content Security Policy*.
  - `lib/pii.ts`: teks biasa di kolom terenkripsi ditolak.
  - `scripts/uji-kripto.mjs`, `tests/crypto/mutation-sweep.test.ts`, `tests/crypto/key-storage.test.ts`: 18 skenario kriptografi, sapuan bit, dan penyimpanan kunci di PostgreSQL.
  - `security/final/`, `EVALUASI.md`, `docs/keterlacakan.md`, `ATTRIBUTION.md`, `LICENSE`: dokumen disusun AI.
- **Kesalahan AI yang ditemukan dan diperbaiki:**
  - Pola pemeriksaan statis salah menandai kata `desc` dan `Deskripsi` sebagai algoritma DES. Polanya diperketat dan diberi contoh yang wajib terdeteksi.
  - Hasil awal pemeriksaan header menyebut beberapa header tidak ada, padahal ada. Hasilnya dikoreksi dari keluaran mentah.
- **Keputusan dan pekerjaan penyusun:**
  - Mengisi dan menyetujui izin pengujian di `security/final/pentest-scope.md`.
  - Menjalankan sendiri `npm audit`, pemindaian port, dan pemindaian TLS.
  - Menyetujui perbaikan di atas, enkripsi satu catatan lama di database lokal, dan jenis lisensi.
- **Cara memeriksa:**
  1. `npm run uji:kripto` (18/18 skenario, 89/89 tes). Klon bersih tanpa `.env` juga lulus 18/18, sebelum 6 tes terakhir ditambahkan.
  2. `npm run test:run` (231/231) dan `npm run e2e` (26/26).
  3. Tes untuk celah catatan dijalankan pada kode lama (gagal) dan kode baru (lulus).
  4. `npx tsc --noEmit` (0 error) dan `npx eslint .` (0 error).
- **Belum diperiksa:** sebagian kasus uji penetrasi, serta uji deteksi dan pemulihan database pada rilis akhir.


## 2026-12-30 · Claude Code (Final Project — Revisi, Fitur Ulasan, dan Rilis `v1.0`)
- **Alat:** Claude Code (Anthropic)
- **Tujuan:** Menindaklanjuti komentar dosen pada Tugas 1 dan 2 KKS, lalu mengerjakan daftar kerja rilis `v1.0` (Fase 1 sampai 4), 30 Desember 2026.
- **Prompt ringkas:**
  1. "Cek kembali Tugas 1 dan 2 keamanan ... apakah sudah cocok atau belum dengan saran dosen."
  2. "Baca terlebih dahulu apa saja yang perlu diperbaiki ... revisi sesuai dengan revisi saja, tidak ada penambahan yang tidak disetujui."
  3. "Boleh kerjakan untuk yang belum dikerjakan, nanti saya infokan kembali."
- **Bagian yang dipakai dan diubah:**
  - `security/risk-register.md`, `security/threat-model.md`: kolom aset, skor, level, dan TM-08/TM-09.
  - `docs/kebutuhan.md`, `docs/arsitektur.md`, `docs/keterlacakan.md`, `docs/ciptaan/`, `docs/evaluasi/`, `docs/keamanan.md`, `README.md`: dokumen disusun AI dari kode dan hasil uji.
  - `prisma/`, `lib/services/review.ts`, `lib/validations/review.ts`, `actions/review.ts`, `app/api/v1/rooms/[id]/reviews/`, `components/reviews/ReviewForm.tsx`, `app/rooms/[id]/page.tsx`: fitur ulasan.
  - `tests/api/reviews.test.ts`, `tests/lib/review-schema.test.ts`, `tests/api/session-and-ownership.test.ts` (batas waktu): uji.
  - `docs/api/openapi.yaml`, `.github/workflows/ci.yml`.
  - `security/final/`: hasil pentest dan pembaruan bukti.
- **Kesalahan AI yang ditemukan dan diperbaiki:**
  - Kriteria penerimaan awal menulis `400` untuk isi body yang tidak valid, padahal API memakai `422`. Ditemukan saat uji ulasan gagal, lalu kriteria dan uji disamakan.
  - Putaran pertama pentest memakai satu konteks permintaan yang menyimpan cookie admin, sehingga permintaan "tamu" tampak berhasil (200/201). Hasil itu dibatalkan, database dipulihkan dari backup, dan pentest diulang dengan konteks baru per permintaan.
  - Draf evaluasi performa menyebut rute lain tidak berubah sejak audit Lighthouse, padahal tampilan diubah di `1997744`. Kalimat dikoreksi.
  - Draf panduan penggunaan memakai label tombol dan status yang tidak ada di aplikasi. Dicocokkan ulang dengan kode.
- **Keputusan penyusun:**
  - Memilih branch `revisi` untuk perbaikan atas komentar dosen dan `final/rilis-v1.0` untuk daftar kerja rilis.
  - Membatasi pekerjaan hanya pada butir daftar kerja; alat baru (Trivy, Lighthouse), data SUS, URL publik, serta push, merge, tag, dan rilis menunggu keputusan penyusun.
- **Cara memeriksa:**
  1. `npm run test:run` (258/258), `npm run test:crypto` (14/14), `npm run e2e` (26/26), `npm run uji:kripto` (18/18 skenario, 9/9 kritis).
  2. `npx tsc --noEmit` (0 error), `npm run lint` (0 error), `npm run build` (berhasil), `npx @redocly/cli lint docs/api/openapi.yaml` (0 error).
  3. Pentest terhadap kontainer lokal; bukti mentah di `security/final/evidence/pentest-run-20261230.json`.
- **Belum diperiksa:** workflow CI belum pernah berjalan di GitHub karena belum di-push; pemindaian image Docker; evaluasi SUS; INP di URL publik; simulasi insiden ulang dengan penanggap manusia.

## 2026-12-30 · Claude Code (Audit rubrik, galat 500 di Vercel, dan perapian berkas)
- **Alat:** Claude Code (Anthropic), di branch `revisi`.
- **Tujuan:** Mencocokkan repo dengan rubrik Final Project KKS, Kriptografi, dan PAW; mendiagnosis galat di URL publik; merapikan berkas yang tidak dipakai.
- **Prompt ringkas:**
  1. "Cek kesesuaian penilaian pada rubrik ... khusus uji tes, code, dan sebagainya."
  2. "Error pada Logs: ..." (log Vercel ditempel penyusun).
  3. "Bagian 3 dan 4 boleh anda kerjakan."
- **Masalah teknis yang ditemukan dan perbaikannya:**
  1. **`500` sesekali di `GET /api/v1/rooms`.** Log Vercel berisi `PrismaClientKnownRequestError P2028: Transaction API error: Unable to start a transaction in the given time`.
     - Analisis: header `X-Vercel-Id: sin1::iad1::…` menunjukkan fungsi berjalan di `iad1` (AS), sedangkan host Neon berakhiran `ap-southeast-1` (Singapura). Jeda antar kueri di log konsisten sekitar 220 ms. Setiap request membuka `BEGIN`/`COMMIT` lewat `prisma.$transaction([...])` dengan batas tunggu bawaan 2 detik; saat fungsi baru bangun (ditandai peringatan SSL `pg` tepat sebelum galat) batas itu terlewati.
     - Perbaikan: `vercel.json` dengan `"regions": ["sin1"]`; `$transaction([...])` diganti `Promise.all([...])` di `app/api/v1/rooms/route.ts`, `app/api/v1/reservations/route.ts`, dan `lib/services/review.ts`; `transactionOptions: { maxWait: 10_000, timeout: 15_000 }` di `lib/prisma.ts`.
     - Pertimbangan: `Promise.all` tidak membaca dalam satu snapshot, sehingga `total` bisa berbeda satu dengan isi halaman bila ada penulisan bersamaan. Ini diterima untuk paginasi. Penghapusan kamar di `actions/room.ts` tetap memakai transaksi karena harus atomik.
  2. **Log produksi berisi setiap kueri SQL** karena `log: ["query", ...]` aktif di semua lingkungan. Sekarang hanya `warn` dan `error` di produksi.
  3. **Peringatan SSL `pg`** (`sslmode=require` diperlakukan sebagai `verify-full`): penyusun mengganti akhiran `DATABASE_URL` di Vercel menjadi `sslmode=verify-full` dan memakai host `-pooler`. Nilai rahasia tidak dibagikan ke AI.
  4. **Dua halaman login.** `proxy.ts` mengarah ke `/masuk`, sedangkan navbar ke `/login`. `app/masuk/page.tsx` dihapus, `next.config.ts` mengalihkan `/masuk` ke `/login`, dan harapan di `tests/api/session-and-ownership.test.ts` serta `e2e/access.spec.ts` diganti ke `/login`.
  5. **`/verifikasi-bukti` tidak tertaut** dari halaman mana pun. Tautan ditambahkan di navbar dan footer.
  6. **Angka uji tidak cocok:** `EVALUASI.md` menulis Vitest 231/231, keluaran nyata 258/258. Dibetulkan.
  7. **Peringatan ESLint dari folder `coverage/`** lokal. `coverage/**` dan `playwright-report/**` ditambahkan ke daftar abaian.
- **Kesalahan AI yang ditemukan dan diperbaiki:** `docs/final-report/` sempat dihapus dengan anggapan isinya salinan bukti di `security/`. Saat diperiksa ulang, `trivy.txt` di dalamnya berisi hasil pemindaian image Docker (1 CRITICAL, 39 HIGH) yang tidak ada di tempat lain, sehingga penghapusan dibatalkan sebelum di-commit.
- **Catatan Trivy dan `npm audit` (pilihan A penyusun):** hasil Trivy 25 Desember dan `npm audit` 30 Desember dicatat di `security/final/pentest-results.md` dengan skor CVSS konteks, serta RP-09 dan RP-10 di `security-policy.md`. Lokasi setiap temuan dipilah dari kolom jalur keluaran Trivy (37 di npm bawaan image, 3 di Alpine) dan dari `npm ls`. Vektor CVSS konteks disusun AI dan perlu diperiksa penyusun.
- **Temuan yang belum diubah:** `eslint.config.mjs` mengabaikan seluruh `lib/**`, sehingga kode kriptografi dan sesi tidak ikut di-lint.
- **Keputusan penyusun:** satu jalur rilis untuk tiga mata kuliah; menyetujui penghapusan `lib/mockData.ts`, `lib/data.ts`, `lib/serverData.ts`, dan 10 gambar yang tidak dirujuk; `/pemesanan` dan `AGENTS.md` dipertahankan.
- **Cara memeriksa:** `npx tsc --noEmit`, `npm run lint`, dan `npm run test:run` dijalankan ulang setelah perubahan; respons `GET /api/v1/rooms` dan header `X-Vercel-Id` diukur ulang di URL publik setelah redeploy.

## 2026-12-30 · Claude Code (Uji ulang di URL publik, Lighthouse, INP, dan instrumen SUS)
- **Alat:** Claude Code (Anthropic), di branch `revisi`.
- **Tujuan:** Menyelesaikan kekurangan rilis yang tidak membutuhkan data dari penyusun: dokumentasi deployment, uji ulang temuan 5, pengukuran performa di URL publik, dan instrumen SUS.
- **Prompt ringkas:** "Ini tadi yang kita diskusi masih ada kekurangannya, boleh anda kerjakan dan jangan di push terlebih dahulu."
- **Bagian yang dipakai dan diubah:**
  - `README.md`: bagian "Deployment produksi (Vercel dan Neon)" beserta tabel perbedaan kontrol Docker dan Vercel. `docs/keamanan.md` bagian 4.5. `docs/api/openapi.yaml`: server produksi.
  - `security/incident-response-playbook.md`: judul `v1.0` dan catatan bahwa playbook berlaku untuk deployment Docker.
  - `docs/evaluasi/bukti/uji-ulang-vercel-20261230.txt`: 30 permintaan `GET /api/v1/rooms` setelah redeploy, semuanya 200, median 0,32 detik, header `X-Vercel-Id: sin1::sin1`.
  - `docs/evaluasi/performa.md` pengukuran C dan D, `bukti/lighthouse-vercel-20261230.csv`, `bukti/inp-vercel-20261230.csv`.
  - `docs/evaluasi/usability.md`, `docs/evaluasi/sus-responden.csv`, `scripts/hitung-sus.mjs` (`npm run sus`).
- **Masalah teknis selama pengerjaan:**
  1. Pengukuran INP pertama gagal karena `page.goto(..., { waitUntil: 'networkidle' })` di `/login` tidak pernah selesai (ada permintaan latar yang terus berjalan). Diganti `waitUntil: 'load'` lalu jeda 2 detik.
  2. Percobaan kedua gagal *timeout* 30 detik di `/rooms`. `curl` menunjukkan `/rooms` 17,6 detik, tetapi lima permintaan berikutnya 0,6–2 detik dan `google.com` sendiri 3 detik, sehingga penyebabnya gangguan jaringan laptop, bukan aplikasi. Batas waktu dinaikkan ke 90 detik dan gangguan ini dicatat di keterbatasan `performa.md`.
  3. *Event Timing API* hanya melaporkan interaksi di atas ambang 16 ms dan membulatkan durasi ke kelipatan 8 ms; INP per kunjungan diambil dari interaksi terlama karena jumlah interaksi kurang dari 50.
  4. Lighthouse Best Practices 96 di `/verifikasi-bukti` disebabkan `401` dari `GET /api/v1/auth/me` untuk tamu yang tercatat di konsol. Dicatat sebagai temuan performa 6, belum diubah.
  5. Skrip SUS diuji dengan data buatan di luar repositori: semua jawaban terbaik menghasilkan 100, netral 50, terburuk 0, dan jawaban di luar 1–5 ditolak.
  6. Rumus dan tafsiran SUS memakai Brooke (1996) dan Bangor, Kortum, dan Miller (2009); teks pernyataan memakai adaptasi Indonesia Sharfina dan Santoso (2016). Penyusun perlu mencocokkan teks dengan sumber aslinya.
- **Kesalahan AI yang ditemukan dan diperbaiki:** commit `6a38b85` ikut membawa perubahan `README.md` milik penyusun (URL publik dan penghapusan garis pemisah) karena dibuat dengan `git add -A`. Isinya diperiksa dan dipertahankan; commit berikutnya hanya menambahkan berkas yang diubah AI.
- **Cara memeriksa:** `npm run e2e` (26/26), `npx @redocly/cli lint docs/api/openapi.yaml` (valid), `npm run uji:kripto` dari klon bersih branch `revisi`, dan membuka berkas bukti di `docs/evaluasi/bukti/`.
- **Belum dikerjakan:** data responden SUS (dikumpulkan penyusun), tag `v1.0`, dan GitHub Release.

## 2026-12-31 · Claude Code (Penghapusan berkas persiapan ciptaan)
- **Alat:** Claude Code (Anthropic), di branch `revisi`.
- **Perubahan:** folder `docs/ciptaan/` (identitas ciptaan, panduan penggunaan, pernyataan kontribusi) dihapus atas persetujuan penyusun. Rujukannya di `README.md` dan `CHANGELOG.md` ikut dihapus; entri lama di log ini dibiarkan sebagai riwayat.
- **Alasan:** soal hanya meminta bukti pengajuan pencatatan ciptaan yang diunggah ke Moodle, bukan berkas persiapan di repositori. Berkas itu juga masih memuat isian "[diisi pencipta]" karena data pribadi tidak boleh disimpan di repositori. Kontribusi, aset pihak ketiga, dan penggunaan AI tetap tercatat di `AI_LOG.md` dan `ATTRIBUTION.md`.

## Aset buatan AI
- `public/rstay-exterior.png`: gambar bangunan di beranda, dibuat penyusun dengan alat AI dan masuk repository pada 13 Oktober 2026. Bukan foto kos yang sebenarnya. Nama alat: Google Antigravity.
