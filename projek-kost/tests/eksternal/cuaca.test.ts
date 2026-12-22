import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { ambilCuaca } from '@/lib/eksternal/cuaca';

function stubFetch(fn: (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>) {
  const mockFn = vi.fn(fn);
  vi.stubGlobal('fetch', mockFn);
  return mockFn;
}

describe('Klien Layanan Eksternal Open-Meteo (lib/eksternal/cuaca)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('(a) respons valid mengembalikan { suhuC, waktu } dan URL berisi current=temperature_2m', async () => {
    const fetchMock = stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: {
            time: '2026-10-16T15:30',
            temperature_2m: 31.2,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const hasil = await ambilCuaca();

    expect(hasil).toEqual({
      suhuC: 31.2,
      waktu: '2026-10-16T15:30',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const urlDipanggil = String(fetchMock.mock.calls[0]?.[0]);
    expect(urlDipanggil).toContain('current=temperature_2m');
  });

  it('(b) status HTTP 503 mengembalikan null tanpa melempar galat', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => new Response('Service Unavailable', { status: 503 }));

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });

  it('(c) format respons berubah ({ current: { temp: "panas" } }) mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () =>
      new Response(
        JSON.stringify({
          current: {
            temp: 'panas',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });

  it('(d) fetch melempar DOMException TimeoutError mengembalikan null', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stubFetch(async () => {
      throw new DOMException('habis', 'TimeoutError');
    });

    const hasil = await ambilCuaca();

    expect(hasil).toBeNull();
  });
});
