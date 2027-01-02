/**
 * Status login untuk tampilan. Sumber datanya selalu sesi server (/api/v1/auth/me).
 *
 * localStorage hanya menyimpan penanda 'isLoggedIn' (bukan data pribadi), agar pengunjung tanpa akun
 * tidak memanggil API. Penanda ini tidak memberi hak akses apa pun; izin diputuskan server.
 * Foto dan username tidak punya kolom di database, sehingga disimpan di sessionStorage
 * dan hilang saat tab ditutup atau logout.
 */
export interface AuthUser {
  name: string;
  email: string;
  phone?: string;
  role?: string;
  username?: string;
  avatarUrl?: string;
}

type PreferensiTampilan = Pick<AuthUser, 'username' | 'avatarUrl'>;

const KUNCI_PENANDA = 'isLoggedIn';
const KUNCI_PREFERENSI = 'rstay_tampilan';

/** Menghapus data pribadi yang ditinggalkan versi lama (profil, NIK, token tiruan). */
function bersihkanPenyimpananLama(): void {
  localStorage.removeItem('user');
  localStorage.removeItem('rstay_session_token');
  document.cookie = 'rstay_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax';
}

function hapusStatusLokal(): void {
  localStorage.removeItem(KUNCI_PENANDA);
  sessionStorage.removeItem(KUNCI_PREFERENSI);
}

/** Mengambil profil pengguna dari sesi server; null bila belum login atau sesi berakhir. */
export async function getAuthUser(): Promise<AuthUser | null> {
  if (typeof window === 'undefined') return null;
  try {
    bersihkanPenyimpananLama();
    if (localStorage.getItem(KUNCI_PENANDA) !== 'true') return null;

    const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
    if (res.status === 401) {
      hapusStatusLokal();
      return null;
    }
    if (!res.ok) return null;

    const { data } = (await res.json()) as {
      data: { name: string; email: string; phone: string; role: string };
    };
    const preferensi = JSON.parse(
      sessionStorage.getItem(KUNCI_PREFERENSI) ?? '{}',
    ) as PreferensiTampilan;
    return {
      name: data.name,
      email: data.email,
      phone: data.phone,
      role: data.role.toLowerCase(),
      username: preferensi.username,
      avatarUrl: preferensi.avatarUrl,
    };
  } catch {
    return null;
  }
}

/** Dipanggil setelah server menerbitkan cookie sesi. */
export function tandaiSudahLogin(): void {
  hapusStatusLokal(); // jangan mewarisi foto akun sebelumnya di tab yang sama
  bersihkanPenyimpananLama();
  localStorage.setItem(KUNCI_PENANDA, 'true');
  window.dispatchEvent(new Event('auth-change'));
}

export function simpanPreferensiTampilan(preferensi: PreferensiTampilan): void {
  try {
    sessionStorage.setItem(
      KUNCI_PREFERENSI,
      JSON.stringify({ username: preferensi.username, avatarUrl: preferensi.avatarUrl }),
    );
  } catch {
    console.error('Preferensi tampilan gagal disimpan.'); // misalnya foto melebihi kuota browser
  }
  window.dispatchEvent(new Event('auth-change'));
}

/** Membersihkan status tampilan. Cookie 'sesi' (HttpOnly) dicabut server lewat hapusSesiAction(). */
export function logoutUser(): void {
  if (typeof window === 'undefined') return;
  hapusStatusLokal();
  bersihkanPenyimpananLama();
  window.dispatchEvent(new Event('auth-change'));
}
