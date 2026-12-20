# Panduan Demo `sec-0.3`

Perkiraan 10–12 menit. Jalankan dari folder `projek-kost` dengan Git Bash.

## Sebelum Demo

> Pakai **database uji** berisi data sintetis. Langkah 5 menghapus lalu memulihkan database.

1. Ikuti [`infra/README.md`](../infra/README.md) sampai stack berjalan, lalu pastikan keempat container `healthy`:
   ```bash
   docker compose up -d --build
   docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
   ```
2. Muat password akun sintetis tanpa menampilkannya. Nilainya sama dengan yang dipakai saat `setup`:
   ```bash
   read -rsp 'Password admin: ' SEED_ADMIN_PASSWORD; echo
   read -rsp 'Password penyewa: ' SEED_PENYEWA_PASSWORD; echo
   export SEED_ADMIN_PASSWORD SEED_PENYEWA_PASSWORD
   ```
3. Buka terminal kedua untuk peringatan: `docker logs -f rstay-log`.
4. Jangan membuka `.env` saat layar dibagikan.

## Alur Demo

| No | Yang ditunjukkan | Perintah | Hasil yang diharapkan |
| :---: | :--- | :--- | :--- |
| 1 | Hanya port 80 dan 443 terbuka | `docker ps` lalu buka [port-scan-after.txt](port-scan-after.txt) | `rstay-web` dan `rstay-db` tidak punya port ke host |
| 2 | HTTP dialihkan ke HTTPS | `curl -skI http://localhost/rooms` | `301` ke `https://` |
| 3 | Batas laju login | `bash scripts/test-rate-limit.sh` | 5 kali `401`, 15 kali `429` |
| 4 | Serangan terdeteksi, lalu lintas normal tidak | `bash scripts/run-attack-lab.sh` | Terminal kedua: 5 peringatan dari `.61`–`.64`, tidak ada dari `.21`–`.24` |
| 5 | Backup dan pemulihan | `bash scripts/restore-drill.sh --yes` | `HASIL: LULUS`, hash identik |
| 6 | Blokir IP | `bash scripts/contain-ip.sh blokir 172.28.90.64`, lalu `bash scripts/run-attack-lab.sh scan`, lalu `bash scripts/contain-ip.sh lepas 172.28.90.64` | Permintaan ditolak `403` selama diblokir |
| 7 | Semua sesi dicabut | Login di browser, jalankan `bash scripts/rotate-session-secret.sh`, muat ulang `/profile` | Diminta login lagi |
| 8 | Simulasi insiden | Buka [incident-simulation-report.md](incident-simulation-report.md) | Timeline, RTO 1 menit 55 detik, RPO 81 detik |

Tunggu satu menit antara langkah 3 dan 4 agar jatah login pulih. Langkah 3 memakai alamat host, sehingga RULE-001 juga muncul dari `172.28.90.1`. Itu benar, karena langkah 3 memang brute-force.

Langkah 3 dan 5 menulis ulang berkas bukti di `security/`. Setelah demo, kembalikan berkasnya:

```bash
git restore security/rate-limit-report.txt security/restore-drill.log
```

Insiden penuh tidak didemokan langsung, karena `simulate-incident.mjs` menghapus semua reservasi dan membutuhkan password admin yang sengaja dilemahkan.

## Bila Docker Bermasalah

Deteksi bisa diputar ulang dari log asli, hanya dengan Node.js:

```bash
node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/awal.json    # 10 peringatan
node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/aktif.json   # 5 peringatan
```

## Pertanyaan yang Mungkin Muncul

- **Mengapa layanan log tidak memakai Loki atau ELK?** Satu proses Node.js cukup untuk skala ini dan tidak perlu port, jaringan, maupun akses ke `docker.sock`.
- **Apakah brute-force sudah tidak mungkin?** Masih mungkin bila password lemah. Simulasi membuktikannya: batas laju hanya memperlambat. MFA menjadi tindak lanjut.
- **Mengapa password diganti setelah restore?** Backup berisi password lama. Simulasi pertama gagal di titik ini.
- **Apakah RTO ini berlaku di dunia nyata?** Belum tentu. Perintahnya sudah disiapkan, sedangkan tim nyata butuh waktu membaca dan berunding.

## Tes Otomatis

```bash
npm run test:run && npm run test:crypto && npx tsc --noEmit && npm run lint && npm run build
```

Hasil verifikasi pada branch `security/tugas-3`: 106 tes Vitest (11 file) dan 17 tes Jest (1 suite) lulus, typecheck dan lint bersih.

## Teks Daring Pengumpulan

Isi `<HASH>` dengan keluaran `git rev-parse sec-0.3^{commit}` setelah tag dibuat.

```text
Tugas 3 Keamanan & Komputasi Siber: R-Stay (Sistem Reservasi Kos)

Repositori   : https://github.com/razqaazakii/Projek-SistemReservasiKos
Tag          : sec-0.3
Commit akhir : <HASH>

Bagian A (folder projek-kost)
- infra/nginx/, infra/tls/, infra/firewall/, docker-compose.yml
- scripts/backup-db.sh, scripts/restore-db.sh, scripts/restore-drill.sh
- lib/pii.ts
- docs/tugas-3/README.md, docs/tugas-3/data-classification.md, docs/tugas-3/backup-restore-report.md, docs/tugas-3/risk-analysis-before-after.md, docs/tugas-3/evidence/
- security/data-classification.md, security/pii-encryption-test.txt
- security/port-scan-before.txt, security/port-scan-after.txt, security/tls-scan-report.txt
- security/firewall-test-report.txt, security/rate-limit-report.txt
- security/secrets-scan-report.txt, security/secrets-triage.txt
- security/backup-restore-report.md, security/risk-analysis-sec-0.3.md

Bagian B (folder projek-kost)
- lib/security-logger.ts, infra/logging/
- scripts/trigger-alerts.sh, scripts/run-attack-lab.sh, scripts/simulate-attacks.mjs, scripts/simulate-incident.mjs
- scripts/contain-ip.sh, scripts/rotate-session-secret.sh, scripts/reset-password.ts
- docs/tugas-3/alert-triage.md, docs/tugas-3/incident-response-playbook.md, docs/tugas-3/post-incident-review.md, docs/tugas-3/evidence/
- security/time-sync-evidence.txt, security/bukti-deteksi/, security/bukti-insiden/
- security/alert-triage-and-tuning.md
- security/incident-response-playbook.md
- security/incident-simulation-report.md
- security/demo-sec-0.3.md
```
