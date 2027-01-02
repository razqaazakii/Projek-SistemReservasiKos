#!/usr/bin/env bash
# Menguji batas laju login di rstay-proxy (5 sekaligus, lalu 5 POST/menit per IP). Hasil: security/evidence/scans/rate-limit-report.txt
set -euo pipefail
cd "$(dirname "$0")/.."
URL="${APP_URL:-https://localhost}"
{
  echo "UJI BATAS LAJU LOGIN"
  echo "Waktu (UTC): $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "20 kali POST /api/v1/auth/login dengan password salah, berurutan:"
  for i in $(seq 1 20); do
    curl -sk -o /dev/null -w '%{http_code}\n' -X POST "$URL/api/v1/auth/login" \
      -H 'Content-Type: application/json' -d '{"email":"tidak.ada@uji.invalid","password":"salah-sengaja"}'
  done | sort | uniq -c | awk '{print "  HTTP " $2 ": " $1 " kali"}'
  echo "GET /api/v1/rooms sesudahnya: HTTP $(curl -sk -o /dev/null -w '%{http_code}' "$URL/api/v1/rooms")"
} | tee security/evidence/scans/rate-limit-report.txt
