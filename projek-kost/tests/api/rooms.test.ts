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
import { GET, POST } from '@/app/api/v1/rooms/route';

const mockRevalidateTag = vi.mocked(revalidateTag);

describe('Integrasi API Daftar Kamar (/api/v1/rooms) pada produk_test', () => {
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
        email: 'admin.uji@sintetis.test',
        name: 'Admin Uji Integrasi',
        phone: '081200000001',
        password: 'hash-tidak-dipakai-langsung',
        role: 'ADMIN',
      },
    });

    const { token } = buatTokenSesi(admin.email, 'ADMIN', admin.id, admin.password);
    cookieAdmin = `sesi=${token}`;

    const kamar = await prisma.room.create({
      data: {
        name: 'Kost Melati Uji',
        slug: 'kost-melati-uji',
        price: 1500000,
        type: 'Putri',
        location: 'Kebayoran Lama, Jakarta Selatan',
        isAvailable: true,
        facilities: ['AC', 'WiFi', 'Kamar Mandi Dalam'],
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

  it('GET /api/v1/rooms -> 200 berisi satu data kamar sesuai format OpenAPI', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/rooms');
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe(kamarAwalId);
    expect(body.data[0].name).toBe('Kost Melati Uji');
    expect(body.data[0].type).toBe('Putri');
    expect(body.meta).toEqual({ halaman: 1, batas: 10, total: 1 });
  });

  it.each([
    ['halaman=0', 'http://localhost:3000/api/v1/rooms?halaman=0'],
    ['batas=100', 'http://localhost:3000/api/v1/rooms?batas=100'],
    ['type=Apartemen', 'http://localhost:3000/api/v1/rooms?type=Apartemen'],
  ])('GET /api/v1/rooms?%s -> 400 Problem Details', async (_label, url) => {
    const req = new NextRequest(url);
    const res = await GET(req);
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(400);
  });

  it('POST /api/v1/rooms tanpa sesi ADMIN -> 401 dan revalidateTag tidak dipanggil', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Kost Tanpa Sesi',
        price: 1600000,
        type: 'Campur',
        location: 'Setiabudi, Jakarta Selatan',
        facilities: ['AC', 'WiFi'],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(body.status).toBe(401);
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it('POST /api/v1/rooms dengan ADMIN dan payload valid -> 201 + header Location + revalidateTag("kamar", "max")', async () => {
    const req = new NextRequest('http://localhost:3000/api/v1/rooms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieAdmin,
      },
      body: JSON.stringify({
        name: 'Kost Harmoni Baru',
        price: 1850000,
        type: 'Putra',
        location: 'Coblong, Kota Bandung',
        facilities: ['AC', 'WiFi', 'Meja Belajar'],
      }),
    });

    const res = await POST(req);
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.id).toBeTruthy();
    expect(res.headers.get('location')).toBe(`/api/v1/rooms/${body.id}`);
    expect(mockRevalidateTag).toHaveBeenCalledTimes(1);
    expect(mockRevalidateTag).toHaveBeenCalledWith('kamar', 'max');
  });

  it.each([
    {
      skenario: 'JSON rusak',
      rawBody: '{json-tidak-valid',
      statusHarapan: 400,
    },
    {
      skenario: 'field wajib kosong (name kosong)',
      rawBody: JSON.stringify({
        name: '',
        price: 1500000,
        type: 'Putri',
        location: 'Jakarta Selatan',
        facilities: ['AC'],
      }),
      statusHarapan: 422,
    },
    {
      skenario: 'nilai enum kategori (type) di luar Putra/Putri/Campur',
      rawBody: JSON.stringify({
        name: 'Kost Kategori Salah',
        price: 1500000,
        type: 'Apartemen',
        location: 'Jakarta Selatan',
        facilities: ['AC'],
      }),
      statusHarapan: 422,
    },
  ])(
    'POST /api/v1/rooms galat ($skenario) -> $statusHarapan Problem Details & revalidateTag tidak dipanggil',
    async ({ rawBody, statusHarapan }) => {
      const req = new NextRequest('http://localhost:3000/api/v1/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieAdmin,
        },
        body: rawBody,
      });

      const res = await POST(req);
      const body = await res.json();

      expect(res.status).toBe(statusHarapan);
      expect(res.headers.get('content-type')).toContain('application/problem+json');
      expect(body.status).toBe(statusHarapan);
      expect(mockRevalidateTag).not.toHaveBeenCalled();
    },
  );
});
