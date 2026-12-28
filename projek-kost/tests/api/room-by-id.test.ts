import { NextRequest } from 'next/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

import { revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { buatTokenSesi } from '@/lib/session';
import { DELETE, GET, PATCH } from '@/app/api/v1/rooms/[id]/route';

const mockRevalidateTag = vi.mocked(revalidateTag);

const buatCtx = (id: string) => ({ params: Promise.resolve({ id }) });

describe('Integrasi API Detail Kamar (/api/v1/rooms/[id]) pada produk_test', () => {
  let kamarAwalId = '';
  let cookieAdmin = '';

  beforeEach(async () => {
    vi.clearAllMocks();

    await prisma.penghuni.deleteMany();
    await prisma.reservation.deleteMany();
    await prisma.room.deleteMany();
    await prisma.user.deleteMany();

    const admin = await prisma.user.create({
      data: {
        email: 'admin.detail@sintetis.test',
        name: 'Admin Detail Uji',
        phone: '081200000002',
        password: 'hash-tidak-dipakai-langsung',
        role: 'ADMIN',
      },
    });

    const { token } = buatTokenSesi(admin.email, 'ADMIN', admin.id, admin.password);
    cookieAdmin = `sesi=${token}`;

    const kamar = await prisma.room.create({
      data: {
        name: 'Kost Anggrek Uji',
        slug: 'kost-anggrek-uji',
        price: 1750000,
        type: 'Campur',
        location: 'Setiabudi, Jakarta Selatan',
        isAvailable: true,
        facilities: ['AC', 'WiFi'],
        images: [
          'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
        ],
      },
    });
    kamarAwalId = kamar.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('GET /api/v1/rooms/{id} dengan ID valid -> 200', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${kamarAwalId}`);
    const res = await GET(req, buatCtx(kamarAwalId));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.id).toBe(kamarAwalId);
    expect(body.name).toBe('Kost Anggrek Uji');
  });

  it('GET /api/v1/rooms/{id} dengan ID tidak ditemukan -> 404 Problem Details', async () => {
    const idTidakAda = 'kost-tidak-ditemukan';
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${idTidakAda}`);
    const res = await GET(req, buatCtx(idTidakAda));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(404);
  });

  it('GET /api/v1/rooms/{id} dengan format ID tidak sah (< 4 karakter) -> 400 Problem Details', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/rooms/ab');
    const res = await GET(req, buatCtx('ab'));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(400);
  });

  it('PATCH /api/v1/rooms/{id} dengan ADMIN & data valid -> 200 & revalidateTag("kamar", "max")', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${kamarAwalId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieAdmin,
      },
      body: JSON.stringify({ price: 1950000 }),
    });

    const res = await PATCH(req, buatCtx(kamarAwalId));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.price).toBe(1950000);
    expect(mockRevalidateTag).toHaveBeenCalledTimes(1);
    expect(mockRevalidateTag).toHaveBeenCalledWith('kamar', 'max');
  });

  it('PATCH /api/v1/rooms/{id} dengan body tidak valid -> 422 Problem Details & revalidateTag tidak dipanggil', async () => {
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${kamarAwalId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieAdmin,
      },
      body: JSON.stringify({}),
    });

    const res = await PATCH(req, buatCtx(kamarAwalId));
    const body = await res.json();

    expect(res.status).toBe(422);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(422);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it('PATCH /api/v1/rooms/{id} dengan ID tidak ditemukan -> 404 & revalidateTag tidak dipanggil', async () => {
    const idTidakAda = 'kost-patch-tidak-ada';
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${idTidakAda}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieAdmin,
      },
      body: JSON.stringify({ price: 1950000 }),
    });

    const res = await PATCH(req, buatCtx(idTidakAda));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(404);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it('DELETE /api/v1/rooms/{id} -> 204 & revalidateTag("kamar", "max"), lalu GET -> 404', async () => {
    const reqDelete = new NextRequest(`http://localhost:3000/api/v1/rooms/${kamarAwalId}`, {
      method: 'DELETE',
      headers: {
        Cookie: cookieAdmin,
      },
    });

    const resDelete = await DELETE(reqDelete, buatCtx(kamarAwalId));
    expect(resDelete.status).toBe(204);
    expect(await resDelete.text()).toBe('');
    expect(mockRevalidateTag).toHaveBeenCalledTimes(1);
    expect(mockRevalidateTag).toHaveBeenCalledWith('kamar', 'max');

    const reqGet = new NextRequest(`http://localhost:3000/api/v1/rooms/${kamarAwalId}`);
    const resGet = await GET(reqGet, buatCtx(kamarAwalId));
    const bodyGet = await resGet.json();

    expect(resGet.status).toBe(404);
    expect(resGet.headers.get('content-type')).toContain('application/problem+json');
    expect(bodyGet.status).toBe(404);
  });

  it('DELETE /api/v1/rooms/{id} dengan ID tidak ditemukan -> 404 & revalidateTag tidak dipanggil', async () => {
    const idTidakAda = 'kost-hapus-tidak-ada';
    const req = new NextRequest(`http://localhost:3000/api/v1/rooms/${idTidakAda}`, {
      method: 'DELETE',
      headers: {
        Cookie: cookieAdmin,
      },
    });

    const res = await DELETE(req, buatCtx(idTidakAda));
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(404);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});
