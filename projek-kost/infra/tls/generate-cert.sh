#!/usr/bin/env bash
# Membuat sertifikat TLS self-signed (ECDSA P-256) untuk demo lokal.
# Pemakaian: bash infra/tls/generate-cert.sh [--force]
# Hasil    : infra/tls/certs/rstay.crt dan rstay.key (keduanya diabaikan Git)
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)/certs"
DAYS="${CERT_DAYS:-90}"
mkdir -p "$DIR"
cd "$DIR"

if [[ -f rstay.key && "${1:-}" != "--force" ]]; then
  echo "Sertifikat sudah ada di ${DIR}. Pakai --force untuk membuat ulang (rotasi)." >&2
  exit 1
fi

CONF="$(mktemp)"
trap 'rm -f "$CONF"' EXIT
cat > "$CONF" <<'CNF'
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = rstay.localhost
O = R-Stay (demo lokal)
[ext]
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:rstay.localhost, DNS:localhost, DNS:rstay-proxy, IP:127.0.0.1
CNF

umask 077
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -sha256 \
  -days "$DAYS" -config "$CONF" -keyout rstay.key -out rstay.crt 2>/dev/null
chmod 600 rstay.key
chmod 644 rstay.crt
openssl x509 -in rstay.crt -noout -subject -dates -ext subjectAltName
