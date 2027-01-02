#!/usr/bin/env bash
# Mengumpulkan bukti port terbuka (docker ps, listener host, nmap via container).
# Pemakaian: bash scripts/port-scan.sh <before|after>
# Hasil    : security/evidence/scans/port-scan-<label>.txt
set -euo pipefail
export MSYS_NO_PATHCONV=1   # cegah Git Bash mengubah path argumen docker

LABEL="${1:?Pemakaian: port-scan.sh <before|after>}"
cd "$(dirname "$0")/.."
OUT="security/evidence/scans/port-scan-${LABEL}.txt"
NMAP_IMAGE="instrumentisto/nmap:latest"
PORTS="22,80,443,3000,3100,5432,9200"
KONTAINER="rstay-proxy rstay-web rstay-db"

ada() { docker inspect "$1" >/dev/null 2>&1; }
ips() { docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' "$1"; }
jaringan() { docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$1" | sed '/^$/d'; }

{
  echo "BUKTI PEMINDAIAN PORT R-STAY - ${LABEL^^}"
  echo "Waktu (UTC): $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "Port yang diperiksa: ${PORTS}"

  echo; echo "== 1. docker ps (kolom PORTS: 'alamat:port->' berarti dipublikasikan ke host) =="
  docker ps --filter name=rstay- --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'

  echo; echo "== 2. Port yang sedang didengarkan di host =="
  if command -v ss >/dev/null 2>&1; then
    ss -tulnp | grep -E ':(22|80|443|3000|3100|5432|9200)\b' || echo "(tidak ada)"
  else
    # Windows tidak punya ss; padanannya netstat + tasklist
    netstat -ano -p TCP | tr -d '\r' | grep LISTENING | grep -E ':(22|80|443|3000|3100|5432|9200) ' |
      while read -r proto lokal _ _ pid; do
        nama=$(tasklist /FI "PID eq ${pid}" /FO CSV /NH 2>/dev/null | head -1 | cut -d'"' -f2)
        printf '%-5s %-24s PID %-7s %s\n' "$proto" "$lokal" "$pid" "$nama"
      done || echo "(tidak ada)"
  fi

  if netstat -an 2>/dev/null | grep -i LISTEN | grep -qE '[:.]5432[[:space:]]' &&
    ! docker port rstay-db 2>/dev/null | grep -q 5432; then
    echo "Catatan: 5432 didengarkan PostgreSQL bawaan laptop, bukan container rstay-db"
    echo "(rstay-db tidak punya pemetaan 'alamat:port->' pada bagian 1)."
  fi

  echo; echo "== 3. nmap dari luar jaringan aplikasi ke host (host.docker.internal) =="
  docker run --rm --add-host=host.docker.internal:host-gateway "$NMAP_IMAGE" \
    -Pn -sT -sV --version-light -p "$PORTS" host.docker.internal 2>&1 | tr -d '\r' |
    grep -vE '^SF|unrecognized despite|^Service detection|^$'

  for net in $(for c in $KONTAINER; do ada "$c" && jaringan "$c"; done | sort -u); do
    echo; echo "== 4. nmap dari dalam jaringan '${net}' =="
    for c in $KONTAINER; do
      ada "$c" || continue
      for ip in $(ips "$c"); do
        echo "-- target ${c} (${ip})"
        docker run --rm --network "$net" "$NMAP_IMAGE" -Pn -sT --max-retries 1 --host-timeout 60s \
          -p "$PORTS" "$ip" 2>&1 | grep -E '^[0-9]+/tcp|All .* ports|timeout|unreachable' || true
      done
    done
  done
} | tee "$OUT"
