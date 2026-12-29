# Analisis Skenario Serangan: MITRE ATT&CK

Empat skenario serangan terhadap R-Stay dipetakan ke [MITRE ATT&CK Enterprise v20.2](https://attack.mitre.org/resources/versions/) (dirilis 13 Oktober 2026). Kontrol yang ditulis hanya yang ada di kode atau konfigurasi. Aturan deteksi ada di [`active.json`](../../infra/logging/rules/active.json), dan pengujiannya di [`run-attack-lab.sh`](../../scripts/run-attack-lab.sh).

Bukti deteksi yang ada berasal dari `sec-0.3`. Hasil pada kode `v1.0` ditambahkan setelah uji ulang.

## 1. Ringkasan

| Skenario | Tactic | Technique | Risiko | Peringatan |
| :--- | :--- | :--- | :--- | :--- |
| S1 Menebak sandi admin lalu merusak data | Credential Access, Initial Access, Impact | [T1110.001](https://attack.mitre.org/techniques/T1110/001/), [T1078](https://attack.mitre.org/techniques/T1078/), [T1485](https://attack.mitre.org/techniques/T1485/) | TM-01, TM-05 | RULE-001, RULE-005 |
| S2 Memalsukan atau memakai ulang cookie sesi | Credential Access, Lateral Movement | [T1606.001](https://attack.mitre.org/techniques/T1606/001/), [T1550.004](https://attack.mitre.org/techniques/T1550/004/) | TM-02 | RULE-003 |
| S3 Penyewa mengakses data orang lain | Collection, Impact | [T1213](https://attack.mitre.org/techniques/T1213/), [T1565.001](https://attack.mitre.org/techniques/T1565/001/) | TM-07, TM-10 | RULE-002 |
| S4 Memindai lalu mencoba injeksi | Reconnaissance, Initial Access | [T1595.002](https://attack.mitre.org/techniques/T1595/002/), [T1595.003](https://attack.mitre.org/techniques/T1595/003/), [T1190](https://attack.mitre.org/techniques/T1190/) | TM-09, TM-10 | RULE-004 |

## 2. S1: Menebak Sandi Admin lalu Merusak Data

Penyerang menebak kata sandi `ADMIN` di `/login`. Bila berhasil, ia masuk sebagai pengelola dan menghapus kamar atau reservasi.

| Langkah | Technique | Pencegahan | Deteksi |
| :--- | :--- | :--- | :--- |
| Menebak sandi | T1110.001 Password Guessing | Akun ditahan 15 menit setelah 5 kali gagal ([`lib/login.ts`](../../lib/login.ts)); Nginx membatasi 5 POST per menit per IP; hash scrypt | RULE-001: 5 kegagalan dalam 60 detik dari satu IP atau ke satu akun |
| Masuk dengan akun sah | T1078 Valid Accounts | Sesi 24 jam dan bisa dicabut; ganti sandi mematikan sesi lama | RULE-001 tingkat kritis, dengan batasan di bagian 6 |
| Menghapus data | T1485 Data Destruction | Hanya `ADMIN` yang dapat menghapus kamar; backup terenkripsi dan bisa dipulihkan | RULE-005: 3 penghapusan dalam 60 detik oleh satu akun |

## 3. S2: Memalsukan atau Memakai Ulang Cookie Sesi

Penyerang mengubah `role` di cookie `sesi`, atau memakai cookie curian yang sudah logout.

| Langkah | Technique | Pencegahan | Deteksi |
| :--- | :--- | :--- | :--- |
| Membuat cookie palsu | T1606.001 Web Cookies | Tanda tangan HMAC-SHA256; `role` dicocokkan ke database ([`lib/session.ts`](../../lib/session.ts)) | RULE-003: 2 kejadian `bad_signature` atau `malformed` dalam 60 detik |
| Memakai ulang cookie | T1550.004 Web Session Cookie | `HttpOnly`, `Secure`, `SameSite=Lax`, TLS; sesi yang logout dicatat sebagai dicabut | RULE-003: kejadian `revoked` |

Cookie curian yang **masih berlaku** tidak bisa dibedakan dari milik pengguna asli, sehingga tidak memicu peringatan.

## 4. S3: Penyewa Mengakses Data Orang Lain

Penyewa mengganti ID reservasi di URL API atau memanggil fungsi khusus pengelola. ATT&CK tidak punya technique khusus untuk IDOR, sehingga yang dipetakan adalah tujuan serangannya.

| Langkah | Technique | Pencegahan | Deteksi |
| :--- | :--- | :--- | :--- |
| Membaca reservasi orang lain | T1213 Data from Information Repositories | Pemeriksaan pemilik di API dan Server Actions; catatan dienkripsi AES-256-GCM | RULE-002: 3 penolakan `not_owner` atau `forbidden_role` dalam 120 detik |
| Mengubah harga atau status | T1565.001 Stored Data Manipulation | Hanya `ADMIN` yang boleh mengubah kamar dan status; harga dihitung server | RULE-002, ditambah log `data.*.mutated` |

## 5. S4: Memindai lalu Mencoba Injeksi

Penyerang mencari berkas seperti `/.env`, menebak nama halaman, lalu mencoba SQL injection dan XSS.

| Langkah | Technique | Pencegahan | Deteksi |
| :--- | :--- | :--- | :--- |
| Mencari celah | T1595.002 Vulnerability Scanning | Port 3000 dan 5432 tidak dibuka ke host; versi Nginx disembunyikan | RULE-004: satu permintaan dengan pola berbahaya |
| Menebak alamat | T1595.003 Wordlist Scanning | Nginx membatasi 20 permintaan per detik per IP | RULE-004: 10 respons 400, 404, atau 422 dalam 60 detik |
| Mencoba injeksi | T1190 Exploit Public-Facing Application | Query lewat Prisma, validasi Zod, dan *escaping* bawaan React | RULE-004: pola SQL injection, XSS, dan path traversal **di URL** |

## 6. Celah Deteksi yang Diketahui

| ID | Celah | Akibat |
| :--- | :--- | :--- |
| CD-01 | Peringatan kritis "login berhasil setelah brute-force" butuh 5 kegagalan dalam 60 detik sebelum login berhasil. Sejak penahanan akun ditambahkan, percobaan ke-6 selalu ditolak selama 15 menit | Sebelum diperbaiki, peringatan ini tidak bisa muncul. Setelah diperbaiki, sandi yang tertebak pada percobaan ke-1 sampai ke-4 masih luput |
| CD-02 | RULE-004 hanya membaca URL, bukan isi permintaan POST | Injeksi lewat formulir tidak terdeteksi, walaupun tetap dicegah |
| CD-03 | Peringatan hanya tampil di `rstay-log` | Serangan terlewat bila log tidak dipantau |
| CD-04 | Tebakan yang sangat lambat berada di bawah ambang RULE-001 | Tidak ada peringatan |

CD-01 dibuktikan pada 29 Desember 2026 dengan menjalankan `detection-engine.mjs` langsung: 4 kegagalan lalu login berhasil tidak menghasilkan peringatan. **Sudah diperbaiki di kode** pada hari yang sama lewat `ambang_kritis: 4`, dan kasus itu kini menghasilkan peringatan kritis di [`detection.test.mjs`](../../infra/logging/detection.test.mjs). Ambang 3 tidak dipakai karena salah ketik tiga kali oleh pengguna sah akan ikut memicu peringatan. Uji lewat aplikasi menyusul.

## 7. Respons

Penanganan mengikuti [playbook respons insiden](../incident-response-playbook.md). S1 yang berhasil masuk SEV-1. S2 dan S3 yang masih ditolak masuk SEV-3, sedangkan S4 masuk SEV-4.
