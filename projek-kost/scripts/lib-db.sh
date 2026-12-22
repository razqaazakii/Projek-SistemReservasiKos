# Fungsi bersama untuk backup-db.sh, restore-db.sh, dan restore-drill.sh (di-source, bukan dijalankan).
export MSYS_NO_PATHCONV=1
DB_CONTAINER="${DB_CONTAINER:-rstay-db}"
WEB_CONTAINER="${WEB_CONTAINER:-rstay-web}"
TABEL=(User Room Reservation Penghuni)

gagal() { echo "GALAT: $*" >&2; exit 1; }

# Kunci dibaca dari environment; jika kosong, dari satu baris BACKUP_ENCRYPTION_KEY di ENV_FILE (bawaan .env)
muat_kunci_backup() {
  local berkas="${ENV_FILE:-.env}"
  if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" && -f "$berkas" ]]; then
    BACKUP_ENCRYPTION_KEY="$(sed -n 's/^BACKUP_ENCRYPTION_KEY=//p' "$berkas" | tail -1 | tr -d "\r\"'")"
  fi
  [[ "${BACKUP_ENCRYPTION_KEY:-}" =~ ^[0-9a-fA-F]{64}$ ]] ||
    gagal "BACKUP_ENCRYPTION_KEY belum disetel atau bukan 64 karakter hex (npm run generate:key)."
  export BACKUP_ENCRYPTION_KEY
}

# AES-256-CBC + PBKDF2. Kunci lewat environment, sehingga tidak terlihat di daftar proses.
OPSI_ENKRIPSI=(-aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -salt -pass env:BACKUP_ENCRYPTION_KEY)

# Nama pengguna & database diambil dari environment container db
db_sh() { docker exec -i "$DB_CONTAINER" sh -c "$1"; }
db_sql() { db_sh 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At' <<<"$1"; }

# Satu baris per tabel: nama|jumlah record|SHA-256 seluruh isi baris (urut id)
sidik_jari() {
  local t
  for t in "${TABEL[@]}"; do
    db_sql "SELECT '${t}', count(*), encode(sha256(convert_to(coalesce(string_agg(x::text, E'\n' ORDER BY x.id), ''), 'UTF8')), 'hex') FROM \"${t}\" x;"
  done
}
