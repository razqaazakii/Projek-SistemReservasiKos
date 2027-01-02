const SELISIH_WIB_MS = 7 * 3_600_000; // WIB selalu UTC+7

/** Tanggal kalender WIB (YYYY-MM-DD), tidak bergantung pada zona waktu server atau browser. */
export function tanggalWIB(waktu: Date = new Date()): string {
  return new Date(waktu.getTime() + SELISIH_WIB_MS).toISOString().slice(0, 10);
}

/** Benar bila tanggal sah dan bukan sebelum hari ini di WIB (dipakai formulir dan REST API). */
export function tanggalBelumLewat(value: string): boolean {
  const waktu = new Date(value);
  return !Number.isNaN(waktu.getTime()) && tanggalWIB(waktu) >= tanggalWIB();
}
