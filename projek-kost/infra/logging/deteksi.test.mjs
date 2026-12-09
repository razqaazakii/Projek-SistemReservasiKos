import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MesinDeteksi } from './mesin-deteksi.mjs';
import { normalisasi } from './normalisasi.mjs';

const muat = (nama) => JSON.parse(readFileSync(new URL(`./aturan/${nama}.json`, import.meta.url), 'utf8'));
const T0 = Date.parse('2026-12-15T10:00:00.000Z');

/** Menjalankan daftar [detik, kejadian] dan mengembalikan peringatan yang muncul. */
function jalankan(versi, daftar) {
  const hasil = [];
  const mesin = new MesinDeteksi(muat(versi), (a) => hasil.push(a));
  for (const [detik, k] of daftar) mesin.proses({ ts: new Date(T0 + detik * 1000).toISOString(), ...k });
  return hasil;
}
const ulang = (n, jarak, k) => Array.from({ length: n }, (_, i) => [i * jarak, typeof k === 'function' ? k(i) : k]);
const gagal = (ip = '10.0.0.9', ref = 'korban') => ({ event: 'auth.login.failed', source_ip: ip, target_ref: ref });
const berhasil = (ip = '10.0.0.9', ref = 'korban') => ({ event: 'auth.login.success', source_ip: ip, target_ref: ref });
const tolak = (reason) => ({ event: 'authz.denied', source_ip: '10.0.0.9', reason });
const web = (status_code, path = '/x', pattern) => ({ event: 'http.access', source_ip: '10.0.0.9', status_code, path, pattern });

describe('RULE-001 brute-force login', () => {
  it('lima kegagalan dalam 60 detik menghasilkan satu peringatan, empat tidak', () => {
    expect(jalankan('aktif', ulang(4, 1, gagal()))).toHaveLength(0);
    const a = jalankan('aktif', ulang(12, 1, gagal()));
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ rule_id: 'RULE-001', jumlah: 5 });
  });

  it('kegagalan di luar jendela 60 detik tidak dihitung', () => {
    expect(jalankan('aktif', ulang(10, 16, gagal()))).toHaveLength(0);
  });

  it('serangan dari banyak IP ke satu akun tetap terdeteksi', () => {
    expect(jalankan('aktif', ulang(5, 1, (i) => gagal(`10.0.0.${i}`)))).toHaveLength(1);
  });

  it('salah ketik 3 kali lalu berhasil: FP pada aturan awal, hilang pada aturan aktif', () => {
    const typo = [...ulang(3, 2, gagal()), [8, berhasil()]];
    expect(jalankan('awal', typo)).toHaveLength(1);
    expect(jalankan('aktif', typo)).toHaveLength(0);
  });

  it('login ke akun sendiri tidak mengosongkan hitungan terhadap akun korban', () => {
    const a = jalankan('aktif', [...ulang(4, 1, gagal()), [5, berhasil('10.0.0.9', 'penyerang')], [6, gagal()]]);
    expect(a).toHaveLength(1);
  });

  it('berhasil setelah brute-force dinaikkan menjadi kritis', () => {
    const a = jalankan('aktif', [...ulang(5, 1, gagal()), [6, berhasil()]]);
    expect(a.map((x) => x.severity)).toEqual(['tinggi', 'kritis']);
  });

  it('pemilik akun login dari IP lain saat diserang: tidak dianggap diambil alih dan tidak menghapus jejak penyerang', () => {
    const a = jalankan('aktif', [...ulang(5, 1, gagal()), [6, berhasil('10.0.0.5')]]);
    expect(a.map((x) => x.severity)).toEqual(['tinggi']);
    expect(jalankan('aktif', [...ulang(4, 1, gagal()), [5, berhasil('10.0.0.5')], [6, gagal()]])).toHaveLength(1);
  });
});

describe('RULE-002 akses tanpa hak', () => {
  it('tiga penolakan 403 memicu peringatan', () => {
    expect(jalankan('aktif', [[0, tolak('not_owner')], [1, tolak('forbidden_role')], [2, tolak('not_owner')]])).toHaveLength(1);
  });

  it('pengunjung belum login (401): FP pada aturan awal, hilang pada aturan aktif', () => {
    const tamu = ulang(5, 1, tolak('unauthenticated'));
    expect(jalankan('awal', tamu)).toHaveLength(1);
    expect(jalankan('aktif', tamu)).toHaveLength(0);
  });
});

describe('RULE-003 sesi', () => {
  it('dua cookie palsu atau sesi dicabut memicu, sesi kedaluwarsa tidak', () => {
    const sesi = (event, reason) => ({ event, reason, source_ip: '10.0.0.9' });
    expect(jalankan('aktif', [
      [0, sesi('auth.session.invalid', 'bad_signature')],
      [1, sesi('auth.session.revoked_replay', 'revoked')],
    ])).toHaveLength(1);
    expect(jalankan('aktif', ulang(5, 1, sesi('auth.session.invalid', 'expired')))).toHaveLength(0);
  });
});

describe('RULE-004 pemindaian', () => {
  it('satu pola berbahaya langsung memicu, juga pada path yang diabaikan', () => {
    expect(jalankan('aktif', [[0, web(200, '/healthz', 'sql_injection')]])).toHaveLength(1);
  });

  it('lonjakan 404 memicu, healthcheck ke URL yang tidak ada tidak', () => {
    expect(jalankan('aktif', ulang(10, 1, web(404)))).toHaveLength(1);
    const pemantau = ulang(12, 5, web(404, '/healthz'));
    expect(jalankan('awal', pemantau).length).toBeGreaterThan(0);
    expect(jalankan('aktif', pemantau)).toHaveLength(0);
  });
});

describe('RULE-005 penghapusan beruntun', () => {
  const hapus = (action = 'delete') => ({ event: 'data.reservation.mutated', action, actor: 'admin-1', source_ip: '10.0.0.9' });
  it('tiga penghapusan oleh satu akun dalam 60 detik memicu; perubahan biasa tidak', () => {
    expect(jalankan('aktif', ulang(3, 1, hapus()))).toMatchObject([{ rule_id: 'RULE-005', severity: 'kritis' }]);
    expect(jalankan('aktif', ulang(2, 1, hapus()))).toHaveLength(0);
    expect(jalankan('aktif', ulang(9, 1, hapus('update')))).toHaveLength(0);
  });
});

describe('Normalisasi log', () => {
  it('Nginx: epoch menjadi ISO-8601 UTC', () => {
    expect(normalisasi('nginx', '{"epoch":"1797328800.123","path":"/rooms","status":"200","duration":"0.01","pattern":""}'))
      .toMatchObject({ ts: '2026-12-15T10:00:00.123Z', event: 'http.access', status_code: 200 });
  });

  it('PostgreSQL: hanya jenis perintah dan tabel yang disimpan', () => {
    const baris = { timestamp: '2026-12-15 10:00:00.123 UTC', user: 'postgres', error_severity: 'LOG' };
    const k = normalisasi('postgres', JSON.stringify({ ...baris, message: `statement: DELETE FROM "User" WHERE email='budi@example.com'` }));
    expect(k).toMatchObject({ ts: '2026-12-15T10:00:00.123Z', event: 'db.statement', action: 'DELETE FROM', resource: 'User' });
    expect(JSON.stringify(k)).not.toContain('budi');
    expect(normalisasi('postgres', JSON.stringify({ ...baris, message: 'execute s1: DELETE FROM "public"."Room" WHERE id=$1' })).resource).toBe('public.Room');
  });

  it('baris rusak dicatat, bukan menghentikan agregator', () => {
    expect(normalisasi('app', 'bukan json').event).toBe('log.unparseable');
    expect(normalisasi('app', '{"ts":"kapan"}').event).toBe('log.unparseable');
  });
});
