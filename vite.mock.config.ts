import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { mockApi } from './scripts/mock-api.ts';

// Same client build as vite.config.ts, but /api is served by in-memory fixtures.
export default defineConfig({
  plugins: [react(), tailwindcss(), mockApi()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src/client', import.meta.url)) } },
});
