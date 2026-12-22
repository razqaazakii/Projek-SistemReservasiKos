# Laporan Uji Kontrol Akses & Keamanan Kata Sandi
**Aplikasi:** R-Stay (Sistem Manajemen & Reservasi Kos)  
**Penanda Rilis:** `sec-0.2`

---

## 1. Bukti Penggunaan Fungsi Hash Lambat (Bcrypt)

Untuk melindungi kata sandi pengguna dari kebocoran database, sistem menggunakan fungsi hash lambat **Bcrypt (Cost Factor = 10)** pada berkas `actions/auth.ts`.

Berikut bukti penyimpanan kata sandi pada akun uji coba tanpa membuka data nyata:

* **Akun Uji:** `admin_uji@rstay.internal`
* **Peran Akun:** `ADMIN`
* **Hasil Hash di Database:**
  ```text
  $2b$10$14CzoI9wMq9.Dffmb2/pDua0VhroMurHjsbRL8jMcWGtkJCBDeXta
  ```

**Penjelasan Sederhana Format Hash:**
* `$2b$` : Bukti menggunakan algoritma **Bcrypt** (bukan fungsi hash cepat seperti MD5/SHA-256).
* `$10$` : Tingkat kesulitan komputasi (1.024 putaran) agar peretas tidak bisa menebak password dengan cepat.
* Karakter berikutnya adalah kombinasi pelindung (*salt* acak) dan hasil enkripsi yang aman dari serangan *rainbow table*.
* **Rujukan Risiko Tugas 1:** `TM-01` (Mencegah pembobolan akun lewat tebakan password massal/brute force).

---

## 2. Matriks Hak Akses Per Peran (RBAC)

Tabel ini menentukan siapa saja yang boleh dan tidak boleh mengakses fitur tertentu di aplikasi:

| Fitur / Halaman | Tamu (Belum Login) | Penyewa Kos | Penjaga (Staf) | Pemilik (Admin) | Rujukan Risiko |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Lihat Katalog Kamar** | Boleh | Boleh | Boleh | Boleh | - |
| **Pemesanan Kamar** | (Wajib Login) | Boleh | Ditolak | Boleh | `TM-01` |
| **Lihat KTP Milik Sendiri** | Ditolak | Boleh | Ditolak | Boleh | `TM-07` |
| **Lihat KTP Penyewa Lain** | Ditolak | Ditolak | Ditolak | Boleh | `TM-07` |
| **Tambah / Edit Kamar** | Ditolak | Ditolak | Ditolak | Boleh | - |
| **Laporan Keuangan Kos** | Ditolak | Ditolak | Ditolak | Boleh | `TM-10` |

## 3. Hasil Pengujian Akses Tidak Sah

Pengujian dilakukan menggunakan akun uji coba untuk membuktikan bahwa sistem berhasil menolak aksi-aksi yang tidak sah di luar hak wewenang:

| No | Skenario yang Diuji | Akun Penguji | Aksi Terlarang yang Dicoba | Hasil Sistem | Status Pengujian | Rujukan Risiko |
| :-: | :--- | :--- | :--- | :---: | :---: | :---: |
| **1** | Tamu memesan kamar tanpa login | Tanpa Akun (*Guest*) | Mengirim formulir booking | **401 Unauthorized** (Wajib login) | Berhasil Ditolak | `TM-01` |
| **2** | Penyewa mengintip KTP penyewa lain | `penyewa_uji` | Membuka link foto KTP milik akun lain | **403 Forbidden** (Akses dilarang) | Berhasil Ditolak | `TM-07` |
| **3** | Staf mencoba melihat omzet kos | `staf_lapangan` | Membuka rute laporan keuangan pemilik | **403 Forbidden** (Akses dilarang) | Berhasil Ditolak | `TM-10` |
| **4** | Manipulasi harga sewa via proxy | `penyewa_uji` | Mengubah tarif sewa kamar jadi Rp 10.000 | **400 Bad Request** (Data tidak sah) | Berhasil Ditolak | `TM-04` |

## 4. Kesimpulan
1. **Kata Sandi Aman:** Menggunakan fungsi hash lambat Bcrypt sehingga akun pengguna terlindungi meskipun database bocor.
2. **Hak Akses Ketat:** Seluruh upaya akses ilegal terbukti berhasil diblokir oleh sistem dengan status **401** atau **403**.
3. **Mitigasi Terpenuhi:** Seluruh kontrol telah menyelesaikan risiko prioritas dari Tugas 1 (`TM-01`, `TM-04`, `TM-07`, dan `TM-10`).