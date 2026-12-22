# Catatan Bukti Sementara Modul 9

## Bagian 1 — Layanan Eksternal (`GET /api/v1/cuaca`)

### 1. Kondisi 200 OK (`CUACA_API_URL=https://api.open-meteo.com/v1/forecast`)

Perintah:
```bash
curl -i http://localhost:3000/api/v1/cuaca
```

Keluaran:
```text
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Fri, 04 Dec 2026 20:41:58 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":25.3,"waktu":"2026-12-05T03:30"}
```

### 2. Kondisi 503 Service Unavailable (`CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast`)

Perintah:
```bash
curl -i http://localhost:3000/api/v1/cuaca
```

Keluaran:
```text
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Fri, 04 Dec 2026 20:43:36 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
```

Log server:
```text
cuaca: gagal TypeError
```

### 3. Validasi OpenAPI (`npx @redocly/cli lint docs/api/openapi.yaml`)

```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 251ms

Woohoo! Your API description is valid. 🎉
You have 1 warning.
```

## Bagian 4 — Pengujian API (Vitest pada `produk_test`)

### 1. Keluaran `npm run test:run` (`vitest run`)

```text
> projek-kost@0.1.0 test:run
> vitest run --silent

 RUN  v4.1.12 C:/Users/ASUS/Documents/Kuliah Computer Science/Semester 5/Praktikum Pengembangan Website/ReservasiKos/projek-kost

 ✓ tests/api/kamar-id.test.ts (8 tests) 483ms
 ✓ tests/api/kamar.test.ts (9 tests) 250ms
 ✓ tests/actions/security-actions.test.ts (11 tests) 90ms
 ✓ tests/api/v1-endpoints.test.ts (26 tests) 64ms
 ✓ tests/actions/redirect.test.ts (11 tests) 3ms

 Test Files  5 passed (5)
      Tests  65 passed (65)
   Start at  22:41:51
   Duration  3.05s (transform 348ms, setup 0ms, import 1.35s, tests 891ms, environment 0ms)
```

### 2. Verifikasi Isolasi Basis Data Pengembangan (`rstay_db`)

- Jumlah baris tabel `Room` pada database pengembangan (`rstay_db`) sebelum uji: **8**
- Jumlah baris tabel `Room` pada database pengembangan (`rstay_db`) sesudah uji: **8**
- Seluruh operasi `deleteMany()` / `create()` / `update()` / `delete()` hanya dieksekusi ke database uji `produk_test`.

## Bagian 5 — Uji Mutasi & Verifikasi Akhir

### 1. Uji Mutasi (`POST /api/v1/rooms`: status `422` diubah sementara ke `400`)

```text
 FAIL  tests/api/kamar.test.ts > Integrasi API Daftar Kamar (/api/v1/rooms) pada produk_test > POST /api/v1/rooms galat ('field wajib kosong (name kosong)') -> 422 Problem Details & revalidateTag tidak dipanggil
 FAIL  tests/api/kamar.test.ts > Integrasi API Daftar Kamar (/api/v1/rooms) pada produk_test > POST /api/v1/rooms galat ('nilai enum kategori (type) di luar Pu…') -> 422 Problem Details & revalidateTag tidak dipanggil
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400

 Test Files  2 failed | 5 passed (7)
      Tests  3 failed | 68 passed (71)
```

### 2. Setelah Kode Dikembalikan (`npm run test:run`)

```text
 ✓ tests/api/kamar.test.ts (9 tests) 392ms
 ✓ tests/api/v1-endpoints.test.ts (26 tests) 69ms
 ✓ tests/api/kamar-id.test.ts (8 tests) 318ms
 ✓ tests/actions/security-actions.test.ts (11 tests) 94ms
 ✓ tests/eksternal/cuaca.test.ts (4 tests) 23ms
 ✓ tests/api/cuaca.test.ts (2 tests) 21ms
 ✓ tests/actions/redirect.test.ts (11 tests) 6ms

 Test Files  7 passed (7)
      Tests  71 passed (71)
   Start at  22:43:38
   Duration  3.46s (transform 391ms, setup 0ms, import 1.36s, tests 922ms, environment 1ms)
```

## Bagian 2 — Pengamatan Nyata Cache & `revalidateTag('kamar', 'max')`

- `R1_BEFORE`: `23.25.00 WIB`, harga `kost-002`: `1850000`
- `R2_BEFORE`: `23.25.00 WIB`, harga `kost-002`: `1850000`
- `R3_BEFORE`: `23.25.00 WIB`, harga `kost-002`: `1850000`
- `PATCH /api/v1/rooms/kost-002` (`{"price": 1900000}`): `200 OK`
- `R1_AFTER`: `23.25.00 WIB`, harga `kost-002`: `1850000` (*stale-while-revalidate*)
- `R2_AFTER`: `23.25.28 WIB`, harga `kost-002`: `1900000`
- `PATCH /api/v1/rooms/kost-002` (`{"price": 1850000}`): `200 OK` (`RESTORED_CHECK`: `23.25.30 WIB`, `1850000`)
