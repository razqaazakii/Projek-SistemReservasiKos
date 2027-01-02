import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('memilih foto KTP tidak mengisi atau menghapus NIK dan nama', async ({ page }) => {
  await page.goto('/register');
  const foto = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from('contoh') });
  const berkas = page.locator('#reg-ktp-file');

  await berkas.setInputFiles(foto('ktp_1.png'));
  await expect(page.getByText('Foto dipilih')).toBeVisible();
  await expect(page.locator('#reg-nik')).toHaveValue('');
  await expect(page.locator('#reg-name')).toHaveValue('');

  await page.locator('#reg-nik').fill('1234567890123456');
  await page.locator('#reg-name').fill('Penyewa Contoh');
  await berkas.setInputFiles(foto('liburan.png'));
  await expect(page.getByText('Foto E-KTP belum bisa dipakai')).toBeVisible();
  await expect(page.locator('#reg-nik')).toHaveValue('1234567890123456');
  await expect(page.locator('#reg-name')).toHaveValue('Penyewa Contoh');
});

test('penyewa mendaftar dengan data yang diketik sendiri', async ({ page }) => {
  const sandi = crypto.randomUUID();
  await page.goto('/register');
  const kirim = page.getByRole('button', { name: 'Daftar Sekarang' });
  await kirim.click();
  await expect(page.getByText('Foto E-KTP wajib dipilih.')).toBeVisible();
  await expect(page.getByText('NIK wajib diisi 16 digit angka.')).toBeVisible();

  await page
    .locator('#reg-ktp-file')
    .setInputFiles({ name: 'ktp_contoh.png', mimeType: 'image/png', buffer: Buffer.from('contoh') });
  await page.locator('[name=nik]').fill('1234567890123456');
  await page.locator('[name=name]').fill('Penyewa Contoh');
  await page.locator('[name=email]').fill(`uji-${Date.now()}@sintetis.ac.id`);
  await page.locator('[name=phone]').fill('081234567890');
  await page.locator('[name=password]').fill(sandi);
  await page.locator('[name=confirmPassword]').fill(sandi);
  await kirim.click();
  await expect(page).toHaveURL(/\/login\?registered=true/);
});

test('browser mengenali email sebagai username, bukan nama atau kode pengelola', async ({ page }) => {
  await page.goto('/register');
  await page.getByRole('button', { name: /Pengelola/ }).click();
  await page.locator('#reg-adminKey').fill('kode-salah-untuk-uji');
  await expect(page.locator('#reg-adminKey')).toHaveCSS('-webkit-text-security', 'disc');
  await expect(page.locator('input[type=password]')).toHaveCount(2);
  await expect(page.locator('[autocomplete=username]')).toHaveCount(1);
  await expect(page.locator('#reg-email')).toHaveAttribute('autocomplete', 'username');

  await page.goto('/login');
  await expect(page.getByLabel('Alamat Email')).toHaveAttribute('autocomplete', 'username');
});
