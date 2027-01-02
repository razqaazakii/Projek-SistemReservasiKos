#!/usr/bin/env bash
# Uji pemulihan: sidik jari data -> backup -> hapus database -> restore (diukur) -> verifikasi.
# MENGHAPUS database pada DB_CONTAINER. Jalankan hanya pada data uji.
# Pemakaian: bash scripts/restore-drill.sh --yes      Hasil: security/evidence/scans/restore-drill.log
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/lib-db.sh
[[ "${1:-}" == "--yes" ]] || gagal "Uji ini menghapus database ${DB_CONTAINER}. Tambahkan --yes untuk melanjutkan."
muat_kunci_backup

URL="${APP_URL:-https://localhost}"
waktu() { date -u '+%Y-%m-%d %H:%M:%S UTC'; }
# API kamar memakai database tanpa data cadangan, jadi gagal bila database hilang
cek_app() { curl -sk -o /dev/null -w '%{http_code}' --max-time 20 "${URL}/api/v1/rooms" || true; }

jalankan() {
  echo "UJI PEMULIHAN BACKUP R-STAY"
  echo "Mulai: $(waktu)"
  echo; echo "== 1. Kondisi awal (tabel|jumlah|SHA-256 isi) =="
  local awal akhir arsip mulai selesai
  awal="$(sidik_jari)"; echo "$awal"
  echo "GET /api/v1/rooms -> HTTP $(cek_app)"

  echo; echo "== 2. Backup terenkripsi =="
  bash scripts/backup-db.sh
  arsip="$(ls -1t backups/*.tar.enc | head -1)"
  echo "16 byte pertama arsip: $(head -c 16 "$arsip" | od -An -c | tr -s ' ')"
  (cd backups && sha256sum -c "$(basename "$arsip").sha256")

  echo; echo "== 3. Uji penolakan (database tidak boleh berubah) =="
  echo "- kunci salah:"
  BACKUP_ENCRYPTION_KEY="$(openssl rand -hex 32)" bash scripts/restore-db.sh "$arsip" --yes 2>&1 | tail -1 || true
  echo "- arsip diubah 1 byte:"
  cp "$arsip" backups/uji-rusak.tar.enc
  sed "s/$(basename "$arsip")/uji-rusak.tar.enc/" "${arsip}.sha256" > backups/uji-rusak.tar.enc.sha256
  printf 'X' | dd of=backups/uji-rusak.tar.enc bs=1 seek=500 conv=notrunc 2>/dev/null
  bash scripts/restore-db.sh backups/uji-rusak.tar.enc --yes 2>&1 | tail -1 || true
  rm -f backups/uji-rusak.tar.enc backups/uji-rusak.tar.enc.sha256
  [[ "$(sidik_jari)" == "$awal" ]] && echo "Data tetap utuh setelah kedua penolakan."

  echo; echo "== 4. Simulasi bencana: DROP DATABASE =="
  db_sh 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d template1 -v db="$POSTGRES_DB"' <<<'DROP DATABASE :"db" WITH (FORCE);'
  echo "Waktu kerusakan: $(waktu)"
  echo "GET /api/v1/rooms -> HTTP $(cek_app)"

  echo; echo "== 5. Restore =="
  echo "Mulai  : $(waktu)"; mulai=$(date +%s%N)
  bash scripts/restore-db.sh "$arsip" --yes
  selesai=$(date +%s%N); echo "Selesai: $(waktu)"
  echo "Durasi : $(( (selesai - mulai) / 1000000 )) ms"

  echo; echo "== 6. Verifikasi (tabel|jumlah|SHA-256 isi) =="
  akhir="$(sidik_jari)"; echo "$akhir"
  echo "GET /api/v1/rooms -> HTTP $(cek_app)"
  if [[ "$akhir" == "$awal" ]]; then echo "HASIL: LULUS, jumlah record dan hash keempat tabel identik."
  else echo "HASIL: GAGAL, data berbeda."; return 1; fi
}
jalankan 2>&1 | tee security/evidence/scans/restore-drill.log
