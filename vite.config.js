import { defineConfig } from 'vite';
import api from './api/index.js';
// `npm run dev` and `npm run preview` also answer /api when LOCAL_DB=1 or DATABASE_URL is set
const local = s => { s.middlewares.use((q, r, n) => q.url.startsWith('/api/') ? api(q, r) : n()); };
export default defineConfig({ plugins: [{ name: 'api', configureServer: local, configurePreviewServer: local }], build: { target: 'esnext', rollupOptions: { input: ['index.html', 'play.html'] } } });
