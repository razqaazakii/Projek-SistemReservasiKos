#!/usr/bin/env bash
# Backup PostgreSQL R-Stay: pg_dump terkompresi -> checksum SHA-256 -> enkripsi AES-256.
# Pemakaian: bash scripts/backup-db.sh
# Hasil    : backups/rstay-<waktu UTC>.tar.enc dan .tar.enc.sha256
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib-db.sh
muat_kunci_backup

umask 077
mkdir -p backups
NAMA="rstay-$(date -u +%Y%m%dT%H%M%SZ)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT   # dump polos tidak pernah tertinggal di disk

db_sh 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --compress=9 --no-owner' > "$TMP/rstay.dump"
[[ -s "$TMP/rstay.dump" ]] || gagal "pg_dump menghasilkan berkas kosong."

# Checksum dump ikut dienkripsi di dalam arsip, sehingga tidak bisa diganti tanpa kunci
(cd "$TMP" && sha256sum rstay.dump > rstay.dump.sha256 && tar -cf arsip.tar rstay.dump rstay.dump.sha256)

openssl enc -e "${OPSI_ENKRIPSI[@]}" < "$TMP/arsip.tar" > "backups/${NAMA}.tar.enc"
(cd backups && sha256sum "${NAMA}.tar.enc" > "${NAMA}.tar.enc.sha256")

echo "Backup terenkripsi : backups/${NAMA}.tar.enc ($(wc -c < "backups/${NAMA}.tar.enc" | tr -d ' ') byte)"
echo "SHA-256 dump       : $(cut -d' ' -f1 "$TMP/rstay.dump.sha256")"
echo "SHA-256 arsip      : $(cut -d' ' -f1 "backups/${NAMA}.tar.enc.sha256")"
