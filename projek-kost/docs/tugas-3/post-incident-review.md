# Laporan Simulasi Insiden & Evaluasi Pascainsiden: Akun Admin Diambil Alih (`sec-0.3`)

**Hasil:** layanan pulih dalam **1 menit 55 detik** sejak peringatan pertama (target <= 15 menit), dengan kehilangan data **81 detik** (target <= 15 menit). Simulasi dijalankan dua kali. Simulasi pertama menemukan enam kelemahan; perbaikannya diuji di simulasi kedua.

| | Simulasi 1 | Simulasi 2 |
| :--- | :--- | :--- |
| Waktu penyerang menembus akun admin | 12,8 detik | 36,9 detik |
| Peringatan pertama setelah tebakan pertama | 0,6 detik | 0,7 detik |
| Sesi curian masih bisa dipakai | 45 detik | 18 detik |
| Peringatan penghapusan data | Tidak ada | Ada (RULE-005) |
| RTO | 4 menit 42 detik* | 1 menit 55 detik |
| RPO | 95 detik | 81 detik |

\* Insiden sempat ditutup pada 2 menit 22 detik, tetapi katalog publik ternyata masih menampilkan data penyerang. Lihat temuan 2.

## 1. Lingkungan dan Batasan

- Stack Docker `sec-0.3` terpisah dengan database uji berisi data sintetis: 52 akun, 6 kamar, 41 reservasi. Database asli tidak disentuh.
- Penyerang adalah container dengan IP `172.28.90.66` yang menjalankan [`simulate-incident.mjs`](../../scripts/simulate-incident.mjs). Password admin uji sengaja dibuat lemah dan berada di urutan ke-8 daftar tebakan.
- Langkah respons dijalankan dengan perintah yang sudah disiapkan. Tim manusia yang harus membaca dan berunding akan lebih lambat.
- Backup dibuat beberapa menit sebelum serangan. RPO di atas membuktikan prosedurnya, bukan jadwal backup harian.

Bukti: [timeline 1](evidence/after/timeline-simulasi-1.txt), [timeline 2](evidence/after/timeline-simulasi-2.txt), [peringatan simulasi 2](evidence/after/alerts-simulasi-2.jsonl). Berkas peringatan mentah simulasi 1 tidak disimpan sebelum lingkungan uji dihapus; nilainya dicatat di bawah saat simulasi berjalan.

## 2. Timeline Simulasi 1 (15 Desember 2026, UTC)

| Waktu | Tahap | Kejadian |
| :--- | :--- | :--- |
| 18:15:33 | Persiapan | Backup terenkripsi dibuat |
| 18:16:12 | Persiapan | Penyewa sah membuat 1 reservasi, setelah backup |
| 18:16:55 | Serangan | Tebakan password admin pertama |
| 18:16:56 | **Deteksi** | RULE-001 `tinggi`: 5 gagal dari `.66` |
| 18:17:08 | Serangan | Login admin berhasil pada tebakan ke-8 |
| 18:17:08 | **Deteksi** | RULE-001 `kritis`: login berhasil setelah 7 kegagalan |
| 18:17:08–09 | Dampak | 42 reservasi terbaca lalu dihapus, 2 kamar dihapus, harga `kost-001` diubah menjadi Rp100.000 |
| 18:17:37 | Triase | DP-1: TP. DP-2: akun dan sesi dikuasai. **SEV-1** |
| 18:17:40 | Bukti | Dump database rusak disimpan |
| 18:17:53 | Containment | DP-3: IP diblokir; sesi curian mendapat 403 |
| 18:18:09 | Containment | `SESSION_SECRET` dirotasi; cookie lama mendapat 401 |
| 18:18:29 | Eradication | Password admin diganti |
| 18:18:35–40 | Recovery | DP-4: restore. Hash keempat tabel identik dengan backup |
| 18:18:47 | Verifikasi | **Gagal:** password lama kembali diterima |
| 18:19:13 | Eradication | Password admin diganti lagi |
| 18:19:18 | Penutupan | Kontrol akses benar: 401, 403, 200 |
| ± 18:21:38 | Koreksi | `/rooms` masih menampilkan 4 kamar dan harga Rp100.000; normal setelah web dimulai ulang |

## 3. Temuan dan Perbaikan

| No | Temuan simulasi 1 | Perbaikan | Hasil di simulasi 2 |
| :---: | :--- | :--- | :--- |
| 1 | Restore mengembalikan password admin yang sudah bocor | Playbook: ganti password **setelah** restore; `restore-db.sh` menampilkan peringatan | Password lama 401, baru 200, dengan satu kali penggantian |
| 2 | Katalog `/rooms` disimpan di cache berjam-jam, sehingga data penyerang tetap tampil setelah restore | `restore-db.sh` memulai ulang web; `/rooms` masuk daftar verifikasi | 6 kamar tampil dan harga `kost-001` kembali Rp1.750.000 |
| 3 | 44 penghapusan dalam 1 detik tidak memicu peringatan sendiri | **RULE-005**: >= 3 penghapusan oleh satu akun dalam 60 detik, `kritis` | Terpicu pada penghapusan ketiga |
| 4 | Blokir IP dikerjakan dengan mengedit konfigurasi secara manual | [`contain-ip.sh`](../../scripts/contain-ip.sh) dan [`rotate-session-secret.sh`](../../scripts/rotate-session-secret.sh) | Sesi curian berhenti dalam 18 detik |
| 5 | Batas laju login (sudah aktif sejak Bagian A) masih memberi 6 tebakan langsung dan 10 per menit | `limit_req_zone` diperketat menjadi 5 langsung, lalu 5 per menit | Waktu menembus akun naik dari 12,8 menjadi 36,9 detik |
| 6 | Password admin uji lemah dan tidak ada penguncian akun | `reset-password.ts` mewajibkan minimal 12 karakter | **Belum tuntas.** Batas laju hanya memperlambat. Perlu MFA atau penguncian per akun |

## 4. Timeline Simulasi 2 (15 Desember 2026, UTC)

| Waktu | Tahap | Kejadian |
| :--- | :--- | :--- |
| 18:22:40 | Persiapan | Backup terenkripsi dibuat |
| 18:23:17 | Persiapan | Penyewa sah membuat 1 reservasi, setelah backup |
| 18:23:24 | Serangan | Tebakan pertama |
| 18:23:25 | **Deteksi** | RULE-001 `tinggi` (`A-20261215T182325Z-001`) |
| 18:24:01 | **Deteksi** | Login berhasil: RULE-001 `kritis` (`A-20261215T182401Z-002`) |
| 18:24:01 | **Deteksi** | RULE-005 `kritis` (`A-20261215T182401Z-003`) |
| 18:24:11 | Triase | DP-1: TP. DP-2: dikuasai. **SEV-1** |
| 18:24:19 | Containment | `contain-ip.sh`: sesi curian mendapat 403 |
| 18:24:40 | Containment | `rotate-session-secret.sh`: semua sesi dicabut |
| 18:24:41 | Bukti | Dump database rusak disimpan. DP-4: perlu restore |
| 18:24:58 | Recovery | Restore dan pengosongan cache selesai |
| 18:25:15 | Eradication | Password admin diganti setelah restore |
| 18:25:20 | **Penutupan** | Data, katalog publik, dan kontrol akses terverifikasi |

Verifikasi akhir: cookie lama 401, tanpa sesi 401, penyewa menghapus kamar 403, admin 200. Isi tabel `Room` dan `Reservation` identik dengan backup.

## 5. RTO dan RPO

| Ukuran | Target | Simulasi 1 | Simulasi 2 | Tercapai |
| :--- | :--- | :--- | :--- | :---: |
| RTO (peringatan pertama sampai pulih dan terverifikasi) | <= 15 menit | 4 menit 42 detik | 1 menit 55 detik | Ya |
| RPO transaksi kritis | <= 15 menit | 95 detik | 81 detik | Ya |
| RPO harian | <= 24 jam | Belum diuji: backup otomatis belum dijadwalkan | Sama | Belum |

Kehilangan nyata pada tiap simulasi adalah **1 reservasi** milik penyewa sah yang dibuat setelah backup. Log mencatat waktu, akun, dan ID reservasinya, tetapi bukan isinya. Penyewa bisa dihubungi, namun reservasinya harus diisi ulang.

## 6. Tindak Lanjut yang Masih Terbuka

| No | Rencana Perbaikan Konkret | Prioritas | Alasan / Target |
| :-: | :--- | :-: | :--- |
| 1 | MFA atau penguncian sementara per akun untuk `ADMIN`. | **Tinggi** | Batas laju Nginx saat ini berbasis IP, sehingga serangan terdistribusi dari banyak IP masih dapat menebak password satu akun `ADMIN`. |
| 2 | Backup harian otomatis (cron/Task Scheduler) dengan salinan di luar laptop (aturan 3-2-1). | **Tinggi** | Target RPO harian <= 24 jam saat ini masih bergantung pada eksekusi manual dan arsip berada di host yang sama. |
| 3 | Notifikasi peringatan otomatis ke ponsel atau email. Saat ini `docker logs rstay-log` harus dipantau manual. | **Sedang** | Mempercepat deteksi oleh operator (MTTD) pada skenario di luar jam pantau langsung. |
| 4 | Simpan daftar sesi yang dicabut (`revokedSessionIds`) di database atau Redis, bukan memori proses. | **Sedang** | Menjamin pencabutan sesi pasca-logout tetap bertahan saat container `rstay-web` dimulai ulang atau dijalankan multi-replica. |
| 5 | *Soft delete* untuk kamar dan reservasi, agar penghapusan massal dapat dibatalkan tanpa restore penuh. | **Sedang** | Memangkas waktu pemulihan data (RTO) jika terjadi penghapusan tidak sah dalam jumlah besar. |
