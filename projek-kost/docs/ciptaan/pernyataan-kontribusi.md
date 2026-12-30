# Pernyataan Kontribusi Orisinal R-Stay `v1.0`

Berkas ini memisahkan bagian R-Stay yang merupakan karya pencipta, bagian yang dibantu alat AI, dan bagian milik pihak ketiga. Isinya menjadi dasar surat pernyataan keaslian untuk permohonan e-Hakcipta.

## 1. Kontribusi Pencipta

Pencipta, **Razqa Azaki**, mengerjakan R-Stay secara perorangan dan melakukan hal-hal berikut:

| Bidang | Kontribusi |
| :--- | :--- |
| Gagasan dan kebutuhan | Menentukan masalah pengguna, aktor, dan kebutuhan KEB-01 sampai KEB-07 ([kebutuhan.md](../kebutuhan.md)). |
| Rancangan | Memilih arsitektur monolit Next.js, skema database 3NF, sesi HMAC tanpa pustaka autentikasi, serta mekanisme kriptografi beserta alasannya ([arsitektur.md](../arsitektur.md), [KEPUTUSAN.md](../../KEPUTUSAN.md)). |
| Arahan dan persetujuan | Memberi arahan kepada alat AI, meninjau setiap perubahan, dan memutuskan perubahan mana yang diterima, diubah, atau ditolak. |
| Pengujian dan keamanan | Menyetujui ruang lingkup pentest, menjalankan pemindaian port, TLS, dan `npm audit`, serta memeriksa hasil uji otomatis. |

## 2. Bagian yang Dibantu Alat AI

Alat AI dipakai sebagai asisten pemrograman di bawah arahan dan tinjauan pencipta. Rincian per sesi (tujuan, prompt, berkas yang diubah, kesalahan AI yang ditemukan, dan cara memeriksa) dicatat di [AI_LOG.md](../../AI_LOG.md).

| Alat | Periode | Bagian yang dibantu |
| :--- | :--- | :--- |
| Google Antigravity | Oktober–Desember 2026 | Formulir reservasi, skema Prisma dan Server Actions, enkripsi AES-256-GCM, tanda tangan Ed25519 dan manajemen kunci, serta gambar bangunan di beranda (`public/rstay-exterior.png`) |
| Claude Code (Anthropic) | Desember 2026 | Perapian tampilan dan alur, perbaikan temuan keamanan, uji kriptografi, fitur ulasan, CI, dan dokumen rilis `v1.0` |

Seluruh keluaran AI untuk kode diperiksa dengan pemeriksaan tipe, lint, dan uji otomatis sebelum diterima. Gambar bangunan di beranda dihasilkan sepenuhnya oleh Google Antigravity, bukan foto kos sungguhan, dan tidak termasuk bagian yang diklaim sebagai ciptaan pencipta.

## 3. Bagian Milik Pihak Ketiga

Bagian berikut **bukan** karya pencipta dan tetap tunduk pada lisensinya masing-masing. Daftar lengkap beserta versi dan lisensinya ada di [ATTRIBUTION.md](../../ATTRIBUTION.md).

- Pustaka sumber terbuka, antara lain Next.js, React, Prisma, Zod, dan Tailwind CSS.
- Modul kriptografi bawaan Node.js (`node:crypto`, berbasis OpenSSL). R-Stay tidak menulis algoritma kriptografi sendiri.
- Perangkat lunak server: Node.js, PostgreSQL, dan Nginx.
- Layanan data: OpenStreetMap Nominatim dan Open-Meteo.
- Aset: 6 foto kamar dari Unsplash (Unsplash License) dan font Poppins (SIL Open Font License 1.1).

## 4. Pernyataan

Pencipta menyatakan bahwa susunan, rancangan, dan kode R-Stay di luar bagian pihak ketiga pada butir 3 dan gambar buatan AI pada butir 2 disusun untuk proyek ini dan tidak disalin dari karya orang lain. Penggunaan alat AI dicatat secara terbuka pada butir 2 dan di [AI_LOG.md](../../AI_LOG.md).
