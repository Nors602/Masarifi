import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  base: '/Masarifi/',
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'] },
      manifest: {
        name: 'مصاريفي',
        short_name: 'مصاريفي',
        lang: 'ar',
        dir: 'rtl',
        display: 'standalone',
        start_url: '/Masarifi/',
        scope: '/Masarifi/',
        theme_color: '#1F5E5B',
        background_color: '#F6F7F5',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: { manualChunks: { charts: ['recharts'], data: ['dexie', 'zod'] } },
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/{unit,integration}/**/*.test.{ts,tsx}'],
  },
});
