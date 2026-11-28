# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM   : Razqa Azaki / 105224046
Repositori : https://github.com/razqaazakii/Projek-SistemReservasiKos

## 1. Daftar Endpoint

| No | Metode | Path | Kebutuhan (`docs/kebutuhan.md`) | Kode Status yang Mungkin |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `GET` | `/api/v1/rooms` | `KEB-01` (Katalog & Pencarian Kamar Kos) | `200`, `400` |
| 2 | `POST` | `/api/v1/rooms` | `KEB-03` (Pendaftaran Kamar Baru) | `201`, `400`, `409`, `422` |
| 3 | `GET` | `/api/v1/rooms/{id}` | `KEB-02` (Detail Kamar Kos) | `200`, `400`, `404` |
| 4 | `PATCH` | `/api/v1/rooms/{id}` | `KEB-04` (Pembaruan Data & Ketersediaan Kamar) | `200`, `400`, `404`, `409`, `422` |
| 5 | `DELETE` | `/api/v1/rooms/{id}` | `KEB-05` (Penghapusan Unit Kamar Kos) | `204`, `400`, `404`, `409` |
| 6 | `GET` | `/api/v1/rooms/{id}/reservations` | `KEB-06` (Pengajuan Reservasi Sewa — daftar reservasi kamar) | `200`, `400`, `404` |

*(Metode `PUT` tidak diimplementasikan sesuai kontrak API, sehingga permintaan `PUT` otomatis dijawab `405 Method Not Allowed` oleh Next.js Route Handlers).*

## 2. Implementasi Route Handler dan Validasi

### Struktur Folder `app/api/v1`
```text
app/api/v1/
└── rooms/
    ├── route.ts                      # GET (daftar + paginasi) dan POST (buat kamar baru)
    └── [id]/
        ├── route.ts                  # GET (detail), PATCH (ubah sebagian), DELETE (hapus)
        └── reservations/
            └── route.ts              # GET (daftar reservasi milik kamar terkait)
```

### Isi `lib/api/problem.ts`
Helper galat menggunakan format Problem Details (RFC 9457) dengan `Content-Type: application/problem+json` serta disesuaikan dengan Zod v3 (`error.flatten()`):

```ts
import { z } from 'zod';
import { skemaId } from '@/lib/skema';

export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json(
    { type: 'about:blank', title, status, ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

export function galatValidasi(error: z.ZodError) {
  const { formErrors, fieldErrors } = error.flatten();
  return problem(422, 'Unprocessable Content', {
    detail: formErrors[0] ?? 'Data tidak lolos validasi.',
    errors: fieldErrors,
  });
}

export async function bacaJson(request: Request) {
  try {
    return { ok: true as const, data: (await request.json()) as unknown };
  } catch {
    const res = problem(400, 'Bad Request', {
      detail: 'Body harus JSON yang valid.',
    });
    return { ok: false as const, res };
  }
}

export async function bacaId(params: Promise<{ id: string }>) {
  const hasil = skemaId.safeParse((await params).id);
  return hasil.success ? hasil.data : null;
}
```

### Skema Zod yang Dipakai (`lib/skema.ts`)
- **Parameter Kueri (`skemaKueriKamar`):**
  - `halaman`: `z.coerce.number().int().min(1).default(1)`
  - `batas`: `z.coerce.number().int().min(1).max(50).default(10)`
  - `type`: `z.enum(['Putra', 'Putri', 'Campur']).optional()`
- **Parameter Path (`skemaId`):**
  - `z.string().trim().min(4).max(64).regex(/^[a-zA-Z0-9_-]+$/)` — menerima ID CUID maupun `slug` kamar, dan menolak format tidak sah (misalnya kurang dari 4 karakter atau mengandung spasi/simbol ilegal).
- **Request Body `POST` (`skemaKamarBaru`):**
  - `name` (`string` 3–100 karakter), `slug` (`string` opsional 3–120 karakter huruf kecil/angka/hubung, di-generate otomatis dengan `buatSlug` bila tidak dikirim), `price` (`number` 100.000–100.000.000), `type` (`Putra` | `Putri` | `Campur`), `location` (`string` min 5 karakter), `facilities` (`string[]` min 1 item), `images` (`string[]` URL, default `[]`), `isAvailable` (`boolean`, default `true`).
- **Request Body `PATCH` (`skemaKamarUbah`):**
  - Seluruh field pada `skemaKamarDasar` + `isAvailable` dijadikan `.partial()`, dengan `.refine((o) => Object.keys(o).length > 0)` agar body kosong `{}` ditolak.

### Aturan Pemetaan Hasil ke Kode Status
- **`400 Bad Request`:** Bentuk permintaan rusak secara sintaksis atau struktural — meliputi body bukan JSON valid (`bacaJson`), parameter kueri gagal parse (`halaman=-1`, `batas=500`, `type` tidak dikenal pada `GET`), atau parameter path `[id]` gagal validasi `bacaId()` (misal `abc`).
- **`404 Not Found`:** Parameter `id` sah secara format, tetapi rekaman kamar dengan `id` atau `slug` tersebut tidak ditemukan di PostgreSQL (`findFirst` bernilai `null` atau galat Prisma `P2025`).
- **`409 Conflict`:** Terjadi benturan dengan keadaan data saat ini — meliputi `slug` duplikat pada `POST`/`PATCH` (galat Prisma `P2002`) atau `DELETE` pada kamar yang masih memiliki relasi `Reservation` atau `Penghuni` di database.
- **`422 Unprocessable Content`:** Body JSON valid secara sintaksis, tetapi nilainya tidak lolos aturan validasi Zod (`skemaKamarBaru` / `skemaKamarUbah`), misalnya `name` kurang dari 3 karakter, `price` di bawah 100.000, `type` di luar enum, atau `{}` kosong pada `PATCH`.

## 3. Format Galat Problem Details

Semua respons galat mengembalikan header `Content-Type: application/problem+json` tanpa membocorkan *stack trace* atau pesan internal Prisma.

### Contoh 400 Bad Request (`POST /api/v1/rooms` dengan body JSON rusak)
```http
HTTP/1.1 400 Bad Request
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sat, 28 Nov 2026 19:37:03 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Bad Request","status":400,"detail":"Body harus JSON yang valid."}
```

### Contoh 404 Not Found (`GET /api/v1/rooms/kost-99999`)
```http
HTTP/1.1 404 Not Found
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sat, 28 Nov 2026 19:44:08 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Not Found","status":404,"detail":"Kamar kost-99999 tidak ditemukan."}
```

### Contoh 409 Conflict (`DELETE /api/v1/rooms/kost-001` yang masih memiliki reservasi)
```http
HTTP/1.1 409 Conflict
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sat, 28 Nov 2026 20:19:09 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Conflict","status":409,"detail":"Kamar kost-001 masih memiliki 1 reservasi dan 0 data penghuni terkait."}
```

### Contoh 422 Unprocessable Content (`POST /api/v1/rooms` dengan data tidak lolos validasi Zod)
```http
HTTP/1.1 422 Unprocessable Entity
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sat, 28 Nov 2026 19:38:28 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unprocessable Content","status":422,"detail":"Data tidak lolos validasi.","errors":{"name":["Judul minimal 3 karakter."],"price":["Harga sewa minimal Rp 100.000 per bulan."],"type":["Tipe kamar tidak dikenal (Putra, Putri, atau Campur)."],"location":["Lokasi kos minimal 5 karakter."],"facilities":["Minimal cantumkan 1 fasilitas kamar."]}}
```

## 4. Spesifikasi OpenAPI

- **Tautan Spesifikasi:** [`docs/api/openapi.yaml`](../api/openapi.yaml) (OpenAPI `3.1.0`, konfigurasi lint di [`redocly.yaml`](../../redocly.yaml))
- **Keluaran `npx @redocly/cli lint docs/api/openapi.yaml`:**
```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 88ms

Woohoo! Your API description is valid. 🎉
```
- **Selisih yang Ditemukan Antara Spesifikasi Awal/Kode dan Perbaikannya:**
  1. **Model & Field Skema Database:** Contoh modul memakai model `Item` (`judul`, `kategori`, `deskripsi`, `tersedia`, `id` integer), sedangkan skema Prisma aktual R-Stay memakai model `Room` (`name`, `slug`, `price`, `type`, `location`, `facilities`, `images`, `isAvailable`, `id` CUID string) dan tidak memiliki kolom `description` maupun tabel `Ulasan`. Spesifikasi di `openapi.yaml` disesuaikan seluruhnya dengan kolom aktual `Room` dan relasi `Reservation`.
  2. **Versi Zod 3 vs Zod 4:** Contoh modul memakai `z.flattenError()` (Zod 4), sedangkan proyek memakai `zod ^3.25.76` (Zod 3), sehingga helper `problem.ts` dan handler `GET` disesuaikan memakai `error.flatten()`.
  3. **Aturan OpenAPI 3.1 (`notes` nullable):** Pada `ReservasiKamar`, kolom `notes` yang opsional/nullable di Prisma ditulis dengan format OpenAPI 3.1 `type: [string, "null"]` (bukan `nullable: true` milik OpenAPI 3.0).
  4. **Aturan Redocly `security-defined` dan `no-server-example.com`:** Ditambahkan `security: []` di root `openapi.yaml` (autentikasi API disiapkan untuk tahap berikutnya) dan `no-server-example.com: off` di `redocly.yaml` untuk mengizinkan `http://localhost:3000/api/v1`.

## 5. Hasil Pengujian Manual

- **Persentase Kasus Lulus:** **15 / 15 (100%)** *(memenuhi target minimal 90%)*.

| No | Permintaan (`curl -i`) | Status Harapan | Status Aktual | Lulus/Gagal |
| :-: | :--- | :---: | :--- | :---: |
| 1 | `GET /api/v1/rooms?halaman=1&batas=2` | `200` | `HTTP/1.1 200 OK`<br>`content-type: application/json`<br>`Date: Sat, 28 Nov 2026 18:46:12 GMT` | `LULUS` |
| 2 | `GET /api/v1/rooms?type=Putri` | `200` | `HTTP/1.1 200 OK`<br>`content-type: application/json`<br>`Date: Sat, 28 Nov 2026 18:47:32 GMT` | `LULUS` |
| 3 | `GET /api/v1/rooms?batas=500` | `400` | `HTTP/1.1 400 Bad Request`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 18:48:25 GMT` | `LULUS` |
| 4 | `POST /api/v1/rooms` (payload valid) | `201` | `HTTP/1.1 201 Created`<br>`content-type: application/json`<br>`location: /api/v1/rooms/cmx0rktjz0000lscsf0ilel2d`<br>`Date: Sat, 28 Nov 2026 18:49:08 GMT` | `LULUS` |
| 5 | `POST /api/v1/rooms` (body bukan JSON) | `400` | `HTTP/1.1 400 Bad Request`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 19:37:03 GMT` | `LULUS` |
| 6 | `POST /api/v1/rooms` (data gagal validasi Zod) | `422` | `HTTP/1.1 422 Unprocessable Entity`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 19:38:28 GMT` | `LULUS` |
| 7 | `POST /api/v1/rooms` (slug duplikat `kost-001`) | `409` | `HTTP/1.1 409 Conflict`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 20:36:39 GMT` | `LULUS` |
| 8 | `GET /api/v1/rooms/abc` (ID tidak sah `< 4` karakter) | `400` | `HTTP/1.1 400 Bad Request`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 19:39:03 GMT` | `LULUS` |
| 9 | `GET /api/v1/rooms/kost-99999` (ID tidak ada) | `404` | `HTTP/1.1 404 Not Found`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 19:44:08 GMT` | `LULUS` |
| 10 | `PATCH /api/v1/rooms/{id}` (`{"isAvailable":false}`) | `200` | `HTTP/1.1 200 OK`<br>`content-type: application/json`<br>`Date: Sat, 28 Nov 2026 20:01:42 GMT` | `LULUS` |
| 11 | `PATCH /api/v1/rooms/{id}` (body kosong `{}`) | `422` | `HTTP/1.1 422 Unprocessable Entity`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 20:18:36 GMT` | `LULUS` |
| 12 | `DELETE /api/v1/rooms/kost-001` (masih ada reservasi) | `409` | `HTTP/1.1 409 Conflict`<br>`content-type: application/problem+json`<br>`Date: Sat, 28 Nov 2026 20:19:09 GMT` | `LULUS` |
| 13 | `DELETE /api/v1/rooms/{id_baru}` lalu ulangi `DELETE` | `204` lalu `404` | `HTTP/1.1 204 No Content` (`20:20:49 GMT`) kemudian `HTTP/1.1 404 Not Found` (`content-type: application/problem+json`, `20:20:59 GMT`) | `LULUS` |
| 14 | `GET /api/v1/rooms/kost-001/reservations` | `200` | `HTTP/1.1 200 OK`<br>`content-type: application/json`<br>`Date: Sat, 28 Nov 2026 20:22:16 GMT` | `LULUS` |
| 15 | `PUT /api/v1/rooms/kost-001` (metode tidak diekspor) | `405` | `HTTP/1.1 405 Method Not Allowed`<br>`Date: Sat, 28 Nov 2026 20:22:34 GMT` | `LULUS` |

### Bukti Keluaran `curl -i` / Tangkapan Layar Bruno atau Thunder Client

```http
=== 1. GET /rooms?halaman=1&batas=2 ===
HTTP/1.1 200 OK
content-type: application/json

{"data":[{"id":"cmvxu8hkl0001l8cstvdvk6br","name":"Kost Putri Melati Cantika","slug":"kost-002","price":1850000,"type":"Putri","location":"Setiabudi, Jakarta Selatan","isAvailable":true,...}],"meta":{"halaman":1,"batas":2,"total":8}}

=== 4. POST /rooms (valid) ===
HTTP/1.1 201 Created
content-type: application/json
location: /api/v1/rooms/cmx0sdrkt0001lscsruacprh3

{"id":"cmx0sdrkt0001lscsruacprh3","name":"Kost Uji Modul 8","slug":"kost-uji-modul-8-drkq","price":1500000,"type":"Putri","location":"Kebayoran Lama, Jakarta","isAvailable":true,"facilities":["AC","WiFi"],"images":[],"createdAt":"2026-11-28T19:11:38.717Z","updatedAt":"2026-11-28T19:11:38.717Z"}

=== 7. POST /rooms (slug duplikat kost-001 -> 409) ===
HTTP/1.1 409 Conflict
content-type: application/problem+json

{"type":"about:blank","title":"Conflict","status":409,"detail":"Slug atau data unik kamar sudah digunakan."}

=== 10. PATCH /rooms/{id} (200) ===
HTTP/1.1 200 OK
content-type: application/json

{"id":"cmx0sdrkt0001lscsruacprh3","name":"Kost Uji Modul 8","slug":"kost-uji-modul-8-drkq","price":1500000,"type":"Putri","location":"Kebayoran Lama, Jakarta","isAvailable":false,"facilities":["AC","WiFi"],"images":[],"createdAt":"2026-11-28T19:11:38.717Z","updatedAt":"2026-11-28T19:12:42.558Z"}

=== 11. PATCH /rooms/{id} ({} -> 422) ===
HTTP/1.1 422 Unprocessable Entity
content-type: application/problem+json

{"type":"about:blank","title":"Unprocessable Content","status":422,"detail":"Kirim minimal satu field yang diubah.","errors":{}}

=== 13a. DELETE /rooms/{id_baru} (204) ===
HTTP/1.1 204 No Content

=== 13b. DELETE /rooms/{id_baru} ulang (404) ===
HTTP/1.1 404 Not Found
content-type: application/problem+json

{"type":"about:blank","title":"Not Found","status":404,"detail":"Kamar cmx0sdrkt0001lscsruacprh3 tidak ditemukan."}

=== 14. GET /rooms/kost-001/reservations (200) ===
HTTP/1.1 200 OK
content-type: application/json

{"data":[{"id":"cmwnllnie0007wwcskjdecc6e","roomId":"cmwnlln250000wwcsopl4xoo3","checkInDate":"2026-11-01T00:00:00.000Z","durationMonths":3,"totalPrice":5250000,"notes":"Mohon siapkan kamar lantai dasar dekat jendela.","status":"CONFIRMED","createdAt":"2026-11-19T13:40:49.094Z","user":{"id":"cmvxu8hl40003l8cslxhriw3x","name":"Ahmad Fauzi"}}]}

=== 15. PUT /rooms/kost-001 (405) ===
HTTP/1.1 405 Method Not Allowed
```

## 6. Keputusan Teknis dan Kendala

- **Pemilihan `400 Bad Request` vs `422 Unprocessable Content` (Rujukan RFC 9110 §15.5.1 & §15.5.21):**
  - `400 Bad Request` digunakan ketika **bentuk permintaan rusak di level sintaksis/protokol** (body gagal di-parse sebagai JSON, parameter path `[id]` tidak memenuhi format `skemaId`, atau parameter kueri URL rusak seperti `batas=500`).
  - `422 Unprocessable Content` digunakan ketika **JSON valid dan terbaca, tetapi isi datanya melanggar aturan bisnis/skema Zod** (misal nama kurang dari 3 karakter, harga di bawah Rp 100.000, atau `{}` kosong pada `PATCH`). Pemisahan ini memudahkan klien membedakan kesalahan format payload dengan kesalahan isian field.
- **Penggunaan `409 Conflict` pada `DELETE` (Rujukan RFC 9110 §15.5.10):**
  - Meskipun di `prisma/schema.prisma` relasi `Reservation` dan `Penghuni` memiliki `onDelete: Cascade`, penghapusan langsung pada endpoint `DELETE /api/v1/rooms/{id}` dapat menghapus riwayat transaksi reservasi dan data penghuni aktif secara diam-diam. Oleh karena itu, handler menghitung relasi terlebih dahulu (`prisma.reservation.count` dan `prisma.penghuni.count`) dan menolak dengan `409 Conflict` bila masih ada data terkait, agar data transaksi tidak hilang tanpa sengaja.
- **Batas Maksimum Paginasi (`batas <= 50`):**
  - Parameter `batas` dibatasi antara `1` sampai `50` (default `10`) di `skemaKueriKamar`. Pembatasan di sisi server mencegah klien meminta ukuran halaman sangat besar (misalnya `batas=1000000`) yang dapat memicu lonjakan penggunaan memori dan beban query berlebih pada PostgreSQL.
- **Struktur Path RESTful & Format Galat Standar (Rujukan RFC 9110 & RFC 9457):**
  - Seluruh endpoint diletakkan di bawah `/api/v1/` agar terisolasi dari segmen halaman UI (`app/rooms`, karena di Next.js `route.ts` tidak boleh sejajar dengan `page.tsx`), sekaligus menjaga stabilitas kontrak API (perubahan non-breaking tetap di `v1`, sedangkan perubahan tipe/penghapusan field memakai `/api/v2`).
  - Path disusun berbasis resource kata benda jamak (`/rooms`, `/rooms/{id}`, `/rooms/{id}/reservations`) sesuai semantik HTTP **RFC 9110**: aksi dibedakan lewat metode (`GET`, `POST`, `PATCH`, `DELETE`) bukan kata kerja di URL, dan sub-resource `/rooms/{id}/reservations` merepresentasikan relasi 1:N milik kamar terkait.
  - Seluruh respons non-2xx memakai standar **RFC 9457 (Problem Details for HTTP APIs)** dengan `Content-Type: application/problem+json` (`type`, `title`, `status`, `detail`, dan ekstensi `errors`) agar penanganan galat oleh klien seragam tanpa membocorkan *stack trace* internal.
- **Kendala yang Ditemui:**
  - `package.json` menggunakan Zod v3 (`^3.25.76`), bukan Zod v4 seperti contoh modul (`z.flattenError`), sehingga penangan error di `lib/api/problem.ts` dan `route.ts` harus disesuaikan ke `error.flatten()`.
  - Sempat terjadi salah penempatan folder endpoint relasi (`app/rooms/[id]/reservation/route.ts`) yang dipindahkan ke `app/api/v1/rooms/[id]/reservations/route.ts`.
  - Saat menjalankan `npm run lint`, file bukti Modul 7 (`test-p2003.js`) yang memakai `require()` sempat memicu error ESLint, dan diselesaikan dengan memasukkan `test-p2003.js` ke `globalIgnores` pada `eslint.config.mjs`.

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity AI Assistant.
- **Perintah Utama:**
  - Inspeksi arsitektur proyek (`prisma/schema.prisma`, `package.json`, `docs/kebutuhan.md`) untuk memetakan 6 endpoint `/api/v1/rooms` tanpa mengubah skema database.
  - Penyesuaian kode `GET`, `POST`, `PATCH`, `DELETE`, dan relasi dari contoh entitas `Item` (Zod 4) ke entitas `Room` (Zod 3 & Prisma 7).
  - Penyusunan kontrak OpenAPI 3.1 (`docs/api/openapi.yaml`) dan perbaikan error ESLint (`eslint.config.mjs` & `app/rooms/page.tsx`).
- **Bagian yang Digunakan:** `lib/skema.ts`, `lib/api/problem.ts`, `app/api/v1/rooms/**`, `docs/api/openapi.yaml`, `redocly.yaml`, dan kerangka laporan `docs/praktikum/modul-08.md`.
- **Cara Memverifikasi:**
  - Menjalankan `npx tsc --noEmit` (lolos tanpa error).
  - Menjalankan `npm run lint` (lolos dengan 0 error dan 0 warning).
  - Menjalankan `npx @redocly/cli lint docs/api/openapi.yaml` (`Woohoo! Your API description is valid.`).
  - Memverifikasi langsung seluruh 15 skenario uji manual dengan `curl -i` di Git Bash (15/15 lulus, 100%).
