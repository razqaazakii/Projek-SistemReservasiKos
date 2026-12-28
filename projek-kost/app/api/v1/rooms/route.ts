import type { NextRequest } from 'next/server';
import { revalidateTag } from 'next/cache';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { wajibAdminApi } from '@/lib/api/auth';
import { bacaJson, catatGalatInput, galatValidasi, problem } from '@/lib/api/problem';
import { catatKejadian } from '@/lib/security-logger';
import { skemaKamarBaru, skemaKueriKamar } from '@/lib/validations/api';

function buatSlug(name: string): string {
    const base = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)+/g, '');
    return `${base}-${Date.now().toString(36).slice(-4)}`;
}

// GET /api/v1/rooms?halaman=1&batas=10&type=Putri
export async function GET(request: NextRequest) {
    const kueri = skemaKueriKamar.safeParse(
        Object.fromEntries(request.nextUrl.searchParams),
    );

    if (!kueri.success) {
        const { fieldErrors } = kueri.error.flatten();
        await catatGalatInput(request, 400, Object.keys(fieldErrors));
        return problem(400, 'Bad Request', {
            detail: 'Parameter kueri tidak valid.',
            errors: fieldErrors,
        });
    }

    const { halaman, batas, type } = kueri.data;
    const where = type ? { type } : {};

    const [data, total] = await prisma.$transaction([
        prisma.room.findMany({
            where,
            orderBy: { createdAt: 'asc' },
            skip: (halaman - 1) * batas,
            take: batas,
        }),
        prisma.room.count({ where }),
    ]);

    return Response.json({ data, meta: { halaman, batas, total } });
}

// POST /api/v1/rooms (khusus ADMIN — fail-closed 401/403)
export async function POST(request: Request) {
    const auth = await wajibAdminApi(
        request,
        'Autentikasi diperlukan untuk menambahkan kamar kos.',
        'Hanya pengelola (ADMIN) yang berwenang menambahkan kamar kos.',
    );
    if (!auth.ok) return auth.res;

    const body = await bacaJson(request);
    if (!body.ok) return body.res;

    const hasil = skemaKamarBaru.safeParse(body.data);
    if (!hasil.success) return galatValidasi(hasil.error, request);

    try {
        const { slug, ...rest } = hasil.data;
        const room = await prisma.room.create({
            data: {
                ...rest,
                slug: slug ?? buatSlug(rest.name),
            },
        });

        await catatKejadian(
      'data.room.mutated',
      { action: 'create', resource_id: room.id, actor: auth.pengguna.id, role: auth.pengguna.role.toUpperCase() },
      request,
    );
        revalidateTag('kamar', 'max');

        return Response.json(room, {
            status: 201,
            headers: { Location: `/api/v1/rooms/${room.id}` },
        });
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
            return problem(409, 'Conflict', {
                detail: 'Slug atau data unik kamar sudah digunakan.',
            });
        }
        throw e;
    }
}