'use cache';

import { cacheLife, cacheTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { roomsData } from '@/data/roomsData';
import type { Room } from '@/types/room';

export interface DaftarKamarPublik {
  kamar: Room[];
  diambilPada: string;
}

/**
 * Mengambil seluruh data kamar kos publik dari PostgreSQL secara bersama-sama.
 * Hasilnya di-cache menggunakan Next.js Cache Components (`hours`) dengan tag `"kamar"`.
 */
export async function daftarKamarPublik(): Promise<DaftarKamarPublik> {
  cacheLife('hours');
  cacheTag('kamar');

  const dbRooms = await prisma.room.findMany({
    orderBy: { id: 'asc' },
  });

  const kamar: Room[] = dbRooms.map((r) => {
    const fallback = roomsData.find(
      (item) =>
        item.id === r.slug || item.id === r.id || item.name === r.name,
    );

    return {
      id: r.slug || r.id,
      name: r.name,
      price: r.price,
      location: r.location,
      type: (['Putra', 'Putri', 'Campur'].includes(r.type)
        ? r.type
        : 'Campur') as Room['type'],
      size: fallback?.size || '3 x 3 meter',
      facilities:
        r.facilities && r.facilities.length > 0
          ? r.facilities
          : fallback?.facilities || ['AC', 'WiFi', 'Kamar Mandi Dalam'],
      isAvailable: r.isAvailable,
      imageUrl:
        (r.images && r.images[0]) ||
        fallback?.imageUrl ||
        'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=1200&q=80',
      description:
        fallback?.description ||
        `Kamar kos ${r.name} berlokasi strategis di ${r.location}. Dilengkapi fasilitas lengkap dan lingkungan aman dan nyaman.`,
      rules: fallback?.rules || [
        'Maksimal 2 orang per kamar',
        'Dilarang merokok di dalam kamar',
      ],
      rating: fallback?.rating || 4.8,
      specs: fallback?.specs || {
        size: '3 x 3 meter',
        bedType: 'Single Bed Premium',
        electricity: 'Token Mandiri',
        bathroom: 'Kamar Mandi Dalam',
      },
    };
  });

  return {
    kamar,
    diambilPada: new Date().toISOString(),
  };
}
