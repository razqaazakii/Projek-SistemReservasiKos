const url = new URL(process.env.DATABASE_URL ?? 'postgresql://kosong/kosong');
const namaDb = url.pathname.slice(1);
const lokal = ['localhost', '127.0.0.1'].includes(url.hostname);

if (!lokal || !namaDb.endsWith('_test')) {
  throw new Error(`Uji dihentikan: "${namaDb}" di ${url.hostname} bukan basis data uji.`);
}
