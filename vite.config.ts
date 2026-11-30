import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    VitePWA({
      // « prompt » : aucune mise à jour ne recharge l'application sans action explicite
      // (cahier des charges §7 : pas de rechargement pendant un bain actif).
      registerType: 'prompt',
      includeAssets: ['logo.svg', 'logo-mono.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'ARGENTIKLAB',
        short_name: 'ARGENTIKLAB',
        description: 'Développer. Révéler. Archiver.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#18181B',
        background_color: '#18181B',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
  // Paquet unique mis en cache pour l'usage hors ligne : pas de découpage nécessaire.
  build: { chunkSizeWarningLimit: 700 },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.ts'],
  },
});
