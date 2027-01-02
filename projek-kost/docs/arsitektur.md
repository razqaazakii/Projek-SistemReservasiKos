# Arsitektur Sistem R-Stay (`v1.0`)

Dokumen ini menjelaskan susunan komponen R-Stay, keputusan rancangan utama, dan kontrak antarmuka antara Web, API, basis data, modul kriptografi, layanan eksternal, dan kontainer Docker. Rincian keputusan kriptografi ada di [KEPUTUSAN.md](../KEPUTUSAN.md), kontrak API lengkap di [openapi.yaml](api/openapi.yaml), dan susunan folder di [folder-structure.md](folder-structure.md).

## 1. Gambaran Umum

R-Stay adalah aplikasi web monolit berbasis **Next.js 16 (App Router) + React 19**. Halaman, Server Actions, dan REST API berjalan dalam satu proses Node.js. Data disimpan di **PostgreSQL 16** melalui **Prisma 7**. Di produksi lokal, aplikasi dijalankan dengan Docker Compose di belakang reverse proxy **Nginx** yang menangani TLS.

```mermaid
flowchart LR
    U[Browser pengguna] -- HTTPS 443 --> P[Nginx proxy<br/>rstay-proxy]
    U -. HTTP 80 → 301 .-> P
    subgraph edge [rstay-edge-net]
        P -- HTTP 3000 --> W[Next.js web<br/>rstay-web]
    end
    subgraph data [rstay-data-net · internal]
        W -- Prisma / TCP 5432 --> D[(PostgreSQL<br/>rstay-db)]
    end
    W -- HTTPS keluar --> N[OpenStreetMap Nominatim]
    W -- HTTPS keluar --> M[Open-Meteo]
    P -. log .-> L[rstay-log<br/>deteksi]
    W -. log .-> L
    D -. log .-> L
```

## 2. Komponen dan Tanggung Jawab

| Lapisan | Lokasi | Tanggung Jawab |
| :--- | :--- | :--- |
| Antarmuka | `app/`, `components/` | Halaman katalog, detail kamar, booking, dasbor pengelola, profil. Komponen server mengambil data langsung; komponen klien hanya untuk interaksi formulir. |
| Penjaga rute | `proxy.ts` | Memeriksa cookie sesi sebelum halaman `/katalog/*`, `/dashboard/*`, dan `/profile` dirender; peran selain `ADMIN` dialihkan dari halaman pengelola. |
| Server Actions | `actions/` | Titik masuk mutasi dari formulir (kamar, reservasi, ulasan, akun). Setiap aksi membaca sesi dan peran di server. |
| REST API v1 | `app/api/v1/` | Kontrak JSON untuk klien lain dan pengujian. Galat memakai Problem Details RFC 9457. |
| Aturan bisnis | `lib/services/` | Satu implementasi aturan reservasi, ketersediaan kamar, dan ulasan yang dipakai bersama oleh Server Actions dan REST API. |
| Validasi | `lib/validations/` | Skema Zod 3 untuk formulir dan API. |
| Sesi & autentikasi | `lib/session.ts`, `lib/password.ts`, `lib/login*.ts`, `lib/api/auth.ts` | Cookie sesi HMAC, hash scrypt, penahanan login, penjaga `wajibLoginApi`/`wajibAdminApi`. |
| Kriptografi data | `lib/crypto_core.js`, `lib/pii.ts`, `lib/crypto/` | AES-256-GCM untuk catatan dan data pribadi, tanda tangan Ed25519 untuk bukti reservasi, siklus hidup kunci. |
| Log keamanan | `lib/security-logger.ts`, `infra/logging/` | Log JSON terstruktur dan mesin deteksi aturan. |
| Layanan eksternal | `lib/external/weather.ts`, `app/api/v1/external/geocode/` | Cuaca kampus dan verifikasi lokasi. |
| Infrastruktur | `docker-compose.yml`, `infra/` | Kontainer, jaringan, TLS, firewall, deteksi log. |

## 3. Kontrak Antarmuka

### 3.1 Web ↔ API (Browser ke Server)
| Aspek | Kontrak |
| :--- | :--- |
| Transport | HTTPS lewat Nginx; HTTP dialihkan 301 ke HTTPS. |
| Identitas | Cookie `sesi` (`HttpOnly`, `SameSite=Lax`, `Secure` di produksi) berisi token bertanda tangan HMAC-SHA256. Klien tidak pernah mengirim `userId` atau `role`; keduanya dibaca dari database di setiap permintaan. |
| Mutasi dari formulir | Server Actions (`actions/*.ts`) mengembalikan `ActionResponse { success, message, errors? }`. |
| Mutasi dan bacaan via REST | `/api/v1/*` sesuai [openapi.yaml](api/openapi.yaml) versi `1.0.0`. |
| Kode status | `400` parameter/ID tidak valid, `401` belum login, `403` peran atau kepemilikan salah, `404` tidak ada, `409` konflik aturan bisnis, `422` isi body tidak lolos validasi, `429` batas laju Nginx. |
| Format galat | `application/problem+json` (RFC 9457) dengan `type`, `title`, `status`, `detail`, dan `errors` per kolom bila ada. |

### 3.2 API ↔ Basis Data
| Aspek | Kontrak |
| :--- | :--- |
| Akses | Hanya melalui Prisma Client (`lib/prisma.ts`); tidak ada SQL mentah dari input pengguna. Kueri mentah yang ada (`FOR UPDATE`) memakai parameter terikat. |
| Skema | 3NF: `User`, `Room`, `Reservation`, `Penghuni`, `Review`, serta tabel pendukung `SigningKey`, `RevokedSession`, `LoginThrottle` ([schema.prisma](../prisma/schema.prisma)). |
| Integritas di database | Enum `ReservationStatus`, indeks unik `Review(userId, roomId)`, `CHECK` rating 1–5, dan foreign key `ON DELETE CASCADE`. |
| Konkurensi | Mutasi reservasi berjalan dalam transaksi yang mengunci baris kamar (`SELECT … FOR UPDATE`), sehingga dua pemesanan bersamaan diproses bergantian. |
| Perubahan skema | Hanya lewat migrasi di `prisma/migrations/` (`prisma migrate deploy`); migrasi yang memindahkan data ditulis manual. |
| Data sensitif | Kolom catatan reservasi, NIK, dan catatan penghuni disimpan sebagai ciphertext AES-256-GCM; hash kata sandi tidak pernah dikembalikan dalam respons. |

### 3.3 Aplikasi ↔ Modul Kriptografi
| Fungsi | Modul | Mekanisme | Kunci |
| :--- | :--- | :--- | :--- |
| Hash kata sandi | `lib/password.ts` | scrypt (`N=2^15, r=8, p=3`), salt 16 byte | — |
| Sesi | `lib/session.ts` | HMAC-SHA256, daftar sesi dicabut di PostgreSQL | `SESSION_SECRET` |
| Enkripsi catatan & PII | `lib/crypto_core.js`, `lib/pii.ts` | AES-256-GCM, IV 12 byte acak, AAD berisi nama kolom dan pemilik | `PRODUCT_ENCRYPTION_KEY` |
| Bukti reservasi | `lib/crypto/receipt-signature.ts` | Tanda tangan Ed25519 | `RECEIPT_SIGNING_PRIVATE_KEY` / tabel `SigningKey` |
| Rotasi & pencabutan kunci | `lib/crypto/key-manager.ts` | Status `active` → `retired`/`revoked`, kunci privat terenkripsi | `PRODUCT_ENCRYPTION_KEY` |
| Penyamaran email di log | `lib/security-logger.ts` | HMAC-SHA256 | `CRYPTO_PEPPER` |
| Backup | `scripts/backup-db.sh` | AES-256-CBC + PBKDF2, checksum | `BACKUP_ENCRYPTION_KEY` |

Seluruh modul bersifat **gagal tertutup**: kunci yang hilang atau salah format menghentikan operasi, dan ciphertext atau tanda tangan yang rusak ditolak, bukan ditampilkan.

### 3.4 Aplikasi ↔ Layanan Eksternal
| Layanan | Dipakai untuk | Kontrak dan penanganan kegagalan |
| :--- | :--- | :--- |
| OpenStreetMap Nominatim | Verifikasi lokasi kamar (`GET /api/v1/external/geocode`) | Host dikunci ke `nominatim.openstreetmap.org`, timeout 8 detik, galat dipetakan ke `404`/`502`/`504`. |
| Open-Meteo | Kartu cuaca kampus di katalog (`GET /api/v1/cuaca`) | URL dari `CUACA_API_URL`, timeout 3 detik, respons divalidasi Zod. Gagal mengembalikan `503`, dan katalog tetap tampil. |

Layanan eksternal tidak pernah menerima data pribadi pengguna.

### 3.5 Kontainer Docker
| Kontainer | Image | Jaringan | Port ke host | Pengerasan |
| :--- | :--- | :--- | :--- | :--- |
| `rstay-proxy` | `nginx:1.30-alpine` | `rstay-edge-net` | 80 (redirect), 443 | read-only, `cap_drop: ALL`, TLS 1.2/1.3, batas laju |
| `rstay-web` | Build dari `Dockerfile` | `rstay-edge-net`, `rstay-data-net` | tidak ada (`expose: 3000`) | pengguna non-root `nextjs` |
| `rstay-db` | `postgres:16-alpine` | `rstay-data-net` (internal) | tidak ada (`expose: 5432`) | `cap_drop: ALL`, tidak terjangkau dari luar |
| `rstay-log` | Build dari `infra/logging` | tanpa jaringan (`network_mode: none`) | tidak ada | read-only, membaca volume log |
| `setup` (profil) | Tahap `builder` | `rstay-data-net` | tidak ada | dijalankan sekali untuk migrasi dan seed |

`rstay-data-net` ditandai `internal`, sehingga basis data tidak punya jalur ke internet maupun ke host.

## 4. Keputusan Rancangan

| Keputusan | Alternatif yang dipertimbangkan | Alasan |
| :--- | :--- | :--- |
| Monolit Next.js (halaman, Server Actions, dan API dalam satu aplikasi) | Frontend dan backend terpisah | Produk dikerjakan satu orang; satu basis kode dan satu deployment lebih mudah dirawat, sementara aturan bisnis tetap dipisah di `lib/services/`. |
| Server Actions dan REST API berbagi `lib/services/` | Logika ditulis ulang di setiap titik masuk | Aturan harga, transisi status, dan ulasan dijamin sama di kedua jalur. |
| Sesi cookie HMAC buatan sendiri | Auth.js, Better Auth, JWT di `localStorage` | Dosen membebaskan pustaka; sesi HMAC cukup kecil untuk diaudit, cookie `HttpOnly` tidak terbaca skrip, dan pencabutan sesi bisa disimpan di PostgreSQL. |
| Peran dibaca dari database setiap permintaan | Peran disimpan di token | Penurunan peran atau penghapusan akun langsung berlaku tanpa menunggu token kedaluwarsa. |
| PostgreSQL + Prisma | MongoDB, SQL mentah | Relasi kamar–reservasi–penghuni bersifat relasional; Prisma memberi tipe TypeScript dan migrasi terkelola. |
| Aturan integritas juga di database (enum, unik, CHECK) | Hanya validasi aplikasi | Data tetap benar walau ada jalur tulis yang lolos dari validasi aplikasi. |
| Nginx sebagai terminasi TLS dan pembatas laju | TLS langsung di Node.js | Konfigurasi TLS dan batas laju terpusat, dan Next.js tidak terekspos langsung. |
| Pemisahan jaringan edge/data | Satu jaringan bersama | Basis data hanya bisa dijangkau aplikasi web. |

## 5. Contoh Alur: Pengajuan Reservasi

1. Penyewa mengirim formulir booking. Browser hanya mengirim `roomId`, tanggal mulai, durasi, dan catatan.
2. Server Action atau `POST /api/v1/reservations` membaca cookie `sesi`, memverifikasi HMAC, lalu mengambil peran dari database.
3. Input divalidasi Zod. Isian yang tidak valid dikembalikan dengan `422`.
4. `lib/services/reservation.ts` membuka transaksi, mengunci baris kamar, memeriksa ketersediaan dan duplikat, lalu menghitung `totalPrice` dari harga di database.
5. Catatan dienkripsi AES-256-GCM sebelum disimpan, dan reservasi dibuat berstatus `PENDING`.
6. Bukti reservasi ditandatangani Ed25519 dan dikembalikan ke penyewa. Kejadian dicatat di log keamanan.
