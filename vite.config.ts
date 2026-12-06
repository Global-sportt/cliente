/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['lcov', 'text'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/**/*.css',
      ],
      // Ratchet: el umbral vive en Vitest/CI, no en Sonar (cuyo gate es de
      // organización y solo mide código nuevo). Nunca se baja: cada mejora
      // sube estos números y el baseline versionado de `coverage-baseline.json`.
      thresholds: {
        global: {
          statements: 87,
          branches: 81,
          functions: 79,
          lines: 88,
        },
        'src/api/**': {
          statements: 90,
          branches: 89,
          functions: 87,
          lines: 90,
        },
        'src/dashboard/**': {
          statements: 95,
          branches: 90,
          functions: 82,
          lines: 95,
        },
        'src/lib/**': {
          statements: 94,
          branches: 86,
          functions: 94,
          lines: 94,
        },
        'src/auth/**': {
          statements: 87,
          branches: 93,
          functions: 100,
          lines: 87,
        },
        'src/pages/**': {
          statements: 86,
          branches: 74,
          functions: 72,
          lines: 87,
        },
        'src/components/**': {
          statements: 87,
          branches: 85,
          functions: 74,
          lines: 87,
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
  },
});
