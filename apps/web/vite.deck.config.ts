import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Dev server of /deck.html: the battle interface without Phaser. `npx vite --config vite.deck.config.ts`, port 4930. The build of the game does not know this file. */
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  cacheDir: 'node_modules/.vite-deck', optimizeDeps: { entries: ['deck.html'] },
  plugins: [{ name: 'fake-battle', enforce: 'pre', resolveId: (id) => (/\/BattleScene$/.test(id) ? at('./src/ui/deck/fakeBattle.ts') : undefined) }, react(), tailwind()],
  server: { host: 'localhost', port: 4930, strictPort: true, fs: { allow: [at('../..'), '/tmp/s/dk/bg'] } },
});
