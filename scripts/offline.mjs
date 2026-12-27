// Builds the game as one HTML file: practice, bots and same-screen play, no server needed.
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const web = new URL('../apps/web/', import.meta.url).pathname, out = `${web}dist-offline/`;
execSync('npx vite build', { cwd: web, stdio: 'inherit', env: { ...process.env, VITE_OFFLINE: '1' } });
const file = (ext) => { const f = readdirSync(`${out}assets`).filter((n) => n.endsWith(ext)); if (f.length !== 1) throw new Error(`expected one ${ext}, got ${f}`); return readFileSync(`${out}assets/${f[0]}`, 'utf8'); };
const js = file('.js').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const page = `<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8">
<title>Tank Legends</title>
<meta name="claude:search" content="Tank Legends, a 2D turn-based tank artillery game in the style of Gunny and Worms. Pick an angle, hold to charge the shot, read the wind and blow holes in the terrain. Play against bots, practise, or share one screen with a friend. Six tanks, fifteen weapons, six maps, illustrated battlefields.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0b1426">
<style>${file('.css')}</style></head>
<body><div id="root"></div><script type="module">${js}</script></body></html>
`;
writeFileSync(`${out}tank-legends.html`, page);
console.log(`${out}tank-legends.html`, (page.length / 1e6).toFixed(2), 'MB');
