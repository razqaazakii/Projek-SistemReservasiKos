import { describe, expect, it } from 'vitest';
import { amankanRedirect } from '@/lib/redirect';

describe('amankanRedirect', () => {
  it.each(['/booking', '/rooms/kost-001?durasi=3', '/profile#reservasi'])(
    'meloloskan path internal %s',
    (tujuan) => {
      expect(amankanRedirect(tujuan)).toBe(tujuan);
    },
  );

  it.each([
    null,
    '',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/..//evil.example',
    'javascript:alert(1)',
  ])('menolak %j', (tujuan) => {
    expect(amankanRedirect(tujuan, '/aman')).toBe('/aman');
  });
});
