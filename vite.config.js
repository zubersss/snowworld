import { defineConfig } from 'vite';

/** npm run dev, npm run build: the game with the builder's tests in it. npm run build:ios: as it is released, without them, unless VALLEY_TOOLS=1. */
export default defineConfig(({ mode }) => {
  const ios = mode === 'ios', tools = !ios || process.env.VALLEY_TOOLS === '1';
  return {
    base: './', define: { __TOOLS__: JSON.stringify(tools), __SOUND__: JSON.stringify(ios ? 'flac' : 'bin') },
    build: { target: ios ? 'safari26' : 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000, modulePreload: false, outDir: ios ? 'dist-ios' : 'dist', emptyOutDir: true },
    server: { host: true, port: 5173 },
  };
});
