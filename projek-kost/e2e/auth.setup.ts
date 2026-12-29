import { expect, test as setup } from '@playwright/test';

const akun = [
  { nama: 'penyewa', email: 'ahmad.fauzi@sintetis.ac.id', sandi: process.env.SEED_PENYEWA_PASSWORD! },
  { nama: 'admin', email: 'admin@rstay.internal', sandi: process.env.SEED_ADMIN_PASSWORD! },
];

for (const { nama, email, sandi } of akun) {
  setup(`masuk sebagai ${nama}`, async ({ page }) => {
    await page.goto('/login');
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(sandi);
    await page.getByRole('button', { name: 'Masuk ke Akun' }).click();
    // Login pertama di server yang baru menyala bisa lebih dari 5 detik saat memori laptop hampir penuh
    await expect(page).not.toHaveURL(/\/login/, { timeout: 20_000 });
    await page.context().storageState({ path: `playwright/.auth/${nama}.json` });
  });
}
