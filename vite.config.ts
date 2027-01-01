import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig(() => {
  // GitHub Pages project sites are served from /<repo>/. The deploy workflow
  // sets VITE_BASE_PATH=/splitly/; local dev, preview, and E2E keep the root so
  // existing URLs and the Playwright preview server are unchanged. Set
  // VITE_BASE_PATH=/ for a custom domain or a <user>.github.io user site.
  const base = process.env.VITE_BASE_PATH?.trim() || '/';

  return {
    base,
    plugins: [react(), tailwindcss()],
    build: {
      // Split large vendors into their own long-lived chunks. The Supabase SDK and
      // router/React runtime change far less often than app code, so returning
      // visitors keep them cached across deploys, and no single chunk trips the
      // 500 kB warning.
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'supabase',
                test: /node_modules[\\/]@supabase[\\/]/,
                priority: 30,
              },
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
                priority: 20,
              },
              { name: 'vendor', test: /node_modules[\\/]/, priority: 10 },
            ],
          },
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: true,
      restoreMocks: true,
      // Parallel jsdom workers on slower/4-core machines take well over Vitest's
      // 5s default for the full auth + group integration flows.
      testTimeout: 15000,
    },
  };
});
