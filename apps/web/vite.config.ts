import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const api = process.env.API_URL ?? 'http://localhost:3000';
// VITE_OFFLINE=1: one self-contained page without a server, see scripts/offline.mjs
const offline = process.env.VITE_OFFLINE === '1';
/** Every browser that runs the game reads woff2, so the second copy of each font stays out. */
const woff2Only = { name: 'woff2-only', enforce: 'pre' as const, transform: (code: string, id: string) => (id.includes('@fontsource') ? code.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, '') : undefined) };
export default defineConfig({
  // the build without Matter physics, which the game does not use
  resolve: { alias: [{ find: /^phaser$/, replacement: 'phaser/dist/phaser-arcade-physics.min.js' }] },
  plugins: [woff2Only, react(), tailwind(), !offline && VitePWA({
    registerType: 'autoUpdate', includeAssets: ['icon.svg', 'icon-180.png'],
    manifest: { name: 'Tank Legends', short_name: 'Tank Legends', description: 'Bắn xe tăng đấu lượt online', lang: 'vi', display: 'fullscreen', orientation: 'any', background_color: '#0b1426', theme_color: '#0b1426', start_url: '/', icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] },
    workbox: { navigateFallbackDenylist: [/^\/api/, /^\/socket\.io/, /^\/metrics/, /^\/health/], 
      // the pictures are kept as they are used: the first visit downloads the first screen, not the whole game
      globPatterns: ['**/*.{js,css,html,svg,woff2}', 'assets/{key-home,ui-logo}-*.webp'], maximumFileSizeToCacheInBytes: 4_000_000,
      runtimeCaching: [{ urlPattern: /\/assets\/.+\.webp$/, handler: 'CacheFirst', options: { cacheName: 'art', expiration: { maxEntries: 400 }, cacheableResponse: { statuses: [200] } } }] },
  })],
  server: { host: true, port: 5173, proxy: { '/api': api, '/socket.io': { target: api, ws: true } } },
  // offline page: script and style stand in the page, pictures are its own files beside it, named from the page
  experimental: offline ? { renderBuiltUrl: (file) => file } : {},
  build: offline ? { target: 'es2022', outDir: 'dist-offline', assetsInlineLimit: (f: string) => /\.woff2$|icon-[^/]*\.webp$/.test(f), cssCodeSplit: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { inlineDynamicImports: true } } } : { target: 'es2022', chunkSizeWarningLimit: 1600, rollupOptions: { output: { manualChunks: { phaser: ['phaser'], react: ['react', 'react-dom'] } } } },
});
