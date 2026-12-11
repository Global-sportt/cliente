/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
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
      // Ratchet: el umbral vive en Vitest (y falla dentro del step existente
      // `npm run coverage:sonar`). Sonar solo gatea código nuevo; su gate es de
      // organización y no se versiona en el repo. Cada mejora sube estos
      // números; nunca se bajan.
      thresholds: {
        // Vitest trata cualquier clave que no sea una métrica como patrón glob,
        // así que los mínimos agregados van en la raíz de `thresholds`; un
        // bloque `global: {...}` sería un glob vacío y no gatearía nada.
        statements: 87,
        branches: 81,
        functions: 79,
        lines: 88,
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
