import { expect, test } from '@playwright/test';

test.describe('tamu', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('menu atas hanya menawarkan Masuk dan Daftar', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('navigation', { name: 'Main Navigation' });
    await expect(menu.getByRole('link', { name: 'Masuk' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Daftar' })).toBeVisible();
    await expect(menu.getByRole('link', { name: 'Reservasi' })).toHaveCount(0);
  });

  test('formulir tanpa kamar meminta pengguna memilih dulu', async ({ page }) => {
    await page.goto('/booking');
    await expect(page.locator('#roomId')).toBeEnabled();
    await expect(page.locator('#roomId')).toHaveValue('');
    await expect(page.getByText('Pilih kamar dulu')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ajukan Reservasi Sekarang' })).toBeDisabled();
  });

  test('kamar dari halaman detail tetap terpilih dan dibawa ke login', async ({ page }) => {
    await page.goto('/booking?roomId=kost-002');
    await expect(page.locator('#roomId')).toHaveValue(/.+/);
    await expect(page.locator('#roomId option:checked')).toContainText('Rp');
    await page.getByRole('main').getByRole('link', { name: 'Masuk', exact: true }).click();
    await expect(page).toHaveURL(/redirect=%2Fbooking%3FroomId%3Dkost-002/);
  });
});

test.describe('penyewa', () => {
  test.use({ storageState: 'playwright/.auth/penyewa.json' });

  test('Reservasi Saya membuka riwayat pengajuan', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Main Navigation' })
      .getByRole('link', { name: 'Reservasi Saya' })
      .click();
    await expect(page).toHaveURL(/\/profile#reservasi$/);
    await expect(page.getByRole('heading', { name: 'Riwayat Pengajuan Reservasi Saya' })).toBeInViewport();
  });
});

test.describe('admin', () => {
  test.use({ storageState: 'playwright/.auth/admin.json' });

  test('menu atas menampilkan Dashboard', async ({ page }) => {
    await page.goto('/');
    const menu = page.getByRole('navigation', { name: 'Main Navigation' });
    await menu.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page).toHaveURL(/\/dashboard\/penyewa$/);
    await expect(menu.getByRole('link', { name: 'Reservasi Saya' })).toHaveCount(0);
  });
});
