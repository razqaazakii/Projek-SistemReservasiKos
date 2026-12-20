# Playbook Respons Insiden: R-Stay (`sec-0.3`)

Mengikuti siklus empat tahap dari NIST SP 800-61 Rev. 2: persiapan; deteksi dan analisis; penahanan, pemberantasan, dan pemulihan; kegiatan pascainsiden. [Rev. 3](https://csrc.nist.gov/pubs/sp/800/61/r3/final) (April 2025) menggantikannya dengan model fungsi CSF 2.0; langkah di bawah setara dengan *Detect*, *Respond*, dan *Recover*. Semua perintah dijalankan dari folder `projek-kost` dengan Git Bash, dan semua waktu dicatat dalam UTC.

## 1. Peran

| Peran | Tanggung jawab | Keputusan |
| :--- | :--- | :--- |
| Incident Commander (IC) | Memimpin, menetapkan SEV, mencatat timeline, menutup insiden | DP-3, DP-4, penutupan |
| Security Analyst (SOC Analyst) | Triase peringatan, mengumpulkan bukti, menelusuri dampak | DP-1, DP-2 |
| Infra/DevOps Engineer (System Administrator) | Blokir IP, rotasi secret, restore, cek layanan | Cara teknis penahanan dan pemulihan |
| App Owner (Communication Lead) | Verifikasi data dan fungsi, menghubungi pengguna terdampak | Menerima hasil pemulihan |

R-Stay dikelola satu orang, sehingga semua peran dipegang orang yang sama. Urutan langkah tetap diikuti agar tidak ada yang terlewat.

## 2. Target dan Keparahan

| Target | Nilai | Cara mengukur |
| :--- | :--- | :--- |
| RTO | <= 15 menit | Dari peringatan pertama sampai layanan pulih **dan terverifikasi** |
| RPO harian | <= 24 jam | Selisih backup terakhir dengan waktu kerusakan |
| RPO transaksi kritis | <= 15 menit | Sama, dengan backup manual sebelum perubahan besar |

Backup belum terjadwal otomatis. Target RPO hanya tercapai bila `bash scripts/backup-db.sh` dijalankan setiap hari.

| SEV | Kriteria | Contoh R-Stay | Mulai ditangani |
| :---: | :--- | :--- | :--- |
| SEV-1 | Akun admin diambil alih, data rusak, atau kunci bocor | RULE-001 kritis, RULE-005 | Segera |
| SEV-2 | Akun penyewa diambil alih atau layanan mati | Login berhasil setelah brute-force ke akun penyewa | <= 15 menit |
| SEV-3 | Serangan aktif yang masih ditolak | RULE-001, RULE-002, RULE-003 tanpa keberhasilan | <= 1 jam |
| SEV-4 | Pemindaian umum | RULE-004 | Hari yang sama |

## 3. Diagram Alir

```text
Peringatan di rstay-log
  |
  +--> [DP-1] True positive?
         |-- Tidak --> Catat sebagai FP, setel aturan, tutup.
         |-- Ya -----> [DP-2] Akun atau sesi berhasil dikuasai?
                         |
                         |-- Tidak (SEV-3 / SEV-4)
                         |     +--> [DP-3] IP masih aktif menyerang?
                         |            |-- Ya    --> Blokir IP (contain-ip.sh) --> Pantau log 24 jam --> Tutup insiden & evaluasi.
                         |            |-- Tidak --> Pantau log 24 jam --> Tutup insiden & evaluasi.
                         |
                         |-- Ya (SEV-1 / SEV-2)
                               +--> Simpan bukti log & dump database rusak
                               +--> [DP-3] Blokir IP (contain-ip.sh) & rotasi SESSION_SECRET (rotate-session-secret.sh)
                               +--> [DP-4] Data berubah atau terhapus?
                                      |-- Ya    --> Restore backup (restore-db.sh), lalu ganti password (reset-password.ts)
                                      |-- Tidak --> Ganti password akun terdampak (reset-password.ts)
                               +--> Verifikasi data, katalog /rooms, & kontrol akses
                               +--> Tutup insiden & evaluasi pascainsiden.
```

| Titik keputusan | Jawab "ya" bila |
| :--- | :--- |
| **DP-1** True positive? | Buktinya cocok dengan serangan: banyak password atau path berbeda, jarak antar-request tidak wajar, tanpa keberhasilan yang menjelaskannya |
| **DP-2** Sudah dikuasai? | Ada `auth.login.success` ke akun target setelah kegagalan, atau ada `data.*.mutated` dari IP atau aktor itu |
| **DP-3** Isolasi dan rotasi? | Blokir bila IP masih aktif. Rotasi `SESSION_SECRET` bila DP-2 "ya" atau kunci bocor, karena ganti password saja **tidak** mematikan sesi yang sudah terbit |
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
   Jangan hanya me-restart `rstay-web`. Daftar sesi yang dicabut disimpan di memori dan hilang saat restart.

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
- [ ] Tanpa login `GET /api/v1/reservations` -> 401; penyewa `DELETE /api/v1/rooms/<id>` -> 403; admin -> 200
- [ ] Jumlah kamar dan reservasi sesuai backup
- [ ] Halaman **`/rooms`** menampilkan jumlah kamar dan harga yang benar, bukan hanya API
- [ ] Tidak ada peringatan baru dari pelaku yang sama
- [ ] Transaksi sah antara backup dan serangan dicari di log (`data.reservation.mutated`, `action: create`), lalu penyewanya dihubungi

## 8. Pascainsiden

1. Buka blokir bila perlu: `bash scripts/contain-ip.sh lepas <IP>`.
2. Tulis laporan dalam 3 hari: timeline UTC, RTO dan RPO aktual, akar masalah, perbaikan. Contoh: [post-incident-review.md](post-incident-review.md).
3. Bila data pribadi terbaca pihak lain, beri tahu pengguna terdampak. [Pasal 46 UU No. 27 Tahun 2022](https://pasal.id/peraturan/uu/uu-no-27-tahun-2022/pasal-46) mewajibkan pemberitahuan tertulis paling lambat 3 x 24 jam kepada pemilik data dan lembaga terkait.
4. Ulangi simulasi setiap ada perubahan besar pada sesi, backup, atau aturan deteksi.
