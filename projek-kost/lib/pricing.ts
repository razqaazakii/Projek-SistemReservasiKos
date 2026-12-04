// Daftar tarif diskon resmi berdasarkan durasi sewa (dalam bulan)
const DISKON_DURASI: Record<number, number> = {
  3: 0.05,
  6: 0.1,
  12: 0.15,
};

/**
 * Menghitung total biaya sewa secara konsisten untuk Server Actions dan REST API.
 * Menerapkan diskon durasi resmi di sisi server sehingga harga tidak bisa dimanipulasi klien.
 */
export function hitungTotalHarga(hargaBulanan: number, bulan: number): number {
  const diskon = DISKON_DURASI[bulan] ?? 0;
  return Math.round(hargaBulanan * bulan * (1 - diskon));
}
