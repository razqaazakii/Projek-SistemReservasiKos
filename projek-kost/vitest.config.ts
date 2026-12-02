import path from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * Konfigurasi Vitest khusus untuk pengujian endpoint RESTful API (/api/v1/*).
 * Terpisah dari Jest yang tetap menangani pengujian kriptografi di __tests__/crypto_core.test.js.
 */
export default defineConfig({
  resolve: {
    alias: {
      // Menyamakan path alias '@/...' dengan tsconfig.json
      '@': path.resolve(__dirname, '.'),
      // Mengarahkan impor 'server-only' pada lib/prisma.ts ke stub agar berjalan di Node test
      'server-only': path.resolve(__dirname, 'tests/mocks/server-only.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    clearMocks: true,
  },
});
