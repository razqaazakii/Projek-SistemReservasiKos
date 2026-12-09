# Dokumen Teknis Modul 9 - Konsumsi Layanan dan Pengujian API

Nama       : Razqa Azaki  
NIM        : 105224046  

## 1. Layanan Eksternal

| Item | Keterangan |
| :--- | :--- |
| **Nama layanan** | Open-Meteo Forecast API |
| **Dokumentasi** | https://open-meteo.com/en/docs |
| **Data yang diambil** | Suhu terkini ("current.temperature_2m" -> "suhuC") dan waktu pencatatan ("current.time" → "waktu", zona "Asia/Jakarta") pada koordinat kampus ("lat = -6.23", "lon = 106.78") |
| **Ketentuan layanan** | Gratis tanpa API key untuk keperluan non-komersial dan edukasi, wajib mencantumkan atribusi sumber Open-Meteo (CC BY 4.0) |

### Variabel Lingkungan (Tanpa Nilai Rahasia)

| Variabel | Fungsi | Berkas |
| :--- | :--- | :--- |
| "DATABASE_URL" | Koneksi PostgreSQL ("rstay_db" untuk pengembangan, "produk_test" untuk pengujian) | ".env", ".env.test" |
| "CUACA_API_URL" | URL dasar layanan cuaca (default: "https://api.open-meteo.com/v1/forecast") | ".env.local", ".env.test" |
| "CUACA_API_KEY" | Cadangan kunci API jika beralih ke penyedia berbayar (tidak dipakai Open-Meteo) | ".env.local" (komentar) |

**Isi ".env.example":**

```env
DATABASE_URL="postgresql://postgres:password_anda@localhost:5432/rstay_db?schema=public"

NODE_ENV="development"
PORT=3000

NEXT_PUBLIC_APP_URL="http://localhost:3000"

# ==============================================================================
# KUNCI KEAMANAN & KRIPTOGRAFI (Wajib diisi di .env lokal, jangan commit!)
# Isi SESSION_SECRET & PRODUCT_ENCRYPTION_KEY dengan: npm run generate:key
# Jangan gunakan nilai yang sama untuk dua variabel ini.
# ==============================================================================
SESSION_SECRET=
PRODUCT_ENCRYPTION_KEY=

# Kode otorisasi untuk mendaftar akun ADMIN (minimal 16 karakter acak, jangan di-commit)
ADMIN_REGISTRATION_KEY=

# Layanan eksternal cuaca (Open-Meteo tidak memerlukan API key; CUACA_API_KEY cadangan untuk layanan berkunci)
CUACA_API_URL=
CUACA_API_KEY=
```

### Batas Waktu, Validasi, dan Fallback
- **Batas waktu:** "fetch" dibatasi "AbortSignal.timeout(3000)" (3 detik) agar permintaan tidak menggantung.
- **Pencegahan SSRF:** host tujuan diambil dari "process.env.CUACA_API_URL" di server dan query disusun melalui "URL.searchParams", bukan dari input klien.
- **Validasi respons:** payload Open-Meteo diperiksa dengan "safeParse" Zod v3 ("current.time" bertipe string, "current.temperature_2m" bertipe angka) sebelum dipetakan ke "{ suhuC, waktu }".
- **Penanganan galat ("lib/eksternal/cuaca.ts"):** "ambilCuaca()" tidak melempar galat. Jika status bukan 2xx, bentuk JSON berubah, jaringan gagal, atau timeout, galat dicatat lewat "console.error" lalu fungsi mengembalikan "null".
- **Respons saat gagal:**
  - "GET /api/v1/cuaca" mengembalikan HTTP "503 Service Unavailable" ("application/problem+json") lewat helper "problem()".
  - Komponen "<KartuCuaca />" pada "/rooms" menampilkan peringatan amber *"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."* sementara daftar kamar tetap tampil.

### Keluaran "curl -i http://localhost:3000/api/v1/cuaca"

**Kondisi 200 OK ("CUACA_API_URL=https://api.open-meteo.com/v1/forecast"):**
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

**Kondisi 503 Service Unavailable ("CUACA_API_URL=https://api.open-meteo.invalid/v1/forecast"):**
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

**Log server saat 503:**
```text
cuaca: gagal TypeError
```

## 2. Strategi Cache

### Konfigurasi "next.config.ts"
```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    agentFeedback: true,
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
```

### Pemetaan Data dan Kebijakan Cache

| Data / Sumber | Cakupan | Profil "cacheLife" | Tag | Pembatalan Cache |
| :--- | :--- | :--- | :--- | :--- |
| Daftar kamar publik (daftarKamarPublik() di "lib/layanan/kamar.ts") | Bersama | "hours" (revalidate 1 jam, expire 1 hari) | "kamar" | revalidateTag("kamar", "max") setelah sukses "POST /api/v1/rooms", "PATCH", dan "DELETE /api/v1/rooms/[id]" |
| Suhu kampus (ambilCuaca() di "components/KartuCuaca.tsx") | Bersama | Tidak di-cache (dibungkus "<Suspense>") | — | — |
| Sesi, reservasi, dan profil ("/api/v1/auth/*", "/api/v1/reservations*", "/dashboard/*", "/profile") | Per pengguna | Tidak di-cache | — | — |

### Pengamatan Waktu "Data diambil pukul" ("/rooms")

Pengujian dilakukan pada kamar "kost-002" (Kost Putri Melati Cantika) di server produksi Next.js, lalu harga dikembalikan ke Rp 1.850.000 setelah selesai.

| Tahap Pengamatan | Waktu Tampil (WIB) | Harga "kost-002" | Keterangan |
| :--- | :--- | :--- | :--- |
| Muat ulang 1 (sebelum "PATCH") | "23.25.00 WIB" | "Rp 1.850.000" | Mengisi cache awal |
| Muat ulang 2 (sebelum "PATCH") | "23.25.00 WIB" | "Rp 1.850.000" | Cache hit |
| Muat ulang 3 (sebelum "PATCH") | "23.25.00 WIB" | "Rp 1.850.000" | Cache hit |
| Muat ulang 1 setelah "PATCH" ("price: 1900000") | "23.25.00 WIB" | "Rp 1.850.000" | Menyajikan data lama sambil memperbarui cache di latar belakang |
| Muat ulang 2 setelah "PATCH" | "23.25.28 WIB" | "Rp 1.900.000" | Menampilkan data terbaru dari cache yang sudah diperbarui |

## 3. Kondisi Antarmuka

| Kondisi | Berkas Terkait | Cara Memicu | Tangkapan Layar |
| :--- | :--- | :--- | :--- |
| **Memuat** | "app/rooms/loading.tsx" dan "<Suspense>" pada "app/rooms/page.tsx" | Membuka "/rooms" saat segmen atau kartu suhu sedang dimuat | [Kondisi Memuat.png](../../assets/modul_9/Kondisi%20Memuat.png) |
| **Sebagian (cuaca gagal)** | "components/KartuCuaca.tsx" | Mengarahkan "CUACA_API_URL" ke domain ".invalid", lalu restart server dan buka "/rooms" | [Kondisi Sebagian Layanan cuaca gagal,.png](../../assets/modul_9/Kondisi%20Sebagian%20Layanan%20cuaca%20gagal,.png) |
| **Galat ("error.tsx")** | "app/rooms/error.tsx" | Memicu throw new Error("uji error.tsx") sementara di RoomsCatalogPage(), buka "/rooms", lalu tutup dev overlay | [Kondisi Galat - Error Boundary.png](../../assets/modul_9/Kondisi%20Galat%20-%20Error%20Boundary.png) |
| **Normal (pulih)** | "app/rooms/page.tsx" dan "components/KartuCuaca.tsx" | Menghapus galat uji lalu menekan tombol "Coba lagi" | [Kondisi Normal.png](../../assets/modul_9/Kondisi%20Normal.png) |

### Lampiran Tangkapan Layar ("assets/modul_9/")

#### a. Kondisi Memuat
![Kondisi Memuat](../../assets/modul_9/Kondisi%20Memuat.png)

#### b. Kondisi Sebagian — Layanan Cuaca Gagal
![Kondisi Sebagian Layanan Cuaca Gagal](../../assets/modul_9/Kondisi%20Sebagian%20Layanan%20cuaca%20gagal,.png)

#### c. Kondisi Galat — Error Boundary
![Kondisi Galat Error Boundary](../../assets/modul_9/Kondisi%20Galat%20-%20Error%20Boundary.png)

#### d. Kondisi Normal — Pulih Setelah Coba Lagi
![Kondisi Normal Pulih](../../assets/modul_9/Kondisi%20Normal.png)

## 4. Pengujian API

### Matriks Pengujian Berdasarkan "docs/api/openapi.yaml"

| Berkas Uji | Endpoint / Unit | Skenario | Status Harapan | Hasil |
| :--- | :--- | :--- | :---: | :---: |
| "kamar.test.ts" | "GET /api/v1/rooms" | Daftar kamar (1 data sintetis) | "200" | Lulus |
| "kamar.test.ts" | "GET /api/v1/rooms" | Query tidak valid ("halaman=0", "batas=100", "type=Apartemen") | "400" ("problem+json") | Lulus |
| "kamar.test.ts" | "POST /api/v1/rooms" | Tanpa sesi "ADMIN" | "401", cache tidak dibatalkan | Lulus |
| "kamar.test.ts" | "POST /api/v1/rooms" | "ADMIN", payload valid | "201", header "Location", revalidateTag("kamar", "max") | Lulus |
| "kamar.test.ts" | "POST /api/v1/rooms" | "ADMIN", JSON rusak | "400" ("problem+json"), cache tidak dibatalkan | Lulus |
| "kamar.test.ts" | "POST /api/v1/rooms" | "ADMIN", field wajib "name" kosong | "422" ("problem+json"), cache tidak dibatalkan | Lulus |
| "kamar.test.ts" | "POST /api/v1/rooms" | "ADMIN", nilai "type" di luar enum | "422" ("problem+json"), cache tidak dibatalkan | Lulus |
| "kamar-id.test.ts" | "GET /api/v1/rooms/{id}" | ID ditemukan | "200" | Lulus |
| "kamar-id.test.ts" | "GET /api/v1/rooms/{id}" | ID tidak ditemukan | "404" ("problem+json") | Lulus |
| "kamar-id.test.ts" | "GET /api/v1/rooms/{id}" | Format ID tidak sah ("ab") | "400" ("problem+json") | Lulus |
| "kamar-id.test.ts" | "PATCH /api/v1/rooms/{id}" | "ADMIN", ubah "price" valid | "200", revalidateTag("kamar", "max") | Lulus |
| "kamar-id.test.ts" | "PATCH /api/v1/rooms/{id}" | "ADMIN", body kosong "{}" | "422" ("problem+json"), cache tidak dibatalkan | Lulus |
| "kamar-id.test.ts" | "PATCH /api/v1/rooms/{id}" | "ADMIN", ID tidak ditemukan | "404" ("problem+json"), cache tidak dibatalkan | Lulus |
| "kamar-id.test.ts" | "DELETE /api/v1/rooms/{id}" | "ADMIN", hapus ID valid lalu "GET" ulang | "204" ("revalidateTag") lalu "404" | Lulus |
| "kamar-id.test.ts" | "DELETE /api/v1/rooms/{id}" | "ADMIN", hapus ID tidak ditemukan | "404" ("problem+json"), cache tidak dibatalkan | Lulus |
| "cuaca.test.ts" | "GET /api/v1/cuaca" | "ambilCuaca()" mengembalikan data valid | "200", "Cache-Control: no-store" | Lulus |
| "cuaca.test.ts" | "GET /api/v1/cuaca" | "ambilCuaca()" mengembalikan "null" | "503" ("problem+json") | Lulus |
| "eksternal/cuaca.test.ts" | "ambilCuaca()" | Mock "fetch": "200" valid, "503", format JSON salah, "TimeoutError" | Objek cuaca atau "null" | Lulus |
| "v1-endpoints.test.ts", "security-actions.test.ts", "redirect.test.ts" | Endpoint Modul 8 dan keamanan | Uji regresi RBAC, reservasi, autentikasi, Nominatim, dan validasi redirect (48 kasus) | Sesuai "openapi.yaml" | Lulus |

**Isolasi basis data uji:**
- Jumlah baris tabel "Room" pada database pengembangan ("rstay_db") tetap **8** sebelum dan sesudah pengujian.
- Seluruh pengujian integrasi berjalan pada "produk_test" melalui loadEnv(mode, process.cwd(), "") di "vitest.config.mts" dan berkas ".env.test".

### Keluaran "npm run test:run"
```text
> projek-kost@0.1.0 test:run
> vitest run --silent

The plugin "vite-tsconfig-paths" is detected. Vite now supports tsconfig paths resolution natively via the resolve.tsconfigPaths option. You can remove the plugin and set resolve.tsconfigPaths: true in your Vite config instead.

 RUN  v4.1.12 C:/Users/ASUS/Documents/Kuliah Computer Science/Semester 5/Praktikum Pengembangan Website/ReservasiKos/projek-kost

 ✓ tests/api/kamar-id.test.ts (8 tests) 434ms
 ✓ tests/api/kamar.test.ts (9 tests) 334ms
 ✓ tests/actions/security-actions.test.ts (11 tests) 93ms
 ✓ tests/api/v1-endpoints.test.ts (26 tests) 80ms
 ✓ tests/eksternal/cuaca.test.ts (4 tests) 28ms
 ✓ tests/api/cuaca.test.ts (2 tests) 27ms
 ✓ tests/actions/redirect.test.ts (11 tests) 5ms

 Test Files  7 passed (7)
      Tests  71 passed (71)
   Start at  22:51:51
   Duration  4.08s (transform 422ms, setup 0ms, import 1.72s, tests 1.00s, environment 1ms)
```

### Keluaran Lint OpenAPI ("npx @redocly/cli lint docs/api/openapi.yaml")
```text
validating docs\api\openapi.yaml...
[1] docs\api\openapi.yaml:421:7 at #/paths/~1cuaca/get/responses

Operation must have at least one `4XX` response.

419 | operationId: ambilCuaca
420 | security: []
421 | responses:
422 |   "200":
423 |     description: Data cuaca terkini berhasil diambil

Warning was generated by the operation-4xx-response rule.

Reference: https://redocly.com/docs/cli/rules/oas/operation-4xx-response


docs\api\openapi.yaml: validated in 142ms

Woohoo! Your API description is valid. 🎉
You have 1 warning.
```

**Tautan koleksi Postman:** https://razqaazaki55-1556579.postman.co/workspace/c20f109d-06b3-417a-8210-c3b1bb3352e0/collection/60768777-6e4fcc36-7fd0-4893-b9b3-768707b96c8e?action=share&source=copy-link&creator=60768777

### Bukti Uji Mutasi ("POST /api/v1/rooms": status "422" diubah sementara ke "400")

**Saat kode dimutasi (uji field wajib kosong, kategori salah, dan "v1-endpoints.test.ts" gagal):**
```text
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400

 Test Files  2 failed | 5 passed (7)
      Tests  3 failed | 68 passed (71)
```

**Setelah kode dikembalikan dan diverifikasi "git diff":**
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

## 5. Keputusan Teknis

1. **Profil cacheLife("hours") pada katalog kamar:** data katalog bersifat publik dan jauh lebih sering dibaca daripada diubah. Profil "hours" menekan kueri berulang ke PostgreSQL dan tetap dapat disegarkan sesuai kebutuhan melalui cacheTag("kamar").
2. **Invalidasi revalidateTag("kamar", "max") pada Route Handler:** "updateTag" hanya tersedia untuk Server Action, bukan Route Handler. Argumen "max" dipilih daripada "{ expire: 0 }" agar menerapkan *stale-while-revalidate*: permintaan pertama setelah "PATCH" tetap cepat dengan data lama sambil memperbarui cache di latar belakang, lalu permintaan berikutnya langsung menyajikan data terbaru.
3. **Teknik tiruan pada Vitest:**
   - "vi.mock" mengganti ketergantungan modul secara statis sebelum impor ("server-only", "next/cache", dan "@/lib/eksternal/cuaca") agar handler dapat diuji terisolasi di luar runtime Next.js.
   - vi.stubGlobal("fetch", ...) meniru fungsi global "fetch" pada "tests/eksternal/cuaca.test.ts" sehingga logika "ambilCuaca()" tetap berjalan asli tanpa memanggil server Open-Meteo. Pengujian menjadi cepat, deterministik, serta mampu mensimulasikan "503" dan "TimeoutError".
4. **Isolasi lingkungan uji:** pengujian memakai basis data terpisah ("produk_test") dan URL cuaca ".invalid" pada ".env.test" agar data pengembangan tetap aman dan uji yang lupa meniru "fetch" langsung gagal.

## 6. Kendala dan Penyelesaian

| Kendala | Penyelesaian |
| :--- | :--- |
| Migrasi awal di "prisma/migrations" belum memuat tabel "User" dan "Penghuni" terbaru pada "produk_test" | Menjalankan "npx dotenv -e .env.test -- prisma db push" khusus ke "produk_test" tanpa mengubah "rstay_db". |
| Halaman "app/rooms/page.tsx" sebelumnya bertipe "use client" sehingga tidak dapat memakai "use cache" | Mengubah "app/rooms/page.tsx" menjadi Server Component dan memindahkan filter interaktif ke "components/rooms/KatalogKamarClient.tsx". |
| Next.js App Router mengirim prop "reset" pada "error.tsx", sedangkan komponen memakai "retry()" | Melakukan destrukturisasi "{ error, reset: retry }" pada "app/rooms/error.tsx". |
| Impor "server-only" dan pemanggilan "revalidateTag" gagal saat dijalankan langsung di Vitest | Menambahkan alias "server-only" pada "vitest.config.mts", vi.mock("server-only", ...), serta vi.mock("next/cache", ...) sebelum impor handler. |

## 7. Catatan Pemanfaatan AI

- **Alat:** Antigravity AI Assistant.
- **Perintah utama per tahap:**
  1. *Persiapan:* memetakan entitas "Room", menyiapkan branch "praktikum/modul-09", memasang Vitest, serta membuat "produk_test" dan ".env.test".
  2. *Layanan eksternal:* menyusun "lib/eksternal/cuaca.ts", "app/api/v1/cuaca/route.ts", ".env.example", dan memperbarui "docs/api/openapi.yaml".
  3. *Cache dan antarmuka:* membuat "lib/layanan/kamar.ts", menerapkan revalidateTag("kamar", "max"), serta membuat "KartuCuaca.tsx", "loading.tsx", dan "error.tsx" pada "app/rooms/".
  4. *Pengujian dan dokumentasi:* membuat "vitest.config.mts", pengujian integrasi dan unit ("kamar", "kamar-id", "cuaca"), menjalankan uji mutasi, serta menyusun dan merapikan laporan ini.
- **Berkas terkait:** "lib/eksternal/cuaca.ts", "lib/layanan/kamar.ts", "app/api/v1/cuaca/route.ts", "app/api/v1/rooms/**", "components/KartuCuaca.tsx", "components/rooms/KatalogKamarClient.tsx", "app/rooms/{page,loading,error}.tsx", "vitest.config.mts", "tests/api/{kamar,kamar-id,cuaca}.test.ts", "tests/eksternal/cuaca.test.ts", "docs/api/openapi.yaml", dan "docs/praktikum/modul-09.md".
- **Verifikasi:** seluruh perubahan diuji dengan "npm run test:run" (71 tes lulus), "npx tsc --noEmit", "npm run lint", "npm run build", "npx @redocly/cli lint docs/api/openapi.yaml", uji "curl" 200/503, pengamatan cache sebelum dan sesudah "PATCH", serta uji mutasi "422" → "400".
