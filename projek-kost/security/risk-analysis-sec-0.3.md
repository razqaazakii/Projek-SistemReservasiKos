# Analisis Risiko Sebelum–Sesudah: `sec-0.2` ke `sec-0.3`

## 1. Ringkasan

`sec-0.3` menurunkan empat risiko: pembobolan akun dan sesi (TM-01/02), perubahan tanpa jejak (TM-05), penyadapan jaringan (TM-08), dan gangguan ketersediaan (TM-09). TM-04 dan TM-10 sudah turun lebih dulu di `sec-0.2`. TM-07 hanya mendapat lapisan tambahan.

Skala mengikuti [`risk-register.md`](risk-register.md). K = Kemungkinan, D = Dampak. Kolom "Awal" adalah penilaian sebelum ada kontrol. Penilaian ini bersifat kualitatif.

| Risiko | Awal (K / D) | `sec-0.2` (K / D) | `sec-0.3` (K / D) | Perubahan di `sec-0.3` |
| :--- | :---: | :---: | :---: | :--- |
| TM-01/02 Akun & sesi | Sedang / Tinggi | Sedang / Tinggi | **Rendah / Tinggi** | Turun |
| TM-04 Manipulasi harga | Tinggi / Tinggi | Rendah / Tinggi | Rendah / Tinggi | Tetap |
| TM-07 Kebocoran PII | Sedang / Tinggi | Rendah / Tinggi | Rendah / Tinggi | Tetap, lapisan bertambah |
| TM-10 Akses fungsi admin | Tinggi / Tinggi | Rendah / Tinggi | Rendah / Tinggi | Tetap |
| TM-05 Tanpa audit trail | Tinggi / Sedang | Tinggi / Sedang | **Rendah / Sedang** | Turun |
| TM-08 Penyadapan jaringan | Tinggi / Tinggi | Tinggi / Tinggi | **Rendah / Tinggi** | Turun |
| TM-09 Denial of Service | Tinggi / Sedang | Tinggi / Sedang | **Sedang / Sedang** | Turun |

## 2. Perubahan yang Terukur

| Pemeriksaan | Sebelum | Sesudah | Bukti |
| :--- | :--- | :--- | :--- |
| Port aplikasi di host | `3000` | `80` dan `443` | [sebelum](evidence/scans/port-scan-before.txt), [sesudah](evidence/scans/port-scan-after.txt) |
| Port `3000` dari luar | open | closed | sda. |
| Port `5432` container | Tidak dipublikasikan | Tidak dipublikasikan | sda. |
| Jaringan tempat proxy ke database | Satu jaringan untuk semua | `filtered` dari zona edge | sda. |
| TLS | Tidak ada | 1.2 dan 1.3; 1.0 dan 1.1 ditolak | [TLS](evidence/scans/tls-scan-report.txt) |
| 20 login salah berurutan | Tidak dibatasi | 5 sampai ke aplikasi, 15 ditolak (429) | [batas laju](evidence/scans/rate-limit-report.txt) |
| Pemulihan setelah database dihapus | Tidak ada prosedur | 3,349 detik, hash identik | [pemulihan](backup-restore-report.md) |
| Jejak perubahan data dan akses ditolak | Tidak ada | Log terpusat dengan waktu UTC, aktor, dan `request_id` | [triase](alert-triage-and-tuning.md) |
| Serangan yang terdeteksi otomatis | Tidak ada | 4 dari 4 skenario, 0 FP pada lalu lintas uji | [triase](alert-triage-and-tuning.md) |
| Pemulihan setelah akun admin dibobol | Tidak ada prosedur | 1 menit 55 detik | [simulasi](incident-simulation-report.md) |
| Host Linux uji, port 3000 dan 5432 | open | filtered | [firewall](evidence/scans/firewall-test-report.txt) |

Pada pemindaian *after*, dari tujuh port yang diperiksa hanya `80` dan `443` yang terbuka di host. Layanan **PostgreSQL 17 bawaan Windows** dimatikan sementara saat pemindaian, karena port `5432` yang terlihat terbuka pada pemindaian *before* adalah miliknya, bukan milik `rstay-db`. PostgreSQL 18 bawaan Windows di port `5433` tetap menyala dan tidak termasuk port yang diperiksa.

## 3. Risiko yang Turun

**TM-01/02, Kemungkinan Sedang ke Rendah.** Cookie sesi sudah `HttpOnly` dan bertanda tangan sejak `sec-0.2`, tetapi lalu lintas masih HTTP. Sekarang cookie hanya berjalan di atas TLS dengan atribut `Secure`. Nginx juga membatasi login 5 kali per menit per IP, sehingga tebakan massal dari satu alamat melambat. Dampak tetap Tinggi karena akun `ADMIN` yang berhasil dibobol tetap membuka semua data.

**TM-08, Kemungkinan Tinggi ke Rendah.** Sebelumnya tidak ada enkripsi. Sekarang server menolak TLS 1.0/1.1, hanya memakai ECDHE + AEAD, dan mengalihkan HTTP ke HTTPS. Forward secrecy membuat rekaman lalu lintas lama tetap aman walau private key bocor kemudian. Dampak tetap Tinggi karena isinya kredensial dan PII.

**TM-09, Kemungkinan Tinggi ke Sedang.** Proxy membatasi request, jumlah koneksi, dan waktu tunggu per IP sebelum beban sampai ke Next.js dan PostgreSQL. Serangan dari banyak alamat tetap mungkin, jadi nilainya tidak sampai Rendah. Restore teruji mempercepat pemulihan bila data rusak, tetapi tidak menghentikan banjir request, jadi Dampak dibiarkan Sedang.

**TM-05, Kemungkinan Tinggi ke Rendah.** Login, akses yang ditolak, sesi tidak sah, serta perubahan kamar dan reservasi kini tercatat dengan aktor, IP, dan waktu UTC, lalu dikumpulkan di `rstay-log`. Dalam simulasi insiden, log ini dipakai untuk menelusuri 44 penghapusan. Dampak tetap Sedang. Log hanya menyimpan ID dan jenis perubahan, bukan isi data, dan perubahan langsung lewat `psql` tidak tercatat sebagai kejadian aplikasi.

## 4. Risiko yang Tidak Berubah di `sec-0.3`

**TM-04.** Harga dihitung di server sejak `sec-0.2`. Kontrol jaringan tidak memengaruhi logika ini.

**TM-10.** RBAC di `proxy.ts` dan Server Actions sudah ada sejak `sec-0.2`. Port 3000 yang tertutup memastikan semua akses dari host lewat Nginx, tetapi keputusan izin tetap dibuat aplikasi.

**TM-07.** ReBAC menahan IDOR sejak `sec-0.2`. Di `sec-0.3` database berada di zona tanpa internet dan backup terenkripsi. Catatan reservasi, NIK, dan catatan penghuni kini dienkripsi AES-256-GCM, sehingga pembaca database tanpa kunci tidak melihat isinya. PII juga tidak lagi disimpan di `localStorage`. Dampak tetap Tinggi karena nama, email, dan telepon masih teks polos, dan server yang dibobol memegang kuncinya.

## 5. Risiko Tersisa

| Risiko tersisa | Mengapa masih ada | Tindak lanjut |
| :--- | :--- | :--- |
| Sertifikat self-signed | CA publik tidak menerbitkan sertifikat untuk `localhost`. Pengguna yang terbiasa melewati peringatan browser rentan terhadap *man-in-the-middle* | Sertifikat Let's Encrypt saat punya domain |
| Satu kunci lama ada di riwayat Git | Sudah dirotasi. Riwayat tidak ditulis ulang agar tag `sec-0.2` tetap utuh | Jangan pakai kunci itu lagi; lihat [`secrets-scan-report.txt`](evidence/scans/secrets-scan-report.txt) |
| Sesi dan daftar cabut di memori (`serverSessionMap`, `revokedSessionIds`) | Hanya cocok untuk satu node. Setelah restart daftar cabut hilang, sehingga token yang sudah logout bisa berlaku lagi sampai 24 jam | Pindahkan ke Redis atau PostgreSQL |
| Rotasi secret manual | Belum ada *secret manager* atau jadwal | Jadwal rotasi dan prosedur tertulis |
| Sebagian PII masih teks polos | `email` dipakai untuk login dan pencarian; nama dan telepon belum dienkripsi | Enkripsi telepon, dan *blind index* untuk email |
| Kunci PII belum punya versi | Rotasi setelah ada data membuat catatan lama tidak terbaca | Tambahkan ID kunci pada ciphertext dan skrip enkripsi ulang |
| Backup di laptop yang sama | Kerusakan atau pencurian laptop menghilangkan keduanya | 3-2-1: tiga salinan, dua media, satu di luar lokasi, dengan jadwal otomatis |
| DDoS L3/L4 dan serangan dari banyak IP | Bandwidth habis sebelum paket sampai ke Nginx | Perlindungan ISP, CDN, atau cloud |
| Log berada di host yang sama | Penyerang yang menguasai host dapat menghapusnya | Kirim salinan log ke server lain |
| Peringatan tidak dikirim ke luar | Hanya terlihat di `docker logs rstay-log` | Notifikasi email atau ponsel |
| Backup belum terjadwal | RPO harian bergantung pada orang yang menjalankannya | Task Scheduler atau cron |
| Tidak ada penguncian akun atau MFA | Batas laju dihitung per IP, bukan per akun | Penguncian sementara per akun dan MFA untuk `ADMIN` |
| BREACH (kompresi HTTP) | testssl.sh menandai "potentially" karena respons memakai gzip | Tinjau halaman yang memuat rahasia dan input pengguna sekaligus |
| Firewall belum dipasang di host nyata | `ufw` hanya untuk Linux; diuji pada host tiruan. Port yang dipublikasikan Docker juga melewati aturan `INPUT` ufw | Terapkan di server Linux; di laptop, atur Windows Firewall |
| PostgreSQL Windows mendengarkan di semua antarmuka | Layanan terpisah dari proyek Docker | Setel `listen_addresses = 'localhost'` atau matikan bila tidak dipakai |
