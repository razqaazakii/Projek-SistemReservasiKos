import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/external/weather', () => ({
  ambilCuaca: vi.fn(),
}));

import { ambilCuaca } from '@/lib/external/weather';
import { GET } from '@/app/api/v1/cuaca/route';

const mockAmbilCuaca = vi.mocked(ambilCuaca);

describe('Endpoint GET /api/v1/cuaca', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('mengembalikan 200 dengan Cache-Control: no-store dan body sesuai nilai tiruan', async () => {
    const dataTiruan = { suhuC: 31.2, waktu: '2026-10-16T15:30' };
    mockAmbilCuaca.mockResolvedValueOnce(dataTiruan);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual(dataTiruan);
  });

  it('mengembalikan 503 dengan Content-Type application/problem+json saat layanan tidak tersedia', async () => {
    mockAmbilCuaca.mockResolvedValueOnce(null);

    const res = await GET();
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(503);
    expect(body.title).toBe('Service Unavailable');
  });
});
