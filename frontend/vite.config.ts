import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  // On Vercel, vercel.json forwards /api to the backend, so the app calls its own origin and never needs CORS.
  define: { __API_SAME_ORIGIN__: JSON.stringify((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.VERCEL === '1') },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
});
