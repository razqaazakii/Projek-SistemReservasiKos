'use server';

import { catatDitolak } from '@/lib/security-logger';
import { bacaSesi, hapusSesi } from '@/lib/session';
import { roomSchema } from '@/lib/validations/room';
import { createRoomAction } from '@/actions/room';

export interface SessionActionResult<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  errors?: Record<string, string[] | undefined>;
}

/**
 * Server Action: Mencabut sesi server dan menghapus cookie (Logout)
 */
export async function hapusSesiAction(): Promise<SessionActionResult> {
  try {
    await hapusSesi();
    return {
      success: true,
      message: 'Sesi berhasil dicabut dari server dan cookie dihapus.',
    };
  } catch (error) {
    console.error('Error saat menghapus sesi:', error);
    return {
      success: false,
      message: 'Gagal mencabut sesi.',
    };
  }
}

/**
 * Server Action: Memeriksa validitas sesi saat ini
 */
export async function periksaSesiAction(): Promise<{ isValid: boolean; email?: string }> {
  const sesi = await bacaSesi();
  if (!sesi) {
    return { isValid: false };
  }
  return { isValid: true, email: sesi.email };
}

/**
 * Server Action: Menambahkan item katalog baru (/katalog/tambah).
 * Memvalidasi apakah pemanggil memiliki sesi server yang sah (bacaSesi).
 * Jika sesi palsu / tidak sah, menolak dengan pesan: "Silakan masuk terlebih dahulu."
 */
export async function tambahItemKatalogAction(rawData: unknown): Promise<SessionActionResult> {
  // 1. Verifikasi Sesi Server (Pemeriksaan Kunci UUID terhadap Map Server)
  const sesi = await bacaSesi();

  if (!sesi) {
    await catatDitolak('unauthenticated', { resource: 'room' });
    return {
      success: false,
      message: 'Silakan masuk terlebih dahulu.',
    };
  }

  // Tegakkan RBAC fail-closed: hanya ADMIN yang boleh menambahkan item katalog
  if (sesi.role.toUpperCase() !== 'ADMIN') {
    await catatDitolak('forbidden_role', {
      actor: sesi.userId,
      role: sesi.role.toUpperCase(),
      resource: 'room',
    });
    return {
      success: false,
      message: 'Akses ditolak (403): hanya ADMIN.',
    };
  }

  // 2. Validasi Input Item via Zod
  const validation = roomSchema.safeParse(rawData);
  if (!validation.success) {
    const fieldErrors = validation.error.flatten().fieldErrors;
    const firstErrorMessage =
      fieldErrors.description?.[0] ||
      fieldErrors.name?.[0] ||
      fieldErrors.type?.[0] ||
      fieldErrors.price?.[0] ||
      'Data item belum lengkap atau format tidak sesuai.';

    return {
      success: false,
      message: firstErrorMessage,
      errors: fieldErrors,
    };
  }

  // 3. Simpan ke Database
  const res = await createRoomAction(rawData);
  return {
    success: res.success,
    message: res.message,
    errors: res.errors,
    data: res.data,
  };
}
