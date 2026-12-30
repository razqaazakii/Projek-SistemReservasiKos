# Susunan Folder

| Folder | Isi |
| :--- | :--- |
| `app/` | Halaman dan API (`app/api/v1`) |
| `actions/` | Server Actions yang dipanggil formulir |
| `components/` | Komponen tampilan, dikelompokkan per fitur |
| `lib/services/` | Aturan bisnis kamar dan reservasi |
| `lib/validations/` | Skema Zod untuk formulir dan API (`api.ts`) |
| `lib/external/` | Layanan luar (cuaca) |
| `lib/crypto/`, `lib/crypto_core.js` | Tanda tangan Ed25519 dan enkripsi AES-256-GCM |
| `prisma/` | Skema, migrasi, dan data awal |
| `infra/` | Nginx, TLS, firewall, serta deteksi log (`infra/logging`) |
| `scripts/` | Skrip backup, uji keamanan, dan pemeliharaan |
| `tests/`, `__tests__/`, `e2e/` | Tes Vitest, tes kriptografi Jest, dan tes browser Playwright |
| `security/` | Dokumen keamanan. Hasil uji dan log ada di `security/evidence/` |
| `docs/` | Kontrak API, laporan praktikum, evaluasi, dan bukti uji |
| `assets/` | Gambar untuk README dan laporan praktikum |

## Nama lama dan nama baru

Diganti pada 28 Desember 2026. Laporan praktikum, `AI_LOG.md`, `EVALUASI.md`, dan bukti uji lama masih menyebut nama lama. Tag yang sudah dirilis tidak berubah.

| Nama lama | Nama baru |
| :--- | :--- |
| `docs/bukti/` | `docs/evidence/` |
| `docs/evaluasi/` | `docs/evaluation/`, lalu dikembalikan ke `docs/evaluasi/` pada 30 Desember 2026 sesuai nama yang diminta tugas PAW |
| `docs/laporan-final/bukti/` | `docs/final-report/evidence/` |
| `docs/laporan-final/` | `docs/final-report/` |
| `security/bukti-deteksi/` | `security/evidence/detection/` |
| `security/bukti-insiden/` | `security/evidence/incident/` |
| `security/*.txt, security/*.log` | `security/evidence/scans/` |
| `components/FormUlasan.tsx` | `components/reviews/ReviewForm.tsx` |
| `components/KartuCuaca.tsx` | `components/weather/WeatherCard.tsx` |
| `components/rooms/CekLokasiPeta.tsx` | `components/rooms/RoomLocationMap.tsx` |
| `components/rooms/KatalogKamarClient.tsx` | `components/rooms/RoomCatalog.tsx` |
| `docs/evaluasi/lighthouse-hasil.csv` | `docs/evaluasi/lighthouse-results.csv` |
| `e2e/akses.spec.ts` | `e2e/access.spec.ts` |
| `e2e/kamar.spec.ts` | `e2e/rooms.spec.ts` |
| `infra/logging/aturan/aktif.json` | `infra/logging/rules/active.json` |
| `infra/logging/aturan/awal.json` | `infra/logging/rules/initial.json` |
| `infra/logging/deteksi.test.mjs` | `infra/logging/detection.test.mjs` |
| `infra/logging/mesin-deteksi.mjs` | `infra/logging/detection-engine.mjs` |
| `infra/logging/normalisasi.mjs` | `infra/logging/normalizer.mjs` |
| `infra/logging/pengumpul.mjs` | `infra/logging/collector.mjs` |
| `infra/logging/putar-ulang.mjs` | `infra/logging/replay.mjs` |
| `lib/auth.ts` | `lib/auth-client.ts` |
| `lib/eksternal/cuaca.ts` | `lib/external/weather.ts` |
| `lib/kamar-sync.ts` | `lib/services/room-availability.ts` |
| `lib/kunci-login.ts` | `lib/login-lock.ts` |
| `lib/layanan/kamar.ts` | `lib/services/room.ts` |
| `lib/layanan/reservasi.ts` | `lib/services/reservation.ts` |
| `lib/skema.ts` | `lib/validations/api.ts` |
| `lib/tanggal.ts` | `lib/date.ts` |
| `notes/modul-09-bukti.md` | `docs/evidence/modul-09-bukti.md` |
| `tests/actions/kamar-actions.test.ts` | `tests/actions/room-actions.test.ts` |
| `tests/api/aturan-reservasi.test.ts` | `tests/api/reservation-rules.test.ts` |
| `tests/api/batas-login.test.ts` | `tests/api/login-limit.test.ts` |
| `tests/api/cuaca.test.ts` | `tests/api/weather.test.ts` |
| `tests/api/kamar-id.test.ts` | `tests/api/room-by-id.test.ts` |
| `tests/api/kamar.test.ts` | `tests/api/rooms.test.ts` |
| `tests/api/sesi-dan-kepemilikan.test.ts` | `tests/api/session-and-ownership.test.ts` |
| `tests/api/status-bukti.test.ts` | `tests/api/receipt-status.test.ts` |
| `tests/api/upgrade-sandi.test.ts` | `tests/api/password-upgrade.test.ts` |
| `tests/eksternal/cuaca.test.ts` | `tests/external/weather.test.ts` |
| `tests/lib/skema.test.ts` | `tests/lib/api-schema.test.ts` |
| `tests/lib/tanggal.test.ts` | `tests/lib/date.test.ts` |
| `tests/setup/penjaga-db.ts` | `tests/setup/db-guard.ts` |
