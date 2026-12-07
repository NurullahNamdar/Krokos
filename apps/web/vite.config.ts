import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // One .env at the repository root serves API, web and Docker Compose.
  envDir: repoRoot,
  resolve: {
    // Consume @krokos/shared from its TypeScript sources (no separate build step).
    conditions: ['@krokos/source', ...defaultClientConditions],
  },
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin in development too: cookies and CSP behave as in production.
    proxy: { '/api': { target: 'http://localhost:4000' } },
  },
  preview: {
    proxy: { '/api': { target: 'http://localhost:4000' } },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Group by package *path*: the object form only matched each package's
        // entry file, so react-dom/client (the bulk of React) fell into the app chunk.
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/.test(id)) {
            return 'react';
          }
          if (/[\\/]node_modules[\\/](@tanstack|i18next|react-i18next|zod)[\\/]/.test(id)) {
            return 'data';
          }
          return 'vendor';
        },
      },
    },
  },
});
