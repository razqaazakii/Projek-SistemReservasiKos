# Menjalankan Stack `sec-0.3`

Jalankan dari folder `projek-kost` memakai Git Bash atau WSL.

1. Isi `.env` sesuai `.env.example`. Yang baru: `POSTGRES_PASSWORD`, `BACKUP_ENCRYPTION_KEY`, dan `CRYPTO_PEPPER`.
   `POSTGRES_PASSWORD` harus sama dengan password saat volume database pertama kali dibuat.
   `PRODUCT_ENCRYPTION_KEY` dan `CRYPTO_PEPPER` sekarang wajib; tanpa keduanya Compose menolak berjalan.
2. Buat sertifikat lokal: `bash infra/tls/generate-cert.sh`
3. Siapkan database kosong: `docker compose --profile setup run --rm setup`
   Ini membuat tabel dan data sintetis. Bila `SEED_ADMIN_PASSWORD` kosong, password acak ditampilkan sekali.
4. Jalankan: `docker compose up -d --build`, lalu buka `https://rstay.localhost`.

Browser akan memperingatkan sertifikat self-signed. Jangan pasang sertifikat itu sebagai tepercaya untuk `localhost`:
HSTS akan aktif dan `npm run dev` di `http://localhost:3000` ikut dipaksa ke HTTPS.

## Mengulang Bukti Uji

| Skrip | Hasil di `security/` |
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

`rstay-log` mengumpulkan log Nginx, aplikasi, dan PostgreSQL, lalu menjalankan aturan di `infra/logging/aturan/aktif.json`.

| Keperluan | Perintah |
| :--- | :--- |
| Melihat peringatan | `docker logs -f rstay-log` |
| Simulasi serangan dan lalu lintas normal | `bash scripts/run-attack-lab.sh` |
| Memutar ulang log tanpa Docker | `node infra/logging/putar-ulang.mjs <events.jsonl> <aturan.json>` |
| Memblokir atau melepas IP | `bash scripts/contain-ip.sh blokir <IP>` atau `lepas <IP>` |
| Mencabut semua sesi | `bash scripts/rotate-session-secret.sh` |
| Mengganti password akun | Lihat `security/incident-response-playbook.md` bagian 6 |

`scripts/simulate-incident.mjs` **menghapus semua reservasi**. Jalankan hanya pada database uji.
