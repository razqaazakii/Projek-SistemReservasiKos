import crypto from 'node:crypto';
import path from 'node:path';
import { loadEnv } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

// Uji yang benar-benar memakai PostgreSQL
const ujiIntegrasi = [
  'tests/api/aturan-reservasi.test.ts',
  'tests/api/batas-login.test.ts',
  'tests/api/kamar.test.ts',
  'tests/api/kamar-id.test.ts',
  'tests/api/sesi-dan-kepemilikan.test.ts',
  'tests/api/status-bukti.test.ts',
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
          setupFiles: ['./tests/setup/penjaga-db.ts'],
        },
      },
    ],
  },
}));
