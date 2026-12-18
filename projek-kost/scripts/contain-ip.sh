#!/usr/bin/env bash
# Containment cepat: memblokir alamat IP di rstay-proxy tanpa mematikan layanan.
#   bash scripts/contain-ip.sh blokir 203.0.113.7
#   bash scripts/contain-ip.sh lepas  203.0.113.7
#   bash scripts/contain-ip.sh daftar
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
BERKAS=infra/nginx/conf.d/00-blokir.conf   # diabaikan Git, dibaca Nginx lewat conf.d/*.conf
AKSI="${1:-}"; IP="${2:-}"
gagal() { echo "GALAT: $*" >&2; exit 1; }
touch "$BERKAS"

if [[ "$AKSI" == daftar ]]; then cat "$BERKAS"; exit 0; fi
[[ "$AKSI" =~ ^(blokir|lepas)$ ]] || gagal "Pemakaian: contain-ip.sh <blokir|lepas|daftar> [IP]"
[[ "$IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ || "$IP" =~ ^[0-9a-fA-F:]*:[0-9a-fA-F:]+$ ]] || gagal "Alamat IP tidak sah: ${IP:-kosong}"

# Pada Docker Desktop semua pengunjung dari luar container terlihat memakai alamat gateway ini
GATEWAY="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}' rstay-proxy)"
if [[ "$AKSI" == blokir && "$IP" == "$GATEWAY" && "${3:-}" != "--paksa" ]]; then
  gagal "${IP} adalah gateway Docker; memblokirnya menutup akses SEMUA pengguna. Tambahkan --paksa bila memang itu maksudnya."
fi

CADANGAN="$(cat "$BERKAS")"
SISA="$(grep -vxF "deny ${IP};" "$BERKAS" || true)"
{ [[ -z "$SISA" ]] || echo "$SISA"; [[ "$AKSI" == lepas ]] || echo "deny ${IP};"; } > "$BERKAS"
if ! docker exec rstay-proxy nginx -t >/dev/null 2>&1; then
  echo "$CADANGAN" > "$BERKAS"
  gagal "Konfigurasi Nginx ditolak, perubahan dibatalkan."
fi
docker exec rstay-proxy nginx -s reload 2>/dev/null
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ${AKSI} ${IP}: berlaku"
