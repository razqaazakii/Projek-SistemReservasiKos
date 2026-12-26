// Simulasi serangan terkontrol untuk menguji RULE-001 s.d. RULE-004, ditambah lalu lintas normal.
// Hanya untuk R-Stay milik sendiri: skrip menolak alamat selain localhost dan rstay-proxy.
//
//   node scripts/simulate-attacks.mjs                       keempat serangan ke https://localhost
//   node scripts/simulate-attacks.mjs brute scan            skenario tertentu
//   node scripts/simulate-attacks.mjs normal                lalu lintas normal (bahan uji false positive)
//
// idor, sesi, dan normal butuh SEED_PENYEWA_PASSWORD. idor juga memakai SEED_ADMIN_PASSWORD bila ada.
// Agar tiap pelaku punya IP berbeda, jalankan lewat scripts/run-attack-lab.sh.
import crypto from 'node:crypto';
import https from 'node:https';

const DIIZINKAN = ['localhost', '127.0.0.1', 'rstay.localhost', 'rstay-proxy'];
const URL_DASAR = new URL(process.env.APP_URL ?? 'https://localhost');
if (!DIIZINKAN.includes(URL_DASAR.hostname)) {
  console.error(`Ditolak: ${URL_DASAR.hostname} bukan lingkungan uji lokal.`);
  process.exit(2);
}
const ADMIN = 'admin@rstay.internal';
const PENYEWA = 'ahmad.fauzi@sintetis.ac.id';
const { SEED_PENYEWA_PASSWORD: SANDI_PENYEWA, SEED_ADMIN_PASSWORD: SANDI_ADMIN } = process.env;
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

// node:https dipakai, bukan fetch, karena fetch merapikan '../' sebelum dikirim.
// Sertifikat lokal self-signed, sehingga pemeriksaannya dimatikan khusus untuk alamat di atas.
function kirim(method, path, { body, cookie } = {}) {
  return new Promise((selesai, gagal) => {
    const isi = body && JSON.stringify(body);
    const req = https.request(
      {
        hostname: URL_DASAR.hostname,
        port: URL_DASAR.port || 443,
        method,
        path,
        rejectUnauthorized: false,
        headers: {
          'user-agent': 'rstay-simulasi/1.0',
          ...(isi && { 'content-type': 'application/json', 'content-length': Buffer.byteLength(isi) }),
          ...(cookie && { cookie }),
        },
      },
      (res) => {
        let teks = '';
        res.on('data', (d) => (teks += d));
        res.on('end', () => {
          console.log(`${new Date().toISOString()}  ${method.padEnd(6)} ${path.slice(0, 70).padEnd(70)} ${res.statusCode}`);
          selesai({ status: res.statusCode, teks, cookie: res.headers['set-cookie']?.[0]?.split(';')[0] });
        });
      },
    );
    req.on('error', gagal);
    req.end(isi);
  });
}
const login = (email, password) => kirim('POST', '/api/v1/auth/login', { body: { email, password } });
async function masuk(email, password, nama) {
  if (!password) throw new Error(`Setel ${nama} untuk skenario ini.`);
  let r;
  // Bila semua skenario dijalankan dari satu IP, jatah login bisa habis oleh skenario brute
  while ((r = await login(email, password)).status === 429) await tunggu(13_000);
  if (r.status !== 200) throw new Error(`Login ${email} gagal: HTTP ${r.status}`);
  return r.cookie;
}

const SKENARIO = {
  async brute() {
    for (let i = 1; i <= 12; i++) {
      await login(ADMIN, `tebakan-salah-${i}`);
      await tunggu(300);
    }
  },

  async idor() {
    const cookie = await masuk(PENYEWA, SANDI_PENYEWA, 'SEED_PENYEWA_PASSWORD');
    await kirim('PATCH', '/api/v1/rooms/kost-001', { cookie, body: { price: 1 } });
    await kirim('DELETE', '/api/v1/rooms/kost-001', { cookie });
    await kirim('PATCH', '/api/v1/reservations/reservasi-orang-lain', { cookie, body: { status: 'CONFIRMED' } });
    if (!SANDI_ADMIN) return;
    // Reservasi sungguhan milik akun lain, dibuat lalu dihapus lagi oleh admin
    const admin = await masuk(ADMIN, SANDI_ADMIN, 'SEED_ADMIN_PASSWORD');
    const r = await kirim('POST', '/api/v1/reservations', {
      cookie: admin,
      body: { roomId: 'kost-003', checkInDate: '2027-02-01', durationMonths: 1 },
    });
    if (r.status !== 201) return;
    const { id } = JSON.parse(r.teks);
    await kirim('GET', `/api/v1/reservations/${id}`, { cookie });
    await kirim('DELETE', `/api/v1/reservations/${id}`, { cookie });
    await kirim('DELETE', `/api/v1/reservations/${id}`, { cookie: admin });
  },

  async sesi() {
    const payload = Buffer.from(
      JSON.stringify({ sid: crypto.randomUUID(), userId: 'palsu', email: ADMIN, role: 'ADMIN', exp: Date.now() + 3.6e6 }),
    ).toString('base64url');
    const palsu = `sesi=${payload}.${crypto.randomBytes(32).toString('base64url')}`;
    await kirim('GET', '/api/v1/auth/me', { cookie: palsu });
    await kirim('GET', '/dashboard/penyewa', { cookie: palsu });
    const asli = await masuk(PENYEWA, SANDI_PENYEWA, 'SEED_PENYEWA_PASSWORD');
    await kirim('POST', '/api/v1/auth/logout', { cookie: asli });
    await kirim('GET', '/api/v1/reservations', { cookie: asli });
    await kirim('GET', '/dashboard/penyewa', { cookie: asli });
  },

  async scan() {
    for (const path of [
      '/.env',
      '/.git/config',
      '/../../etc/passwd',
      '/rooms?q=1%27%20UNION%20SELECT%20password%20FROM%20User--',
      '/rooms?q=%3Cscript%3Ealert(1)%3C/script%3E',
      '/wp-login.php',
    ]) await kirim('GET', path);
    for (const nama of ['admin', 'backup.zip', 'config.php', 'test', 'old', 'api/v2', 'api/users', 'server-status', 'console', 'debug', 'db.sql', 'setup'])
      await kirim('GET', `/${nama}`);
  },

  // Lalu lintas sah yang mirip serangan
  async typo() {
    for (const s of ['Salahketik1', 'salahketik1', 'SALAHKETIK1']) {
      await login(PENYEWA, s);
      await tunggu(1500);
    }
    await masuk(PENYEWA, SANDI_PENYEWA, 'SEED_PENYEWA_PASSWORD');
  },
  async pemantau() {
    for (let i = 0; i < 8; i++) {
      await kirim('GET', '/healthz');
      await tunggu(1000);
    }
  },
  async tamu() {
    for (const path of ['/rooms', '/dashboard/penyewa', '/profile', '/api/v1/reservations', '/api/v1/auth/me', '/masuk'])
      await kirim('GET', path);
  },
  async tautanMati() {
    for (let i = 1; i <= 6; i++) {
      await kirim('GET', `/kamar/promo-lama-${i}`);
      await tunggu(500);
    }
  },
};
// brute terakhir: akun admin ditahan 15 menit sesudahnya, sedangkan idor perlu masuk sebagai admin
const SERANGAN = ['idor', 'sesi', 'scan', 'brute'];
const NORMAL = ['typo', 'pemantau', 'tamu', 'tautanMati'];

const diminta = process.argv.slice(2).flatMap((n) => (n === 'serangan' ? SERANGAN : n === 'normal' ? NORMAL : [n]));
for (const nama of diminta.length ? diminta : SERANGAN) {
  if (!SKENARIO[nama]) {
    console.error(`Skenario tidak dikenal: ${nama}. Pilihan: ${Object.keys(SKENARIO).join(', ')}, serangan, normal`);
    process.exit(2);
  }
  console.log(`\n== ${nama} ==`);
  await SKENARIO[nama]();
}
