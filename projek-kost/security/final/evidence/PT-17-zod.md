# PT-17: Celah pada pustaka `zod`

**Status: dimitigasi, risiko sisa diusulkan untuk diterima.** Sumber: `npm audit --omit=dev`, dijalankan pemilik pada 29 Desember 2026, sebelum jadwal uji 30 Desember di [izin pentest](../pentest-scope.md). Penilaian keterjangkauan berasal dari pembacaan kode, bukan eksploitasi.

```text
zod  <4.6.6
Severity: high
Zod can exhaust memory while validating oversized constrained collections - https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
1 high severity vulnerability
```

Versi terpasang: 3.25.76, rilis 3.x terakhir. [Advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) hanya mencantumkan perbaikan di 4.6.6.

## Keterjangkauan di R-Stay

Sebelum perbaikan, array yang divalidasi dari masukan pengguna, yaitu `facilities` dan `images`, tidak punya batas jumlah. Semua jalur yang memvalidasinya memeriksa peran `ADMIN` lebih dulu:

- `POST /api/v1/rooms` dan `PATCH /api/v1/rooms/{id}`
- `createRoomAction`, `updateRoomAction`, dan `tambahItemKatalogAction`

Ukuran isi permintaan dibatasi Nginx 5 MB.

## Penilaian

| Ukuran | Skor | Vektor |
| :--- | :---: | :--- |
| Skor umum dari `npm audit` (CVSS 3.1) | 7,5 High | `AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H` |
| Konteks R-Stay (usulan) | 4,9 Medium | `AV:N/AC:L/PR:H/UI:N/S:U/C:N/I:N/A:H` |

Skor konteks lebih rendah karena penyerang harus sudah menguasai akun `ADMIN`.

## Perbaikan

Jumlah item diperiksa sebelum isinya divalidasi: paling banyak 30 fasilitas dan 10 gambar ([`lib/validations/list.ts`](../../../lib/validations/list.ts)). `.max()` bawaan Zod 3 tidak dipakai karena tetap memeriksa setiap item.

Uji ulang: [`tests/lib/list-limit.test.ts`](../../../tests/lib/list-limit.test.ts) memastikan daftar yang terlalu panjang ditolak tanpa satu pun item diperiksa.

## Alasan penerimaan

Zod 4 mengubah banyak perilaku validasi, sehingga pindah versi menjelang rilis berisiko merusak formulir dan API. `npm audit` tetap menampilkan peringatan ini. Rencananya ada di RP-01 pada [kebijakan keamanan](../security-policy.md).
