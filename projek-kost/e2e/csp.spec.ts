import { expect, test } from '@playwright/test';

for (const path of ['/', '/rooms', '/login', '/register', '/rooms/kost-001']) {
  test(`${path} mengirim CSP dan tidak melanggarnya`, async ({ page }) => {
    const pelanggaran: string[] = [];
    page.on('console', (pesan) => {
      if (/content security policy/i.test(pesan.text())) pelanggaran.push(pesan.text());
    });

    const respons = await page.goto(path);
    await page.waitForLoadState('networkidle');

    const csp = respons?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain('unsafe-eval');
    expect(pelanggaran).toEqual([]);
  });
}

test('skrip dari situs lain diblokir browser', async ({ page }) => {
  await page.route('https://penyerang.test/**', (rute) =>
    rute.fulfill({ contentType: 'text/javascript', body: 'window.__disusupi = true' }),
  );
  await page.goto('/rooms');
  const hasil = await page.evaluate(
    () =>
      new Promise((selesai) => {
        const skrip = document.createElement('script');
        skrip.src = 'https://penyerang.test/x.js';
        skrip.onload = () => selesai('dijalankan');
        skrip.onerror = () => selesai('diblokir');
        document.head.append(skrip);
      }),
  );
  expect(hasil).toBe('diblokir');
});
