# Playbook Respons Insiden: R-Stay (`v1.0`)

Disusun pada `sec-0.3` dan dipakai tanpa perubahan langkah pada rilis `v1.0`. Playbook ini berlaku untuk deployment Docker, tempat aturan deteksi `infra/logging/` berjalan.

Mengikuti siklus empat tahap dari NIST SP 800-61 Rev. 2: persiapan; deteksi dan analisis; penahanan, pemberantasan, dan pemulihan; kegiatan pascainsiden. Rev. 3 (April 2025) menggantikannya dengan model fungsi CSF 2.0; langkah di bawah setara dengan *Detect*, *Respond*, dan *Recover*. Semua perintah dijalankan dari folder `projek-kost` dengan Git Bash, dan semua waktu dicatat dalam UTC.

## 1. Peran

| Peran | Tanggung jawab | Keputusan |
| :--- | :--- | :--- |
| Incident Commander (IC) | Memimpin, menetapkan SEV, mencatat timeline, menutup insiden | DP-3, DP-4, penutupan |
| Security Analyst | Triase peringatan, mengumpulkan bukti, menelusuri dampak | DP-1, DP-2 |
| Infra/DevOps Engineer | Blokir IP, rotasi secret, restore, cek layanan | Cara teknis penahanan dan pemulihan |
| App Owner | Verifikasi data dan fungsi, menghubungi pengguna terdampak | Menerima hasil pemulihan |

R-Stay dikelola satu orang, sehingga semua peran dipegang orang yang sama. Urutan langkah tetap diikuti agar tidak ada yang terlewat.

## 2. Target dan Keparahan

| Target | Nilai | Cara mengukur |
| :--- | :--- | :--- |
| RTO | ≤ 15 menit | Dari peringatan pertama sampai layanan pulih **dan terverifikasi** |
| RPO harian | ≤ 24 jam | Selisih backup terakhir dengan waktu kerusakan |
| RPO transaksi kritis | ≤ 15 menit | Sama, dengan backup manual sebelum perubahan besar |

Backup belum terjadwal otomatis. Target RPO hanya tercapai bila `bash scripts/backup-db.sh` dijalankan setiap hari.

| SEV | Kriteria | Contoh R-Stay | Mulai ditangani |
| :---: | :--- | :--- | :--- |
| SEV-1 | Akun admin diambil alih, data rusak, atau kunci bocor | RULE-001 kritis, RULE-005 | Segera |
| SEV-2 | Akun penyewa diambil alih atau layanan mati | Login berhasil setelah brute-force ke akun penyewa | ≤ 15 menit |
| SEV-3 | Serangan aktif yang masih ditolak | RULE-001, RULE-002, RULE-003 tanpa keberhasilan | ≤ 1 jam |
| SEV-4 | Pemindaian umum | RULE-004 | Hari yang sama |

## 3. Diagram Alir

```mermaid
flowchart TD
    A["Peringatan di rstay-log"] --> DP1{"DP-1: True positive?"}
    DP1 -->|Tidak| FP["Catat sebagai FP, setel aturan, tutup"]
    DP1 -->|Ya| DP2{"DP-2: Akun atau sesi berhasil dikuasai?"}
    DP2 -->|"Tidak, hanya percobaan"| S3["SEV-3 atau SEV-4"]
    DP2 -->|Ya| S1["SEV-1 atau SEV-2: simpan bukti"]
    S3 --> DP3{"DP-3: Perlu blokir IP atau rotasi secret?"}
    S1 --> DP3
    DP3 -->|"IP masih menyerang"| B["contain-ip.sh blokir"]
    DP3 -->|"Sesi dikuasai atau secret bocor"| R["Blokir IP dan rotate-session-secret.sh"]
    DP3 -->|"Serangan sudah berhenti"| P["Pantau 24 jam"]
    B --> DP4{"DP-4: Data berubah atau terhapus?"}
    R --> DP4
    DP4 -->|Ya| RS["Restore backup, lalu ganti password"]
    DP4 -->|Tidak| PW["Ganti password akun terdampak"]
    RS --> V["Verifikasi data dan kontrol akses"]
    PW --> V
    V --> T["Tutup insiden, evaluasi"]
    P --> T
```

| Titik keputusan | Jawab "ya" bila |
| :--- | :--- |
| **DP-1** True positive? | Buktinya cocok dengan serangan: banyak password atau path berbeda, jarak antar-request tidak wajar, tanpa keberhasilan yang menjelaskannya |
| **DP-2** Sudah dikuasai? | Ada `auth.login.success` ke akun target setelah kegagalan, atau ada `data.*.mutated` dari IP atau aktor itu |
| **DP-3** Isolasi dan rotasi? | Blokir bila IP masih aktif. Rotasi `SESSION_SECRET` bila DP-2 "ya" atau kunci bocor, karena ganti password hanya mematikan sesi akun itu, bukan akun lain |
| **DP-4** Restore? | Jumlah atau isi data berbeda dari seharusnya dan tidak bisa diperbaiki satu per satu |

## 4. Deteksi dan Analisis

```bash
docker logs -f rstay-log                                                   # peringatan langsung
docker exec rstay-log grep '<IP>' /log/pusat/events.jsonl                  # semua jejak satu IP
docker exec rstay-log grep '<request_id>' /log/pusat/events.jsonl          # satu request di Nginx dan aplikasi
docker exec rstay-log grep '"action":"delete"' /log/pusat/events.jsonl     # data yang dihapus
```

Simpan bukti **sebelum** mengubah database. Restore menghapus keadaan yang rusak.

```bash
mkdir -p bukti-insiden-lokal    # jangan di-commit: berisi data pribadi
docker exec rstay-log cat /log/pusat/events.jsonl > bukti-insiden-lokal/events.jsonl
docker exec rstay-db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > bukti-insiden-lokal/rusak.dump
```

## 5. Penahanan

1. **Blokir IP** (berlaku dalam hitungan detik, layanan tetap hidup):
   ```bash
   bash scripts/contain-ip.sh blokir <IP>
   ```
   Skrip menolak IP gateway Docker. Di Docker Desktop, memblokir gateway berarti memblokir semua pengguna. Dalam keadaan itu lewati langkah ini dan langsung lakukan langkah 2.
2. **Cabut semua sesi.** Semua pengguna harus login ulang:
   ```bash
   bash scripts/rotate-session-secret.sh
   ```
   Jangan hanya me-restart `rstay-web`. Sesi yang belum dicabut tetap sah setelah restart.

## 6. Pemulihan dan Pemberantasan

Password dalam backup adalah password lama. Karena itu penggantian password dilakukan **setelah** restore. Bila tidak perlu restore, mulai dari langkah 2.

1. **Restore** backup terakhir sebelum serangan. Cache katalog ikut dikosongkan:
   ```bash
   bash scripts/restore-db.sh backups/rstay-<waktu>.tar.enc --yes
   ```
   Selama langkah ini password lama berlaku lagi, jadi jangan buka blokir IP dulu.
2. **Ganti password** akun yang dibobol (minimal 12 karakter). `read -s` mencegahnya tersimpan di riwayat shell:
   ```bash
   read -rs NEW_PASSWORD && export NEW_PASSWORD
   docker compose --profile setup run --rm --build -e NEW_PASSWORD setup npx tsx scripts/reset-password.ts admin@rstay.internal
   unset NEW_PASSWORD
   ```
3. **Rotasi secret lain** hanya bila ada tanda kebocoran `.env`: `POSTGRES_PASSWORD`, `ADMIN_REGISTRATION_KEY`, `BACKUP_ENCRYPTION_KEY`. Jangan mengganti `PRODUCT_ENCRYPTION_KEY` tanpa enkripsi ulang, karena catatan lama tidak akan bisa dibaca.
4. **Cari akun admin asing**, yang bisa ditinggalkan penyerang:
   ```bash
   docker exec rstay-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT id, role, \"createdAt\" FROM \"User\" WHERE upper(role) = \$\$ADMIN\$\$"'
   ```

## 7. Verifikasi Sebelum Ditutup

- [ ] Password lama ditolak (401), password baru diterima (200)
- [ ] Cookie dari sebelum rotasi ditolak (401)
- [ ] Tanpa login `GET /api/v1/reservations` → 401; penyewa `DELETE /api/v1/rooms/<id>` → 403; admin → 200
- [ ] Jumlah kamar dan reservasi sesuai backup
- [ ] Halaman **`/rooms`** menampilkan jumlah kamar dan harga yang benar, bukan hanya API
- [ ] Tidak ada peringatan baru dari pelaku yang sama
- [ ] Transaksi sah antara backup dan serangan dicari di log (`data.reservation.mutated`, `action: create`), lalu penyewanya dihubungi

## 8. Pascainsiden

1. Buka blokir bila perlu: `bash scripts/contain-ip.sh lepas <IP>`.
2. Tulis laporan dalam 3 hari: timeline UTC, RTO dan RPO aktual, akar masalah, perbaikan. Contoh: [incident-simulation-report.md](incident-simulation-report.md).
3. Bila data pribadi terbaca pihak lain, beri tahu pengguna terdampak. Pasal 46 UU No. 27 Tahun 2022 mewajibkan pemberitahuan tertulis paling lambat 3 x 24 jam kepada pemilik data dan lembaga terkait.
4. Ulangi simulasi setiap ada perubahan besar pada sesi, backup, atau aturan deteksi.
