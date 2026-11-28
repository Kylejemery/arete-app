import { defineConfig } from 'vite';

// Relative base: the packed .ehpk serves index.html from its own folder.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', target: 'es2022' },
});
