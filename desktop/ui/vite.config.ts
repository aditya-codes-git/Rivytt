import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig({ root: fileURLToPath(new URL('.', import.meta.url)), base: './',
  plugins: [tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: '../renderer', emptyOutDir: true, cssCodeSplit: false, sourcemap: false } });
