#!/usr/bin/env bash
# Menguji infra/firewall/ufw-rules.sh di host Linux tiruan (container Ubuntu dengan NET_ADMIN),
# sehingga firewall laptop tidak diubah. Hasil: security/evidence/scans/firewall-test-report.txt
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
OUT="security/evidence/scans/firewall-test-report.txt"
NET="rstay-fw-uji"; HOST="rstay-fw-host"; PORTS="80,443,3000,5432"
bersih() { docker rm -f "$HOST" >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; }
trap bersih EXIT
bersih
pindai() { docker run --rm --network "$NET" instrumentisto/nmap:latest -Pn -sT --max-retries 1 -p "$PORTS" "$HOST" 2>&1 | grep -E '^PORT|^[0-9]+/tcp'; }

docker network create "$NET" >/dev/null
docker run -d --name "$HOST" --network "$NET" --cap-add NET_ADMIN ubuntu:24.04 sleep 1800 >/dev/null
docker exec "$HOST" bash -c 'apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ufw python3 iproute2' >/dev/null 2>&1
for p in ${PORTS//,/ }; do docker exec -d "$HOST" python3 -m http.server "$p"; done
sleep 3

{
  echo "UJI KEBIJAKAN FIREWALL (infra/firewall/ufw-rules.sh)"
  echo "Waktu (UTC): $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "Lingkungan : host Linux tiruan (container ubuntu:24.04 + NET_ADMIN). Keempat port sengaja dibuka"
  echo "             oleh server HTTP uji supaya efek firewall terlihat. Ini bukan firewall Windows laptop."
  echo; echo "== Layanan yang mendengarkan di host uji (ss -tulnp) =="
  docker exec "$HOST" ss -tulnp | grep -E 'Netid|:(80|443|3000|5432) '
  echo; echo "== SEBELUM ufw: nmap dari container lain =="
  pindai
  echo; echo "== Menerapkan ufw-rules.sh =="
  docker exec -i "$HOST" bash -s < infra/firewall/ufw-rules.sh 2>&1
  echo; echo "== SESUDAH ufw: nmap dari container lain (layanan tetap berjalan) =="
  pindai
} | tee "$OUT"
