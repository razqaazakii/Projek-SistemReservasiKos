'use server';

import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { catatDitolak, catatKejadian, targetLogin } from '@/lib/security-logger';
import { bacaSesi, simpanSesi } from '@/lib/session';
import { registerSchema } from '@/lib/validations/auth';
import bcrypt from 'bcryptjs';

export interface RegisterActionResult {
  success: boolean;
  message: string;
  errors?: Record<string, string>;
  data?: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

export async function registerUserAction(data: {
  name: string;
  email: string;
  phone: string;
  password: string;
  role?: string;
  nik?: string;
  ktpFileName?: string;
  adminKey?: string;
}): Promise<RegisterActionResult> {
  try {
    // 1. Validasi Sisi Server menggunakan Skema Zod
    const normalizedRole = data.role?.toLowerCase() === 'admin' ? 'admin' : 'penyewa';

    // Verifikasi kode otorisasi ADMIN di sisi server secara fail-closed (tanpa hardcoded di klien)
    if (normalizedRole === 'admin') {
      const expected = process.env.ADMIN_REGISTRATION_KEY ?? '';
      const given = data.adminKey ?? '';
      const sama =
        expected.length >= 16 &&
        given.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
      if (!sama) {
        return {
          success: false,
          message: 'Kode otorisasi admin tidak valid.',
          errors: { adminKey: 'Kode otorisasi admin tidak valid.' },
        };
      }
    }

    const validationResult = registerSchema.safeParse({
      ...data,
      role: normalizedRole,
    });

    if (!validationResult.success) {
      const fieldErrors: Record<string, string> = {};
      validationResult.error.errors.forEach((err) => {
        const path = err.path.join('.');
        if (!fieldErrors[path]) {
          fieldErrors[path] = err.message;
        }
      });
      const firstErrorMessage =
        validationResult.error.errors[0]?.message || 'Validasi pendaftaran gagal.';

      return {
        success: false,
        message: firstErrorMessage,
        errors: fieldErrors,
      };
    }

    const cleanEmail = data.email.trim().toLowerCase();

    // 2. Cek apakah email sudah terdaftar di database
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (existingUser) {
      return {
        success: false,
        message: 'Alamat email ini sudah terdaftar di database.',
      };
    }

    // 3. Hash password menggunakan fungsi slow hashing Bcrypt (Cost Factor 10, hemat memori ~4 KB)
    const hashedPassword = await bcrypt.hash(data.password, 10);

    // 4. Simpan user baru ke tabel User PostgreSQL
    const roleUpper = normalizedRole === 'admin' ? 'ADMIN' : 'PENYEWA';

    const newUser = await prisma.user.create({
      data: {
        name: data.name.trim(),
        email: cleanEmail,
        phone: data.phone.trim(),
        password: hashedPassword, // Hash modular $2b$10$... tersimpan aman
        role: roleUpper,
      },
    });

    return {
      success: true,
      message: 'Akun berhasil didaftarkan ke PostgreSQL!',
      data: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        role: newUser.role,
      },
    };
  } catch (error) {
    console.error('Failed to register user to PostgreSQL:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal menyimpan akun ke database.',
    };
  }
}

/**
 * Server Action: Update data profil pengguna di database PostgreSQL
 */
export async function updateUserProfileDbAction(currentEmail: string, data: {
  name: string;
  email: string;
  phone: string;
}) {
  try {
    // Wajib memiliki sesi server aktif (fail-closed)
    const sesi = await bacaSesi();
    if (!sesi) {
      await catatDitolak('unauthenticated', { resource: 'user' });
      return { success: false, message: 'Akses ditolak (401): Anda harus login terlebih dahulu.' };
    }

    const cleanCurrent = currentEmail.trim().toLowerCase();
    const isAdmin = sesi.role.toUpperCase() === 'ADMIN';

    // Cegah IDOR: pengguna biasa hanya boleh memperbarui profil miliknya sendiri
    if (!isAdmin && sesi.email.toLowerCase() !== cleanCurrent) {
      await catatDitolak('not_owner', { actor: sesi.userId, role: 'PENYEWA', resource: 'user' });
      return { success: false, message: 'Akses ditolak (403): Anda tidak berhak mengubah profil pengguna lain.' };
    }

    const existing = await prisma.user.findUnique({
      where: { email: cleanCurrent },
      select: { id: true, email: true, role: true },
    });

    if (!existing) {
      return { success: false, message: 'Data pengguna tidak ditemukan di PostgreSQL.' };
    }

    // Jika email diubah, pastikan email baru belum dipakai user lain
    const newEmail = data.email.trim().toLowerCase();
    if (newEmail !== cleanCurrent) {
      const emailTaken = await prisma.user.findUnique({
        where: { email: newEmail },
        select: { id: true },
      });
      if (emailTaken) {
        return { success: false, message: 'Alamat email baru tersebut sudah digunakan oleh akun lain.' };
      }
    }

    // Pilih hanya kolom non-sensitif agar hash password tidak pernah dikembalikan ke klien
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name: data.name.trim(),
        email: newEmail,
        phone: data.phone.trim(),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    // Perbarui sesi jika pengguna mengubah alamat emailnya sendiri
    if (sesi.email.toLowerCase() === cleanCurrent && newEmail !== cleanCurrent) {
      await simpanSesi(updated.email, updated.role.toLowerCase(), updated.id);
    }

    return { success: true, data: updated };
  } catch (error) {
    console.error('Failed to update user profile in PostgreSQL:', error);
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Gagal memperbarui data di database.',
    };
  }
}

export async function loginUserAction(emailOrPhone: string, plainPassword: string) {
  try {
    const cleanInput = emailOrPhone.trim().toLowerCase();
    const cleanDigits = emailOrPhone.trim().replace(/\D/g, '');

    // 1. Cari data pengguna di PostgreSQL
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanInput },
          ...(cleanDigits.length >= 8 ? [{ phone: cleanDigits }] : []),
        ],
      },
    });

    if (!user || !user.password) {
      await catatKejadian('auth.login.failed', {
        status_code: 401,
        reason: 'unknown_account',
        ...targetLogin(cleanInput),
      });
      return { success: false, message: 'Email atau kata sandi tidak valid.' };
    }

    // 2. Bandingkan password input dengan hash Bcrypt ($2b$10$...) di sisi server
    const isPasswordValid = await bcrypt.compare(plainPassword, user.password);
    if (!isPasswordValid) {
      await catatKejadian('auth.login.failed', {
        status_code: 401,
        reason: 'bad_password',
        actor: user.id,
        ...targetLogin(user.email),
      });
      return { success: false, message: 'Email atau kata sandi tidak valid.' };
    }

    // 3. Terbitkan sesi cookie HttpOnly di sisi server agar sinkron dengan proxy.ts & API
    await simpanSesi(user.email, user.role.toLowerCase(), user.id);
    await catatKejadian('auth.login.success', {
      status_code: 200,
      actor: user.id,
      role: user.role.toUpperCase(),
      ...targetLogin(user.email),
    });

    return {
      success: true,
      message: 'Login berhasil.',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role.toLowerCase(),
      },
    };
  } catch (error) {
    console.error('Failed to authenticate login with bcrypt:', error);
    return {
      success: false,
      message: 'Terjadi kesalahan sistem saat proses login.',
    };
  }
}

/**
 * Server Action: Mengganti kata sandi pengguna yang sedang login di PostgreSQL.
 * Memverifikasi sesi aktif, mencocokkan sandi lama lewat Bcryptjs, lalu meng-hash sandi baru.
 */
export async function changePasswordDbAction(
  oldPassword: string,
  newPassword: string,
): Promise<{ success: boolean; message: string }> {
  try {
    const sesi = await bacaSesi();
    if (!sesi) {
      await catatDitolak('unauthenticated', { resource: 'user' });
      return { success: false, message: 'Akses ditolak (401): Anda harus login terlebih dahulu.' };
    }

    if (!oldPassword || !newPassword || newPassword.length < 8) {
      return { success: false, message: 'Kata sandi baru minimal 8 karakter.' };
    }

    const user = await prisma.user.findUnique({
      where: sesi.userId ? { id: sesi.userId } : { email: sesi.email.toLowerCase() },
      select: { id: true, password: true },
    });

    if (!user || !user.password) {
      return { success: false, message: 'Akun pengguna tidak ditemukan.' };
    }

    const oldCocok = await bcrypt.compare(oldPassword, user.password);
    if (!oldCocok) {
      return { success: false, message: 'Kata sandi saat ini tidak valid.' };
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedNewPassword },
    });

    return { success: true, message: 'Kata sandi akun berhasil diperbarui di database.' };
  } catch (error) {
    console.error('Failed to change password in PostgreSQL:', error);
    return { success: false, message: 'Gagal memperbarui kata sandi.' };
  }
}