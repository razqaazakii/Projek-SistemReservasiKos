import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { skemaReservasiBaru } from '@/lib/validations/api';
import { tanggalBelumLewat, tanggalWIB } from '@/lib/date';
import { bookingSchema } from '@/lib/validations/booking';

describe('Tanggal hari ini memakai WIB', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => vi.useRealTimers());

  // [waktu UTC, hari ini di WIB, kemarin di WIB]
  it.each([
    ['2026-12-25T16:59:59Z', '2026-12-25', '2026-12-24'], // 23.59 WIB
    ['2026-12-25T17:00:00Z', '2026-12-26', '2026-12-25'], // 00.00 WIB, UTC masih kemarin
    ['2026-12-25T23:59:59Z', '2026-12-26', '2026-12-25'], // 06.59 WIB
    ['2026-12-31T17:30:00Z', '2027-01-01', '2026-12-31'], // pergantian tahun
  ])('pada %s hari ini adalah %s', (waktu, hariIni, kemarin) => {
    vi.setSystemTime(waktu);
    expect(tanggalWIB()).toBe(hariIni);
    for (const skema of [skemaReservasiBaru.shape.checkInDate, bookingSchema.shape.checkInDate]) {
      expect(skema.safeParse(hariIni).success).toBe(true);
      expect(skema.safeParse(kemarin).success).toBe(false);
    }
  });

  it('nilai kosong dan bukan tanggal ditolak tanpa galat', () => {
    expect(tanggalBelumLewat('')).toBe(false);
    expect(tanggalBelumLewat('bukan-tanggal')).toBe(false);
  });
});
