import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthUser, logoutUser, simpanPreferensiTampilan, tandaiSudahLogin } from '@/lib/auth-client';

function penyimpananTiruan() {
  const isi = new Map<string, string>();
  return {
    isi,
    getItem: (k: string) => isi.get(k) ?? null,
    setItem: (k: string, v: string) => void isi.set(k, v),
    removeItem: (k: string) => void isi.delete(k),
  };
}

const PROFIL = { name: 'Budi', email: 'budi@example.com', phone: '0812', role: 'PENYEWA' };

describe('lib/auth: tidak ada PII di localStorage', () => {
  let lokal: ReturnType<typeof penyimpananTiruan>;
  let sesi: ReturnType<typeof penyimpananTiruan>;
  const ambil = vi.fn();

  beforeEach(() => {
    lokal = penyimpananTiruan();
    sesi = penyimpananTiruan();
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('localStorage', lokal);
    vi.stubGlobal('sessionStorage', sesi);
    vi.stubGlobal('fetch', ambil);
  });

  it('menghapus profil, NIK, dan token peninggalan versi lama', async () => {
    lokal.setItem('user', JSON.stringify({ nik: '3171000000000001' }));
    lokal.setItem('rstay_session_token', 'rst_sess_lama');
    expect(await getAuthUser()).toBeNull();
    expect(lokal.isi.size).toBe(0);
    expect(ambil).not.toHaveBeenCalled();
  });

  it('login hanya menyimpan penanda; profil dibaca dari sesi server', async () => {
    tandaiSudahLogin();
    ambil.mockResolvedValueOnce(Response.json({ data: PROFIL }));
    expect(await getAuthUser()).toMatchObject({ ...PROFIL, role: 'penyewa' });
    expect([...lokal.isi.entries()]).toEqual([['isLoggedIn', 'true']]);
  });

  it('preferensi tampilan tidak membawa email, telepon, atau nama', () => {
    simpanPreferensiTampilan({ ...PROFIL, username: 'budi', avatarUrl: 'data:x' } as never);
    expect(JSON.parse([...sesi.isi.values()][0])).toEqual({ username: 'budi', avatarUrl: 'data:x' });
  });

  it('sesi server yang berakhir (401) dan logout membersihkan status lokal', async () => {
    tandaiSudahLogin();
    ambil.mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect(await getAuthUser()).toBeNull();
    expect(lokal.isi.size).toBe(0);
    tandaiSudahLogin();
    simpanPreferensiTampilan({ username: 'budi' });
    logoutUser();
    expect(lokal.isi.size + sesi.isi.size).toBe(0);
  });
});
