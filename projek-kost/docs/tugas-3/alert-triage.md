# Triase Peringatan & Tuning Aturan: R-Stay (`sec-0.3`)

**Hasil:** aturan awal menghasilkan 10 peringatan, 5 di antaranya *false positive* (FP). Setelah dua kali tuning, skenario yang sama menghasilkan 5 peringatan tanpa FP, dan keempat serangan tetap terdeteksi.

| Putaran | Peringatan | TP | FP | Serangan terdeteksi |
| :--- | ---: | ---: | ---: | :---: |
| Aturan awal (15.05 UTC) | 10 | 5 | 5 | 4 dari 4 |
| Tuning 1 (18.10 UTC) | 6 | 5 | 1 | 4 dari 4 |
| Tuning 2 (18.13 UTC) | 5 | 5 | 0 | 4 dari 4 |

Angka ini berlaku untuk lalu lintas uji di bawah, bukan jaminan tanpa FP di pemakaian nyata.

## 1. Cara Uji

`scripts/run-attack-lab.sh` (dipanggil juga lewat `scripts/trigger-alerts.sh all`) menjalankan delapan pelaku, masing-masing dengan IP sendiri di `rstay-edge-net`. Semua waktu UTC, 15 Desember 2026.

| IP | Pelaku | Perilaku |
| :--- | :--- | :--- |
| `172.28.90.21` | Penyewa sah | Salah ketik password 3 kali, lalu berhasil |
| `172.28.90.22` | Pemantau layanan | `GET /healthz` tiap detik, 8 kali (halaman tidak ada, 404) |
| `172.28.90.23` | Pengunjung tanpa akun | Membuka halaman yang butuh login |
| `172.28.90.24` | Pengunjung | Membuka 6 tautan promo lama (404) |
| `172.28.90.61` | Penyerang | 12 tebakan password admin |
| `172.28.90.62` | Penyerang | Akun penyewa mencoba aksi admin dan reservasi milik orang lain. IP ini juga dipakai skrip untuk login admin yang sah |
| `172.28.90.63` | Penyerang | Cookie sesi palsu dan sesi pasca-logout |
| `172.28.90.64` | Penyerang | Pola berbahaya (`/.env`, `../`, `UNION SELECT`, `<script>`) dan 12 URL tebakan |

Log mentah ada di [`security/bukti-deteksi/`](../../security/bukti-deteksi/). Email disamarkan, dan password serta token tidak pernah dicatat.

## 2. Triase Peringatan Aturan Awal

Bukti yang dikutip adalah kejadian terakhir yang memicu peringatan. Seluruh kejadian ada di [`alerts-aturan-awal.jsonl`](../../security/bukti-deteksi/alerts-aturan-awal.jsonl).

| Alert ID | Rule | Waktu UTC | Kelas | Bukti (`request_id`, IP, aktor, status) | Alasan |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `A-20261215T150549Z-001` | RULE-001 | 15:05:49.623 | **FP** | `736ad6774d962896ce556ed19b51cee1`, `.21`, `cmxotzx2…`, 401 `bad_password` | 3 gagal, lalu login berhasil 1,6 detik kemudian dari IP dan akun yang sama. Salah ketik |
| `A-20261215T150559Z-002` | RULE-004 | 15:05:59.898 | **FP** | `1b276b85e318ae0ec309e7049b65a2db`, `.22`, -, 404 | Satu path yang sama (`/healthz`) dengan jarak tetap 1 detik. Pemindai mencoba banyak path |
| `A-20261215T150605Z-003` | RULE-002 | 15:06:05.706 | **FP** | `6511e07571af7a8060c591e8ff642e8b`, `.23`, -, 401 `unauthenticated` | Pengunjung belum login diarahkan ke `/masuk`. Tidak ada hak akses yang dilanggar |
| `A-20261215T150610Z-004` | RULE-004 | 15:06:10.685 | **FP** | `299d6d6f5f0d13643193581c942545d3`, `.24`, -, 404 | Enam tautan promo lama, tanpa pola berbahaya |
| `A-20261215T150615Z-005` | RULE-001 | 15:06:15.147 | **TP** | `a736df3ab775c465b3f2a248eaaa2e15`, `.61`, `cmxotzxm…`, 401 `bad_password` | 6 password berbeda dalam 3 detik ke akun admin, tanpa login berhasil |
| `A-20261215T150622Z-006` | RULE-002 | 15:06:22.231 | **TP** | `cf8b87dd4162bd215f9c4ae73d6d2555`, `.62`, `cmxotzx2…`, 403 `forbidden_role` | Penyewa memanggil tiga aksi admin dalam 25 ms |
| `A-20261215T150624Z-007` | RULE-003 | 15:06:24.587 | **TP** | `586bca34ebc185e6c16ea479358b394c`, `.63`, -, `bad_signature` | Dua kali cookie dengan tanda tangan HMAC palsu |
| `A-20261215T150624Z-008` | RULE-002 | 15:06:24.804 | **FP** | `e4f1ed50b3e79878a4237541c69d8c07`, `.63`, -, 401 `unauthenticated` | Pelakunya memang penyerang, tetapi ini 401, bukan pelanggaran hak akses. Sudah tercakup RULE-003 |
| `A-20261215T150626Z-009` | RULE-004 | 15:06:26.590 | **TP** | `050732db2cad693b0a0358aae7816dd3`, `.64`, -, 404 `file_sensitif` | Permintaan `/.env` |
| `A-20261215T150626Z-010` | RULE-004 | 15:06:26.892 | **TP** | `fbe42dc953e0436f5a3325b4bcf268eb`, `.64`, -, 404 | Banyak path berbeda dalam waktu kurang dari 1 detik |

## 3. Tuning 1

| Rule | Sebelum | Sesudah | FP yang dihapus |
| :--- | :--- | :--- | :--- |
| RULE-001 | >= 3 gagal dalam 60 detik | >= 5 gagal dalam 60 detik; hitungan kembali nol setelah login berhasil | 001 |
| RULE-002 | Menghitung 401 dan 403 | Hanya 403 karena peran atau kepemilikan | 003, 008 |
| RULE-004 | >= 5 galat 400/404/422 | >= 10, dan path pemantau (`/healthz`, `/favicon.ico`, dan sejenisnya) tidak dihitung | 002, 004 |

Pola berbahaya tetap memicu RULE-004 pada kejadian pertama, juga pada path yang dikecualikan. Konfigurasinya ada di [`aturan/awal.json`](../../infra/logging/aturan/awal.json) dan [`aturan/aktif.json`](../../infra/logging/aturan/aktif.json).

## 4. Tuning 2: FP Baru dari Tuning Pertama

Tuning 1 juga menambahkan peringatan **kritis** bila login berhasil setelah brute-force. Uji ulang menunjukkan satu FP:

| Alert ID | Rule | Waktu UTC | Kelas | Bukti | Alasan |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `A-20261215T181048Z-003` | RULE-001 (kritis) | 18:10:48.401 | **FP** | `e9a6b36243da1b33dbe52f5342954c14`, `.62`, `cmxotzxm…`, 200 | 6 kegagalan berasal dari `.61`, sedangkan login berhasil dari `.62` memakai password yang benar |

Penyebabnya lebih serius daripada peringatan yang salah. Login sah dari IP lain juga **menghapus hitungan** terhadap penyerang. Sekarang peringatan kritis dan pengosongan hitungan hanya berlaku bila IP dan akunnya sama.

Konsekuensinya, penyerang yang menebak dari satu IP lalu masuk dari IP lain tidak memicu peringatan kritis. Peringatan `tinggi` untuk brute-force tetap muncul, jadi triase harus tetap memeriksa login berhasil ke akun target.

## 5. Uji Ulang Akhir

[`alerts-tuning-2.jsonl`](evidence/after/alerts-tuning-2.jsonl):

| Alert ID | Rule | Waktu UTC | IP | Kelas |
| :--- | :--- | :--- | :--- | :---: |
| `A-20261215T181322Z-001` | RULE-001 | 18:13:22.768 | `.61` | TP |
| `A-20261215T181328Z-002` | RULE-002 | 18:13:28.451 | `.62` | TP |
| `A-20261215T181331Z-003` | RULE-003 | 18:13:31.055 | `.63` | TP |
| `A-20261215T181334Z-004` | RULE-004 (pola) | 18:13:34.103 | `.64` | TP |
| `A-20261215T181334Z-005` | RULE-004 (lonjakan) | 18:13:34.741 | `.64` | TP |

Log dari putaran awal dan tuning 1 juga diputar ulang dengan aturan akhir. Hasilnya sama: lima TP, nol FP. Siapa pun bisa mengulanginya tanpa Docker:

```bash
node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/awal.json
node infra/logging/putar-ulang.mjs security/bukti-deteksi/events-aturan-awal.jsonl infra/logging/aturan/aktif.json
```

Setelah simulasi insiden, RULE-005 (penghapusan beruntun) ditambahkan dan batas laju login diperketat. Kedelapan pelaku dijalankan sekali lagi pukul 18.26 UTC dengan hasil yang sama: lima TP, nol FP.

## 6. Batasan Deteksi

- Brute-force pelan (di bawah 5 tebakan per menit) tidak memicu RULE-001.
- Pada Docker Desktop, semua pengunjung dari luar container terlihat dengan satu IP gateway. Aturan berbasis IP baru tepat di server Linux.
- Setelah `SESSION_SECRET` dirotasi, cookie lama semua pengguna menjadi tidak sah dan bisa memicu RULE-003. Aplikasi menghapus cookie basi pada penolakan pertama untuk menguranginya. Cocokkan dengan waktu rotasi saat triase.
- Admin yang memang menghapus 3 data dalam semenit akan memicu RULE-005. Konfirmasi ke admin sebelum menutupnya sebagai FP.
- Peringatan hanya muncul di `docker logs rstay-log` dan `alerts.jsonl`. Belum ada notifikasi ke ponsel atau email.
