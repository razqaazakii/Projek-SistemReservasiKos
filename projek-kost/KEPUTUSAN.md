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

## 4. Integrasi Tanda Tangan Digital Ed25519 pada Alur Utama Reservasi (Bagian A)

### 4.1 Kebutuhan Bisnis & Alur Utama (`KEB-06`)
Pada platform **R-Stay**, bukti pemesanan kamar kos merupakan dokumen transaksi bernilai uang (nominal sewa, durasi, tanggal masuk, dan status `PENDING`/`CONFIRMED`/`CANCELLED`). Pihak ketiga seperti **orang tua/wali mahasiswa** maupun **pengelola kos** perlu memverifikasi bahwa bukti reservasi benar-benar diterbitkan oleh server R-Stay dan tidak diubah sepihak (misalnya nominal diperkecil atau status diubah dari `PENDING` menjadi `CONFIRMED`).

Mekanisme yang diintegrasikan ke alur utama reservasi:
- **Tanda Tangan Digital Ed25519 (RFC 8032)** menggunakan pustaka bawaan terstandar **`node:crypto`** (OpenSSL engine; bukan algoritma buatan sendiri).
- Terpasang langsung pada:
  1. `POST /api/v1/reservations` — menerbitkan objek `receipt` bertanda tangan Ed25519 otomatis saat reservasi dibuat (`PENDING`).
  2. `PATCH /api/v1/reservations/{id}` — menerbitkan ulang `receipt` bertanda tangan baru saat admin mengubah status (`CONFIRMED`/`CANCELLED`).
  3. `GET /api/v1/reservations/{id}/receipt` — mengambil bukti reservasi bertanda tangan (wajib login + ReBAC pemilik/`ADMIN`).
  4. `POST /api/v1/reservations/verify-receipt` — memverifikasi keaslian bukti secara publik memakai kunci publik Ed25519 dan status registry kunci.
  5. `GET /api/v1/crypto/public-key` — mempublikasikan kunci publik SPKI dan fingerprint SHA-256 tanpa pernah membocorkan kunci privat.
  6. Halaman antarmuka `/verifikasi-bukti` (`app/verifikasi-bukti/page.tsx`) untuk verifikasi langsung dan simulasi demo.

### 4.2 Tabel Peran Kunci

| Nama Kunci / Entitas | Pemegang Kunci | Jenis & Algoritma | Fungsi Keamanan | Lokasi Penyimpanan |
| :--- | :--- | :--- | :--- | :--- |
| **`RECEIPT_SIGNING_PRIVATE_KEY`** | Server Backend R-Stay saja | Kunci Privat **Ed25519** (PKCS#8) | Menandatangani payload bukti reservasi kanonik (`rstay-receipt-v1`). | Environment variable `.env` (diabaikan Git) / memori proses server saat rotasi aktif. Tidak pernah dikirim ke klien. |
| **Kunci Publik Verifikasi (`publicKeyPem`)** | Publik (Penyewa, Wali, Admin, Pihak Ketiga) | Kunci Publik **Ed25519** (SPKI PEM + fingerprint SHA-256) | Memverifikasi keaslian tanda tangan bukti reservasi tanpa bisa memalsukan tanda tangan baru. | Registry kunci server (`lib/crypto/key-manager.ts`), dipublikasikan via `GET /api/v1/crypto/public-key`. |
| **Identitas Kunci (`keyId`)** | Publik (tertanam di `receipt.payload`) | String pengenal versi kunci | Memilih kunci publik yang tepat saat verifikasi lintas rotasi dan mengecek status pencabutan (`active` / `retired` / `revoked`). | Metadata bukti reservasi & registry kunci server. |

### 4.3 Diagram Alur Data (Penerbitan, Verifikasi, Rotasi, & Pencabutan)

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
         +--> Cari keyId di registry kunci publik (lib/crypto/key-manager.ts)
                |-- Tidak ada     --> Ditolak: KEY_NOT_FOUND
                |-- Status revoked --> Ditolak: KEY_REVOKED (fail-closed)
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

## 5. Keputusan Desain Fitur & Perbandingan Alternatif (Bagian B)

### 5.1 Alternatif Mekanisme Kunci Publik

| Kriteria | Tanda Tangan Digital (**Pilihan R-Stay**) | Enkripsi Hibrida (RSA/X25519 + AES-GCM) | Pertukaran Kunci ECDH + HKDF |
| :--- | :--- | :--- | :--- |
| **Tujuan Utama** | Membuktikan **keaslian penerbit & integritas** bukti reservasi agar dapat diverifikasi siapa pun. | Mengirim berkas rahasia agar hanya satu penerima tertentu yang dapat membacanya. | Membuat kunci rahasia simetris bersama untuk kanal komunikasi dua arah. |
| **Kesesuaian dengan Alur R-Stay** | **Sangat cocok** untuk bukti reservasi (`KEB-06`) karena penyewa, wali, dan admin perlu mengecek keaslian tanpa mendekripsi isi. | Kurang relevan untuk verifikasi publik bukti transaksi; kerahasiaan data internal database sudah ditangani AEAD AES-256-GCM (Tugas 2). | Lebih cocok untuk protokol transport (TLS sudah dijalankan Nginx) dibanding bukti dokumen persisten. |
| **Verifikasi oleh Pihak Ketiga** | **Ya** (cukup kunci publik). | Tidak (butuh kunci privat penerima). | Tidak (kunci simetris bersama). |

### 5.2 Alternatif Algoritma Tanda Tangan Digital

| Kriteria | Ed25519 (**Pilihan R-Stay**) | ECDSA P-256 (`secp256r1`) | RSA-PSS (2048-bit) |
| :--- | :--- | :--- | :--- |
| **Ukuran Kunci & Tanda Tangan** | Sangat ringkas (kunci publik 32 byte, signature 64 byte). | Ringkas (signature ±64–72 byte ASN.1). | Besar (kunci 256 byte, signature 256 byte). |
| **Ketahanan Nonce** | **Deterministik** (bebas risiko kebocoran kunci privat akibat nonce acak lemah). | Bergantung pada CSPRNG per tanda tangan (nonce berulang membocorkan kunci privat). | Tidak memakai nonce kurva, namun jauh lebih lambat. |
| **Dukungan & Kecepatan** | Native di `node:crypto` (RFC 8032), sangat cepat untuk penandatanganan & verifikasi. | Native di `node:crypto`. | Native, namun generasi kunci & sign lebih lambat. |

### 5.3 Alternatif Manajemen Kunci

| Kriteria | Registry Multi-Versi (`active` / `retired` / `revoked`) (**Pilihan R-Stay**) | Satu Kunci Statis Tunggal di `.env` |
| :--- | :--- | :--- |
| **Dampak Rotasi Kunci** | **Tanpa downtime**: bukti lama tetap valid dengan kunci `retired`, bukti baru memakai kunci `active`. | Seluruh bukti lama langsung dianggap palsu saat kunci diganti. |
| **Penanganan Kompromi** | Kunci yang dicurigai bocor dapat langsung ditandai `revoked` (*fail-closed*) dan otomatis diganti. | Memerlukan restart manual dan tidak membedakan kunci usang vs bocor. |

---

## 6. Pengelolaan Siklus Hidup Kunci (`lib/crypto/key-manager.ts`)

1. **Pembangkitan Kunci:** Menggunakan `crypto.generateKeyPairSync('ed25519', ...)` (CSPRNG OpenSSL). Tersedia skrip CLI `npm run generate:signing-key` yang mencetak `RECEIPT_SIGNING_PRIVATE_KEY` dalam format base64 PKCS#8 beserta kunci publik SPKI.
2. **Penyimpanan Kunci:** Kunci privat dibaca dari environment variable `RECEIPT_SIGNING_PRIVATE_KEY` di `.env` (diabaikan `.gitignore`; `.env.example` hanya berisi placeholder kosong). Di lingkungan `NODE_ENV=production`, aplikasi bersifat **fail-closed** dan menolak berjalan bila `RECEIPT_SIGNING_PRIVATE_KEY` kosong.
3. **Rotasi Kunci (*Graceful Rotation*):** Endpoint khusus `ADMIN` `POST /api/v1/crypto/keys/rotate` mengubah kunci sebelumnya menjadi `retired`, menghapus `privateKeyPem` lama dari memori, dan mengaktifkan pasangan kunci baru. Bukti lama tetap lolos verifikasi.
4. **Pencabutan Kunci (*Fail-Closed Revocation*):** Endpoint khusus `ADMIN` `POST /api/v1/crypto/keys/revoke` menandai `keyId` menjadi `revoked` beserta alasan & timestamp, menghapus kunci privatnya, dan otomatis menerbitkan kunci pengganti baru bila kunci yang dicabut adalah kunci `active`. Setiap bukti dari kunci `revoked` ditolak dengan `KEY_REVOKED`.

---

## 7. Matriks Skenario Uji Tugas 3 (`tests/crypto/public-key-receipt.test.ts`)

| No | Bagian | Skenario Pengujian | Jenis | Status yang Diharapkan |
| :-: | :-: | :--- | :---: | :--- |
| 1 | A | `POST /api/v1/reservations` menerbitkan bukti Ed25519 & valid diverifikasi | Positif | `201`, `valid: true`, `reason: 'VALID'` |
| 2 | A | `PATCH /api/v1/reservations/{id}` (`ADMIN`) menerbitkan bukti baru status `CONFIRMED` | Positif | `200`, `valid: true`, `status: 'CONFIRMED'` |
| 3 | A | `GET /api/v1/reservations/{id}/receipt` menegakkan `401` dan ReBAC `403` | Negatif & Positif | Tamu `401`, bukan pemilik `403`, pemilik `200` |
| 4 | A | `GET /api/v1/crypto/public-key` bebas dari kunci privat | Positif | `200`, SPKI PEM + SHA-256, tanpa `PRIVATE KEY` |
| 5 | A | Manipulasi `totalPrice` atau `status` pada bukti reservasi | Negatif | `valid: false`, `reason: 'INVALID_SIGNATURE'` |
| 6 | A | Tanda tangan palsu dari kunci privat penyerang lain | Negatif | `valid: false`, `reason: 'INVALID_SIGNATURE'` |
| 7 | B | Pemuatan kunci privat dari env & *fail-closed* di produksi tanpa env | Positif & Negatif | Muat `keyId` env; lempar galat di `production` bila kosong |
| 8 | B | Rotasi kunci halus (`POST /api/v1/crypto/keys/rotate`) | Positif | Kunci lama `retired` tetap `valid: true`; bukti baru memakai kunci `active` baru |
| 9 | B | Pencabutan kunci (`POST /api/v1/crypto/keys/revoke`) | Negatif & Positif | Bukti kunci `revoked` ditolak `KEY_REVOKED`; kunci aktif otomatis diganti |
| 10 | B | Cabut `keyId` tidak ada (`404`) & cabut ulang kunci `revoked` (`409`) | Negatif | RFC 9457 `404` & `409` |
| 11 | B | RBAC endpoint manajemen kunci tanpa sesi (`401`) & `PENYEWA` (`403`) | Negatif | Seluruh akses ilegal ditolak `401`/`403` |
| 12 | B | Validasi masukan JSON rusak (`400`) & payload cacat (`422`) | Negatif | RFC 9457 `400` & `422` |