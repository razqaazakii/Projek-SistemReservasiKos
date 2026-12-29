import { describe, expect, it } from 'vitest';
import { skemaUlasan } from '@/lib/validations/review';

/** KEB-07.2: batas rating dan panjang komentar. */
describe('skemaUlasan', () => {
  const komentar = 'Kamarnya bersih dan tenang.';

  it.each([1, 5, '4'])('menerima rating %s', (rating) => {
    expect(skemaUlasan.safeParse({ rating, comment: komentar }).success).toBe(true);
  });

  it.each([0, 6, 3.5, 'lima'])('menolak rating %s', (rating) => {
    expect(skemaUlasan.safeParse({ rating, comment: komentar }).success).toBe(false);
  });

  it('menolak komentar di bawah 10 karakter setelah spasi dipangkas', () => {
    expect(skemaUlasan.safeParse({ rating: 5, comment: '   bagus    ' }).success).toBe(false);
  });

  it('menerima tepat 500 karakter dan menolak 501', () => {
    expect(skemaUlasan.safeParse({ rating: 5, comment: 'a'.repeat(500) }).success).toBe(true);
    expect(skemaUlasan.safeParse({ rating: 5, comment: 'a'.repeat(501) }).success).toBe(false);
  });

  it('memangkas spasi di awal dan akhir komentar', () => {
    const hasil = skemaUlasan.parse({ rating: 4, comment: `  ${komentar}  ` });
    expect(hasil.comment).toBe(komentar);
  });
});
