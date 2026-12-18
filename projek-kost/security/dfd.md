# Diagram Aliran Data (DFD): R-Stay

## 1. Pendahuluan
Dokumen ini memuat Diagram Aliran Data (DFD) Level 0 untuk produk **R-Stay** (`projek-kost`). Diagram memetakan entitas eksternal, batas kepercayaan (*trust boundaries*), proses utama aplikasi Next.js App Router, serta tempat penyimpanan data (*data stores*) di PostgreSQL beserta label **(C)** untuk komponen yang dilindungi mekanisme kriptografi.

## 2. Diagram Aliran Data (DFD)

```mermaid
flowchart TB
    %% Entitas Eksternal
    EE01["EE-01: Penyewa (User PENYEWA)"]
    EE02["EE-02: Admin / Pengelola Kos (User ADMIN)"]

    %% Batas Kepercayaan Publik / Browser
    subgraph TB01["TB-01: Jaringan Publik & Browser Klien (Untrusted)"]
        direction TB
        UI["Antarmuka Next.js (/rooms, /login, /booking, /dashboard, /profile)"]
    end

    %% Zona Tepi
    subgraph TB04["TB-04: Zona Edge Docker rstay-edge-net (satu-satunya port publik: 80, 443)"]
        PR00(["PR-00 (C): Nginx rstay-proxy - Terminasi TLS 1.2/1.3, Redirect 80 ke 443, Batas Laju"])
    end

    %% Batas Kepercayaan Server Aplikasi
    subgraph TB02["TB-02: Server Aplikasi Next.js & Boundary proxy.ts (Trusted App Zone)"]
        direction TB
        PR01(["PR-01: Autentikasi, Sesi HttpOnly HMAC, & Guard proxy.ts (lib/session.ts, actions/auth.ts)"])
        PR02(["PR-02: Katalog, CRUD Kamar, & AEAD AES-256-GCM (actions/room.ts, lib/crypto_core.js)"])
        PR03(["PR-03: Pengajuan Reservasi & Data Penghuni (actions/booking.ts)"])
        ENV[("DS-03 (C): Environment Secrets (.env - SESSION_SECRET, PRODUCT_ENCRYPTION_KEY, DATABASE_URL, BACKUP_ENCRYPTION_KEY)")]
    end

    %% Batas Kepercayaan Basis Data Internal
    subgraph TB03["TB-03: Zona Data Docker rstay-data-net (internal: true, tanpa internet)"]
        direction TB
        DS01[("DS-01 (C): PostgreSQL - Tabel User (Password Hash Bcryptjs Cost 10, Role, e-KYC)")]
        DS02[("DS-02 (C): PostgreSQL - Tabel Room, Reservation, & Penghuni (Catatan AEAD AES-256-GCM)")]
    end

    BK[("DS-04 (C): Arsip Backup AES-256 + SHA-256 (backups/)")]

    subgraph TB05["TB-05: Zona Log (network_mode: none, tanpa port)"]
        PR04(["PR-04: rstay-log - Pengumpul Log & Aturan Deteksi (infra/logging/)"])
        DS05[("DS-05: Log Terpusat (events.jsonl, alerts.jsonl)")]
    end

    %% Aliran Data dari Entitas Eksternal
    EE01 -->|"F01: Kredensial login, form booking, profil"| UI
    EE02 -->|"F02: Kredensial admin, kelola kamar & status reservasi"| UI

    %% Aliran Aplikasi ke Boundary Server
    UI <-->|"F00: HTTPS TLS 1.2/1.3 (443)"| PR00
    PR00 <-->|"F03: Request + Cookie sesi 'sesi' (HttpOnly, SameSite=Lax)"| PR01
    PR00 <-->|"F04: Permintaan katalog & aksi kelola kamar (validasi Zod)"| PR02
    PR00 <-->|"F05: Permintaan reservasi & riwayat sewa (validasi Zod)"| PR03

    %% Aliran Kontrol Akses & Kriptografi Server
    PR01 <-->|"F06: Verifikasi hash Bcrypt & data peran ADMIN/PENYEWA"| DS01
    ENV -->|"F07: Kunci HMAC sesi / kunci enkripsi 256-bit"| PR01
    ENV -->|"F08: PRODUCT_ENCRYPTION_KEY (256-bit)"| PR02
    PR02 <-->|"F09: Cek sesi ADMIN + CRUD kamar & catatan terenkripsi"| DS02
    PR03 <-->|"F10: Cek sesi + baca tarif Room + simpan Reservation/Penghuni"| DS02
    DS01 -->|"F11: pg_dump terenkripsi"| BK
    DS02 -->|"F11: pg_dump terenkripsi"| BK
    ENV -->|"F12: BACKUP_ENCRYPTION_KEY"| BK
    PR00 -->|"F13: Log akses JSON"| PR04
    PR01 -->|"F14: Log keamanan (auth, sesi, akses ditolak)"| PR04
    PR02 -->|"F14: Log keamanan (perubahan data)"| PR04
    PR03 -->|"F14: Log keamanan (perubahan data)"| PR04
    DS01 -->|"F15: Log PostgreSQL"| PR04
    PR04 -->|"F16: Kejadian & peringatan"| DS05
```

## 3. Penjelasan Komponen Diagram

### A. Entitas Eksternal (External Entities)
1. **EE-01 (Penyewa):** Pengguna dengan peran `PENYEWA` yang mendaftar, masuk melalui halaman login, melihat katalog kamar (`/rooms`), mengajukan reservasi (`/booking`), serta memantau profil dan riwayat reservasi miliknya (`/profile`).
2. **EE-02 (Admin / Pengelola Kos):** Pengguna dengan peran `ADMIN` yang mengelola data kamar (`/katalog/tambah`, `/dashboard/penyewa`), menyetujui atau menolak reservasi (`CONFIRMED` / `CANCELLED`), serta mengelola data penghuni.

### B. Batas Kepercayaan (Trust Boundaries)
1. **TB-01 (Jaringan Publik & Browser Klien):** Zona tidak tepercaya (*untrusted*) tempat input pengguna berasal dan berpotensi dicegat atau dimodifikasi sebelum mencapai server.
2. **TB-02 (Server Aplikasi Next.js & `proxy.ts`):** Zona tepercaya aplikasi tempat seluruh validasi skema **Zod v3**, verifikasi cookie sesi **HMAC-SHA256**, penegakan **RBAC/ReBAC**, dan operasi kriptografi dijalankan.
3. **TB-03 (Zona Data `rstay-data-net`):** Zona PostgreSQL dengan `internal: true`. Port `5432` tidak dipublikasikan ke host, tidak terjangkau dari zona edge, dan zona ini tidak punya akses internet.
4. **TB-04 (Zona Edge `rstay-edge-net`):** Menghubungkan `rstay-proxy` dengan `rstay-web`. Hanya proxy yang membuka port ke host. `rstay-web` berada di kedua zona dan menjadi satu-satunya penghubung ke database.
5. **TB-05 (Zona Log):** `rstay-log` tidak punya jaringan. Ia hanya membaca log lewat volume *read-only*, sehingga layanan web yang dibobol tidak bisa menghubunginya.

### C. Proses Utama (Processes)
0. **PR-00 (Reverse Proxy Nginx):** Mengakhiri TLS, mengalihkan HTTP ke HTTPS, menambahkan header keamanan, dan membatasi laju request (`infra/nginx/`). Dari proxy ke web lalu lintasnya HTTP di dalam jaringan Docker.
1. **PR-01 (Autentikasi, Sesi, & Penjaga Rute):** Menangani registrasi dan login (`actions/auth.ts`), pembuatan/verifikasi token sesi cookie `HttpOnly` di `lib/session.ts` + `serverSessionMap`, serta pemblokiran akses rute terlindungi melalui `proxy.ts`.
2. **PR-02 (Katalog, Manajemen Kamar, & Enkripsi Produk):** Menangani tampilan katalog publik serta aksi mutasi kamar (`actions/room.ts`) khusus `ADMIN`, termasuk enkripsi/dekripsi catatan rahasia kamar menggunakan `lib/crypto_core.js`.
3. **PR-03 (Pengajuan Reservasi & Manajemen Penghuni):** Menangani pembuatan reservasi (`actions/booking.ts`) dengan perhitungan `totalPrice` di sisi server dari harga kamar di database serta sinkronisasi data penghuni saat reservasi disetujui (`CONFIRMED`).
4. **PR-04 (Pengumpul Log & Deteksi):** Menyeragamkan log Nginx, aplikasi, dan PostgreSQL, lalu menjalankan RULE-001 sampai RULE-005.

### D. Tempat Penyimpanan Data & Penandaan Kriptografi `(C)`
1. **DS-01 (C) — Tabel `User` (`AST-01`, `AST-03`, `AST-04`):** Menyimpan akun pengguna (`ADMIN` / `PENYEWA`) dengan kata sandi yang dilindungi fungsi *slow hash* **Bcryptjs (Cost Factor 10)** serta data identitas e-KYC.
2. **DS-02 (C) — Tabel `Room`, `Reservation`, & `Penghuni` (`AST-05`, `AST-06`):** Menyimpan data unit kos, transaksi reservasi, dan penghuni aktif. `Reservation.notes`, `Penghuni.nik`, dan `Penghuni.catatan` dilindungi **AEAD AES-256-GCM** dengan pengikatan konteks (*AAD*) melalui `lib/pii.ts`.
3. **DS-03 (C) — Environment Secrets (`.env`, `AST-09`):** Menyimpan `DATABASE_URL`, `PRODUCT_ENCRYPTION_KEY`, dan `SESSION_SECRET` di luar repositori Git.
4. **DS-04 (C) — Arsip Backup (`backups/`):** Hasil `pg_dump` terkompresi, dienkripsi AES-256 dan diberi checksum SHA-256. Diabaikan Git.
5. **DS-05 — Log Terpusat (volume `log_pusat`):** Kejadian dan peringatan dalam format JSON dengan waktu UTC. Email disamarkan; password, token, dan query string tidak dicatat.
