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

    %% Batas Kepercayaan Server Aplikasi
    subgraph TB02["TB-02: Server Aplikasi Next.js & Boundary proxy.ts (Trusted App Zone)"]
        direction TB
        PR01(["PR-01: Autentikasi, Sesi HttpOnly HMAC, & Guard proxy.ts (lib/session.ts, actions/auth.ts)"])
        PR02(["PR-02: Katalog, CRUD Kamar, & AEAD AES-256-GCM (actions/room.ts, lib/crypto_core.js)"])
        PR03(["PR-03: Pengajuan Reservasi & Data Penghuni (actions/booking.ts)"])
        ENV[("DS-03 (C): Environment Secrets (.env - PRODUCT_ENCRYPTION_KEY, DATABASE_URL)")]
    end

    %% Batas Kepercayaan Basis Data Internal
    subgraph TB03["TB-03: Jaringan Internal Docker rstay-internal-net (Isolated Data Zone)"]
        direction TB
        DS01[("DS-01 (C): PostgreSQL - Tabel User (Password Hash Bcryptjs Cost 10, Role, e-KYC)")]
        DS02[("DS-02 (C): PostgreSQL - Tabel Room, Reservation, & Penghuni (Catatan AEAD AES-256-GCM)")]
    end

    %% Aliran Data dari Entitas Eksternal
    EE01 -->|"F01: Kredensial login, form booking, profil (HTTP/HTTPS)"| UI
    EE02 -->|"F02: Kredensial admin, kelola kamar & status reservasi"| UI

    %% Aliran Aplikasi ke Boundary Server
    UI <-->|"F03: Request + Cookie sesi 'sesi' (HttpOnly, SameSite=Lax)"| PR01
    UI <-->|"F04: Permintaan katalog & aksi kelola kamar (validasi Zod)"| PR02
    UI <-->|"F05: Permintaan reservasi & riwayat sewa (validasi Zod)"| PR03

    %% Aliran Kontrol Akses & Kriptografi Server
    PR01 <-->|"F06: Verifikasi hash Bcrypt & data peran ADMIN/PENYEWA"| DS01
    ENV -->|"F07: Kunci HMAC sesi / kunci enkripsi 256-bit"| PR01
    ENV -->|"F08: PRODUCT_ENCRYPTION_KEY (256-bit)"| PR02
    PR02 <-->|"F09: Cek sesi ADMIN + CRUD kamar & catatan terenkripsi"| DS02
    PR03 <-->|"F10: Cek sesi + baca tarif Room + simpan Reservation/Penghuni"| DS02
```

## 3. Penjelasan Komponen Diagram

### A. Entitas Eksternal (External Entities)
1. **EE-01 (Penyewa):** Pengguna dengan peran `PENYEWA` yang mendaftar, masuk melalui halaman login, melihat katalog kamar (`/rooms`), mengajukan reservasi (`/booking`), serta memantau profil dan riwayat reservasi miliknya (`/profile`).
2. **EE-02 (Admin / Pengelola Kos):** Pengguna dengan peran `ADMIN` yang mengelola data kamar (`/katalog/tambah`, `/dashboard/penyewa`), menyetujui atau menolak reservasi (`CONFIRMED` / `CANCELLED`), serta mengelola data penghuni.

### B. Batas Kepercayaan (Trust Boundaries)
1. **TB-01 (Jaringan Publik & Browser Klien):** Zona tidak tepercaya (*untrusted*) tempat input pengguna berasal dan berpotensi dicegat atau dimodifikasi sebelum mencapai server.
2. **TB-02 (Server Aplikasi Next.js & `proxy.ts`):** Zona tepercaya aplikasi tempat seluruh validasi skema **Zod v3**, verifikasi cookie sesi **HMAC-SHA256**, penegakan **RBAC/ReBAC**, dan operasi kriptografi dijalankan.
3. **TB-03 (Jaringan Internal Docker `rstay-internal-net`):** Zona penyimpanan database PostgreSQL yang terisolasi dari akses langsung publik (port `5432` tidak dipublikasikan ke host).

### C. Proses Utama (Processes)
1. **PR-01 (Autentikasi, Sesi, & Penjaga Rute):** Menangani registrasi dan login (`actions/auth.ts`), pembuatan/verifikasi token sesi cookie `HttpOnly` di `lib/session.ts` + `serverSessionMap`, serta pemblokiran akses rute terlindungi melalui `proxy.ts`.
2. **PR-02 (Katalog, Manajemen Kamar, & Enkripsi Produk):** Menangani tampilan katalog publik serta aksi mutasi kamar (`actions/room.ts`) khusus `ADMIN`, termasuk enkripsi/dekripsi catatan rahasia kamar menggunakan `lib/crypto_core.js`.
3. **PR-03 (Pengajuan Reservasi & Manajemen Penghuni):** Menangani pembuatan reservasi (`actions/booking.ts`) dengan perhitungan `totalPrice` di sisi server dari harga kamar di database serta sinkronisasi data penghuni saat reservasi disetujui (`CONFIRMED`).

### D. Tempat Penyimpanan Data & Penandaan Kriptografi `(C)`
1. **DS-01 (C) — Tabel `User` (`AST-01`, `AST-03`, `AST-04`):** Menyimpan akun pengguna (`ADMIN` / `PENYEWA`) dengan kata sandi yang dilindungi fungsi *slow hash* **Bcryptjs (Cost Factor 10)** serta data identitas e-KYC.
2. **DS-02 (C) — Tabel `Room`, `Reservation`, & `Penghuni` (`AST-05`, `AST-06`):** Menyimpan data unit kos, transaksi reservasi, penghuni aktif, dan catatan rahasia produk yang dilindungi **AEAD AES-256-GCM** dengan pengikatan konteks (*AAD*).
3. **DS-03 (C) — Environment Secrets (`.env`, `AST-09`):** Menyimpan `DATABASE_URL`, `PRODUCT_ENCRYPTION_KEY`, dan `SESSION_SECRET` di luar repositori Git.
