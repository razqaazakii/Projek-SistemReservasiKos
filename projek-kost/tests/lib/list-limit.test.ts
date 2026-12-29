import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { skemaKamarBaru, skemaKamarUbah } from '@/lib/validations/api';
import { daftarTerbatas, MAKS_FASILITAS, MAKS_GAMBAR } from '@/lib/validations/list';
import { roomSchema } from '@/lib/validations/room';

const isi = (n: number, teks = 'AC') => Array<string>(n).fill(teks);
const GAMBAR = 'https://images.unsplash.com/photo-1';

const kamarApi = {
  name: 'Kost Melati Uji',
  price: 1_500_000,
  type: 'Putri',
  location: 'Jakarta Selatan',
  facilities: ['AC'],
};
const kamarForm = { ...kamarApi, description: 'Kamar nyaman untuk pengujian batas jumlah.' };

describe('batas jumlah item (GHSA-mrhx-c7xc-m3w5)', () => {
  it('daftar yang terlalu panjang ditolak tanpa memeriksa isinya satu per satu', () => {
    const periksa = vi.fn(() => true);
    const skema = daftarTerbatas(z.array(z.string().refine(periksa)), 3, 'Terlalu banyak.');

    expect(skema.safeParse(isi(4)).error?.issues).toHaveLength(1);
    expect(periksa).not.toHaveBeenCalled();
    expect(skema.safeParse(isi(3)).success).toBe(true);
    expect(periksa).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['API tambah', skemaKamarBaru, kamarApi],
    ['API ubah', skemaKamarUbah, kamarApi],
    ['formulir', roomSchema, kamarForm],
  ])('%s: tepat di batas diterima, lebih satu ditolak', (_, skema, kamar) => {
    const batas = { ...kamar, facilities: isi(MAKS_FASILITAS), images: isi(MAKS_GAMBAR, GAMBAR) };
    expect(skema.safeParse(batas).success).toBe(true);

    const fasilitas = skema.safeParse({ ...kamar, facilities: isi(MAKS_FASILITAS + 1) });
    expect(fasilitas.error?.issues).toMatchObject([{ path: ['facilities'], message: 'Fasilitas maksimal 30.' }]);

    const gambar = skema.safeParse({ ...kamar, images: isi(MAKS_GAMBAR + 1, GAMBAR) });
    expect(gambar.error?.issues).toMatchObject([{ path: ['images'], message: 'Gambar maksimal 10.' }]);
  });

  it('fasilitas berupa teks dipisah koma memakai batas yang sama', () => {
    const teks = (n: number) => roomSchema.safeParse({ ...kamarForm, facilities: isi(n).join(',') });
    expect(teks(MAKS_FASILITAS).success).toBe(true);
    expect(teks(MAKS_FASILITAS + 1).success).toBe(false);
  });
});
