import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Cloudflare Pages serves the app at the domain root (also on custom
  // domains), so absolute asset paths are used.
  base: '/',
  server: {
    host: true,
    port: 3000,
  },
  preview: {
    host: true,
    port: 3000,
  },
});
