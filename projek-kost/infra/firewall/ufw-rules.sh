#!/usr/bin/env bash
# Kebijakan firewall host R-Stay: tolak semua koneksi masuk kecuali 80/tcp dan 443/tcp.
# Untuk Linux/WSL: sudo bash infra/firewall/ufw-rules.sh
#
# PENTING
# - Server jarak jauh: setel ALLOW_SSH_FROM=<ip-admin> agar akses SSH Anda tidak ikut terputus.
# - Port yang dipublikasikan Docker ('ports:') melewati rantai DOCKER, bukan aturan INPUT milik ufw.
#   Karena itu 3000 dan 5432 ditutup di docker-compose.yml (tanpa 'ports'); ufw adalah lapisan
#   tambahan untuk layanan lain di host.
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Jalankan dengan sudo/root." >&2; exit 1; }
command -v ufw >/dev/null || { echo "ufw belum terpasang: apt-get install ufw" >&2; exit 1; }

ufw default deny incoming
ufw default allow outgoing
ufw allow 80/tcp comment 'R-Stay: redirect ke HTTPS'
ufw allow 443/tcp comment 'R-Stay: HTTPS'
if [[ -n "${ALLOW_SSH_FROM:-}" ]]; then
  ufw allow from "$ALLOW_SSH_FROM" to any port 22 proto tcp comment 'SSH admin'
fi
ufw --force enable
ufw status verbose
