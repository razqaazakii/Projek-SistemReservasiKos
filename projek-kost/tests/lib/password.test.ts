import { scryptSync } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { cocokkanSandi, HASH_TIRUAN, hashLama, hashSandi } from '@/lib/password';

const SANDI = 'KamarKos123!_Aman';

describe('Hash kata sandi (scrypt)', () => {
  it('memakai parameter OWASP dan hasilnya sama dengan scrypt yang dihitung terpisah', async () => {
    const hash = await hashSandi(SANDI);
    const [, nama, parameter, salt, isi] = hash.split('$');
    expect([nama, parameter]).toEqual(['scrypt', 'ln=15,r=8,p=3']);
    const saltBytes = Buffer.from(salt, 'base64url');
    expect(saltBytes).toHaveLength(16);
    const pembanding = scryptSync(SANDI, saltBytes, 32, { N: 32768, r: 8, p: 3, maxmem: 2 ** 26 });
    expect(isi).toBe(pembanding.toString('base64url'));
  });

  it('menerima sandi yang benar, menolak yang salah, dan salt selalu berbeda', async () => {
    const [a, b] = [await hashSandi(SANDI), await hashSandi(SANDI)];
    expect(a).not.toBe(b);
    expect(await cocokkanSandi(SANDI, a)).toBe(true);
    for (const salah of ['', 'kamarkos123!_aman', `${SANDI} `]) expect(await cocokkanSandi(salah, a)).toBe(false);
  });

  it('membedakan sandi yang sama pada 72 byte pertama, tidak seperti bcrypt', async () => {
    const dasar = 'a'.repeat(72);
    expect(await cocokkanSandi(`${dasar}Y`, await hashSandi(`${dasar}X`))).toBe(false);
  });

  it('masih membaca hash bcrypt lama', async () => {
    const lama = await bcrypt.hash(SANDI, 4);
    expect([hashLama(lama), hashLama(await hashSandi(SANDI))]).toEqual([true, false]);
    expect(await cocokkanSandi(SANDI, lama)).toBe(true);
    expect(await cocokkanSandi('salah', lama)).toBe(false);
  });

  it('menolak nilai tersimpan yang bukan hash, termasuk teks biasa yang sama persis', async () => {
    const sah = await hashSandi(SANDI);
    for (const rusak of [SANDI, '', sah.slice(0, -1), `${sah}A`, sah.replace('scrypt', 'sha256')]) {
      expect(await cocokkanSandi(SANDI, rusak)).toBe(false);
    }
  });

  it('hash tiruan berparameter sama dengan hash asli', async () => {
    const parameter = (hash: string) => hash.split('$').slice(1, 3);
    expect(parameter(HASH_TIRUAN)).toEqual(parameter(await hashSandi(SANDI)));
    expect(await cocokkanSandi(SANDI, HASH_TIRUAN)).toBe(false);
  });

  it('menolak membuat hash dari sandi kosong', async () => {
    await expect(hashSandi('')).rejects.toThrow(/tidak boleh kosong/);
  });
});
