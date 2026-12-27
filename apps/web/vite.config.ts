import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const api = process.env.API_URL ?? 'http://localhost:3000';
// VITE_OFFLINE=1: one self-contained page without a server, see scripts/offline.mjs
const offline = process.env.VITE_OFFLINE === '1';
export default defineConfig({
  plugins: [react(), tailwind(), !offline && VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icon.svg', 'icon-180.png'],
    manifest: { name: 'Tank Legends', short_name: 'Tank Legends', description: 'Bắn xe tăng đấu lượt online', lang: 'vi', display: 'fullscreen', orientation: 'landscape', background_color: '#0b1426', theme_color: '#0b1426', start_url: '/', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
    workbox: { navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/, /^\/metrics/, /^\/health/], globPatterns: ['**/*.{js,css,html,svg,webp,woff2}'], maximumFileSizeToCacheInBytes: 4_000_000 },
  })],
  server: { host: true, port: 5173, proxy: { '/api': api, '/socket.io': { target: api, ws: true } } },
  build: offline ? { target: 'es2022', outDir: 'dist-offline', assetsInlineLimit: 1e8, cssCodeSplit: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true } } } : { target: 'es2022', chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: { phaser: ['phaser'], react: ['react', 'react-dom'] } } } },
});
