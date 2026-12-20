# Indeks Dokumentasi Tugas 3 — Keamanan Jaringan & Data serta Deteksi & Respons Insiden (`sec-0.3`)

Folder ini merangkum seluruh laporan dan salinan bukti asli **Tugas 3 Keamanan & Komputasi Siber** pada proyek **R-Stay (`projek-kost`)** agar rapi dan mudah diperiksa. Seluruh berkas konfigurasi infrastruktur tetap berada di `../../infra/`, skrip otomatisasi di `../../scripts/`, dan arsip kerja asli di `../../security/` sehingga Docker Compose, skrip uji, serta seluruh pengujian otomatis tetap berjalan utuh.

---

## Ringkasan Pemenuhan Rubrik

### Bagian A — Keamanan Jaringan dan Data (50 Poin)

| Kriteria | Poin | Laporan Utama | Bukti & Implementasi |
| :--- | :-: | :--- | :--- |
| **Firewall, segmentasi, TLS, dan secrets** | 20 | [risk-analysis-before-after.md](risk-analysis-before-after.md) | [docker-compose.yml](../../docker-compose.yml), [infra/nginx/](../../infra/nginx/), [infra/tls/](../../infra/tls/), [infra/firewall/ufw-rules.sh](../../infra/firewall/ufw-rules.sh), [.gitleaks.toml](../../.gitleaks.toml), [nmap-before.txt](evidence/before/nmap-before.txt), [nmap-after.txt](evidence/after/nmap-after.txt), [firewall-test-report.txt](evidence/after/firewall-test-report.txt), [tls-scan-report.txt](evidence/after/tls-scan-report.txt), [rate-limit-report.txt](evidence/after/rate-limit-report.txt), [secrets-triage.txt](evidence/before/secrets-triage.txt), [secrets-scan-report.txt](evidence/after/secrets-scan-report.txt) |
| **Perlindungan data, backup, dan pemulihan** | 10 | [data-classification.md](data-classification.md) & [backup-restore-report.md](backup-restore-report.md) | [lib/pii.ts](../../lib/pii.ts), [scripts/backup-db.sh](../../scripts/backup-db.sh), [scripts/restore-db.sh](../../scripts/restore-db.sh), [scripts/restore-drill.sh](../../scripts/restore-drill.sh), [pii-encryption-test.txt](evidence/after/pii-encryption-test.txt), [restore-drill.log](evidence/after/restore-drill.log), [restore-drill-regresi.log](evidence/after/restore-drill-regresi.log) |
| **Analisis hasil uji terhadap risiko prioritas** | 20 | [risk-analysis-before-after.md](risk-analysis-before-after.md) | [security/risk-register.md](../../security/risk-register.md) & [security/dfd.md](../../security/dfd.md) |

### Bagian B — Deteksi dan Respons Insiden (50 Poin)

| Kriteria | Poin | Laporan Utama | Bukti & Implementasi |
| :--- | :-: | :--- | :--- |
| **Security logging dan aturan deteksi** | 15 | [alert-triage.md](alert-triage.md) | [lib/security-logger.ts](../../lib/security-logger.ts), [infra/logging/](../../infra/logging/), [scripts/trigger-alerts.sh](../../scripts/trigger-alerts.sh), [scripts/run-attack-lab.sh](../../scripts/run-attack-lab.sh), [scripts/simulate-attacks.mjs](../../scripts/simulate-attacks.mjs), [time-sync-evidence.txt](evidence/after/time-sync-evidence.txt) |
| **Analisis peringatan (TP/FP & tuning)** | 10 | [alert-triage.md](alert-triage.md) | [aturan/awal.json](../../infra/logging/aturan/awal.json), [aturan/aktif.json](../../infra/logging/aturan/aktif.json), [alerts-tuning-2.jsonl](evidence/after/alerts-tuning-2.jsonl), [security/bukti-deteksi/](../../security/bukti-deteksi/) |
| **Playbook incident response** | 10 | [incident-response-playbook.md](incident-response-playbook.md) | [scripts/contain-ip.sh](../../scripts/contain-ip.sh), [scripts/rotate-session-secret.sh](../../scripts/rotate-session-secret.sh), [scripts/reset-password.ts](../../scripts/reset-password.ts) |
| **Simulasi insiden dan evaluasi pascainsiden** | 15 | [post-incident-review.md](post-incident-review.md) | [scripts/simulate-incident.mjs](../../scripts/simulate-incident.mjs), [timeline-simulasi-1.txt](evidence/after/timeline-simulasi-1.txt), [timeline-simulasi-2.txt](evidence/after/timeline-simulasi-2.txt), [alerts-simulasi-2.jsonl](evidence/after/alerts-simulasi-2.jsonl) |

---

## Panduan Demonstrasi Cepat (`sec-0.3`)

- Panduan langkah demo lengkap: [security/demo-sec-0.3.md](../../security/demo-sec-0.3.md)
- Pemicu cepat 4 skenario serangan (`brute`, `idor`, `sesi`, `scan`):
  ```bash
  bash scripts/trigger-alerts.sh
  ```
- Pemicu penuh (lalu lintas normal + 4 serangan untuk uji TP/FP):
  ```bash
  bash scripts/trigger-alerts.sh all
  ```
- Pemutaran ulang log deteksi tanpa Docker:
  ```bash
  node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/awal.json
  node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/aktif.json
  ```

---

## Struktur Berkas Bukti

- **`evidence/before/`** — Kondisi awal (*baseline*) sebelum hardening: [nmap-before.txt](evidence/before/nmap-before.txt), [secrets-triage.txt](evidence/before/secrets-triage.txt).
- **`evidence/after/`** — Bukti hasil uji sesudah hardening & simulasi: [nmap-after.txt](evidence/after/nmap-after.txt), [tls-scan-report.txt](evidence/after/tls-scan-report.txt), [firewall-test-report.txt](evidence/after/firewall-test-report.txt), [rate-limit-report.txt](evidence/after/rate-limit-report.txt), [secrets-scan-report.txt](evidence/after/secrets-scan-report.txt), [pii-encryption-test.txt](evidence/after/pii-encryption-test.txt), [restore-drill.log](evidence/after/restore-drill.log), [restore-drill-regresi.log](evidence/after/restore-drill-regresi.log), [time-sync-evidence.txt](evidence/after/time-sync-evidence.txt), [alerts-tuning-2.jsonl](evidence/after/alerts-tuning-2.jsonl), [alerts-simulasi-2.jsonl](evidence/after/alerts-simulasi-2.jsonl), [timeline-simulasi-1.txt](evidence/after/timeline-simulasi-1.txt), [timeline-simulasi-2.txt](evidence/after/timeline-simulasi-2.txt).
