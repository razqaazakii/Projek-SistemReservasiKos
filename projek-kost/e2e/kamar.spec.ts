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
