/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// På GitHub Pages ligger appen under /<repo-namn>/. Arbetsflödet sätter BASE_PATH.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg', 'icons/favicon-32.png'],
      manifest: {
        id: base,
        name: 'Tidrapport',
        short_name: 'Tidrapport',
        description: 'Registrera arbetstid snabbt och enkelt – helt offline.',
        lang: 'sv-SE',
        dir: 'ltr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#1c1f21',
        theme_color: '#1c1f21',
        categories: ['productivity', 'business'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Startbilderna hämtas av iOS vid installation och behöver inte ligga i offlinecachen.
        globIgnores: ['splash/**', 'push-sw.js'],
        importScripts: ['push-sw.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Service workern rör aldrig IndexedDB – sparade tidrapporter påverkas inte av uppdateringar.
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/unit/setup.ts'],
  },
});
