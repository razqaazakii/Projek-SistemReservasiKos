import { expect, test } from '@playwright/test';

test.use({ storageState: 'playwright/.auth/admin.json' });

test('admin menambah kamar dan kamar tampil di katalog', async ({ page }) => {
  const nama = `Kost Uji ${Date.now()}`;
  await page.goto('/katalog/tambah');
  await page.getByPlaceholder('Contoh: Kost Griya Asri Deluxe').fill(nama);
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Operasi Berhasil')).toBeVisible();

  await page.goto('/rooms');
  await expect(page.getByRole('heading', { name: nama })).toBeVisible();
});

test('kartu kamar menampilkan tipe kos yang sesuai dengan datanya', async ({ page }) => {
  const kamar = [
    ['Kost Putra Mahasiswa Barokah', 'Kos Putra'],
    ['Kost Putri Melati Cantika', 'Kos Putri'],
    ['Kost Cendana Executive Suites', 'Kos Campur'],
  ];
  await page.goto('/rooms');
  for (const [nama, label] of kamar) {
    const kartu = page.getByRole('article').filter({ has: page.getByRole('heading', { name: nama }) });
    await expect(kartu.getByText(label, { exact: true })).toBeVisible();
  }
});

test('beranda menampilkan tiga kamar tersedia dan membuka katalog sesuai pencarian', async ({ page }) => {
  await page.goto('/');
  const kartu = page.getByRole('article');
  await expect(kartu).toHaveCount(3);
  await expect(kartu.getByText('Tersedia', { exact: true })).toHaveCount(3);

  await page.getByLabel('Nama atau lokasi kos').fill('malang');
  await page.getByLabel('Tipe kos').selectOption('Putra');
  await page.getByRole('button', { name: 'Cari Kamar' }).click();
  await expect(page).toHaveURL(/\/rooms\?q=malang&tipe=Putra$/);
  await expect(page.getByRole('searchbox', { name: 'Nama atau lokasi', exact: true })).toHaveValue('malang');
  await expect(kartu).toHaveCount(1);
  await expect(kartu).toContainText('Kost Putra Mahasiswa Barokah');

  // Menu Katalog Kamar membuka katalog tanpa saringan dari beranda
  await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('link', { name: 'Katalog Kamar' }).click();
  await expect(page.getByRole('searchbox', { name: 'Nama atau lokasi', exact: true })).toHaveValue('');
});

test('katalog menyaring harga dan ketersediaan serta mengurutkan', async ({ page }) => {
  await page.goto('/rooms');
  const kartu = page.getByRole('article');
  const harga = async () =>
    (await kartu.getByText(/^Rp/).allTextContents()).map((h) => Number(h.replace(/\D/g, '')));

  await page.getByLabel('Urutkan').selectOption('murah');
  const urut = await harga();
  expect(urut.length).toBeGreaterThan(3);
  expect(urut).toEqual([...urut].sort((a, b) => a - b));

  await page.getByLabel('Harga per bulan').selectOption('1500000');
  expect(Math.max(...(await harga()))).toBeLessThanOrEqual(1_500_000);
  await page.getByLabel('Hanya kamar yang tersedia').check();
  await expect(kartu.getByText('Penuh', { exact: true })).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Nama atau lokasi', exact: true }).fill('tidak-ada-kamar');
  await expect(page.getByText('Kamar tidak ditemukan')).toBeVisible();
  await page.getByRole('button', { name: 'Hapus saringan' }).click();
  await expect(kartu).toHaveCount(urut.length);
});
