import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' keeps the build portable: it can be dropped on any static host / sub-path.
export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'photos/*.jpg'],
      manifest: {
        name: 'pocketlog',
        short_name: 'pocketlog',
        description: 'A cute, offline-first budget tracker. Log a spend, snap a receipt, share the moment.',
        theme_color: '#EEF6F1',
        background_color: '#EEF6F1',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        navigateFallback: 'index.html',
        importScripts: ['sw-reload.js'],
      },
    }),
  ],
});
