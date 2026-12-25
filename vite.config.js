import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, modulePreload: false },
  server: { host: true, port: 5173 },
  esbuild: { supported: { 'top-level-await': true } },
});
