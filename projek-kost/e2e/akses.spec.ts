import { expect, test } from '@playwright/test';

const PENYEWA = 'playwright/.auth/penyewa.json';
const ADMIN = 'playwright/.auth/admin.json';
const kamarBaru = {
  name: 'Kamar Titipan',
  price: 1_000_000,
  type: 'Campur',
  location: 'Jakarta Selatan',
  facilities: ['AC'],
};

test.describe('tanpa login', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('halaman tambah kamar dialihkan ke /masuk', async ({ page }) => {
    await page.goto('/katalog/tambah');
    await expect(page).toHaveURL(/\/masuk\?redirect=/);
  });

  test('POST /api/v1/rooms ditolak 401 dan kamar tidak bertambah', async ({ page }) => {
    const res = await page.request.post('/api/v1/rooms', { data: kamarBaru });
    expect(res.status()).toBe(401);
    const daftar = await page.request.get('/api/v1/rooms?batas=50');
    expect(await daftar.text()).not.toContain(kamarBaru.name);
  });
});

test.describe('sebagai penyewa', () => {
  test.use({ storageState: PENYEWA });

  test('peran salah: POST /api/v1/rooms ditolak 403', async ({ page }) => {
    const res = await page.request.post('/api/v1/rooms', { data: kamarBaru });
    expect(res.status()).toBe(403);
    const daftar = await page.request.get('/api/v1/rooms?batas=50');
    expect(await daftar.text()).not.toContain(kamarBaru.name);
  });

  test('reservasi milik orang lain ditolak 403 tanpa membocorkan data', async ({
    page,
    playwright,
    baseURL,
  }) => {
    // Reservasi milik admin dibuat dulu, lalu dicoba dibuka oleh penyewa
    const admin = await playwright.request.newContext({ baseURL, storageState: ADMIN });
    const dibuat = await admin.post('/api/v1/reservations', {
      data: { roomId: 'kost-002', checkInDate: '2099-01-01', durationMonths: 1 },
    });
    expect(dibuat.status()).toBe(201);
    const alamat = `/api/v1/reservations/${(await dibuat.json()).id}`;

    try {
      const res = await page.request.get(alamat);
      expect(res.status()).toBe(403);
      expect(await res.text()).not.toContain('admin@rstay.internal');
      expect((await page.request.delete(alamat)).status()).toBe(403);
      // Kontrol positif: pemiliknya tetap bisa membuka
      expect((await admin.get(alamat)).status()).toBe(200);
    } finally {
      await admin.delete(alamat);
      await admin.dispose();
    }
  });
});
