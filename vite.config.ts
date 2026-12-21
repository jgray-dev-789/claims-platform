// Builds the web console (web/) into web/dist, which Fastify serves at /app/.
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API = 'http://localhost:3000';
const apiPaths = ['/health', '/plans', '/members', '/providers', '/procedures', '/claims'];

export default defineConfig({
  root: 'web',
  base: '/app/',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
  // `npm run dev:web` serves the console on :5173 and forwards API calls to `npm run dev`.
  server: { proxy: Object.fromEntries(apiPaths.map((p) => [p, API])) },
});
