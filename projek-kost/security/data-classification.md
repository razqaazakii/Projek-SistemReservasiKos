# Klasifikasi & Perlindungan Data: R-Stay (`sec-0.3`)

Dokumen ini memetakan semua data pada [`prisma/schema.prisma`](../prisma/schema.prisma) dan [`asset-inventory.md`](asset-inventory.md) ke empat kelas. Status kontrol dibedakan: **Berjalan** berarti ada di kode atau konfigurasi saat ini, **Belum** berarti masih berupa celah yang diketahui.

## 1. Definisi Kelas

| Kelas | Arti | Dampak bila bocor |
| :--- | :--- | :--- |
| **Sangat Rahasia** (*Restricted*) | Kredensial dan kunci | Pengambilalihan akun atau seluruh sistem |
| **Rahasia** (*Confidential / PII*) | Data pribadi dan transaksi | Pelanggaran privasi penghuni (UU PDP) |
| **Internal** | Data operasional pengelola | Membantu penyerang mengenali sistem |
| **Publik** | Memang ditampilkan ke pengunjung | Tidak ada, tetapi integritasnya tetap penting |

## 2. Pemetaan Data

### Sangat Rahasia
| Data | Lokasi | Aset |
| :--- | :--- | :--- |
| `User.password` (hash scrypt) | PostgreSQL | AST-01 |
| Token sesi (cookie `sesi`) | Browser dan memori server | AST-02 |
| `SESSION_SECRET`, `PRODUCT_ENCRYPTION_KEY`, `ADMIN_REGISTRATION_KEY`, `CRYPTO_PEPPER` | `.env` | AST-09 |
| `DATABASE_URL`, `POSTGRES_PASSWORD` | `.env` | AST-09 |
| `BACKUP_ENCRYPTION_KEY` | `.env`, dengan salinan di luar laptop | AST-09 |
| TLS private key (`rstay.key`) | `infra/tls/certs/`, diabaikan Git | AST-13 |
| Kunci privat Ed25519 (`RECEIPT_SIGNING_PRIVATE_KEY`, `SigningKey.privateKeyEnc`) | `.env`, PostgreSQL (terenkripsi) | AST-10 |

### Rahasia (PII)
| Data | Lokasi | Aset |
| :--- | :--- | :--- |
| `Penghuni.nik`, `Penghuni.ktpImage` | PostgreSQL | AST-03 |
| `Penghuni.catatan`, `Reservation.notes` | PostgreSQL | AST-03, AST-05 |
| `User.name`, `User.email`, `User.phone` | PostgreSQL | AST-04 |
| `Reservation.totalPrice`, `checkInDate`, `durationMonths`, `status` | PostgreSQL | AST-05 |
| `Penghuni.biayaSewa`, `deposit`, `statusBayar`, `jatuhTempo`, `tanggalMasuk` | PostgreSQL | AST-05 |
| Catatan internal kamar | Hasil `encryptProductNotesAction`, belum punya kolom di database | AST-06 |

### Internal
| Data | Lokasi | Aset |
| :--- | :--- | :--- |
| Log akses Nginx, log galat aplikasi, peringatan `rstay-log` | stdout container | AST-11 |
| `User.role`, ID internal, relasi `userId`/`roomId`, `createdAt`, `updatedAt` | PostgreSQL | AST-06 |
| Konfigurasi operasional (`docker-compose.yml`, `infra/`) | Repositori | AST-08 |
| Arsip backup terenkripsi (`backups/*.tar.enc`) | Disk lokal, diabaikan Git | AST-12 |

Arsip backup masuk kelas Internal **hanya selama terenkripsi**. Dump yang sudah didekripsi berisi hash password dan PII, sehingga diperlakukan sebagai Sangat Rahasia.

### Publik
| Data | Lokasi | Aset |
| :--- | :--- | :--- |
| `Room.name`, `slug`, `price`, `type`, `location`, `facilities`, `images`, `isAvailable` | PostgreSQL, `/rooms`, `/api/v1/rooms` | AST-07 |

## 3. Kontrol per Kelas

### In Transit
| Kelas | Kontrol | Status |
| :--- | :--- | :--- |
| Semua | Hanya TLS 1.2/1.3 dengan ECDHE + AEAD; port 80 dialihkan ke 443; HSTS ([`tls-scan-report.txt`](evidence/scans/tls-scan-report.txt)) | Berjalan |
| Sangat Rahasia | Cookie `sesi`: `HttpOnly`, `Secure`, `SameSite=Lax` | Berjalan |
| Rahasia | Lalu lintas web ke database hanya lewat `rstay-data-net` (`internal: true`) | Berjalan |
| Rahasia | Enkripsi koneksi proxy ke web dan web ke PostgreSQL | Belum. Lalu lintas ini polos di dalam satu host Docker |

### At Rest
| Kelas | Kontrol | Status |
| :--- | :--- | :--- |
| Sangat Rahasia | Password di-hash scrypt (`lib/password.ts`). Hash bcrypt lama diganti saat login | Berjalan |
| Sangat Rahasia | Kunci hanya di `.env`; tidak ada nilai cadangan di kode ([`secrets-scan-report.txt`](evidence/scans/secrets-scan-report.txt)) | Berjalan |
| Rahasia | Catatan internal kamar: AEAD AES-256-GCM dengan AAD `kamar:<roomId>` | Sebagian. Fungsi ada dan diuji, hasilnya belum disimpan ke database |
| Rahasia | `Reservation.notes`, `Penghuni.nik`, `Penghuni.catatan`: AES-256-GCM dengan AAD `<kolom>:<userId>` ([`lib/pii.ts`](../lib/pii.ts)) | Berjalan, diuji di `tests/lib/pii.test.ts` dan pada database nyata ([`pii-encryption-test.txt`](evidence/scans/pii-encryption-test.txt)) |
| Rahasia | `Penghuni.ktpImage` dienkripsi | Belum perlu: tidak ada kode yang mengisi kolom ini. Wajib memakai `lib/pii.ts` sebelum mulai dipakai |
| Rahasia | `User.name`, `email`, `phone`, dan nominal transaksi | Belum. Teks polos. `email` dipakai untuk pencarian dan login. Dilindungi isolasi jaringan, kontrol akses, dan backup terenkripsi |
| Internal | Backup AES-256-CBC + PBKDF2 dan SHA-256 ([`backup-restore-report.md`](backup-restore-report.md)) | Berjalan |

Saat ini `Penghuni.nik` hanya berisi penanda `BELUM_DIISI` yang terenkripsi, karena pendaftaran memeriksa NIK tanpa menyimpannya.

Baris yang dibuat sebelum enkripsi dipasang tetap teks polos sampai skrip ini dijalankan:
`npx tsx scripts/encrypt-pii.ts` untuk menghitung, lalu tambahkan `--apply` untuk mengenkripsi.

Kunci PII tidak boleh diganti begitu saja. Setelah ada data terenkripsi, rotasi `PRODUCT_ENCRYPTION_KEY` membutuhkan enkripsi ulang; tanpa itu catatan lama tidak bisa dibuka.

### In Use
| Kelas | Kontrol | Status |
| :--- | :--- | :--- |
| Sangat Rahasia | Hash password tidak dikirim ke klien: `select` eksplisit di `/api/v1/*`, `SAFE_USER_SELECT` di `actions/booking.ts` | Berjalan |
| Rahasia | RBAC (`ADMIN`) dan ReBAC (pemilik data) di `proxy.ts`, Server Actions, dan API | Berjalan |
| Rahasia | Log akses Nginx tidak mencatat query string, cookie, atau isi request | Berjalan |
| Rahasia | Log keamanan: email disamarkan, target login dan sesi berupa HMAC, tanpa password, token, atau query string ([`lib/security-logger.ts`](../lib/security-logger.ts)) | Berjalan, diuji di `tests/lib/security-logger.test.ts`. Alamat IP dan ID akun tetap tercatat, jadi log diperlakukan sebagai Rahasia |
| Rahasia | Masking PII pada log aplikasi | Sebagian. `lib/pii.ts` tidak mencatat isi data, tetapi `console.error` lain mencetak objek galat apa adanya |
| Rahasia | `localStorage` tidak berisi PII. Profil dibaca dari sesi server (`/api/v1/auth/me`), dan sisa data versi lama dihapus otomatis | Berjalan, diuji di `tests/lib/auth-client.test.ts` |
| Rahasia | Foto profil dan username hanya di `sessionStorage`, hilang saat tab ditutup atau logout | Berjalan |
| Publik | Hanya `ADMIN` yang dapat mengubah katalog | Berjalan |
