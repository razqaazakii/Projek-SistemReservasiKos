#!/usr/bin/env bash
# Verifikasi TLS rstay-proxy lewat container: openssl s_client, nmap ssl-enum-ciphers, testssl.sh.
# Pemakaian: bash scripts/verify-tls.sh     Hasil: security/evidence/scans/tls-scan-report.txt
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
OUT="security/evidence/scans/tls-scan-report.txt"
NET="$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' rstay-proxy)"
TARGET="rstay-proxy"
d() { docker run --rm --network "$NET" "$@" 2>&1 | tr -d '\r'; }

{
  echo "LAPORAN VERIFIKASI TLS R-STAY"
  echo "Waktu (UTC): $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "Target     : ${TARGET}:443 (nginx $(docker exec rstay-proxy nginx -v 2>&1 | cut -d/ -f2))"

  echo; echo "== 1. openssl s_client per versi protokol =="
  # SECLEVEL=0 agar klien benar-benar menawarkan TLS lama; penolakan berarti berasal dari server
  d --entrypoint sh alpine/openssl -c '
    openssl version
    for v in tls1 tls1_1 tls1_2 tls1_3; do
      o=$(echo | openssl s_client -connect '"$TARGET"':443 -$v -cipher "ALL:@SECLEVEL=0" 2>&1)
      c=$(echo "$o" | sed -n "s/^New, \(TLS[^,]*\), Cipher is \(.*\)/\1 \2/p" | head -1)
      if [ -n "$c" ]; then echo "$v: DITERIMA ($c)"
      else echo "$v: DITOLAK ($(echo "$o" | grep -oE "alert [a-z ]+|no protocols available|unsupported protocol" | head -1))"; fi
    done'

  echo; echo "== 2. nmap --script ssl-enum-ciphers =="
  d instrumentisto/nmap:latest -Pn -p 443 --script ssl-enum-ciphers "$TARGET" | grep -vE '^$|^Starting|^Nmap done'

  echo; echo "== 3. testssl.sh (protokol, kategori cipher, forward secrecy, header, kerentanan) =="
  d ghcr.io/testssl/testssl.sh:latest --quiet --color 0 --warnings off -p -s -f -h -U "https://${TARGET}" || true

  echo; echo "== 4. Redirect dan header dari sisi host =="
  curl -sI http://localhost/rooms?uji=1 | tr -d '\r' | grep -iE '^HTTP|^location'
  curl -skI https://localhost/rooms | tr -d '\r' | grep -iE '^HTTP|^strict|^x-|^referrer|^server'
} | tee "$OUT"
