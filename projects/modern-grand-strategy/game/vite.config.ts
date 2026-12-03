import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths so the built game also works from a sub-folder (e.g. GitHub Pages).
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
