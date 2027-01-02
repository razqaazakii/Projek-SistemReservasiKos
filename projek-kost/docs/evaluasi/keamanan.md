# Evaluasi Keamanan R-Stay `v1.0`

Ringkasan uji negatif dan evaluasi ulang risiko pada rilis `v1.0`. Rincian kontrol per kategori OWASP ada di [docs/keamanan.md](../keamanan.md), dan rincian pentest di [pentest-results.md](../../security/final/pentest-results.md).

## 1. Tujuan

1. Membuktikan bahwa masukan dan tindakan yang **seharusnya ditolak** memang ditolak (uji negatif).
2. Menilai ulang tingkat risiko dari [risk-register.md](../../security/risk-register.md) setelah semua kontrol `v1.0` terpasang.

## 2. Metode dan Alat

| Metode | Alat | Bukti |
| :--- | :--- | :--- |
| Uji otomatis di dalam aplikasi | Vitest (258 tes), Jest (14 tes), Playwright (26 tes) | `npm run test:run`, `npm run test:crypto`, `npm run e2e` |
| Uji penetrasi terbatas *grey-box* | Skrip Node.js + Playwright, `curl`, `psql` | [pentest-results.md](../../security/final/pentest-results.md), [pentest-run-20261230.json](../../security/final/evidence/pentest-run-20261230.json) |
| Uji operasional | `scan-secrets.sh`, `test-pii-encryption.sh`, `restore-drill.sh`, `run-attack-lab.sh` | [security/evidence/scans/](../../security/evidence/scans/), [attack-lab-alerts-20261230.jsonl](../../security/final/evidence/attack-lab-alerts-20261230.jsonl), [simulasi insiden v1.0](../../security/final/incident-simulation-v1.0.md) |
| Audit pustaka | `npm audit --omit=dev` | [PT-17-zod.md](../../security/final/evidence/PT-17-zod.md) |

## 3. Kondisi

| Aspek | Nilai |
| :--- | :--- |
| Tanggal | 29–30 Desember 2026 |
| Kode | `final/rilis-v1.0`, commit `166d1f4` (pentest dan uji operasional) |
| Sasaran | Kontainer Docker lokal di belakang Nginx (`https://localhost`) dan database uji `produk_test` |
| Data | Data sintetis dan akun uji buatan; database Docker dipulihkan dari backup setelah uji |
| Izin | [pentest-scope.md](../../security/final/pentest-scope.md), disetujui pemilik 29 Desember 2026 |

## 4. Data: Ringkasan Uji Negatif

| Kategori | Yang dicoba | Hasil yang diharapkan | Hasil |
| :--- | :--- | :--- | :-: |
| Autentikasi | Tebak sandi 6 kali (PT-01) | Ditahan setelah 5 kali; Nginx 429 | Lulus |
| Autentikasi | Bandingkan respons email terdaftar/tidak (PT-02) | Status dan isi sama | Lulus, dengan catatan waktu |
| Autentikasi | Daftar `ADMIN` tanpa kode / kode salah (PT-03) | Ditolak, akun tidak dibuat | Lulus |
| Sesi | Cookie diubah, peran dipalsukan, dipakai setelah logout (PT-04) | 401 | Lulus |
| Sesi | CSRF dari situs lain (PT-06) | Ditolak, data tidak berubah | Lulus |
| Otorisasi | Penyewa mengakses reservasi orang lain (PT-07) | 403, tanpa kebocoran | Lulus |
| Otorisasi | Tamu/penyewa memanggil 7 fungsi pengelola (PT-08) | 401 / 403 | Lulus |
| Otorisasi | Mengulas tanpa hak, mengulas dua kali | 401 / 403 / 409 | Lulus ([reviews.test.ts](../../tests/api/reviews.test.ts)) |
| Injeksi | SQL injection pada kueri, ID, login (PT-09) | 400/422, tanpa galat database | Lulus |
| Injeksi | XSS tersimpan dan terpantul di 5 halaman (PT-10) | Tidak ada skrip yang berjalan | Lulus |
| Logika bisnis | Kirim harga, status, `userId` sendiri (PT-11) | Diabaikan; harga dari server | Lulus |
| SSRF & redirect | Alihkan geocode dan redirect login (PT-12, PT-13) | Host dan tujuan tetap | Lulus |
| Penanganan galat | JSON rusak, isi 6 MB (PT-14) | 4xx tanpa jejak internal | Lulus |
| Integritas | Ubah isi bukti reservasi (PT-18) | `INVALID_SIGNATURE` | Lulus |
| Kriptografi | Ciphertext diubah, kunci/AAD salah | Ditolak | Lulus (14 tes Jest, `pii.test.ts`) |
| Rahasia | Rahasia di riwayat Git | Tidak ada temuan terbuka | Lulus |
| Data pribadi | Catatan reservasi di database | Tersimpan sebagai ciphertext, 0 baris teks biasa | Lulus |
| Pemulihan | Hapus database lalu pulihkan dari backup | Data identik, ≤ 15 menit | Lulus (11,8 detik) |
| Deteksi | Empat skenario serangan + lalu lintas normal | ≥ 3 skenario memicu peringatan, tanpa positif palsu | Lulus (4 aturan, 0 positif palsu) |

## 5. Evaluasi Ulang Risiko `v1.0`

Skala dan skor mengikuti [risk-register.md](../../security/risk-register.md) (skor = Kemungkinan × Dampak).

| Risiko | Skor awal | Skor residual `v1.0` | Bukti `v1.0` | Perubahan sejak `sec-0.3` |
| :--- | :---: | :---: | :--- | :--- |
| TM-10 Akses fungsi pengelola | 9 | 3 Sedang | PT-03, PT-08 | Peran dibaca dari database di setiap permintaan; pendaftaran `ADMIN` wajib kode |
| TM-04 Manipulasi harga | 9 | 3 Sedang | PT-11 | Status hanya maju, dibatasi enum PostgreSQL |
| TM-08 Penyadapan jaringan | 9 | 3 Sedang | PT-15, PT-16 | Tetap; CSP ditambahkan |
| TM-01/02 Akun & sesi | 6 | 3 Sedang | PT-01, PT-02, PT-04, PT-05, PT-06 | Penahanan akun, scrypt, sesi lama berakhir saat ganti sandi |
| TM-07 Kebocoran PII | 6 | 3 Sedang | PT-07, uji enkripsi PII | Ciphertext rusak atau teks biasa di kolom terenkripsi ditolak |
| TM-05 Tanpa jejak audit | 6 | 2 Rendah | Attack lab: 4 aturan terpicu | Ambang peringatan kritis diperbaiki (`ambang_kritis: 4`) |
| TM-09 DoS | 6 | 4 Sedang | PT-01 (429), PT-14 (413), restore drill | Tetap |

Tidak ada risiko yang tersisa di level Tinggi atau Sangat Tinggi. Pentest tidak menemukan celah yang mengubah penilaian residual.

## 6. Interpretasi

Semua uji negatif berhasil ditolak oleh kontrol yang direncanakan, dan sebagian besar ditolak oleh lebih dari satu lapis. Contohnya, akses fungsi pengelola ditolak oleh `proxy.ts`, penjaga API, dan Server Action, sedangkan tebakan sandi ditahan oleh aplikasi dan Nginx. Satu-satunya temuan berskor dasar High (`zod`) hanya terjangkau oleh akun `ADMIN` dan sudah dimitigasi dengan pembatasan jumlah item.

## 7. Keterbatasan

- Pentest dijalankan oleh pengembang sendiri dengan bantuan asisten AI, sehingga bukan audit independen.
- Image Docker hanya dipindai Trivy pada 25 Desember (1 Critical, 39 High di npm bawaan image dan Alpine, bukan di kode aplikasi). Temuan diterima dengan alasan tertulis dan dijadwalkan di RP-09; pemindaian ulang pada `v1.0` belum dilakukan.
- Simulasi insiden pada `v1.0` (1 Januari 2027) dijalankan Claude atas permintaan pemilik mengikuti playbook, bukan oleh tim penanggap manusia ([laporan](../../security/final/incident-simulation-v1.0.md)).
- Selisih waktu login hanya diukur dengan tiga percobaan (PT-02).
- RULE-005 (penghapusan massal) belum dibuktikan lewat Docker pada `v1.0`; peringatan kritis "login berhasil setelah brute-force" sudah terbukti pada 1 Januari 2027.
- Alamat publik belum diuji; pengujiannya butuh izin baru.

## 8. Daftar Perbaikan

| ID | Masalah | Status |
| :--- | :--- | :--- |
| RP-01 | `zod` 3.25.76 (High) | Dimitigasi; pindah ke Zod 4 setelah rilis |
| RP-02 | Peringatan kritis akun diambil alih tidak muncul | Diperbaiki di kode; uji lewat Docker menyusul |
| RP-03 | CSP belum ada | Diperbaiki dan diuji ulang |
| RP-04 s.d. RP-08 | Notifikasi peringatan, backup terjadwal, MFA admin, enkripsi kontak, TLS antar-container | Direncanakan ([security-policy.md](../../security/final/security-policy.md)) |
| Revisi Tugas 2 | Pembatasan pendaftaran `ADMIN` dan pemeriksaan sesi/peran pada operasi kamar | Diterapkan dan diuji (PT-03, PT-08) |
