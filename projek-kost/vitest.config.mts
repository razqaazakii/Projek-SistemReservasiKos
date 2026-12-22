import crypto from 'node:crypto';
import path from 'node:path';
import { loadEnv } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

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
    include: ['tests/**/*.test.ts', 'infra/**/*.test.mjs'],
    env: {
      ...loadEnv(mode, process.cwd(), ''),
      // Kunci acak per proses uji, agar tes tidak pernah memakai kunci asli dari .env
      PRODUCT_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    },
    fileParallelism: false,
    unstubGlobals: true,
    clearMocks: true,
  },
}));
