# Kebijakan Keamanan dan Rencana Perbaikan: R-Stay

Versi: `v1.0`. Penanggung jawab: Razqa Azaki.

Setiap aturan punya cara periksa, sehingga pemenuhannya bisa dibuktikan. Bukti di bawah berasal dari pemeriksaan pada kode `v1.0` tanggal 29–30 Desember 2026, kecuali yang ditandai **(sec-0.3)**.

## 1. Ruang Lingkup

Kebijakan ini berlaku untuk kode, database, container, log, backup, dan kunci R-Stay, serta siapa pun yang mengubah atau mengoperasikannya.

## 2. Aturan

### Akun dan akses

| ID | Aturan | Cara periksa | Bukti |
| :--- | :--- | :--- | :--- |
| KB-01 | Kata sandi minimal 8 karakter dan disimpan sebagai hash scrypt | `npx vitest run tests/lib/password.test.ts` | [`lib/password.ts`](../../lib/password.ts) |
| KB-02 | Akun ditahan 15 menit setelah 5 kali gagal login | `npx vitest run tests/api/login-limit.test.ts` | [`lib/login.ts`](../../lib/login.ts) |
| KB-03 | Setiap fungsi memeriksa sesi, peran, dan pemilik data di server | `npx vitest run tests/api/session-and-ownership.test.ts tests/actions/security-actions.test.ts` | `npm run test:run` 258/258 lulus (30 Des 2026); [pentest PT-07 dan PT-08](pentest-results.md) |
| KB-04 | Sesi berlaku paling lama 24 jam dan dicabut saat logout | `npx vitest run tests/api/session-and-ownership.test.ts` | [`lib/session.ts`](../../lib/session.ts) |
| KB-05 | Akun `ADMIN` hanya bisa dibuat dengan kode pengelola, yang tidak dibagikan lewat chat atau repositori | `npx vitest run tests/actions/security-actions.test.ts` | [`actions/auth.ts`](../../actions/auth.ts) |

### Data dan kunci

| ID | Aturan | Cara periksa | Bukti |
| :--- | :--- | :--- | :--- |
| KB-06 | Kunci dan kata sandi hanya disimpan di `.env`, tidak di Git | `bash scripts/scan-secrets.sh` | [Pindai rahasia](../evidence/scans/secrets-scan-report.txt) (30 Des 2026, bersih) |
| KB-07 | Catatan reservasi serta NIK dan catatan penghuni dienkripsi AES-256-GCM | `bash scripts/test-pii-encryption.sh` | [Uji enkripsi](../evidence/scans/pii-encryption-test.txt) (30 Des 2026, lulus) |
| KB-08 | Pengujian hanya memakai data contoh | Periksa `prisma/seed.ts` | [`prisma/seed.ts`](../../prisma/seed.ts) |
| KB-09 | Backup terenkripsi dibuat setiap hari dan sebelum perubahan besar; pemulihan diuji sebelum rilis | `bash scripts/restore-drill.sh --yes` pada database uji | [Uji pemulihan](../evidence/scans/restore-drill.log) (30 Des 2026, pulih 11,8 detik, hash identik) |

### Jaringan dan container

| ID | Aturan | Cara periksa | Bukti |
| :--- | :--- | :--- | :--- |
| KB-10 | Hanya port 80 dan 443 yang dibuka; database tidak terjangkau dari luar | `bash scripts/port-scan.sh after` | [Pindai port](../evidence/scans/port-scan-final.txt) (29 Des 2026, PT-16) |
| KB-11 | Hanya TLS 1.2 dan 1.3 | `bash scripts/verify-tls.sh` | [Pindai TLS](evidence/tls-final.txt) (29 Des 2026, PT-16) |
| KB-12 | Container aplikasi berjalan sebagai pengguna non-root tanpa kapabilitas tambahan | `docker exec rstay-web id` | [`docker-compose.yml`](../../docker-compose.yml) |

### Pemantauan dan perubahan

| ID | Aturan | Cara periksa | Bukti |
| :--- | :--- | :--- | :--- |
| KB-13 | Login gagal, akses ditolak, dan perubahan data dicatat tanpa kata sandi atau token | `npx vitest run tests/lib/security-logger.test.ts` | [`lib/security-logger.ts`](../../lib/security-logger.ts) |
| KB-14 | Aturan deteksi diuji setiap kali login, sesi, atau log berubah | `bash scripts/run-attack-lab.sh` | [Peringatan attack lab](evidence/attack-lab-alerts-20261230.jsonl) (30 Des 2026: 4 aturan terpicu, 0 positif palsu); [triase](../alert-triage-and-tuning.md) (sec-0.3) |
| KB-15 | Insiden ditangani sesuai playbook, dengan target pulih 15 menit | Simulasi sebelum rilis | [Simulasi v1.0](incident-simulation-v1.0.md) (1 Jan 2027, ditutup 6 menit 49 detik setelah peringatan) dan [simulasi sec-0.3](../incident-simulation-report.md) |
| KB-16 | Rilis tidak boleh memuat celah High atau Critical yang terbuka tanpa alasan tertulis | `npm audit --omit=dev` dan laporan pentest | 30 Des 2026: satu High (`zod`, RP-01) dimitigasi dan diterima dengan alasan tertulis; tidak ada Critical ([pentest](pentest-results.md), bagian 3). Pemindaian image belum dilakukan |
| KB-17 | Pentest hanya dijalankan dengan izin tertulis | Periksa bagian persetujuan | [Izin pentest](pentest-scope.md) |

## 3. Pengecualian

Aturan yang tidak dapat dipenuhi dicatat di rencana perbaikan dengan alasan dan risiko sisanya. Kebijakan ditinjau setiap rilis dan setelah insiden.

## 4. Rencana Perbaikan

Daftar dari pemeriksaan kode dan pentest. Pentest 30 Desember 2026 tidak menambah celah baru di kode aplikasi ([hasil](pentest-results.md)); RP-09 dan RP-10 berasal dari pemindaian pustaka dan image. Tenggat adalah usulan. Penanggung jawab semua baris: Razqa Azaki.

| ID | Prioritas | Masalah | Tindakan | Tenggat | Risiko sisa |
| :--- | :---: | :--- | :--- | :---: | :--- |
| RP-01 | 1 | Celah High pada `zod` 3.25.76 (GHSA-mrhx-c7xc-m3w5), hanya terjangkau akun `ADMIN` | **Dimitigasi:** jumlah item dibatasi sebelum divalidasi ([rincian](evidence/PT-17-zod.md)). Pindah ke Zod 4 setelah rilis | 31 Jan 2027 | `npm audit` tetap menampilkan High sampai pindah ke Zod 4 |
| RP-02 | 1 | Peringatan kritis akun diambil alih tidak bisa muncul (CD-01) | **Selesai:** muncul setelah 4 kegagalan lalu berhasil; terbukti lewat aplikasi di Docker pada 1 Jan 2027 ([simulasi v1.0](incident-simulation-v1.0.md)) | 2 Jan 2027 | Sandi yang tertebak pada percobaan pertama sampai keempat tidak menghasilkan peringatan kritis |
| RP-03 | 2 | *Content Security Policy* belum dipasang | **Diperbaiki:** dipasang di [`next.config.ts`](../../next.config.ts) dan diuji di browser ([`csp.spec.ts`](../../e2e/csp.spec.ts)) | 2 Jan 2027 | Skrip *inline* masih diizinkan (`unsafe-inline`), jadi XSS *inline* tidak ditahan CSP. Skrip dari situs lain ditolak |
| RP-04 | 2 | Peringatan hanya terlihat di `rstay-log` (CD-03) | Kirim peringatan tinggi dan kritis ke email atau chat pengelola | 31 Jan 2027 | Bergantung pada layanan pengiriman |
| RP-05 | 2 | Backup belum terjadwal otomatis | Jadwalkan harian dan simpan salinan di luar laptop | 31 Jan 2027 | Data sejak backup terakhir bisa hilang |
| RP-06 | 3 | Akun `ADMIN` hanya dilindungi kata sandi | Tambahkan verifikasi dua langkah | 28 Feb 2027 | Pencurian sesi aktif tetap mungkin |
| RP-07 | 3 | Nama, email, dan telepon tersimpan sebagai teks biasa | Tinjau enkripsi kolom; email butuh indeks pencarian khusus | 28 Feb 2027 | Terbaca bila akses database bocor |
| RP-09 | 2 | 1 Critical dan 39 High di npm bawaan image `node:22-alpine` dan paket Alpine (PT-17 Image) | Hapus npm dari tahap `runner` di `Dockerfile` dan perbarui image dasar, lalu ulangi Trivy dengan izin tertulis | 15 Jan 2027 | Sampai diperbaiki, celah itu tetap ada di image, tetapi hanya terjangkau oleh pihak yang sudah bisa menjalankan perintah di dalam container |
| RP-10 | 3 | 1 Critical (`cross-spawn`) dan beberapa High di alat pengembangan (PT-17 Pustaka pengembangan) | `npm audit fix` tanpa `--force`, lalu jalankan ulang seluruh uji; perbarui Prisma CLI saat versi tanpa `mysql2` dan `effect` bercelah tersedia | 15 Jan 2027 | Berisiko hanya di laptop pengembang dan CI |
| RP-11 | 3 | Ganti sandi saat insiden butuh sekitar 5 menit karena image `setup` dibangun ulang (`--build`) | Bangun image `setup` sebelum insiden dan jalankan `reset-password.ts` tanpa `--build` | 31 Jan 2027 | RTO lebih lama dari perlu, tetapi masih di bawah target 15 menit |
| RP-08 | 3 | Lalu lintas antar-container belum dienkripsi | Aktifkan TLS PostgreSQL bila database dipindah ke host lain | Sebelum pindah host | Terbaca oleh pihak yang menguasai host Docker |
