# Atribusi Pihak Ketiga

Daftar pustaka, layanan, aset, dan referensi yang dipakai R-Stay. Versi pustaka diambil dari `node_modules` pada 30 Desember 2026. Daftar lengkap termasuk pustaka turunannya ada di `package-lock.json`.

## 1. Pustaka aplikasi

| Pustaka | Versi | Lisensi | Kegunaan |
| :--- | :--- | :--- | :--- |
| next | 16.4.6 | MIT | Kerangka aplikasi |
| react, react-dom | 19.3.0 | MIT | Antarmuka |
| @prisma/client, @prisma/adapter-pg | 7.10.1 | Apache-2.0 | Akses database |
| pg | 8.23.1 | MIT | Koneksi PostgreSQL |
| zod | 3.25.76 | MIT | Validasi masukan |
| react-hook-form | 7.91.0 | MIT | Formulir |
| @hookform/resolvers | 3.10.0 | MIT | Penghubung formulir dan Zod |
| bcryptjs | 3.0.3 | BSD-3-Clause | Membaca hash sandi lama |
| lucide-react | 1.55.0 | ISC | Ikon |
| server-only | 0.0.1 | MIT | Mencegah kode server masuk ke browser |

Kriptografi memakai modul bawaan Node.js (`node:crypto`, berbasis OpenSSL). Tidak ada algoritma yang ditulis sendiri.

## 2. Pustaka pengembangan dan pengujian

| Pustaka | Versi | Lisensi |
| :--- | :--- | :--- |
| typescript | 5.9.3 | Apache-2.0 |
| prisma | 7.10.1 | Apache-2.0 |
| @playwright/test | 1.66.1 | Apache-2.0 |
| vitest, @vitest/coverage-v8 | 4.1.12 | MIT |
| jest | 30.5.2 | MIT |
| vite | 8.4.1 | MIT |
| vite-tsconfig-paths | 6.1.1 | MIT |
| tailwindcss, @tailwindcss/turbopack | 4.3.3 | MIT |
| eslint | 9.39.5 | MIT |
| eslint-config-next | 16.4.6 | MIT |
| tsx | 4.23.15 | MIT |
| dotenv-cli | 11.1.0 | MIT |
| @types/* | Lihat `package-lock.json` | MIT |

## 3. Pustaka turunan dengan syarat khusus

| Pustaka | Lisensi | Keterangan |
| :--- | :--- | :--- |
| sharp (`@img/sharp-libvips-*`) | LGPL-3.0-or-later | Ikut dalam image Docker lewat Next.js, tidak diubah |
| caniuse-lite | CC-BY-4.0 | Data dukungan browser dari caniuse.com |
| lightningcss, axe-core | MPL-2.0 | Hanya saat pengembangan, tidak diubah |
| elkjs | EPL-2.0 | Hanya saat pengembangan, tidak diubah |

## 4. Perangkat lunak server

| Perangkat lunak | Lisensi |
| :--- | :--- |
| Node.js (`node:22-alpine`) | MIT |
| PostgreSQL (`postgres:16-alpine`) | PostgreSQL License |
| Nginx (`nginx:1.30-alpine`) | BSD-2-Clause |

## 5. Layanan dan data

| Layanan | Ketentuan | Kegunaan |
| :--- | :--- | :--- |
| OpenStreetMap Nominatim | Data © kontributor OpenStreetMap, ODbL | Mencari lokasi kos |
| Open-Meteo | Data CC BY 4.0 | Cuaca |

## 6. Aset

| Aset | Sumber | Lisensi |
| :--- | :--- | :--- |
| Font Poppins | Google Fonts | SIL Open Font License 1.1 |
| Foto kamar | Unsplash (6 foto, `images.unsplash.com`) | Unsplash License |
| `public/rstay-exterior.png` | Dibuat penyusun dengan Google Antigravity (13 Oktober 2026 atau sebelumnya). Bukan foto kos yang sebenarnya | Mengikuti ketentuan layanan Google Antigravity |
| `public/file.svg`, `globe.svg`, `window.svg` | Bawaan `create-next-app` | MIT |

## 7. Standar dan referensi

| Referensi | Dipakai untuk |
| :--- | :--- |
| FIPS 197, NIST SP 800-38D | AES-256-GCM |
| FIPS 180-4, RFC 2104 | SHA-256 dan HMAC |
| RFC 7914 | scrypt |
| RFC 8018 | PBKDF2 |
| RFC 8032 | Ed25519 |
| RFC 9457 | Format galat API |
| OWASP Top 10:2025, WSTG 4.2, Password Storage Cheat Sheet | Kontrol dan pengujian keamanan |
| MITRE ATT&CK v20.2 | Pemetaan skenario serangan |
| CVSS v3.1 | Penilaian tingkat celah |

## 8. Penggunaan AI

Alat AI, bagian yang dibantu, dan cara memeriksanya dicatat di [AI_LOG.md](AI_LOG.md).
