import crypto from 'node:crypto';
import path from 'node:path';
import { loadEnv } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

// Uji yang benar-benar memakai PostgreSQL
const ujiIntegrasi = [
  'tests/api/reservation-rules.test.ts',
  'tests/api/login-limit.test.ts',
  'tests/api/rooms.test.ts',
  'tests/api/room-by-id.test.ts',
  'tests/api/session-and-ownership.test.ts',
  'tests/api/receipt-status.test.ts',
  'tests/api/password-upgrade.test.ts',
  'tests/crypto/key-storage.test.ts',
  'tests/api/reviews.test.ts',
];

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      // Mengarahkan impor 'server-only' ke stub agar modul server dapat diimpor di Vitest
      'server-only': path.resolve(import.meta.dirname, 'tests/mocks/server-only.ts'),
    },
  },
  test: {
    environment: 'node',
    env: {
      ...loadEnv(mode, process.cwd(), ''),
      // Kunci acak per proses uji, agar tes tidak pernah memakai kunci asli dari .env
      PRODUCT_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    },
    fileParallelism: false,
    // scrypt sengaja lambat; batas bawaan 5 detik bisa terlewati di laptop yang memorinya penuh
    testTimeout: 30_000,
    unstubGlobals: true,
    clearMocks: true,
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.ts', 'actions/**/*.ts', 'app/api/**/*.ts', 'proxy.ts'],
      reporter: ['text', 'html'],
      thresholds: { lines: 70, branches: 60 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.ts', 'infra/**/*.test.mjs'],
          exclude: ['**/node_modules/**', ...ujiIntegrasi],
        },
      },
      {
        extends: true,
        test: {
          name: 'integrasi',
          include: ujiIntegrasi,
          setupFiles: ['./tests/setup/db-guard.ts'],
        },
      },
    ],
  },
}));
