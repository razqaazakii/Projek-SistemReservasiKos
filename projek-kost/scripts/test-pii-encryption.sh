#!/usr/bin/env bash
# Uji nyata: catatan reservasi tersimpan terenkripsi di PostgreSQL, tetapi terbaca oleh pemiliknya.
# Butuh SEED_PENYEWA_PASSWORD di environment. Hasil: security/evidence/scans/pii-encryption-test.txt
# Hanya untuk data uji: skrip membuat lalu menghapus satu reservasi.
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib-db.sh
URL="${APP_URL:-https://localhost}"
: "${SEED_PENYEWA_PASSWORD:?Setel SEED_PENYEWA_PASSWORD}"
CATATAN="Alergi debu, mohon kamar lantai 1"
JAR="$(mktemp)"; trap 'rm -f "$JAR"' EXIT
api() { env -u MSYS_NO_PATHCONV curl -sk -b "$JAR" -c "$JAR" -H 'Content-Type: application/json' "$@"; }
ambil() { grep -oE "\"$1\":\"[^\"]*\"" | head -1 | cut -d'"' -f4; }

api -o /dev/null -X POST "$URL/api/v1/auth/login" \
  -d "{\"email\":\"ahmad.fauzi@sintetis.ac.id\",\"password\":\"${SEED_PENYEWA_PASSWORD}\"}"
ID="$(api -X POST "$URL/api/v1/reservations" \
  -d "{\"roomId\":\"kost-002\",\"checkInDate\":\"2027-01-10\",\"durationMonths\":1,\"notes\":\"${CATATAN}\"}" | ambil id)"
[[ -n "$ID" ]] || gagal "Reservasi uji tidak terbentuk."

{
  echo "UJI ENKRIPSI PII PADA DATABASE NYATA"
  echo "Waktu (UTC)        : $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "Catatan dikirim    : ${CATATAN}"
  DB="$(db_sql "SELECT notes FROM \"Reservation\" WHERE id = '${ID}';")"
  API="$(api "$URL/api/v1/reservations/${ID}" | ambil notes)"
  echo "Isi di PostgreSQL  : ${DB}"
  echo "Dibaca pemilik     : ${API}"
  echo "Catatan teks polos : $(db_sql "SELECT count(*) FROM \"Reservation\" WHERE notes IS NOT NULL AND notes !~ '^v1:';") baris"
  if [[ "$DB" == v1:* && "$DB" != *Alergi* && "$API" == "$CATATAN" ]]; then echo "HASIL: LULUS"; else echo "HASIL: GAGAL"; fi
} | tee security/evidence/scans/pii-encryption-test.txt
api -o /dev/null -X DELETE "$URL/api/v1/reservations/${ID}"
