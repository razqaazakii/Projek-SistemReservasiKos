/**
 * Stub ringan untuk modul 'server-only' saat pengujian dijalankan di Vitest.
 * Next.js memakai paket 'server-only' agar modul DB tidak bocor ke bundle klien;
 * di lingkungan test Node.js Vitest, paket ini perlu di-alias agar impor lib/prisma berhasil.
 */
export {};
