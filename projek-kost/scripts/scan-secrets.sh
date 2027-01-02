#!/usr/bin/env bash
# Audit secrets: gitleaks pada seluruh riwayat Git + pemeriksaan berkas & fallback hardcoded.
# Pemakaian: bash scripts/scan-secrets.sh     Hasil: security/evidence/scans/secrets-scan-report.txt
# Nilai secret selalu disamarkan (--redact).
set -euo pipefail
export MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
PROYEK="$(basename "$PWD")"
ROOT="$(git rev-parse --show-toplevel)"
OUT="security/evidence/scans/secrets-scan-report.txt"
CATATAN="security/evidence/scans/secrets-triage.txt"
STATUS=0

gitleaks() { # $1 = argumen tambahan
  docker run --rm -v "${ROOT}:/repo:ro" zricethezav/gitleaks:latest detect --source /repo \
    --log-opts="--all" --redact --no-banner --no-color -v "$@" 2>&1 |
    grep -E '^(RuleID|File|Line|Commit|Fingerprint):|commits scanned|leaks found|no leaks|ERR|FTL' || true
}

{
  echo "LAPORAN AUDIT SECRETS R-STAY"
  echo "Waktu (UTC) : $(date -u '+%Y-%m-%d %H:%M:%S')"
  echo "Alat        : gitleaks $(docker run --rm zricethezav/gitleaks:latest version)"
  echo "Cakupan     : seluruh branch & tag (--log-opts=--all), $(git rev-list --all --count) commit (commit merge tidak punya diff sendiri)"

  echo; echo "== 1. Pemindaian mentah (aturan bawaan, tanpa pengecualian) =="
  gitleaks --gitleaks-ignore-path /tmp

  echo; echo "== 2. Triase temuan =="
  cat "$CATATAN"

  echo; echo "== 3. Pemindaian dengan .gitleaks.toml (pengecualian hasil triase) =="
  HASIL="$(gitleaks --config "/repo/${PROYEK}/.gitleaks.toml" --gitleaks-ignore-path "/repo/${PROYEK}")"
  echo "$HASIL"

  echo; echo "== 4. Berkas .env / private key yang pernah masuk riwayat Git =="
  git log --all --format= --name-only --diff-filter=A | sort -u |
    grep -iE '(^|/)\.env|\.(pem|key|crt|p12|pfx|jks)$|id_(rsa|ed25519)' | grep -v '\.env\.example$' || echo "Tidak ada (hanya .env.example tanpa nilai rahasia nyata)."

  echo; echo "== 5. Fallback secret hardcoded di kode saat ini (process.env.X || 'nilai') =="
  grep -rnE "process\.env\.[A-Z_]*(SECRET|KEY|PEPPER|PASSWORD|TOKEN)[A-Z_]*\s*(\|\||\?\?)\s*['\"][^'\"]+" \
    actions app components lib prisma proxy.ts --include='*.ts' --include='*.tsx' --include='*.js' || echo "Tidak ada."

  echo; echo "== 6. Berkas rahasia lokal diabaikan Git =="
  git check-ignore -v .env infra/tls/certs/rstay.key infra/tls/certs/rstay.crt backups/contoh.tar.enc

  echo; echo "== Kesimpulan =="
  if grep -q 'no leaks found' <<<"$HASIL"; then echo "BERSIH: tidak ada temuan terbuka. Satu kunci lama di riwayat sudah dirotasi (lihat bagian 2)."
  else echo "BELUM BERSIH: masih ada temuan terbuka pada bagian 3."; STATUS=1; fi
  exit $STATUS
} | tee "$OUT"
