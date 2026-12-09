#!/usr/bin/env bash
# Memulihkan database dari arsip backup-db.sh. MENGGANTI seluruh isi database saat ini.
# Pemakaian: bash scripts/restore-db.sh backups/rstay-<waktu>.tar.enc --yes
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib-db.sh

ARSIP="${1:-}"
[[ -f "$ARSIP" ]] || gagal "Pemakaian: restore-db.sh <arsip.tar.enc> --yes"
[[ "${2:-}" == "--yes" ]] || gagal "Restore menghapus isi database saat ini. Tambahkan --yes untuk melanjutkan."
muat_kunci_backup

umask 077
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Semua pemeriksaan dilakukan SEBELUM database disentuh (gagal tertutup)
echo "[1/4] Memeriksa checksum arsip..."
(cd "$(dirname "$ARSIP")" && sha256sum -c "$(basename "$ARSIP").sha256") || gagal "Checksum arsip tidak cocok. Database tidak diubah."
echo "[2/4] Mendekripsi dan memeriksa checksum dump..."
openssl enc -d "${OPSI_ENKRIPSI[@]}" < "$ARSIP" > "$TMP/arsip.tar" 2>/dev/null &&
  tar -xf "$TMP/arsip.tar" -C "$TMP" rstay.dump rstay.dump.sha256 2>/dev/null ||
  gagal "Dekripsi gagal (kunci salah atau arsip rusak). Database tidak diubah."
(cd "$TMP" && sha256sum -c rstay.dump.sha256) || gagal "Checksum dump tidak cocok. Database tidak diubah."

echo "[3/4] Membuat ulang database..."
db_sh 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d template1 -v db="$POSTGRES_DB"' <<'SQL'
DROP DATABASE IF EXISTS :"db" WITH (FORCE);
CREATE DATABASE :"db";
SQL
echo "[4/4] Memulihkan data..."
db_sh 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error --single-transaction' < "$TMP/rstay.dump"

# Katalog /rooms disimpan di cache web selama berjam-jam. Tanpa restart, pengunjung masih melihat data sebelum restore.
if [[ "$(docker inspect -f '{{.State.Running}}' "$WEB_CONTAINER" 2>/dev/null)" == true ]]; then
  docker restart "$WEB_CONTAINER" >/dev/null
  for _ in $(seq 1 60); do
    [[ "$(docker inspect -f '{{.State.Health.Status}}' "$WEB_CONTAINER")" == healthy ]] && break
    sleep 1
  done
  echo "Cache web dikosongkan (${WEB_CONTAINER} dimulai ulang)."
fi
echo "Restore selesai."
echo "PERHATIAN: password ikut kembali ke isi backup. Bila ini insiden, ganti lagi password akun yang dibobol."
