// Builds the game without a server: practice, bots and same-screen play. dist-offline/index.html plus its pictures in dist-offline/assets,
// loaded as they are needed. Any static host serves the folder; `npx serve apps/web/dist-offline` for a look.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { packOf } from '../apps/web/src/game/packs.ts';
// the online server (apps/worker); set to an empty string for a build without online play
const SERVER = 'https://tank-legends-server.spiderpark120.workers.dev';
const web = new URL('../apps/web/', import.meta.url).pathname, out = `${process.env.OUT ?? `${web}dist-offline`}/`;
execSync(`npx vite build --emptyOutDir --outDir ${out}`, { cwd: web, stdio: 'inherit', env: { ...process.env, VITE_OFFLINE: '1', VITE_SERVER: process.env.VITE_SERVER ?? SERVER } });
const file = (ext) => { const f = readdirSync(`${out}assets`).filter((n) => n.endsWith(ext)); if (f.length !== 1) throw new Error(`expected one ${ext}, got ${f}`); const t = readFileSync(`${out}assets/${f[0]}`, 'utf8'); unlinkSync(`${out}assets/${f[0]}`); return t; };
const js = file('.js').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
// a build with a server is a site of its own that can be kept on the home screen; the one without is shown inside another page
const SITE = (process.env.VITE_SERVER ?? SERVER) !== '';
const APP = `
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-180.png">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black"><meta name="apple-mobile-web-app-title" content="Tank Legends">`;
if (SITE) writeFileSync(`${out}manifest.webmanifest`, JSON.stringify({ id: '/', name: 'Tank Legends', short_name: 'Tank Legends', lang: 'vi', start_url: './', scope: './', display: 'standalone', orientation: 'landscape', background_color: '#0b1426', theme_color: '#0b1426', icons: [192, 512].map((n) => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })) }));
const page = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8">
<title>Tank Legends</title>
<meta name="claude:search" content="Tank Legends, a 2D turn-based tank artillery game in the style of Gunny and Worms. Pick an angle, set the force, fire, read the wind and blow holes in the terrain. Play against bots, practise, or share one screen with a friend. Twelve tanks, fifteen weapons, ten maps, illustrated battlefields.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0b1426">${SITE ? APP : ''}
<script>${readFileSync(`${web}turn.js`, 'utf8')}</script>
<style>${file('.css')}</style></head>
<body><div id="root"></div><script type="module">if (!self.tlHost) {${js}
}</script></body></html>
`;
writeFileSync(`${out}index.html`, page);
// Names come from the art folder, not from the build: Vite writes identical pictures only once, under one of their names, and the others would be lost
const packs = {}, art = `${web}src/art/`;
for (const f of readdirSync(art)) { const n = f.slice(0, -5), g = f.endsWith('.webp') && packOf(n); if (g) (packs[g] ??= {})[n] = readFileSync(art + f, 'base64'); }
for (const f of readdirSync(`${out}assets`)) if (packOf(f.replace(/-[\w-]{8}\.webp$/, ''))) unlinkSync(`${out}assets/${f}`);
for (const [g, all] of Object.entries(packs)) writeFileSync(`${out}assets/pack-${g}.json`, JSON.stringify(all));
const pics = readdirSync(`${out}assets`);
console.log(`${out}index.html`, (page.length / 1e6).toFixed(2), 'MB,', pics.length, 'files', (pics.reduce((n, f) => n + statSync(`${out}assets/${f}`).size, 0) / 1e6).toFixed(2), 'MB');
