'use server';

import { revalidatePath } from 'next/cache';
import { catatDitolak } from '@/lib/security-logger';
import { GalatUlasan, buatUlasan } from '@/lib/services/review';
import { bacaSesi } from '@/lib/session';
import { skemaUlasan } from '@/lib/validations/review';
import type { ActionResponse } from '@/types/room';

/** Server Action: menyimpan ulasan kamar dari formulir halaman detail (KEB-07). */
export async function kirimUlasanAction(roomId: string, data: unknown): Promise<ActionResponse<null>> {
  const sesi = await bacaSesi();
  if (!sesi) {
    await catatDitolak('unauthenticated', { resource: 'review' });
    return { success: false, message: 'Silakan masuk terlebih dahulu untuk memberi ulasan.' };
  }

  const isian = skemaUlasan.safeParse(data);
  if (!isian.success) {
    return {
      success: false,
      message: 'Periksa kembali isian ulasan Anda.',
      errors: isian.error.flatten().fieldErrors,
    };
  }

  try {
    await buatUlasan({ id: sesi.userId, role: sesi.role }, roomId, isian.data);
  } catch (e) {
    if (!(e instanceof GalatUlasan)) throw e;
    if (e.kode === 'BUKAN_PENYEWA') {
      await catatDitolak('not_owner', { actor: sesi.userId, role: sesi.role.toUpperCase(), resource: 'review' });
    }
    return { success: false, message: e.message };
  }

  revalidatePath(`/rooms/${roomId}`);
  return { success: true, message: 'Terima kasih! Ulasan Anda sudah tersimpan.' };
}
