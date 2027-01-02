#!/usr/bin/env bash
# Menjalankan simulasi dengan satu IP per pelaku di jaringan rstay-edge-net.
# Pemakaian: bash scripts/run-attack-lab.sh [skenario ...]     (bawaan: semua serangan dan lalu lintas normal)
# brute dijalankan terakhir karena menahan akun admin 15 menit, sedangkan idor perlu masuk sebagai admin.
# Butuh SEED_ADMIN_PASSWORD dan SEED_PENYEWA_PASSWORD di environment. Hanya untuk database uji.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
: "${SEED_PENYEWA_PASSWORD:?Setel SEED_PENYEWA_PASSWORD}"
export SEED_PENYEWA_PASSWORD SEED_ADMIN_PASSWORD="${SEED_ADMIN_PASSWORD:-}"

JARINGAN="$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' rstay-proxy)"
FOLDER="$(pwd -W 2>/dev/null || pwd)/scripts"
# 2x = pengguna sah, 6x = penyerang
declare -A IP=([typo]=21 [pemantau]=22 [tamu]=23 [tautanMati]=24 [brute]=61 [idor]=62 [sesi]=63 [scan]=64)

for s in "${@:-typo pemantau tamu tautanMati idor sesi scan brute}"; do
  for nama in $s; do
    [[ -n "${IP[$nama]:-}" ]] || { echo "Skenario tidak dikenal: $nama" >&2; exit 2; }
    echo "### ${nama} dari 172.28.90.${IP[$nama]}"
    docker run --rm --network "$JARINGAN" --ip "172.28.90.${IP[$nama]}" \
      -v "${FOLDER}:/lab:ro" -e APP_URL=https://rstay-proxy -e SEED_PENYEWA_PASSWORD -e SEED_ADMIN_PASSWORD \
      node:22-alpine node /lab/simulate-attacks.mjs "$nama"
  done
done
