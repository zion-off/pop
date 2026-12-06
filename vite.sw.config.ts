import { defineConfig } from 'vite';

// The service worker needs a fixed, unhashed URL, so it is bundled on its own
// into the client output instead of sharing chunks with the app.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/client',
    emptyOutDir: false,
    lib: {
      entry: 'src/client/sw.ts',
      formats: ['es'],
      fileName: () => 'sw.js',
    },
  },
});
