# Matriks Keterlacakan dan Risiko Sisa: Kriptografi

Dokumen ini menelusuri setiap kebutuhan perlindungan ke fitur, mekanisme, kode, dan ujinya. Kode uji KR dijelaskan di [EVALUASI.md](../EVALUASI.md) dan dijalankan dengan `npm run uji:kripto`.

## 1. Kebutuhan sampai hasil uji

| ID | Kebutuhan perlindungan | Fitur | Mekanisme | Kode | Uji | Hasil |
| :-- | :--- | :--- | :--- | :--- | :--- | :-: |
| KP-01 | Kata sandi tidak terbaca walaupun database bocor | Daftar, masuk, ganti sandi | scrypt, salt acak | [password.ts](../lib/password.ts), [login.ts](../lib/login.ts) | KR-07, KR-08 | LULUS |
| KP-02 | Sesi tidak bisa dipalsukan atau dipakai lagi setelah logout | Semua halaman dan API yang butuh login | HMAC-SHA256, daftar sesi dicabut di PostgreSQL | [session.ts](../lib/session.ts) | KR-09, KR-10 | LULUS |
| KP-03 | Catatan reservasi dan data penghuni tidak terbaca atau berubah diam-diam | Pesan kamar (KEB-06), data penghuni | AES-256-GCM, AAD berisi kolom dan pemilik | [pii.ts](../lib/pii.ts), [reservation.ts](../lib/services/reservation.ts) | KR-01 sampai KR-06 | LULUS |
| KP-04 | Bukti reservasi asli dan tidak diubah | Bukti reservasi, halaman `/verifikasi-bukti` | Tanda tangan Ed25519 | [receipt-signature.ts](../lib/crypto/receipt-signature.ts) | KR-11, KR-12, KR-15 | LULUS |
| KP-05 | Kunci yang bocor bisa diganti dan dicabut | Panel kunci pengelola | Rotasi dan pencabutan, kunci privat terenkripsi | [key-manager.ts](../lib/crypto/key-manager.ts) | KR-13, KR-14, KR-16 | LULUS |
| KP-06 | Log tidak membocorkan rahasia | Log keamanan | HMAC-SHA256 untuk menyamarkan email | [security-logger.ts](../lib/security-logger.ts) | KR-17 | LULUS |
| KP-07 | Algoritma lemah tidak dipakai di kode aplikasi | Seluruh aplikasi | Pemeriksaan statis | [mutation-sweep.test.ts](../tests/crypto/mutation-sweep.test.ts) | KR-18 | LULUS |
| KP-08 | Data tidak terbaca di jaringan | HTTPS lewat Nginx | TLS 1.2 dan 1.3 | [rstay.conf](../infra/nginx/conf.d/rstay.conf) | [Pemindaian TLS (PT-16)](../security/final/evidence/tls-final.txt) | LULUS |
| KP-09 | Isi backup tidak terbaca | Backup database | AES-256-CBC, PBKDF2, checksum di dalam arsip | [backup-db.sh](../scripts/backup-db.sh) | [Laporan Tugas 3 KKS](../security/backup-restore-report.md) | Uji ulang pada rilis akhir belum dilakukan |

## 2. Parameter dan rujukan standar

| Mekanisme | Parameter | Rujukan |
| :--- | :--- | :--- |
| AES-256-GCM | Kunci 256 bit, nonce 96 bit acak, tag 128 bit | FIPS 197, NIST SP 800-38D |
| scrypt | N=2^15, r=8, p=3, salt 16 byte, hasil 32 byte | RFC 7914, OWASP Password Storage Cheat Sheet |
| HMAC-SHA256 | `SESSION_SECRET` minimal 32 karakter, sesi 24 jam | RFC 2104, FIPS 180-4 |
| Ed25519 | Kunci publik 32 byte, tanda tangan 64 byte | RFC 8032 |
| PBKDF2-HMAC-SHA256 (backup) | 600.000 iterasi, salt acak | RFC 8018, OWASP Password Storage Cheat Sheet |
| Pembanding rahasia | `crypto.timingSafeEqual` | Dokumentasi `node:crypto` |

Alasan memilih tiap algoritma ada di [KEPUTUSAN.md](../KEPUTUSAN.md).

## 3. Kunci

| Kunci | Melindungi | Tempat | Akibat bila bocor |
| :--- | :--- | :--- | :--- |
| `SESSION_SECRET` | Sesi login | `.env` | Penyerang yang juga mengetahui isi database bisa membuat sesi palsu |
| `PRODUCT_ENCRYPTION_KEY` | Catatan, data penghuni, dan kunci tanda tangan di database | `.env` | Semua data itu terbuka bila database ikut bocor |
| `RECEIPT_SIGNING_PRIVATE_KEY` | Bukti reservasi | `.env`, lalu tabel `SigningKey` terenkripsi setelah rotasi | Bukti palsu bisa dibuat sampai kuncinya dicabut |
| `CRYPTO_PEPPER` | Email yang disamarkan di log | `.env` | Email di log bisa ditebak dengan mencoba daftar email |
| `BACKUP_ENCRYPTION_KEY` | Arsip backup | `.env` | Seluruh isi backup terbuka |

Setiap kunci dipakai untuk satu keperluan, kecuali `PRODUCT_ENCRYPTION_KEY` yang juga membungkus kunci tanda tangan. Konteksnya dibedakan lewat AAD.

## 4. Titik lemah integrasi

Bagian ini membahas tempat data atau kunci berpindah antar komponen, karena di situ perlindungan paling mudah terlewati.

| ID | Titik perpindahan | Kelemahan | Penanganan | Status |
| :-- | :--- | :--- | :--- | :--- |
| TL-01 | Browser → Nginx → aplikasi | TLS berakhir di Nginx. Setelah itu data lewat jaringan Docker tanpa enkripsi | Port aplikasi dan database tidak dibuka ke luar (PT-16) | Diterima, lihat RS-03 |
| TL-02 | Database → respons API | Catatan didekripsi di server, jadi pemeriksaan hak akses yang keliru akan membocorkannya | Kepemilikan diperiksa sebelum data dikirim. Uji di `session-and-ownership.test.ts` | Ditangani |
| TL-03 | Database → `bacaPii()` | Dulu nilai tanpa awalan `v1:` dianggap data lama dan ditampilkan apa adanya, sehingga ciphertext bisa diganti teks biasa di database | Teks biasa ditolak dan diganti penanda (KR-02). Data lama harus dienkripsi dengan `scripts/encrypt-pii.ts` | Ditangani |
| TL-04 | Reservasi → reservasi lain milik pengguna yang sama | AAD berisi kolom dan pemilik, bukan ID reservasi. Catatan bisa ditukar antar reservasi milik orang yang sama | Pemindahan ke pengguna atau kolom lain ditolak (KR-04) | Terbuka, lihat RS-01 |
| TL-05 | Bukti → status reservasi terkini | Tanda tangan tetap sah walaupun reservasinya sudah dibatalkan | Status dibaca dari database saat verifikasi (KR-15) | Ditangani |
| TL-06 | Rotasi kunci → server dinyalakan ulang | Dulu status kunci hanya di memori, jadi kunci yang dicabut aktif lagi | Status disimpan di PostgreSQL (KR-14) | Ditangani |
| TL-07 | Backup → pemulihan | Sesi yang dicabut dan sandi lama ikut kembali ke isi backup | Ganti `SESSION_SECRET` dan sandi terkait setelah pemulihan | Prosedur manual |
| TL-08 | Aplikasi → log | Email dan sesi bisa terbawa ke log | Disamarkan dengan HMAC sebelum ditulis (KR-17) | Ditangani |

## 5. Keterbatasan dan risiko sisa

### Diketahui dan belum ditangani

| ID | Keterbatasan | Dampak | Alasan belum ditangani | Arah perbaikan |
| :-- | :--- | :--- | :--- | :--- |
| RS-01 | Enkripsi kolom tidak terikat ke ID reservasi (TL-04) | Pihak yang bisa menulis ke database dapat menukar catatan antar reservasi milik orang yang sama, mengembalikan catatan lama, atau mengosongkannya tanpa ketahuan | Perubahan AAD membutuhkan enkripsi ulang semua data | Tambahkan ID reservasi dan nomor versi ke AAD |
| RS-02 | Backup memakai AES-CBC yang tidak terautentikasi | Arsip yang diubah baru diketahui dari checksum setelah didekripsi. Pemulihan tetap dibatalkan sebelum database disentuh | `openssl enc` tidak mendukung GCM | Tambahkan HMAC atas arsip dengan kunci terpisah |
| RS-03 | Lalu lintas antar-container tidak dienkripsi | Terbaca oleh pihak yang menguasai komputer Docker | Semua container berada di satu komputer | Aktifkan TLS PostgreSQL bila database dipindah |
| RS-04 | Semua kunci berada di `.env` server yang sama | Server yang dikuasai penyerang membuka semua kunci sekaligus | Penyimpanan kunci khusus (KMS) di luar cakupan projek kuliah | Pindahkan kunci ke KMS |
| RS-05 | `PRODUCT_ENCRYPTION_KEY` belum bisa dirotasi otomatis | Bila bocor, semua data harus dienkripsi ulang secara manual | Format data belum menyimpan versi kunci | Tambahkan ID kunci pada data terenkripsi |
| RS-06 | Nama, email, dan telepon tersimpan sebagai teks biasa | Terbaca bila database bocor | Email dipakai untuk mencari akun saat login | Enkripsi telepon, dan pakai indeks HMAC untuk email |
| RS-07 | Verifikasi bukti membandingkan status, bukan harga atau tanggal terkini | Bila harga diubah langsung di database, bukti lama tetap dinyatakan sah | Aplikasi tidak menyediakan cara mengubah harga reservasi | Bandingkan semua kolom saat verifikasi |

### Di luar model ancaman

| ID | Keterbatasan | Dampak |
| :-- | :--- | :--- |
| RS-08 | Server atau akun pengelola yang sudah dikuasai penyerang | Penyerang bisa membaca data dan membuat bukti sah |
| RS-09 | Perangkat pengguna yang terkena malware | Sandi dan sesi bisa dicuri dari browser |
| RS-10 | Komputer kuantum skala besar | Ed25519 dapat dipalsukan. AES-256 tidak terdampak secara praktis |

### Batas pengujian

| ID | Keterbatasan | Dampak |
| :-- | :--- | :--- |
| RS-11 | Uji membuktikan pemakaian pustaka, bukan keamanan algoritmanya | Celah di `node:crypto` tidak akan terlihat dari uji ini |
| RS-12 | Pemeriksaan statis hanya mencakup `lib`, `actions`, dan `app/api` | Skrip backup tidak ikut diperiksa. AES-CBC di sana dicatat manual sebagai RS-02 |
| RS-13 | Selisih waktu respons login belum diukur ulang pada kode akhir | Kebocoran kecil lewat waktu respons bisa terlewat |

## 6. Fungsi yang belum terpasang ke alur produk

Fungsi berikut ada dan sudah diuji, tetapi belum dipakai pengguna. Karena itu tidak dihitung sebagai pemenuhan kebutuhan di bagian 1.

| Fungsi | Keadaan |
| :--- | :--- |
| `encryptProductNotesAction`, `decryptProductNotesAction` | Aksi server khusus pengelola, belum punya tampilan |
| `generateBookingMac`, `hashReservationData`, `generateSessionToken` | Hanya dipakai di uji Jest. Perannya sudah digantikan Ed25519 dan `lib/session.ts` |
