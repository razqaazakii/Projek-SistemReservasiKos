#!/usr/bin/env bash
# Containment: mengganti SESSION_SECRET sehingga SEMUA sesi (termasuk sesi curian) langsung tidak sah.
# Semua pengguna harus login ulang. Nilai rahasia tidak pernah ditampilkan.
# Pemakaian: bash scripts/rotate-session-secret.sh      (memakai .env; ubah dengan ENV_FILE=...)
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE="${ENV_FILE:-.env}"
gagal() { echo "GALAT: $*" >&2; exit 1; }
grep -q '^SESSION_SECRET=' "$ENV_FILE" 2>/dev/null || gagal "SESSION_SECRET tidak ditemukan di ${ENV_FILE}."

BARU="$(openssl rand -hex 32)"
[[ ${#BARU} -eq 64 ]] || gagal "Kunci acak tidak terbentuk. Tidak ada yang diubah."
# Skrip sed dikirim lewat stdin agar kunci tidak muncul di daftar proses
sed -i -f /dev/stdin "$ENV_FILE" <<<"s/^SESSION_SECRET=.*/SESSION_SECRET=${BARU}/"
unset BARU

docker compose --env-file "$ENV_FILE" up -d --no-build web 2>&1 | tail -1
for _ in $(seq 1 60); do
  [[ "$(docker inspect -f '{{.State.Health.Status}}' rstay-web)" == healthy ]] &&
    { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) SESSION_SECRET diganti, rstay-web sehat"; exit 0; }
  sleep 1
done
gagal "rstay-web belum sehat setelah 60 detik. Periksa: docker logs rstay-web"
