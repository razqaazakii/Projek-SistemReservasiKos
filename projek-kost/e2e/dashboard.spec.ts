import { expect, test } from '@playwright/test';

test.use({ storageState: 'playwright/.auth/admin.json' });

test('admin menambah, mengedit, menyetujui reservasi, lalu menghapus kamar', async ({ page, browser }) => {
  const nama = `Kost Dasbor ${Date.now()}`;
  await page.goto('/dashboard/penyewa');
  await page.getByRole('button', { name: /^Kamar/ }).click();
  await page.getByRole('button', { name: 'Tambah Kamar' }).click();

  const form = page.getByRole('dialog');
  await form.getByLabel('Nama kamar').fill(nama);
  await form.getByLabel('Harga per bulan').fill('1000000');
  await form.getByLabel('Tipe kos').selectOption('Putri');
  await form.getByLabel('Lokasi').fill('Jakarta Selatan');
  await form.getByLabel('Deskripsi').fill('Kamar untuk pengujian dashboard.');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(form).toBeHidden();

  const baris = page.getByRole('row').filter({ hasText: nama });
  await expect(baris).toContainText('Tersedia');

  // Nama kamar itu sendiri tidak boleh dianggap duplikat saat diedit
  await baris.getByRole('button', { name: 'Edit' }).click();
  await form.getByLabel('Nama kamar').fill(`${nama} A`);
  await form.getByLabel('Nama kamar').fill(nama);
  await expect(form.getByText('Judul sudah dipakai item lain.')).toBeHidden();
  await form.getByLabel('Harga per bulan').fill('1250000');
  await form.getByRole('button', { name: 'Simpan' }).click();
  await expect(baris).toContainText('1.250.000');

  const daftar = await (await page.request.get('/api/v1/rooms?batas=50')).json();
  const roomId = daftar.data.find((r: { name: string }) => r.name === nama).id;
  const penyewa = await browser.newContext({ storageState: 'playwright/.auth/penyewa.json' });
  const besok = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const pesan = await penyewa.request.post('/api/v1/reservations', {
    data: { roomId, checkInDate: besok, durationMonths: 1 },
  });
  expect(pesan.status()).toBe(201);
  await penyewa.close();

  await page.reload();
  const reservasi = page.getByRole('row').filter({ hasText: nama });
  await reservasi.getByRole('button', { name: 'Setujui' }).click();
  await expect(reservasi).toContainText('Disetujui');
  await page.getByRole('button', { name: /^Menunggu/ }).click();
  await expect(reservasi).toHaveCount(0);

  await page.getByRole('button', { name: /^Kamar/ }).click();
  await expect(baris).toContainText('Penuh');
  await baris.getByRole('button', { name: 'Hapus' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click();
  await expect(baris).toHaveCount(1);
  await baris.getByRole('button', { name: 'Hapus' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Hapus' }).click();
  await expect(baris).toHaveCount(0);
});

test('aksi penghuni: diskon, pindah kamar, dan keluar', async ({ page }) => {
  await page.goto('/dashboard/penyewa');
  await page.getByRole('button', { name: /^Penghuni/ }).click();
  const baris = page.getByRole('row').filter({ hasText: 'Siti Rahayu' });

  await baris.getByRole('button', { name: 'Lunas' }).click();
  await expect(baris).not.toContainText('Belum Bayar');
  await baris.getByRole('button', { name: 'Diskon' }).click();
  await page.getByLabel('Potongan').fill('200000');
  await page.getByRole('button', { name: 'Terapkan' }).click();
  await expect(baris).toContainText('1.000.000');
  await baris.getByRole('button', { name: 'Pindah' }).click();
  await page.getByLabel('Kamar tujuan').selectOption('r5');
  await page.getByRole('button', { name: 'Pindahkan' }).click();
  await expect(baris).toContainText('301');
  await baris.getByRole('button', { name: 'Keluar' }).click();
  await page.keyboard.press('Escape');
  await expect(baris).toHaveCount(1);
  await baris.getByRole('button', { name: 'Keluar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Keluarkan' }).click();
  await expect(baris).toHaveCount(0);
});
