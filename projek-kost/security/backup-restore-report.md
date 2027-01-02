# Laporan Backup & Uji Pemulihan: R-Stay (`sec-0.3`)

**Hasil: LULUS.** Database yang dihapus seluruhnya kembali utuh dalam **3,349 detik** (uji 15 Desember 2026). Jumlah record dan hash keempat tabel identik. Log uji ini tersimpan di tag `sec-0.3` (`security/restore-drill.log`).

Uji pemulihan terbaru untuk rilis `v1.0` (30 Desember 2026) juga lulus dalam 11,8 detik dengan hash identik: [`restore-drill.log`](evidence/scans/restore-drill.log). Durasinya lebih lama karena langkah pemulihan kini ikut memulai ulang web (lihat paragraf berikut).

Sejak Bagian B, `restore-db.sh` juga memulai ulang web agar cache katalog kosong. Uji ulang dengan langkah itu lulus dalam 16,480 detik: [`restore-drill-regresi.log`](evidence/incident/restore-drill-regresi.log).

## 1. Cara Kerja

1. `pg_dump` format custom, kompresi level 9.
2. SHA-256 dump dihitung, lalu dump dan checksum digabung dalam satu arsip tar.
3. Arsip dienkripsi AES-256-CBC. Kunci diturunkan dari `BACKUP_ENCRYPTION_KEY` dengan PBKDF2-HMAC-SHA256, 600.000 iterasi, dan salt acak.
4. SHA-256 arsip terenkripsi disimpan di berkas `.sha256`.

Restore memeriksa kedua checksum **sebelum** menyentuh database. Bila salah satu gagal, database tidak diubah.

```bash
bash scripts/backup-db.sh
bash scripts/restore-db.sh backups/rstay-<waktu>.tar.enc --yes   # mengganti isi database
bash scripts/restore-drill.sh --yes                              # uji lengkap, hanya untuk data uji
```

## 2. Lingkungan Uji

- Laptop Windows 11, Docker Desktop, PostgreSQL 16 (`postgres:16-alpine`).
- Proyek Compose dan volume terpisah, sehingga volume `projek-kost_postgres_data` tidak tersentuh.
- Seluruh data sintetis: hasil `prisma/seed.ts` ditambah record uji buatan.

## 3. Hasil (15 Desember 2026, UTC)

| Langkah | Waktu | Hasil |
| :--- | :--- | :--- |
| Catat kondisi awal | 13:42:54 | API kamar HTTP 200 |
| Backup terenkripsi | 13:42:56 | 184.352 byte, checksum cocok |
| Restore dengan kunci salah | - | Ditolak, data tetap utuh |
| Restore arsip yang diubah 1 byte | - | Ditolak, data tetap utuh |
| `DROP DATABASE` | 13:43:04 | API kamar HTTP 500 |
| Restore mulai | 13:43:04 | |
| Restore selesai | 13:43:07 | **3.349 ms** |
| Verifikasi | setelah restore | API kamar HTTP 200 |

| Tabel | Sebelum | Sesudah | SHA-256 isi (8 karakter awal) | Cocok |
| :--- | ---: | ---: | :--- | :---: |
| `User` | 502 | 502 | `8f2624d9` | Ya |
| `Room` | 6 | 6 | `78b5883a` | Ya |
| `Reservation` | 2.001 | 2.001 | `711c6c35` | Ya |
| `Penghuni` | 200 | 200 | `d7c0006c` | Ya |

Uji ini diulang setelah catatan dan NIK dienkripsi di kolom, sehingga arsip lebih besar daripada uji pertama pukul 11:46 (40.992 byte, 3.435 ms, juga lulus). Ciphertext sulit dikompresi. Percobaan paling awal pukul 11:37 berhenti saat enkripsi karena masalah path Git Bash di Windows; database belum disentuh dan skrip sudah diperbaiki.

## 4. Batasan

- Durasi 3,3 detik berlaku untuk sekitar 2.700 record. Data lebih besar butuh waktu lebih lama.
- Durasi dihitung sejak perintah restore dijalankan, belum termasuk waktu menyadari insiden dan mencari arsip.
- Backup masih manual, jadi data yang hilang adalah semua perubahan sejak backup terakhir.
- Arsip berada di laptop yang sama dengan database. Aturan 3-2-1 belum terpenuhi.
- Berkas `.sha256` di luar arsip mendeteksi kerusakan, bukan pemalsuan oleh pihak yang dapat mengganti kedua berkas. Pemalsuan ditahan checksum di dalam arsip terenkripsi; mode CBC sendiri tidak terautentikasi seperti GCM.
- Bila `BACKUP_ENCRYPTION_KEY` hilang, arsip tidak bisa dipulihkan. Simpan salinannya di pengelola kata sandi.
