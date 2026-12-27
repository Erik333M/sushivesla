import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// `npm run dev` answers /api with the same server the live site uses.
const api = (env) => ({
  name: 'sushivesla-api',
  async configureServer(server) {
    const { createApp } = await server.ssrLoadModule('/server/app.js');
    const { openDb } = await server.ssrLoadModule('/server/db.js');
    server.middlewares.use(createApp({ db: openDb(env), password: env.ADMIN_PASSWORD, secure: false, alwaysOpen: Boolean(env.ALWAYS_OPEN) }));
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), api(loadEnv(mode, process.cwd(), ''))],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/data/**'] } },
  // Only index.html is built. The earlier designs, option-1.html to option-3.html, open with `npm run dev`.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
}));
