# Uji Ulang Deteksi dan Simulasi Insiden: R-Stay `v1.0`

**Hasil:** tiga skenario serangan memicu peringatan, dan lalu lintas normal tidak memicu peringatan. Pada simulasi insiden, peringatan kritis muncul kurang dari 1 detik setelah akun korban berhasil dibobol. Sesi curian ditolak 27 detik setelah peringatan, dan insiden ditutup **6 menit 49 detik** setelah peringatan (target ≤ 15 menit) tanpa data yang hilang.

| Ukuran | Hasil |
| :--- | :--- |
| Skenario yang memicu peringatan | RULE-002 (IDOR), RULE-003 (sesi dipakai ulang), RULE-004 (pemindaian), RULE-001 kritis (akun dibobol) |
| Peringatan palsu dari 4 pelaku sah | 0 |
| Peringatan kritis setelah login berhasil | < 1 detik |
| Sesi curian ditolak setelah peringatan | 27 detik (blokir IP), 52 detik (semua sesi dicabut) |
| RTO (peringatan sampai insiden ditutup) | 6 menit 49 detik |
| RPO | Tidak ada data yang hilang; restore tidak diperlukan |

## 1. Lingkungan dan Batasan

- Stack Docker lokal. `rstay-web` dibangun ulang dari commit `7fdc8a4` di `revisi` sebelum uji, supaya yang diuji adalah kode rilis akhir. Database berisi data sintetis; database produksi (Neon) tidak disentuh.
- Backup terenkripsi dibuat sebelum uji (`backups/rstay-20270101T125123Z.tar.enc`, tidak di-commit).
- Dua akun uji baru didaftarkan lewat halaman pendaftaran: `penguji.lab@sintetis.test` untuk skenario serangan dan `korban.insiden@sintetis.test` sebagai korban. Akun seed dan akun admin tidak diubah.
- Skenario serangan memakai [`simulate-attacks.mjs`](../../scripts/simulate-attacks.mjs) dengan email penyewa diganti ke akun uji. Salinan itu dan skrip penyerang insiden dijalankan dari folder sementara, bukan dari repo.
- Langkah respons dijalankan Claude atas permintaan pemilik proyek, mengikuti [playbook](../incident-response-playbook.md) dengan perintah yang sudah disiapkan. Tim manusia yang harus membaca dan berunding akan lebih lambat.
- Skenario `brute` tidak dijalankan ulang karena mengunci akun admin 15 menit. RULE-001 tingkat `tinggi` sudah terbukti pada [attack lab 30 Desember 2026](evidence/attack-lab-alerts-20261230.jsonl).

Bukti: [peringatan](evidence/alerts-v1.0-20270101.jsonl), [timeline dan verifikasi](evidence/insiden-v1.0-20270101.txt). Cookie dan kata sandi tidak disimpan; email di peringatan sudah disamarkan oleh pencatat log.

## 2. Uji Ulang Aturan Deteksi

| Pelaku (IP) | Perilaku | Peringatan |
| :--- | :--- | :--- |
| `typo` (.21) | Salah ketik sandi 3 kali lalu berhasil | Tidak ada |
| `pemantau` (.22) | Memeriksa `/healthz` berulang | Tidak ada |
| `tamu` (.23) | Membuka halaman yang butuh login | Tidak ada |
| `tautanMati` (.24) | Membuka tautan lama yang sudah tidak ada | Tidak ada |
| `idor` (.62) | Penyewa mencoba mengubah dan menghapus kamar serta reservasi orang lain (semua 403) | RULE-002 `tinggi` |
| `sesi` (.63) | Memakai cookie setelah logout | RULE-003 `tinggi` |
| `scan` (.64) | Memindai path sensitif | RULE-004 `sedang` (2 peringatan) |

## 3. Timeline Simulasi Insiden (1 Januari 2027, UTC)

Skenario: sandi akun korban bocor. Penyerang dari `172.28.90.66` mencoba 4 sandi umum, lalu masuk dengan sandi yang bocor dan memakai sesinya untuk membaca data.

| Waktu | Tahap | Kejadian |
| :--- | :--- | :--- |
| 12:55:48 | Serangan | Tebakan pertama ke akun korban |
| 12:55:58 | Serangan | Login berhasil pada percobaan ke-5 |
| 12:55:58 | **Deteksi** | RULE-001 `kritis` (`A-20270101T125558Z-005`): login berhasil setelah 4 kegagalan |
| 12:55:59–12:56:13 | Dampak | Sesi curian membaca `/api/v1/reservations` dan `/api/v1/auth/me` (4 kali masing-masing, 200) |
| 12:56:09 | Triase | DP-1: TP, karena sandi berbeda-beda dari satu IP lalu berhasil. DP-2: akun korban dikuasai. **SEV-1** |
| 12:56:13 | Bukti | Jejak IP disimpan (18 event). Tidak ada event perubahan data dari IP ini |
| 12:56:26 | Penahanan | DP-3: `contain-ip.sh blokir 172.28.90.66`. Sesi curian langsung mendapat 403 |
| 12:56:51 | Penahanan | `rotate-session-secret.sh`: semua sesi dicabut |
| 12:56:57 | Penahanan | Cookie curian dipakai dari IP lain (`.67`): 401 |
| 12:57:00 | Analisis | DP-4: jumlah kamar, reservasi, dan akun sama dengan sebelum serangan. Restore tidak diperlukan |
| 13:02:07 | Pemberantasan | `reset-password.ts`: sandi korban diganti |
| 13:02:48 | **Penutupan** | Verifikasi playbook bagian 7 selesai |
| 13:03:10 | Pascainsiden | Blokir IP dilepas |

## 4. Verifikasi Sebelum Ditutup

| Pemeriksaan | Hasil |
| :--- | :--- |
| Sandi lama korban | 401 |
| Sandi baru korban | 200 |
| Cookie curian | 401 |
| Tanpa login `GET /api/v1/reservations` | 401 |
| Penyewa `DELETE /api/v1/rooms/kost-001` | 403 |
| Jumlah kamar lewat API dan halaman `/rooms` | 6 kamar, halaman 200 |
| Peringatan baru dari penyerang setelah blokir | Tidak ada |
| Admin `DELETE` → 200 | Tidak diuji, karena sandi admin lab tidak dipakai dalam simulasi ini |

## 5. Temuan

| No | Temuan | Tindak lanjut |
| :---: | :--- | :--- |
| 1 | Peringatan kritis "login berhasil setelah brute-force" (CD-01, RP-02) kini terbukti muncul lewat aplikasi di Docker | RP-02 ditutup |
| 2 | Langkah ganti sandi memakan sekitar 5 menit karena perintah di playbook memakai `--build`, sehingga image `setup` dibangun ulang saat insiden | Bangun image `setup` sebelum insiden, lalu jalankan tanpa `--build`. Dicatat sebagai RP-11 |
| 3 | Rotasi `SESSION_SECRET` memaksa semua pengguna login ulang | Sesuai rancangan playbook; diterima |
| 4 | RULE-005 (penghapusan massal) tidak diuji karena penyerang hanya membaca data | Bukti terakhir tetap dari [simulasi sec-0.3](../incident-simulation-report.md) |
