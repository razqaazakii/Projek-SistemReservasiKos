#!/usr/bin/env bash
# Pembungkus demonstrasi Tugas 3 (sec-0.3) untuk memicu ulang skenario peringatan deteksi.
# Pemakaian:
#   bash scripts/trigger-alerts.sh          # menjalankan 4 skenario serangan (brute, idor, sesi, scan)
#   bash scripts/trigger-alerts.sh all      # menjalankan lalu lintas normal + 4 serangan (uji TP/FP)
#   bash scripts/trigger-alerts.sh brute    # menjalankan skenario tertentu saja
#
# Membutuhkan SEED_PENYEWA_PASSWORD (dan SEED_ADMIN_PASSWORD untuk skenario idor penuh) di environment.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" == "all" ]]; then
  exec bash scripts/run-attack-lab.sh
fi
  
if [[ $# -eq 0 ]]; then
  exec bash scripts/run-attack-lab.sh brute idor sesi scan
fi

exec bash scripts/run-attack-lab.sh "$@"
