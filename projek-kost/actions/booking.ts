'use server';

import { prisma } from '@/lib/prisma';
import {
  GalatReservasi,
  buatReservasi,
  hapusReservasi,
  ubahStatusReservasi,
  type StatusReservasi,
} from '@/lib/services/reservation';
import { bukaCatatanReservasi } from '@/lib/pii';
import { catatDitolak, catatKejadian } from '@/lib/security-logger';
import { bacaSesi, type SesiPengguna } from '@/lib/session';
import { bookingSchema, type BookingInput } from '@/lib/validations/booking';
import { revalidatePath } from 'next/cache';
import type { ActionResponse } from '@/types/room';

// Field aman untuk relasi user agar hash password tidak pernah terbawa ke respons UI
const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
} as const;

const STATUS_SELECT = {
  id: true,
  userId: true,
  roomId: true,
  checkInDate: true,
  durationMonths: true,
  totalPrice: true,
  notes: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  room: true,
  user: { select: SAFE_USER_SELECT },
} as const;

function catatMutasiReservasi(
  action: 'create' | 'update' | 'delete',
  sesi: SesiPengguna,
  resourceId: string,
  status?: string,
) {
  return catatKejadian('data.reservation.mutated', {
    action,
    resource_id: resourceId,
    status,
    actor: sesi.userId,
    role: sesi.role.toUpperCase(),
  });
}

/**
 * Server Action untuk menyimpan reservasi kamar kos baru ke PostgreSQL (3NF).
 * Mendukung panggilan useActionState(React 19) dengan parameter (_sebelumnya, formData)
 * serta mendukung panggilan langsung dengan rawData.
 */
export async function createBookingAction(
  arg1?: unknown,
  arg2?: unknown
): Promise<ActionResponse<BookingInput>> {
  // Tangani parameter useActionState: (_sebelumnya, formData) atau (rawData)
  let rawData: Record<string, unknown> = {};

  if (arg2 instanceof FormData) {
    rawData = Object.fromEntries(arg2.entries());
  } else if (arg1 instanceof FormData) {
    rawData = Object.fromEntries(arg1.entries());
  } else if (arg2 && typeof arg2 === 'object') {
    rawData = arg2 as Record<string, unknown>;
  } else if (arg1 && typeof arg1 === 'object') {
    rawData = arg1 as Record<string, unknown>;
  }

  // Rekam nilai input agar form tidak ter-reset kosong saat validasi gagal (Sesuai Modul 5)
  const nilai: Record<string, string> = {
    roomId: String(rawData.roomId ?? ''),
    fullName: String(rawData.fullName ?? ''),
    email: String(rawData.email ?? ''),
    whatsapp: String(rawData.whatsapp ?? ''),
    checkInDate: String(rawData.checkInDate ?? ''),
    duration: String(rawData.duration ?? '1'),
    notes: String(rawData.notes ?? ''),
  };

  // 1. Pastikan pengguna memiliki sesi autentikasi aktif (fail-closed)
  const sesi = await bacaSesi();
  if (!sesi) {
    await catatDitolak('unauthenticated', { resource: 'reservation' });
    const authErrMsg = 'Akses ditolak (401): Silakan login terlebih dahulu untuk mengajukan reservasi.';
    return {
      success: false,
      message: authErrMsg,
      pesan: authErrMsg,
      nilai,
    };
  }

  // 2. Validasi bentuk dengan Zod di sisi server
  const validationResult = bookingSchema.safeParse(rawData);

  if (!validationResult.success) {
    const fieldErrors = validationResult.error.flatten().fieldErrors;
    await catatKejadian('input.validation_failed', {
      resource: 'reservation',
      fields: Object.keys(fieldErrors),
    });
    return {
      success: false,
      message: 'Validasi server gagal. Mohon periksa kembali isian formulir Anda.',
      pesan: 'Validasi server gagal. Mohon periksa kembali isian formulir Anda.',
      errors: fieldErrors,
      galat: fieldErrors,
      nilai,
    };
  }

  const validatedData = validationResult.data;

  try {
    // 3. Ikat identitas pemesan ke email sesi (kecuali ADMIN) untuk mencegah pemalsuan akun lain
    const cleanEmail =
      sesi.role.toUpperCase() === 'ADMIN'
        ? validatedData.email.trim().toLowerCase()
        : sesi.email.trim().toLowerCase();

    // Jangan pernah membuat akun diam-diam. Pemesan harus sudah terdaftar.
    const user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      const msg = 'Akun pemesan belum terdaftar. Daftar dulu sebelum memesan.';
      return {
        success: false,
        message: msg,
        pesan: msg,
        errors: { email: [msg] },
        galat: { email: [msg] },
        nilai,
      };
    }

    // 4. Ketersediaan, duplikat, dan harga ditangani layanan yang sama dengan REST API
    const reservasi = await buatReservasi(
      {
        userId: user.id,
        roomId: validatedData.roomId,
        checkInDate: new Date(validatedData.checkInDate),
        durationMonths: validatedData.duration,
        notes: validatedData.notes,
      },
      { id: true },
    );
    await catatMutasiReservasi('create', sesi, reservasi.id);

    // 5. Revalidasi path agar tampilan Next.js ter-refresh
    try {
      revalidatePath('/booking');
      revalidatePath('/dashboard/penyewa');
      revalidatePath('/rooms');
    } catch {
      // Abaikan jika dipanggil di luar konteks request Next.js
    }

    const successMsg = `Pengajuan reservasi kamar untuk ${validatedData.fullName} berhasil disimpan ke database PostgreSQL!`;
    return {
      success: true,
      message: successMsg,
      pesan: successMsg,
      data: validatedData,
      nilai,
    };
  } catch (error) {
    if (error instanceof GalatReservasi && error.kode === 'DUPLIKAT') {
      const dupBookingMsg = error.message;
      return {
        success: false,
        message: dupBookingMsg,
        pesan: dupBookingMsg,
        errors: { email: [dupBookingMsg] },
        galat: { email: [dupBookingMsg] },
        nilai,
      };
    }
    const errorMsg = error instanceof Error ? error.message : 'Terjadi kendala saat menyimpan reservasi ke server.';
    return {
      success: false,
      message: errorMsg,
      pesan: errorMsg,
      nilai,
    };
  }
}

/**
 * Server Action untuk mengambil riwayat reservasi milik pengguna berdasarkan email (ReBAC via User).
 */
export async function getUserReservationsAction(email: string) {
  try {
    const sesi = await bacaSesi();
    if (!sesi || !email) return { success: false, data: [] };

    const cleanEmail = email.trim().toLowerCase();
    const isAdmin = sesi.role.toUpperCase() === 'ADMIN';
    // Cegah IDOR: penyewa hanya boleh membaca riwayat reservasi miliknya sendiri
    if (!isAdmin && sesi.email.toLowerCase() !== cleanEmail) {
      await catatDitolak('not_owner', { actor: sesi.userId, role: sesi.role.toUpperCase(), resource: 'reservation' });
      return { success: false, data: [] };
    }

    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true },
    });
    if (!user) return { success: true, data: [] };

    const reservations = await prisma.reservation.findMany({
      where: {
        userId: user.id,
      },
      include: {
        room: true,
        user: { select: SAFE_USER_SELECT },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Petakan agar atribut kontak tetap tersedia untuk tampilan antarmuka
    const mapped = reservations.map((r) => ({
      ...bukaCatatanReservasi(r),
      fullName: r.user.name,
      email: r.user.email,
      whatsapp: r.user.phone,
    }));

    return { success: true, data: mapped };
  } catch (error) {
    console.error('Failed to get user reservations:', error);
    return { success: false, data: [] };
  }
}

/**
 * Server Action untuk Admin: Mengambil semua pengajuan reservasi masuk dari seluruh penyewa (PostgreSQL 3NF).
 */
export async function getAllReservationsAction() {
  try {
    const sesi = await bacaSesi();
    if (!sesi || sesi.role.toUpperCase() !== 'ADMIN') {
      await catatDitolak(sesi ? 'forbidden_role' : 'unauthenticated', {
        actor: sesi?.userId,
        role: sesi?.role.toUpperCase(),
        resource: 'reservation',
      });
      return { success: false, data: [] };
    }

    const reservations = await prisma.reservation.findMany({
      include: {
        room: true,
        user: { select: SAFE_USER_SELECT },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Petakan agar kompatibel dengan tabel dasbor admin
    const mapped = reservations.map((r) => ({
      ...bukaCatatanReservasi(r),
      fullName: r.user?.name || 'Penyewa',
      email: r.user?.email || '',
      whatsapp: r.user?.phone || '',
    }));

    return { success: true, data: mapped };
  } catch (error) {
    console.error('Failed to get all reservations:', error);
    return { success: false, data: [] };
  }
}

/**
 * Server Action untuk Admin: Memperbarui status reservasi (CONFIRMED / CANCELLED).
 * Jika status CONFIRMED, otomatis mencatat ke tabel Penghuni dan mengunci ketersediaan kamar.
 */
export async function updateReservationStatusAction(id: string, status: string) {
  try {
    const sesi = await bacaSesi();
    if (!sesi) {
      await catatDitolak('unauthenticated', { resource: 'reservation' });
      return { success: false, message: 'Akses ditolak (401): Autentikasi diperlukan.' };
    }
    if (sesi.role.toUpperCase() !== 'ADMIN') {
      await catatDitolak('forbidden_role', { actor: sesi.userId, role: sesi.role.toUpperCase(), resource: 'reservation' });
      return { success: false, message: 'Akses ditolak (403): Hanya ADMIN yang dapat mengubah status reservasi.' };
    }
    if (!['PENDING', 'CONFIRMED', 'CANCELLED'].includes(status)) {
      return { success: false, message: 'Status reservasi tidak valid.' };
    }

    // Ketersediaan kamar dan data Penghuni ikut diperbarui dalam transaksi yang sama
    const updated = await ubahStatusReservasi(id, status as StatusReservasi, STATUS_SELECT);
    await catatMutasiReservasi('update', sesi, updated.id, status);

    try {
      revalidatePath('/dashboard/penyewa');
      revalidatePath('/profile');
      revalidatePath('/rooms');
    } catch {
      // Abaikan jika dipanggil di luar konteks Next.js request (misal pengujian otomatis)
    }
    return { success: true, data: bukaCatatanReservasi(updated) };
  } catch (error) {
    if (error instanceof GalatReservasi) {
      return { success: false, message: error.message };
    }
    console.error('Failed to update reservation status:', error);
    return { success: false, message: 'Gagal memperbarui status reservasi.' };
  }
}

/**
 * Server Action: Menghapus data reservasi secara permanen dari PostgreSQL (Operasi Delete).
 */
export async function deleteReservationAction(id: string): Promise<ActionResponse<null>> {
  try {
    const sesi = await bacaSesi();
    if (!sesi) {
      await catatDitolak('unauthenticated', { resource: 'reservation' });
      return { success: false, message: 'Akses ditolak (401): Anda harus login terlebih dahulu.' };
    }

    if (!id) {
      return { success: false, message: 'ID reservasi tidak valid.' };
    }

    const existing = await prisma.reservation.findUnique({
      where: { id },
      include: { user: { select: { email: true } } },
    });

    if (!existing) {
      return { success: false, message: 'Data reservasi tidak ditemukan di database.' };
    }

    const isAdmin = sesi.role.toUpperCase() === 'ADMIN';
    if (!isAdmin && existing.user?.email.toLowerCase() !== sesi.email.toLowerCase()) {
      await catatDitolak('not_owner', { actor: sesi.userId, role: sesi.role.toUpperCase(), resource: 'reservation' });
      return { success: false, message: 'Akses ditolak (403): Anda tidak berhak menghapus reservasi milik pengguna lain.' };
    }

    await hapusReservasi(id);
    await catatMutasiReservasi('delete', sesi, id);

    try {
      revalidatePath('/dashboard/penyewa');
      revalidatePath('/profile');
      revalidatePath('/rooms');
    } catch {
      // Abaikan jika dipanggil di luar konteks Next.js request (misal pengujian otomatis)
    }

    return {
      success: true,
      message: 'Data reservasi berhasil dihapus dari database PostgreSQL.',
      data: null,
    };
  } catch (error) {
    console.error('Failed to delete reservation:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal menghapus data reservasi dari server.',
    };
  }
}
