#!/usr/bin/env bash
# Bukti sinkronisasi waktu: selisih jam host terhadap NTP, jam tiap container, dan format waktu di log.
# Hasil: security/evidence/scans/time-sync-evidence.txt
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
NTP="${NTP_SERVER:-time.windows.com}"
KONTAINER="rstay-proxy rstay-web rstay-db rstay-log"
{
  echo "BUKTI SINKRONISASI WAKTU R-STAY"
  echo "Waktu (UTC): $(date -u '+%Y-%m-%dT%H:%M:%SZ')"

  echo; echo "== 1. Jam host terhadap server NTP ${NTP} =="
  if command -v w32tm >/dev/null 2>&1; then
    w32tm /stripchart "/computer:${NTP}" /samples:5 /dataonly | tr -d '\r' | sed '/^$/d'
    echo "-- status layanan Windows Time (w32tm /query /status)"
    w32tm /query /status 2>&1 | tr -d '\r' | grep -E 'Leap|Stratum|Last Successful|Source:|error' || true
  else
    timedatectl show -p NTPSynchronized -p Timezone
    command -v chronyc >/dev/null && chronyc tracking
  fi

  echo; echo "== 2. Jam container terhadap host (detik epoch UTC) =="
  printf '%-14s %-10s %-22s %s\n' CONTAINER TZ 'JAM CONTAINER' 'SELISIH KE HOST'
  for c in $KONTAINER; do
    sebelum=$(date +%s)
    isi=$(docker exec "$c" date '+%s %Z %Y-%m-%dT%H:%M:%SZ')
    sesudah=$(date +%s)
    read -r epoch zona iso <<<"$isi"
    # Jam container harus berada di antara jam host sebelum dan sesudah perintah dijalankan
    if ((epoch < sebelum)); then selisih="$((epoch - sebelum)) detik"
    elif ((epoch > sesudah)); then selisih="+$((epoch - sesudah)) detik"
    else selisih="< 1 detik"; fi
    printf '%-14s %-10s %-22s %s\n' "$c" "$zona" "$iso" "$selisih"
  done

  echo; echo "== 3. Satu request dilacak di dua sumber log (request_id sama) =="
  env -u MSYS_NO_PATHCONV curl -sk -o /dev/null "${APP_URL:-https://localhost}/api/v1/reservations"
  sleep 2
  docker exec rstay-log sh -c 'tail -n 200 /log/pusat/events.jsonl' |
    node -e '
      const b = require("fs").readFileSync(0, "utf8").trim().split("\n").map((x) => JSON.parse(x));
      const app = b.filter((x) => x.source === "app" && x.path === "/api/v1/reservations").at(-1);
      for (const x of b.filter((x) => x.request_id === app?.request_id))
        console.log(x.ts, x.source.padEnd(6), x.event.padEnd(14), x.status_code, x.request_id);'

  echo; echo "== 4. Zona waktu PostgreSQL =="
  docker exec rstay-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "SELECT current_setting(\$\$TimeZone\$\$), current_setting(\$\$log_timezone\$\$), to_char(now(), \$\$YYYY-MM-DD\"T\"HH24:MI:SSOF\$\$)"'
} | tee security/evidence/scans/time-sync-evidence.txt
