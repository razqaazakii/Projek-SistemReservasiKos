# Keputusan Arsitektur Kriptografi -  (Tugas 2)

## 1. Alur Keputusan: Kebutuhan -> Mekanisme -> Alasan

```
+--------------------------------------------------------------------------------+
|                                1. KEBUTUHAN                                    |
|  - Kerahasiaan data produk kamar kos (catatan sewa internal, marjin harga)     |
|  - Integritas data terhadap manipulasi bit / tampering oleh penyerang          |
|  - Otentikasi asal dan pengikatan konteks (mencegah context-swap antar kamar)  |
+--------------------------------------------------------------------------------+
                                       │
                                       ▼
+--------------------------------------------------------------------------------+
|                                2. MEKANISME                                    |
|  - Authenticated Encryption with Associated Data (AEAD)                        |
|  - Algoritma: AES-256-GCM (Galois/Counter Mode) via pustaka 'node:crypto'      |
|  - Kunci 256-bit CSPRNG disimpan di luar repositori (.env)                     |
|  - Nonce 96-bit unik per enkripsi, Tag 128-bit, AAD context binding           |
+--------------------------------------------------------------------------------+
                                       │
                                       ▼
+--------------------------------------------------------------------------------+
|                                  3. ALASAN                                     |
|  - Single-Pass efisien (kerahasiaan + integritas dalam 1 putaran komputasi)   |
|  - Tahan serangan Padding Oracle & Bit-Flipping                                |
|  - Akselerasi hardware CPU (AES-NI) standar industri TLS 1.3 / NIST SP 800-38D|
|  - Pustaka terstandar & aktif terpelihara (zero external dependency risk)      |
+--------------------------------------------------------------------------------+
```

### 1.1 Kebutuhan Keamanan (Threat Model & Business Requirements)

Pada platform **R-Stay**, data produk kamar kos memuat informasi publik (katalog kamar, fasilitas standar) sekaligus informasi internal yang sensitif dan kritikal:
1. **Catatan Sewa & Kebijakan Harga Internal Pemilik Kos:** Catatan diskon khusus, batas marjin sewa, perjanjian khusus pemilik kamar dengan penyewa jangka panjang.
2. **Keterkaitan Data Produk dengan Penghuni:** Identitas penyewa yang terikat langsung pada kamar tertentu.

**Potensi Ancaman (Threats):**
* **Pelanggaran Kerahasiaan (*Eavesdropping / Data Breach*):** Pihak yang menyusup ke database atau mengintip lalu lintas transit dapat membaca catatan rahasia bisnis dan data harga internal.
* **Manipulasi Data (*Tampering / Bit-Flipping Attack*):** Pada skema enkripsi standar tanpa otentikasi (seperti stream cipher atau CBC murni tanpa MAC), penyerang dapat membalik bit (*bit-flipping*) pada ciphertext untuk memodifikasi nilai angka atau syarat sewa tanpa merusak proses dekripsi.
* **Serangan Pemindahan Konteks (*Cut-and-Paste / Context-Swap Attack*):** Penyerang dapat menyalin ciphertext yang sah dari Kamar A (misal kamar reguler bertarif murah) dan menempelkannya ke Kamar B (kamar VIP eksekutif) jika data terenkripsi tidak diikat secara kriptografis ke identitas kamar/produk terkait.
* **Serangan Oracle (*Padding Oracle Attack*):** Enkripsi mode blok seperti CBC rentan terhadap serangan analisis padding error yang dapat membocorkan seluruh plaintext secara bertahap.

Oleh karena itu, sistem membutuhkan mekanisme yang **secara atomik melindungi kerahasiaan sekaligus integritas dan keaslian konteks data**.

### 1.2 Mekanisme yang Dipilih: AEAD AES-256-GCM

Mekanisme yang dipilih adalah **Authenticated Encryption with Associated Data (AEAD)** berbasis algoritma **AES-256-GCM (Advanced Encryption Standard in Galois/Counter Mode)** yang diimplementasikan menggunakan pustaka bawaan terstandar **Node.js `crypto`** (OpenSSL engine).

#### Parameter Kriptografi Terdokumentasi Lengkap

| Parameter | Spesifikasi / Ukuran | Mekanisme Pembangkitan / Format | Peran Keamanan |
| :--- | :--- | :--- | :--- |
| **Panjang Kunci (*Key Length*)** | **256 bit** (32 bytes) | 64 karakter hexadecimal, dibangkitkan dengan CSPRNG (`crypto.randomBytes(32)`) | Memberikan tingkat proteksi keamanan brute-force tertinggi ($2^{256}$ kemungkinan) dan tahan ancaman komputasi kuantum. |
| **Nonce / IV Unik** | **96 bit** (12 bytes) | 24 karakter hexadecimal, dibangkitkan baru setiap kali enkripsi dengan CSPRNG (`crypto.randomBytes(12)`) | Menjamin bahwa plaintext yang sama menghasilkan ciphertext yang selalu berbeda. Nonce tidak pernah diulang (*never reused*). |
| **Additional Authenticated Data (AAD)** | Variabel (misal: `kamar:kost-001`) | String UTF-8 / Buffer representasi konteks entitas | Mengikat ciphertext ke konteks produk/kamar secara kriptografis. AAD tidak dienkripsi tetapi diverifikasi utuh oleh tag otentikasi. |
| **Tag Otentikasi (*Authentication Tag*)** | **128 bit** (16 bytes) | 32 karakter hexadecimal, dihasilkan oleh modul GMAC via `cipher.getAuthTag()` | Melindungi ciphertext dan AAD dari pemalsuan. Jika ada perubahan 1 bit pada data/AAD, verifikasi tag akan gagal seketika. |
| **Format Serial Portabel** | Format komposit `v1:<iv>:<tag>:<ciphertext>` | String ASCII terkontrol | Memudahkan penyimpanan pada satu kolom database atau transmisi API secara terstruktur. |

### 1.3 Alasan Pemilihan & Analisis Trade-Off

Berikut adalah matriks komparasi teknis yang mendasari keputusan pemilihan **AES-256-GCM**:

| Kriteria Evaluasi | AES-256-GCM (Pilihan R-Stay) | AES-256-CBC + HMAC-SHA256 (Encrypt-then-MAC) | ChaCha20-Poly1305 | AES-ECB |
| :--- | :--- | :--- | :--- | :--- |
| **Kategori Mekanisme** | **AEAD (Single-Pass)** | Kombinasi Manual (Two-Pass) | **AEAD (Single-Pass)** | Enkripsi Blok Murni |
| **Jaminan Kerahasiaan** | Ya (Sangat Kuat) | Ya | Ya | Buruk (Bocor Pola) |
| **Jaminan Integritas** | Ya (Tag GMAC 128-bit) | Ya (HMAC 256-bit) | Ya (Poly1305 128-bit) | **Tidak Ada** |
| **Dukungan Native AAD** | **Ya (Built-in standard)** | Harus dirancang manual | **Ya** | Tidak Ada |
| **Efisiensi Komputasi** | **Tinggi (1 putaran cipher)** | Rendah (2 putaran: enkripsi + hash) | Tinggi | Tinggi |
| **Akselerasi Hardware** | **Didukung (AES-NI pada x86_64)** | Terbatas pada fase AES saja | Tidak (Software-optimized) | Didukung |
| **Risiko Implementasi** | **Sangat Rendah** (Standar OpenSSL) | Tinggi (rawan timing oracle jika salah urutan) | Sangat Rendah | Sangat Fatal |
| **Standar Acuan** | NIST SP 800-38D, TLS 1.3 | RFC 7366 | RFC 8439 | Ditinggalkan |

**Alasan Utama Memilih AES-256-GCM:**
1. **Single-Pass AEAD:** Tidak memerlukan dua kunci terpisah atau dua tahapan komputasi seperti *Encrypt-then-MAC*. Kecepatan pemrosesan data produk jauh lebih tinggi.
2. **Perlindungan Terhadap Serangan Context-Swap melalui AAD:** Fitur AAD memungkinkan sistem mengikat identitas kamar (`roomId`) ke dalam tag kriptografi tanpa menambah ukuran ciphertext.
3. **Pustaka Terstandar & Terpelihara Tanpa Dependensi Pihak Ketiga:** Menggunakan modul bawaan `node:crypto` yang dipelihara langsung oleh tim inti Node.js dan OpenSSL. Hal ini meminimalkan risiko kerentanan rantai pasok (*supply chain attacks*).
4. **Kebal Serangan Padding Oracle:** Beroperasi dalam mode counter (CTR) sehingga tidak membutuhkan padding byte PKCS#7.

## 2. Penanganan Masukan dan Manajemen Kunci

### 2.1 Pembangkitan Kunci dengan CSPRNG
Kunci simetris 256-bit dibangkitkan menggunakan generator bilangan acak semu kriptografis (*Cryptographically Secure Pseudo-Random Number Generator* / CSPRNG) melalui `crypto.randomBytes(32)` yang memanfaatkan entropy pool kernel sistem operasi (`/dev/urandom` pada Linux/Unix atau `BCryptGenRandom` pada Windows).

Tersedia skrip otomatis untuk menghasilkan kunci baru:
```bash
npm run generate:key
```
Output (contoh format 64 karakter hex acak):
```text
<64-karakter-hex-hasil-csprng-unik-lokal>
```

### 2.2 Penyimpanan Kunci di Luar Repository (Prinsip Zero-Leakage)
* Kunci **TIDAK PERNAH** ditulis secara *hardcoded* di dalam kode sumber aplikasi.
* Kunci disimpan di lingkungan *runtime* lokal melalui berkas `.env` (contoh placeholder sintetis):
  ```env
  PRODUCT_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  ```
* Berkas `.env` telah didaftarkan secara eksplisit dalam `.gitignore`:
  ```gitignore
  # env files — jangan pernah commit ke repository!
  .env
  .env*
  !.env.example
  ```
* Berkas `.env.example` yang dikomit ke GitHub **hanya memuat nilai sintetis / placeholder**:
  ```env
  PRODUCT_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  ```

### 2.3 Validasi Masukan & Prinsip Gagal Tertutup (*Fail-Closed*)
Sistem menerapkan validasi masukan ketat sebelum memproses data:
1. **Validasi Kunci:** Kunci wajib berukuran tepat 32 bytes (64 karakter hexadecimal). Jika panjang kunci kurang, berlebih, atau berformat salah, fungsi langsung melempar `TypeError`.
2. **Validasi Nonce/IV:** Wajib tepat 12 bytes (24 karakter hexadecimal).
3. **Validasi Tag:** Wajib tepat 16 bytes (32 karakter hexadecimal).
4. **Perilaku Gagal Tertutup (*Fail-Closed*):**
   * Apabila tag otentikasi tidak cocok, data ciphertext telah diubah, konteks AAD berbeda, atau kunci salah, fungsi `decryptProductAead` segera menangkap galat internal OpenSSL dan melempar galat generik tertutup:
     `Error: Autentikasi data gagal: data ciphertext, tag otentikasi, atau konteks AAD telah dimodifikasi, atau kunci salah.`
   * **Tidak ada potongan plaintext atau informasi struktur internal yang dikembalikan** saat autentikasi gagal.

## 3. Matriks Skenario Uji (Kriteria K4)

Pengujian diimplementasikan pada berkas `__tests__/crypto_core.test.js` menggunakan test runner **Jest**.

| No | Nama Skenario Uji | Kategori | Kondisi Input | Perilaku yang Diharapkan | Status |
| :-: | :--- | :---: | :--- | :--- | :---: |
| **1** | **Roundtrip Positif Data Produk** | Positif | Data produk kamar kos lengkap, kunci 256-bit CSPRNG, AAD `kamar:kost-001` | Enkripsi menghasilkan IV 24 hex, Tag 32 hex, dan ciphertext acak. Dekripsi sukses menghasilkan objek yang 100% identik dengan data asli. | **PASS** |
| **2** | **Modifikasi Ciphertext (Tampering)** | Negatif | 1 karakter hex pada ciphertext diubah (simulasi manipulasi harga kamar oleh penyerang) | Dekripsi gagal; sistem melempar galat tertutup dan menolak mengembalikan plaintext. | **PASS** |
| **3** | **Modifikasi Tag Otentikasi** | Negatif | 1 karakter hex pada authentication tag diubah | Dekripsi gagal; verifikasi GMAC menolak tag palsu dan melempar galat tertutup. | **PASS** |
| **4** | **Penggunaan Kunci yang Salah** | Negatif | Ciphertext sah didekripsi menggunakan kunci 256-bit acak lain | Dekripsi gagal; kunci salah ditolak seketika oleh verifikasi Galois Field. | **PASS** |
| **5** | **Modifikasi AAD (Context Swapping)** | Negatif | Ciphertext Kamar 001 didekripsi menggunakan AAD Kamar 999 | Dekripsi gagal; sistem menolak pertukaran konteks kamar meskipun ciphertext utuh. | **PASS** |
| **6** | **Keunikan Nonce (IV) CSPRNG** | Ketahanan | Plaintext yang sama dienkripsi dua kali dengan kunci yang sama | IV dan ciphertext yang dihasilkan pada panggilan 1 dan 2 berbeda (tidak deterministik). | **PASS** |
| **7** | **Validasi Masukan & Parameter** | Validasi | Kunci tidak sah (bukan 32 bytes), IV cacat, atau tag cacat | Sistem langsung melempar exception spesifik dan menghentikan operasi sebelum proses kriptografi. | **PASS** |
| **8** | **Serialisasi Portabel Ringkas** | Integrasi | String format `v1:<iv>:<tag>:<ciphertext>` | Serialisasi dan deserialisasi berhasil; format palsu ditolak. | **PASS** |

### Bukti Eksekusi Pengujian Otomatis (`npm test`)

```text
> projek-kost@0.1.0 test
> jest

PASS __tests__/crypto_core.test.js
  Kriptografi Kos-Kosan (Dasar)
    √ Token sesi memiliki format hex yang sesuai dan unik (3 ms)
    √ Verifikasi password yang benar harus berhasil (1 ms)
    √ Verifikasi password yang salah harus ditolak
    √ Verifikasi HMAC valid dari data reservasi (2 ms)
    √ Verifikasi HMAC gagal jika data dimodifikasi (Tampering)
    √ Urutan isi data (JSON) terbalik tetap menghasilkan hash yang sama
  Tugas 2 — Enkripsi Terautentikasi dan Integritas Data Produk (AEAD AES-256-GCM)
    √ Skenario 1 (Positif): Enkripsi & dekripsi data produk berhasil dan identik (Roundtrip) (3 ms)
    √ Skenario 2 (Negatif): Modifikasi ciphertext (Tampering) ditolak dan gagal tertutup (25 ms)
    √ Skenario 3 (Negatif): Modifikasi authentication tag ditolak dan gagal tertutup (2 ms)
    √ Skenario 4 (Negatif): Penggunaan kunci yang salah ditolak dan gagal tertutup (1 ms)
    √ Skenario 5 (Negatif): Modifikasi AAD (Context Swapping) ditolak (1 ms)
    √ Skenario 6: Enkripsi teks yang sama menghasilkan Nonce (IV) dan Ciphertext unik (1 ms)
    √ Skenario 7: Validasi masukan menolak kunci, IV, atau tag yang tidak valid (7 ms)
    √ Skenario 8: Serialisasi portabel string dapat didekripsi dengan sukses (1 ms)

Test Suites: 1 passed, 1 total
Tests:       14 passed, 14 total
Snapshots:   0 total
Time:        0.66 s
Ran all test suites.
```

---

# Keputusan Arsitektur Kriptografi — Tugas 3 (Kunci Publik & Manajemen Kunci)

## 4. Rancangan Fitur Berbasis Kebutuhan & Integrasi Tanda Tangan Digital Ed25519 (Bagian A & B1)

### 4.1 Rancangan Fitur Berbasis Kebutuhan Pengguna (`B1`)

**Masalah Nyata pada Produk R-Stay:**
Bukti reservasi kamar kos (`KEB-06`) memuat data bernilai finansial dan hukum sewa: nominal tagihan (`totalPrice`), durasi sewa (`durationMonths`), tanggal masuk (`checkInDate`), identitas kamar, dan status (`PENDING` / `CONFIRMED` / `CANCELLED`). Tanpa tanda tangan digital asimetris, dokumen JSON atau tangkapan layar bukti pemesanan mudah dimanipulasi sepihak (misalnya nominal diperkecil atau status diubah menjadi `CONFIRMED`) sebelum ditunjukkan kepada orang tua/wali mahasiswa atau penjaga kos di lokasi.

**Pengguna yang Dilayani:**
1. **`PENYEWA`:** memperoleh bukti reservasi resmi bertanda tangan digital yang dapat dibagikan untuk verifikasi pembayaran atau administrasi tanpa harus membuka kunci rahasia server.
2. **Pihak Ketiga (Orang Tua / Wali / Petugas Lapangan):** memverifikasi keaslian penerbit dan keutuhan isi bukti secara publik melalui `/verifikasi-bukti` atau `POST /api/v1/reservations/verify-receipt` tanpa perlu login.
3. **`ADMIN` Pengelola Kos:** memantau registri kunci, menjalankan rotasi kunci berkala tanpa gangguan layanan, serta mencabut kunci secara *fail-closed* bila dicurigai terjadi kompromi.

**Model Ancaman (*Threats*):**
- **T1 — Pemalsuan Bukti Reservasi:** pihak luar membuat dokumen bukti reservasi `CONFIRMED` fiktif yang seolah diterbitkan server R-Stay.
- **T2 — Manipulasi Isi (*Tampering*):** nilai `totalPrice`, `durationMonths`, atau `status` pada bukti yang sah diubah sebelum diverifikasi pihak ketiga.
- **T3 — Substitusi Kunci Publik / Sidik Jari Palsu:** penyerang mengganti `publicKeyFingerprint` atau menyodorkan kunci publik palsu agar bukti palsu tampak valid.
- **T4 — Kompromi Kunci Privat Server:** kunci privat penandatangan bocor sehingga penyerang dapat menerbitkan tanda tangan baru.
- **T5 — Penyalahgunaan Endpoint Manajemen Kunci:** tamu atau pengguna `PENYEWA` mencoba merotasi atau mencabut kunci penandatangan server.

**Cara Kerja Paduan Mekanisme:**
R-Stay memadukan tiga lapis kontrol secara utuh pada alur utama reservasi:
1. **Tanda Tangan Digital Ed25519 (RFC 8032)** menggunakan `node:crypto` pada:
   - `POST /api/v1/reservations` — otomatis menyertakan objek `receipt` bertanda tangan saat reservasi baru (`PENDING`) dibuat.
   - `PATCH /api/v1/reservations/{id}` — otomatis menerbitkan ulang `receipt` bertanda tangan baru saat `ADMIN` mengubah status (`CONFIRMED`/`CANCELLED`).
   - `GET /api/v1/reservations/{id}/receipt` — mengambil bukti reservasi bertanda tangan (wajib login + ReBAC pemilik atau `ADMIN`).
   - `POST /api/v1/reservations/verify-receipt` — memverifikasi tanda tangan, status kunci, dan sidik jari SHA-256 secara publik.
   - `GET /api/v1/crypto/public-key` — mempublikasikan kunci publik SPKI PEM dan sidik jari SHA-256 tanpa material kunci privat.
   - Halaman `/verifikasi-bukti` (`app/verifikasi-bukti/page.tsx`) — antarmuka verifikasi bukti, simulasi manipulasi data, inspeksi kunci publik, dan panel rotasi/pencabutan khusus `ADMIN`.
2. **Manajemen Siklus Hidup Kunci Multi-Versi (`lib/crypto/key-manager.ts`):** mengelola status `active`, `retired`, dan `revoked` di tabel `SigningKey` beserta penghapusan kunci privat lama dan penggantian otomatis bila kunci aktif dicabut.
3. **Kontrol Akses Berlapis (RBAC/ReBAC):** pengambilan bukti dibatasi untuk pemilik atau `ADMIN`; operasi rotasi/pencabutan khusus `ADMIN`.

**Asumsi dan Batas Keamanan Eksplisit:**
- *Asumsi:*
  1. Lingkungan *runtime* server dan berkas `.env` terlindungi dari pembacaan oleh proses atau pengguna tidak berwenang.
  2. Distribusi kunci publik dari `GET /api/v1/crypto/public-key` berjalan melalui kanal HTTPS/TLS 1.2–1.3 (Nginx reverse proxy) dan/atau diverifikasi silang melalui sidik jari SHA-256 64-hex.
  3. CSPRNG sistem operasi (OpenSSL di balik `node:crypto`) menyediakan entropi kriptografis yang sehat.
- *Batas Keamanan:*
  1. Ed25519 menjamin **keaslian penerbit (*authenticity*)**, **integritas (*integrity*)**, dan **nir-sangkal (*non-repudiation*)**, **bukan kerahasiaan (*confidentiality*)**. Isi payload bukti dapat dibaca oleh pemegang bukti; kerahasiaan data sensitif internal database ditangani terpisah oleh AEAD AES-256-GCM (Tugas 2) dan enkripsi kolom PII (`lib/pii.ts`).
  2. Registri status kunci disimpan di tabel `SigningKey` PostgreSQL, sehingga rotasi dan pencabutan tetap berlaku setelah server direstart. Kunci privat hasil rotasi disimpan terenkripsi AES-256-GCM dengan `PRODUCT_ENCRYPTION_KEY`. Pihak yang menguasai database sekaligus kunci itu dapat membukanya; KMS/HSM diperlukan untuk menutup risiko ini. Bila `PRODUCT_ENCRYPTION_KEY` diganti, lakukan rotasi kunci penandatangan sesudahnya.

### 4.2 Spesifikasi Algoritma, Parameter Resmi RFC 8032, & Penanganan Gagal Tertutup (`A1`)

| Parameter | Spesifikasi Resmi | Implementasi di R-Stay (`node:crypto`) |
| :--- | :--- | :--- |
| **Algoritma & Kurva** | Ed25519 (Twisted Edwards Curve25519, RFC 8032), tingkat keamanan ~128-bit | `crypto.generateKeyPairSync('ed25519', ...)` |
| **Fungsi Hash Internal** | SHA-512 bawaan PureEdDSA (Ed25519) | `crypto.sign(null, buf, privateKey)` dan `crypto.verify(null, buf, publicKey, sig)` — parameter algoritma wajib `null` sesuai dokumentasi resmi Node.js untuk EdDSA |
| **Format Kunci Privat** | PKCS#8 PEM (32-byte seed) | Dimuat dari `RECEIPT_SIGNING_PRIVATE_KEY` (PEM atau base64 PEM); tidak pernah dikirim ke klien |
| **Format Kunci Publik** | SPKI PEM (DER 44 byte; kunci mentah 32 byte) | Dipublikasikan via `GET /api/v1/crypto/public-key` |
| **Sidik Jari Kunci Publik** | SHA-256 atas representasi biner DER SPKI (64 karakter hex) | `hitungFingerprintKunciPublik()` |
| **Format & Ukuran Tanda Tangan** | 64 byte biner diserialkan sebagai `base64url` (86 karakter) | Diverifikasi tepat `sigBuffer.length === 64` |
| **Serialisasi Payload** | Kanonikalisasi JSON alfabetis (`version: 'rstay-receipt-v1'`) | `kanonikalisasiPayloadBukti()` mencegah kegagalan verifikasi akibat perbedaan urutan properti JSON |

**Daftar Penanganan Gagal Tertutup (*Fail-Closed*):**
- Lingkungan produksi (`NODE_ENV === 'production'`) tanpa `RECEIPT_SIGNING_PRIVATE_KEY` langsung melempar galat saat inisialisasi (tidak membuat kunci sementara).
- `INVALID_ALGORITHM` — algoritma bukan `'Ed25519'`.
- `INVALID_PAYLOAD` — struktur payload bukti tidak lengkap atau tidak sah.
- `KEY_NOT_FOUND` — `keyId` tidak terdaftar di registri kunci publik resmi.
- `KEY_REVOKED` — kunci penandatangan telah dicabut karena rotasi darurat/kompromi.
- `KEY_FINGERPRINT_MISMATCH` — nilai `publicKeyFingerprint` pada bukti tidak cocok dengan sidik jari SHA-256 kunci publik di registri.
- `INVALID_SIGNATURE` — panjang tanda tangan bukan 64 byte, format rusak, payload dimodifikasi, atau verifikasi kurva gagal.

### 4.3 Tabel Peran Kunci & Verifikasi Keaslian Kunci Publik (`A2`)

| Nama Kunci / Artefak | Pembuat Kunci | Pemegang Kunci | Tujuan / Fungsi | Tempat Penyimpanan | Masa Berlaku / Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`RECEIPT_SIGNING_PRIVATE_KEY`** | Operator server via `npm run generate:signing-key` (atau generator internal CSPRNG saat rotasi/pengembangan) | Server Backend R-Stay saja | Menandatangani payload kanonik bukti reservasi (`rstay-receipt-v1`) | `.env` lokal (diabaikan `.gitignore`), atau tabel `SigningKey` dalam bentuk terenkripsi untuk kunci hasil rotasi; tidak pernah dikirim ke klien | `active` hingga dirotasi/dicabut; dihapus dari tabel saat `retired`/`revoked`. Kunci `.env` yang sudah `retired`/`revoked` tidak dipakai lagi |
| **Kunci Publik Verifikasi (`publicKeyPem`)** | Diderivasi deterministik dari kunci privat (`crypto.createPublicKey`) | Publik (Penyewa, Wali, Petugas, `ADMIN`) | Memverifikasi keaslian tanda tangan bukti tanpa kemampuan memalsukan tanda tangan baru | Registri server (`lib/crypto/key-manager.ts`), dipublikasikan via `GET /api/v1/crypto/public-key` | `active`, `retired` (tetap memverifikasi bukti lama), atau `revoked` (ditolak) |
| **Sidik Jari Kunci (`fingerprintSha256`)** | Server Backend (`hitungFingerprintKunciPublik`) | Publik (dicocokkan oleh verifier & halaman `/verifikasi-bukti`) | Memastikan keaslian kunci publik SPKI yang dipakai untuk verifikasi | Metadata respons `GET /api/v1/crypto/public-key` dan field `receipt.publicKeyFingerprint` | Mengikuti siklus hidup kunci terkait |
| **Identitas Versi Kunci (`keyId`)** | Operator (`RECEIPT_SIGNING_KEY_ID`) atau generator `key-manager.ts` | Publik (tertanam di `receipt.payload`) | Memilih kunci publik yang tepat lintas rotasi dan mengecek status pencabutan | Metadata bukti reservasi & registri kunci server | Permanen sebagai pengenal versi kunci |

**Cara Memastikan Keaslian Kunci Publik:**
1. **Sidik Jari Kriptografis (SHA-256 atas DER SPKI):** setiap kunci publik memiliki sidik jari 64 karakter hex unik (`fingerprintSha256`).
2. **Registri Kunci Publik Resmi (`GET /api/v1/crypto/public-key`):** menyediakan daftar resmi kunci (`active`, `retired`, `revoked`) di atas kanal HTTPS/TLS tanpa pernah menyertakan kunci privat.
3. **Pemeriksaan Silang Gagal Tertutup:** `verifikasiBuktiReservasi()` mencocokkan `keyId` ke registri resmi, menolak kunci berstatus `revoked` (`KEY_REVOKED`), dan menolak bukti apabila `publicKeyFingerprint` tidak cocok persis dengan sidik jari SHA-256 di registri (`KEY_FINGERPRINT_MISMATCH`). Verifier eksternal dapat pula memeriksa ulang secara independen (*offline*) dengan mencocokkan sidik jari SHA-256 sebelum memanggil `crypto.verify`.

### 4.4 Diagram Alur Data (Penerbitan, Verifikasi, Rotasi, & Pencabutan)

```text
[Penerbitan Bukti pada Alur Utama]
Penyewa / Admin
  |
  +--> POST /api/v1/reservations (atau PATCH /{id}, GET /{id}/receipt)
         |
         +--> Kanonikalisasi payload JSON (urutan kunci alfabetis tetap)
         +--> Tandatangani UTF-8 payload dengan Kunci Privat Ed25519 aktif (node:crypto)
         +--> Kembalikan { payload, signature (base64url 64 byte), algorithm: "Ed25519", publicKeyFingerprint }

[Verifikasi Bukti Publik]
Penyewa / Wali / Pihak Ketiga
  |
  +--> POST /api/v1/reservations/verify-receipt { receipt }
         |
         +--> Validasi skema Zod v3 & algoritma === "Ed25519"
         +--> Cari keyId di registri kunci publik (lib/crypto/key-manager.ts)
                |-- Tidak ada     --> Ditolak: KEY_NOT_FOUND
                |-- Status revoked --> Ditolak: KEY_REVOKED (fail-closed)
                |-- Sidik jari !=  --> Ditolak: KEY_FINGERPRINT_MISMATCH (fail-closed)
                |-- active/retired --> crypto.verify(null, canonical, publicKeyPem, sig)
                                         |-- Tidak cocok --> Ditolak: INVALID_SIGNATURE
                                         |-- Cocok       --> Diterima: VALID

[Siklus Hidup Kunci oleh ADMIN]
ADMIN
  +--> POST /api/v1/crypto/keys/rotate --> Kunci lama: retired (privat dihapus, publik tetap verifikasi)
  |                                        Kunci baru: active (menandatangani bukti baru)
  +--> POST /api/v1/crypto/keys/revoke --> Kunci target: revoked (privat dihapus, bukti lama ditolak)
                                           Bila target aktif -> otomatis terbitkan kunci pengganti active
```

---

## 5. Keputusan Desain, Alternatif, Konsekuensi, & Pemicu Peninjauan Ulang (`B2`)

### 5.1 Alternatif Mekanisme Kunci Publik

| Kriteria | Tanda Tangan Digital (**Pilihan R-Stay**) | Enkripsi Hibrida (RSA/X25519 + AES-GCM) | Pertukaran Kunci ECDH + HKDF |
| :--- | :--- | :--- | :--- |
| **Tujuan Utama** | Membuktikan **keaslian penerbit & integritas** bukti reservasi agar dapat diverifikasi siapa pun. | Mengirim berkas rahasia agar hanya satu penerima tertentu yang dapat membacanya. | Membuat kunci rahasia simetris bersama untuk kanal komunikasi dua arah. |
| **Kesesuaian dengan Alur R-Stay** | **Sangat cocok** untuk bukti reservasi (`KEB-06`) karena penyewa, wali, dan admin perlu mengecek keaslian tanpa mendekripsi isi. | Kurang relevan untuk verifikasi publik bukti transaksi; kerahasiaan data internal database sudah ditangani AEAD AES-256-GCM (Tugas 2). | Lebih cocok untuk protokol transport (TLS sudah dijalankan Nginx) dibanding bukti dokumen persisten. |
| **Verifikasi oleh Pihak Ketiga** | **Ya** (cukup kunci publik). | Tidak (butuh kunci privat penerima). | Tidak (kunci simetris bersama). |

### 5.2 Alternatif Algoritma Tanda Tangan Digital

| Kriteria | Ed25519 (**Pilihan R-Stay**) | ECDSA P-256 (`secp256r1`) | RSA-PSS (2048-bit) |
| :--- | :--- | :--- | :--- |
| **Ukuran Kunci & Tanda Tangan** | Sangat ringkas (kunci publik mentah 32 byte, DER SPKI 44 byte, signature 64 byte). | Ringkas (signature ±64–72 byte ASN.1). | Besar (kunci 256 byte, signature 256 byte). |
| **Ketahanan Nonce** | **Deterministik** (bebas risiko kebocoran kunci privat akibat nonce acak lemah). | Bergantung pada CSPRNG per tanda tangan (nonce berulang membocorkan kunci privat). | Tidak memakai nonce kurva, namun jauh lebih lambat. |
| **Dukungan & Kecepatan** | Native di `node:crypto` (RFC 8032), sangat cepat untuk penandatanganan & verifikasi. | Native di `node:crypto`. | Native, namun generasi kunci & sign lebih lambat. |

### 5.3 Alternatif Manajemen Kunci

| Kriteria | Registry Multi-Versi (`active` / `retired` / `revoked`) (**Pilihan R-Stay**) | Satu Kunci Statis Tunggal di `.env` |
| :--- | :--- | :--- |
| **Dampak Rotasi Kunci** | **Tanpa downtime**: bukti lama tetap valid dengan kunci `retired`, bukti baru memakai kunci `active`. | Seluruh bukti lama langsung dianggap palsu saat kunci diganti. |
| **Penanganan Kompromi** | Kunci yang dicurigai bocor dapat langsung ditandai `revoked` (*fail-closed*) dan otomatis diganti. | Memerlukan restart manual dan tidak membedakan kunci usang vs bocor. |

### 5.4 Konsekuensi Keputusan (*Trade-offs*)
- **Dampak Positif:** ukuran bukti sangat hemat ruang (tanda tangan 64 byte / 86 karakter `base64url`, **4× lebih kecil** dari RSA-2048 256 byte); bebas risiko *nonce reuse* berkat sifat deterministik Ed25519; zero external dependency karena memakai modul bawaan `node:crypto`; rotasi kunci tidak memutus keabsahan bukti pengguna lama.
- **Konsekuensi yang Dikelola:** mewajibkan kanonikalisasi JSON yang konsisten sebelum sign/verify; tidak menyembunyikan isi payload (harus dipadukan dengan HTTPS/TLS dan AEAD AES-256-GCM bila ada data rahasia); serta membutuhkan penyimpanan persisten/KMS apabila nanti dijalankan pada arsitektur *multi-instance*.

### 5.5 Pemicu Peninjauan Ulang (*Re-evaluation Triggers*)
Keputusan desain ini wajib ditinjau ulang apabila terjadi salah satu kondisi berikut:
1. Aplikasi di-*scale* secara horizontal (*multi-replica* atau *serverless*), sehingga penyimpanan kunci privat perlu dipindahkan dari tabel PostgreSQL terenkripsi ke layanan Cloud KMS/HSM.
2. Muncul persyaratan regulasi/audit eksternal yang mewajibkan rantai sertifikat X.509 dari CA publik atau format token JWS (RFC 7515).
3. Standar migrasi pasca-kuantum (*Post-Quantum Cryptography*) diwajibkan untuk dokumen jangka panjang sehingga skema kurva eliptik klasik perlu ditingkatkan ke standar NIST PQC (misalnya ML-DSA).

### 5.6 Ukuran Teknis & Bukti Uji Pendukung Keputusan
- **Ukuran artefak terukur:** Kunci publik mentah Ed25519 = `32 byte` (DER SPKI = `44 byte`), sidik jari SHA-256 = `64 karakter hex`, tanda tangan digital = `64 byte` (`86 karakter base64url`).
- **Kinerja uji otomatis:** seluruh **14 skenario uji integrasi & siklus hidup kunci** (`tests/crypto/public-key-receipt.test.ts`) selesai dalam **`873 ms`** total (eksekusi tes murni **`114 ms`**), membuktikan bahwa overhead tanda tangan digital pada alur reservasi sangat rendah.

---

## 6. Implementasi Siklus Hidup Kunci & Penanganan Kompromi (`lib/crypto/key-manager.ts`) (`B3`)

1. **Pembangkitan Kunci:** menggunakan `crypto.generateKeyPairSync('ed25519', ...)` (CSPRNG OpenSSL). Skrip CLI `npm run generate:signing-key` mencetak `RECEIPT_SIGNING_PRIVATE_KEY` (base64 PKCS#8) beserta kunci publik SPKI untuk konfigurasi awal.
2. **Penyimpanan Kunci:** kunci privat dibaca dari environment variable `RECEIPT_SIGNING_PRIVATE_KEY` di `.env` (diabaikan `.gitignore`; `.env.example` hanya memuat placeholder kosong). Di `NODE_ENV=production`, aplikasi bersifat **fail-closed** dan menolak berjalan bila variabel tersebut kosong.
3. **Rotasi Kunci (*Graceful Rotation*):** endpoint khusus `ADMIN` `POST /api/v1/crypto/keys/rotate` mengubah status kunci aktif menjadi `retired`, mencatat `retiredAt`, menghapus kunci privat lama dari registri, dan mengaktifkan pasangan kunci baru. Bukti lama tetap lolos verifikasi (`keyStatus: 'retired'`).
4. **Pencabutan Kunci (*Fail-Closed Revocation*):** endpoint khusus `ADMIN` `POST /api/v1/crypto/keys/revoke` memvalidasi `keyId` dan `reason` (Zod v3), menandai `status = 'revoked'`, mencatat `revokedAt` & `revokedReason`, serta menghapus kunci privatnya. Upaya mencabut kunci tidak dikenal mengembalikan `404` dan pencabutan ulang mengembalikan `409` (RFC 9457).
5. **Penanganan Kompromi Kunci (*Key Compromise Handling*):** apabila kunci aktif dicurigai bocor, pemanggilan `POST /api/v1/crypto/keys/revoke` secara atomik menjalankan 4 langkah respons insiden:
   - Memutus kepercayaan atas kunci lama (`status = 'revoked'`) sehingga **seluruh bukti yang ditandatangani kunci bocor langsung ditolak** (`KEY_REVOKED`).
   - Menghapus kunci privat terkompromi dari registri. Bila kunci itu berasal dari `.env`, status `revoked` di database mencegahnya aktif lagi.
   - Menerbitkan pasangan kunci Ed25519 pengganti baru (`replacementActiveKey`) berstatus `active` agar layanan reservasi tetap berjalan tanpa *downtime*.
   - Seluruh alur kompromi kunci ini diuji secara otomatis pada **Uji No. 10** dan **Uji No. 14** di `tests/crypto/public-key-receipt.test.ts`.

---

## 7. Matriks Skenario Uji (`A3` & `B4`) dan Keluaran Pengujian Otomatis

Seluruh **14 skenario** pada `tests/crypto/public-key-receipt.test.ts` (7 skenario Bagian A dengan **4 uji negatif**; 7 skenario Bagian B termasuk uji kompromi kunci & uji manfaat sebelum vs sesudah fitur) dapat dijalankan ulang dengan `npx vitest run --reporter=verbose tests/crypto/public-key-receipt.test.ts`.

| No | Bagian | Skenario Pengujian | Kategori | Hasil yang Diharapkan | Status Aktual |
| :-: | :-: | :--- | :---: | :--- | :---: |
| 1 | A | `POST /api/v1/reservations` menerbitkan bukti Ed25519 & valid diverifikasi | Positif | `201`, `valid: true`, `reason: 'VALID'`, `keyStatus: 'active'` | **PASS** |
| 2 | A | `PATCH /api/v1/reservations/{id}` (`ADMIN`) menerbitkan bukti baru status `CONFIRMED` | Positif | `200`, `valid: true`, `status: 'CONFIRMED'` | **PASS** |
| 3 | A | `GET /api/v1/reservations/{id}/receipt` menegakkan autentikasi & ReBAC | Negatif & Positif | Tamu `401`, bukan pemilik `403`, pemilik sah `200` | **PASS** |
| 4 | A | `GET /api/v1/crypto/public-key` bebas dari material kunci privat | Positif | `200`, SPKI PEM + SHA-256 64-hex, tanpa `PRIVATE KEY` | **PASS** |
| 5 | A | Manipulasi nominal `totalPrice` atau `status` pada bukti reservasi | Negatif | `valid: false`, `reason: 'INVALID_SIGNATURE'` | **PASS** |
| 6 | A | Tanda tangan palsu dari kunci privat penyerang lain | Negatif | `valid: false`, `reason: 'INVALID_SIGNATURE'` | **PASS** |
| 7 | A | Ketidakcocokan sidik jari SHA-256 (`publicKeyFingerprint` palsu) | Negatif | `valid: false`, `reason: 'KEY_FINGERPRINT_MISMATCH'` | **PASS** |
| 8 | B | Pemuatan kunci privat dari env & *fail-closed* di produksi tanpa env | Positif & Negatif | Muat `keyId` env; lempar galat di `production` bila kosong | **PASS** |
| 9 | B | Rotasi kunci halus (`POST /api/v1/crypto/keys/rotate`) | Positif | Kunci lama `retired` tetap `valid: true`; bukti baru memakai kunci `active` baru | **PASS** |
| 10 | B | Pencabutan & penanganan kompromi kunci (`POST /api/v1/crypto/keys/revoke`) | Negatif & Positif | Bukti kunci `revoked` ditolak `KEY_REVOKED`; kunci aktif otomatis diganti | **PASS** |
| 11 | B | Cabut `keyId` tidak ada (`404`) & cabut ulang kunci `revoked` (`409`) | Negatif | RFC 9457 `404` & `409` | **PASS** |
| 12 | B | RBAC endpoint manajemen kunci tanpa sesi (`401`) & `PENYEWA` (`403`) | Negatif | Seluruh akses ilegal ditolak `401`/`403` | **PASS** |
| 13 | B | Validasi masukan JSON rusak (`400`) & payload cacat (`422`) | Negatif | RFC 9457 `400` & `422` | **PASS** |
| 14 | B | Pembuktian manfaat fitur bagi pengguna (sebelum vs sesudah fitur) | Positif & Negatif | JSON polos meloloskan manipulasi; sesudah fitur, manipulasi & kunci `revoked` ditolak sementara rotasi rutin tetap `valid: true` | **PASS** |

### Bukti Eksekusi Pengujian Otomatis (`npx vitest run --reporter=verbose tests/crypto/public-key-receipt.test.ts`)

```text
 RUN  v4.1.12 C:/Users/ASUS/Documents/Kuliah Computer Science/Semester 5/Praktikum Pengembangan Website/ReservasiKos/projek-kost

 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 1. POST /api/v1/reservations menerbitkan bukti reservasi Ed25519 yang valid saat diverifikasi 50ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 2. PATCH /api/v1/reservations/{id} oleh ADMIN menerbitkan bukti baru berstatus CONFIRMED 4ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 3. GET /api/v1/reservations/{id}/receipt menegakkan autentikasi (401) dan ReBAC (403) 13ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 4. GET /api/v1/crypto/public-key hanya mempublikasikan kunci publik & fingerprint (tanpa kunci privat) 1ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 5. (Negatif) Manipulasi nominal totalPrice atau status pada bukti ditolak (INVALID_SIGNATURE) 3ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 6. (Negatif) Tanda tangan palsu dari kunci privat penyerang ditolak (INVALID_SIGNATURE) 1ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian A — Integrasi Kunci Publik pada Alur Utama Reservasi > 7. (Negatif) Ketidakcocokan sidik jari SHA-256 kunci publik (publicKeyFingerprint palsu) ditolak gagal tertutup (KEY_FINGERPRINT_MISMATCH) 4ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 8. Memuat kunci privat Ed25519 dari env (base64 PKCS#8) dan gagal tertutup di produksi tanpa env 2ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 9. Rotasi kunci (graceful) mengaktifkan keyId baru sementara bukti lama (retired) tetap valid 4ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 10. (Negatif) Pencabutan kunci menolak verifikasi bukti lama (KEY_REVOKED) dan mengganti kunci aktif otomatis 3ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 11. (Negatif) Mencabut kunci tidak dikenal -> 404 dan mencabut ulang kunci revoked -> 409 RFC 9457 3ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 12. (Negatif) Endpoint manajemen kunci menolak tanpa sesi (401) dan peran PENYEWA (403) 5ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 13. (Negatif) Validasi masukan menolak JSON rusak (400) dan payload tidak valid (422) RFC 9457 7ms
 ✓ tests/crypto/public-key-receipt.test.ts > Tugas 3 Kriptografi — Ed25519 Digital Signature & Manajemen Kunci > Bagian B — Fitur Bukti Digital & Manajemen Siklus Hidup Kunci > 14. Pembuktian manfaat fitur bagi pengguna (sebelum vs sesudah fitur tanda tangan digital & manajemen kunci) 5ms

 Test Files  1 passed (1)
      Tests  14 passed (14)
   Duration  873ms (transform 243ms, setup 0ms, import 552ms, tests 114ms, environment 0ms)
```

### Bukti Regresi Kriptografi Tugas 2 (`npm run test:crypto`)

```text
PASS __tests__/crypto_core.test.js
  Kriptografi Kos-Kosan (Dasar): 9/9 PASS (termasuk fail-closed CRYPTO_PEPPER)
  Tugas 2 — Enkripsi Terautentikasi dan Integritas Data Produk (AEAD AES-256-GCM): 8/8 PASS

Test Suites: 1 passed, 1 total
Tests:       17 passed, 17 total
Time:        0.903 s
```

---

# Keputusan Kata Sandi — Final Project (`v1.0`)

## 8. Hash Kata Sandi: scrypt

### 8.1 Keputusan dan Parameter

| Aspek | Nilai | Acuan |
| :--- | :--- | :--- |
| Algoritma | scrypt, bawaan `node:crypto` | RFC 7914 |
| Biaya | `N=2^15`, `r=8`, `p=3` (sekitar 32 MB per hash) | OWASP Password Storage Cheat Sheet |
| Salt | 16 byte acak per kata sandi (`crypto.randomBytes`) | NIST SP 800-132 menyarankan minimal 128 bit |
| Keluaran | 32 byte, dibandingkan dengan `crypto.timingSafeEqual` | |
| Format | `$scrypt$ln=15,r=8,p=3$<salt>$<hash>` | Parameter ikut disimpan agar bisa dinaikkan nanti |

### 8.2 Alasan dan Alternatif

| Pilihan | Keputusan | Alasan |
| :--- | :--- | :--- |
| **scrypt** | Dipakai | Butuh banyak memori, sehingga tebakan massal dengan GPU lebih mahal. Tidak menambah pustaka |
| Argon2id | Tidak dipakai | Pilihan pertama OWASP, tetapi memerlukan pustaka native di Node.js 22 yang dipakai image Docker |
| bcrypt | Diganti | Masih layak untuk sistem lama, tetapi hanya memakai sekitar 4 KB memori dan mengabaikan byte setelah ke-72 |
| SHA-256 + salt + pepper | Dihapus | Terlalu cepat untuk kata sandi. Tidak pernah dipakai login, hanya oleh tes |

OWASP juga menerima `N=2^17, p=1` (128 MB). Pilihan 32 MB diambil agar beberapa login bersamaan tidak menghabiskan memori server kecil.

### 8.3 Perpindahan dari bcrypt

1. Saat login berhasil dengan hash bcrypt, sandi disimpan ulang sebagai scrypt.
2. Penggantian hanya terjadi bila hash di database masih sama dengan yang tadi diperiksa. Sandi yang diganti pada saat bersamaan tidak tertimpa.
3. Token sesi terikat ke hash, jadi sesi dibuat dari hash yang baru.

### 8.4 Konsekuensi

- Pemeriksaan sandi di laptop pengembang memakan sekitar 0,42 detik, sebelumnya sekitar 0,12 detik dengan bcrypt. Batas 5 percobaan per akun dan batas laju Nginx mencegah biaya ini dipakai untuk membebani server.
- Akun terdaftar dan tidak terdaftar memakan waktu yang hampir sama (median 433 ms dan 424 ms, 25 percobaan per kelompok).
- Akun yang masih memakai bcrypt lebih cepat (118 ms), sehingga bisa dibedakan sampai pemiliknya login atau sandinya diatur ulang. Semua akun perlu memakai scrypt sebelum rilis.

**Ditinjau ulang bila** Argon2id tersedia bawaan pada versi Node.js yang dipakai, atau OWASP menaikkan parameternya.

**Bukti:** `tests/lib/password.test.ts` (7 tes) dan `tests/api/password-upgrade.test.ts` (6 tes).
