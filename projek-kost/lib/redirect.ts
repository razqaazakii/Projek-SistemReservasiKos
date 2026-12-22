const ASAL_INTERNAL = 'http://internal.invalid';

/**
 * Membatasi tujuan redirect setelah login hanya ke path di dalam aplikasi ini.
 * Menolak URL luar, URL protokol-relatif (//host), dan skema seperti javascript:.
 */
export function amankanRedirect(tujuan: string | null, cadangan: string = '/'): string {
  if (!tujuan?.startsWith('/')) return cadangan;

  try {
    const url = new URL(tujuan, ASAL_INTERNAL);
    const path = `${url.pathname}${url.search}${url.hash}`;
    // Parser URL menormalkan "/\host" dan "/..//host", jadi periksa asal dan hasil akhirnya
    if (url.origin !== ASAL_INTERNAL || path.startsWith('//')) return cadangan;
    return path;
  } catch {
    return cadangan;
  }
}
