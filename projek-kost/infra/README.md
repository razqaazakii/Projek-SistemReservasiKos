# Menjalankan Stack `sec-0.3`

Jalankan dari folder `projek-kost` memakai Git Bash atau WSL.

1. Isi `.env` sesuai `.env.example`. Yang baru: `POSTGRES_PASSWORD`, `BACKUP_ENCRYPTION_KEY`, `CRYPTO_PEPPER`,
   dan `RECEIPT_SIGNING_PRIVATE_KEY` (`npm run generate:signing-key`).
   `POSTGRES_PASSWORD` harus sama dengan password saat volume database pertama kali dibuat.
   `PRODUCT_ENCRYPTION_KEY`, `CRYPTO_PEPPER`, dan `RECEIPT_SIGNING_PRIVATE_KEY` wajib; tanpa ketiganya Compose menolak berjalan.
2. Buat sertifikat lokal: `bash infra/tls/generate-cert.sh`
3. Siapkan database kosong: `docker compose --profile setup run --rm setup`
   Ini membuat tabel dan data sintetis. Bila `SEED_ADMIN_PASSWORD` kosong, password acak ditampilkan sekali.
   Bila muncul galat `P3005`, lihat [Volume lama](#volume-lama-galat-p3005).
4. Jalankan: `docker compose up -d --build`, lalu buka `https://rstay.localhost`.

Browser akan memperingatkan sertifikat self-signed. Jangan pasang sertifikat itu sebagai tepercaya untuk `localhost`:
HSTS akan aktif dan `npm run dev` di `http://localhost:3000` ikut dipaksa ke HTTPS.

## Volume Lama (galat `P3005`)

Volume yang dulu dibuat dengan `prisma db push` tidak punya catatan migrasi, sehingga `migrate deploy` menolak berjalan.
Tandai migrasi lama satu kali. Data tidak dihapus.

1. Buat cadangan: `bash scripts/backup-db.sh`
2. Bandingkan isi volume dengan skema. Keluarannya hanya boleh menyebut `ReservationStatus` dan kolom `status`.
   Bila ada tabel atau kolom lain, jangan lanjut:
   ```bash
   docker compose --profile setup run --rm --build setup npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
   ```
   Perintah ini hanya membaca. Jangan menjalankan SQL yang ditampilkan, karena versi otomatis itu menghapus isi kolom `status`.
3. Tandai migrasi lama:
   ```bash
   docker compose --profile setup run --rm --build setup sh -c "npx prisma migrate resolve --applied 20261025183624_init_milestone2 && npx prisma migrate resolve --applied 20261226000000_selaraskan_skema"
   ```
4. Jalankan migrasi berikutnya:
   ```bash
   docker compose --profile setup run --rm setup npx prisma migrate deploy
   ```

Jangan menandai `20261228000000_enum_status_reservasi`, karena migrasi itu memang harus dijalankan.

## Mengulang Bukti Uji

| Skrip | Hasil di `security/evidence/scans/` |
| :--- | :--- |
| `scripts/port-scan.sh after` | `port-scan-after.txt` |
| `scripts/verify-tls.sh` | `tls-scan-report.txt` |
| `scripts/test-firewall.sh` | `firewall-test-report.txt` |
| `scripts/test-rate-limit.sh` | `rate-limit-report.txt` |
| `scripts/scan-secrets.sh` | `secrets-scan-report.txt` |
| `scripts/test-pii-encryption.sh` | `pii-encryption-test.txt` |
| `scripts/restore-drill.sh --yes` | `restore-drill.log` (menghapus lalu memulihkan database) |
| `scripts/check-time-sync.sh` | `time-sync-evidence.txt` |

## Log dan Deteksi (Bagian B)

`rstay-log` mengumpulkan log Nginx, aplikasi, dan PostgreSQL, lalu menjalankan aturan di `infra/logging/rules/active.json`.

| Keperluan | Perintah |
| :--- | :--- |
| Melihat peringatan | `docker logs -f rstay-log` |
| Simulasi serangan dan lalu lintas normal | `bash scripts/run-attack-lab.sh` |
| Memutar ulang log tanpa Docker | `node infra/logging/replay.mjs <events.jsonl> <aturan.json>` |
| Memblokir atau melepas IP | `bash scripts/contain-ip.sh blokir <IP>` atau `lepas <IP>` |
| Mencabut semua sesi | `bash scripts/rotate-session-secret.sh` |
| Mengganti password akun | Lihat `security/incident-response-playbook.md` bagian 6 |

`scripts/simulate-incident.mjs` **menghapus semua reservasi**. Jalankan hanya pada database uji.
