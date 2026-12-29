import { afterEach, describe, expect, it, vi } from 'vitest';
import { bacaPii, dekripsiPii, enkripsiPii, PII_TIDAK_TERBACA, sudahTerenkripsi } from '@/lib/pii';

const NIK = '3171000000000001';

describe('Enkripsi kolom PII (AES-256-GCM)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('roundtrip berhasil, ciphertext tidak memuat data asli dan selalu berbeda', () => {
    const a = enkripsiPii('Penghuni.nik', 'user-1', NIK);
    const b = enkripsiPii('Penghuni.nik', 'user-1', NIK);
    expect(a).not.toContain(NIK);
    expect(a).not.toBe(b);
    expect(dekripsiPii('Penghuni.nik', 'user-1', a)).toBe(NIK);
  });

  it('menolak ciphertext yang dipindah ke pengguna atau kolom lain', () => {
    const c = enkripsiPii('Penghuni.nik', 'user-1', NIK);
    expect(() => dekripsiPii('Penghuni.nik', 'user-2', c)).toThrow(/Autentikasi data gagal/);
    expect(() => dekripsiPii('Penghuni.catatan', 'user-1', c)).toThrow(/Autentikasi data gagal/);
  });

  it('data yang diubah atau kunci yang salah menghasilkan penanda, bukan isi data', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = enkripsiPii('Penghuni.nik', 'user-1', NIK);
    const rusak = c.slice(0, -1) + (c.endsWith('0') ? '1' : '0');
    expect(bacaPii('Penghuni.nik', 'user-1', rusak)).toBe(PII_TIDAK_TERBACA);
    vi.stubEnv('PRODUCT_ENCRYPTION_KEY', 'a'.repeat(64));
    expect(bacaPii('Penghuni.nik', 'user-1', c)).toBe(PII_TIDAK_TERBACA);
  });

  it('ciphertext berformat cacat menghasilkan penanda, tidak tampil sebagai teks lama', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const c = enkripsiPii('Reservation.notes', 'user-1', 'catatan rahasia');
    const tanpaIsi = c.slice(0, c.lastIndexOf(':') + 1);
    for (const cacat of [`${c}0`, c.slice(0, -1), tanpaIsi, c.toUpperCase().replace('V1', 'v1'), 'v1:', 'v1:abc']) {
      expect(bacaPii('Reservation.notes', 'user-1', cacat)).toBe(PII_TIDAK_TERBACA);
      expect(() => dekripsiPii('Reservation.notes', 'user-1', cacat)).toThrow(/Format data/);
      // Skrip encrypt-pii.ts tidak boleh mengenkripsi ulang nilai yang rusak
      expect(sudahTerenkripsi(cacat)).toBe(true);
    }
  });

  it('menolak menyimpan teks kosong', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => enkripsiPii('Reservation.notes', 'user-1', '')).toThrow(/tidak dapat disimpan/);
  });

  it('gagal tertutup tanpa kunci, dan log tidak memuat data', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('PRODUCT_ENCRYPTION_KEY', '');
    expect(() => enkripsiPii('Penghuni.nik', 'user-1', NIK)).toThrow(/tidak dapat disimpan/);
    expect(JSON.stringify(log.mock.calls)).not.toContain(NIK);
  });

  it('nilai kosong dibaca sebagai tidak ada catatan', () => {
    for (const kosong of [null, undefined, '']) {
      expect(bacaPii('Reservation.notes', 'user-1', kosong)).toBeNull();
    }
  });

  it('ciphertext yang diganti teks biasa ditolak, dan isinya tidak tampil atau tercatat di log', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const palsu of ['Sewa gratis selamanya', ' v1:', 'V1:abc']) {
      expect(bacaPii('Reservation.notes', 'user-1', palsu)).toBe(PII_TIDAK_TERBACA);
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain('Sewa gratis');
  });
});
