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
    include: ['tests/**/*.test.ts'],
    env: loadEnv(mode, process.cwd(), ''),
    fileParallelism: false,
    unstubGlobals: true,
    clearMocks: true,
  },
}));
