import { artRng, css, path, rgrad, type Ctx, type Pt } from './color';
export interface TexDef { key: string; w: number; h: number; draw: (c: Ctx) => void }

const soft = (key: string, size: number, stops: [number, string][]): TexDef => ({ key, w: size, h: size, draw: (c) => { c.fillStyle = rgrad(c, size / 2, size / 2, size / 2, ...stops); c.fillRect(0, 0, size, size); } });

/** A flat cartoon puff: round lobes in two tones with a clean edge; used for smoke, fire and dust. */
const puff = (key: string, seed: number, lobes: number, light: number, dark: number, size = 96): TexDef => ({
  key, w: size, h: size, draw: (c) => {
    const r = artRng(seed), all = Array.from({ length: lobes }, (_, i) => { const t = (i / lobes) * 6.283 + r() * 0.5, d = i ? size * (0.15 + r() * 0.08) : 0; return [size / 2 + Math.cos(t) * d, size / 2 + Math.sin(t) * d, size * (i ? 0.13 + r() * 0.08 : 0.24)]; });
    for (const [v, dx, dy, k] of [[dark, 0, 0, 1], [light, -size * 0.018, -size * 0.035, 0.84]]) { c.fillStyle = css([v, v, v], 1); for (const [x, y, q] of all) { c.beginPath(); c.arc(x + dx, y + dy, q * k, 0, 7); c.fill(); } }
  },
});
export const FX_TEXTURES: TexDef[] = [
  soft('fx-glow', 128, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.62)'], [0.5, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]),
  soft('fx-core', 64, [[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]),
  puff('fx-smoke1', 11, 8, 255, 205), puff('fx-smoke2', 27, 7, 250, 196), puff('fx-fire', 5, 7, 255, 225),
  { key: 'fx-ring', w: 256, h: 256, draw: (c) => { c.fillStyle = rgrad(c, 128, 128, 128, [0.72, 'rgba(255,255,255,0)'], [0.88, 'rgba(255,255,255,.55)'], [0.945, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 256, 256); } },
  { key: 'fx-spark', w: 48, h: 8, draw: (c) => { const g = c.createLinearGradient(0, 0, 48, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.8, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,.2)'); c.fillStyle = g; c.beginPath(); c.ellipse(24, 4, 24, 2.4, 0, 0, 7); c.fill(); } },
  ...[0, 1, 2].map((k): TexDef => ({ key: `fx-chunk${k}`, w: 18, h: 18, draw: (c) => { const r = artRng(k + 3), p: Pt[] = []; for (let i = 0; i < 7; i++) { const t = (i / 7) * 6.283, d = 4.5 + r() * 4; p.push([9 + Math.cos(t) * d, 9 + Math.sin(t) * d]); } path(c, p); c.fillStyle = '#d8d8d8'; c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(0, 10, 18, 9); c.restore(); } })),
  { key: 'fx-shard', w: 14, h: 28, draw: (c) => { path(c, [[7, 0], [13, 10], [8, 28], [1, 12]]); c.fillStyle = '#ffffff'; c.fill(); path(c, [[7, 0], [8, 28], [1, 12]]); c.fillStyle = 'rgba(120,190,230,.55)'; c.fill(); } },
  { key: 'fx-swirl', w: 256, h: 256, draw: (c) => { c.translate(128, 128); for (let a = 0; a < 5; a++) { c.rotate(1.2566); for (let i = 0; i < 90; i++) { const t = i / 90, d = 18 + t * 104, q = t * 3.4; c.fillStyle = css([255, 255, 255], 0.16 * (1 - t)); c.beginPath(); c.arc(Math.cos(q) * d, Math.sin(q) * d, 12 * (1 - t) + 3, 0, 7); c.fill(); } } } },
  { key: 'fx-hole', w: 128, h: 128, draw: (c) => { c.fillStyle = rgrad(c, 64, 64, 64, [0, '#000'], [0.62, '#05000c'], [0.72, 'rgba(210,150,255,.95)'], [0.8, 'rgba(123,44,191,.5)'], [1, 'rgba(90,24,154,0)']); c.fillRect(0, 0, 128, 128); } },
  { key: 'fx-flash', w: 128, h: 64, draw: (c) => { c.fillStyle = rgrad(c, 10, 32, 118, [0, '#fff'], [0.15, 'rgba(255,240,190,.95)'], [0.45, 'rgba(255,170,60,.5)'], [1, 'rgba(255,90,0,0)']); path(c, [[0, 26], [60, 2], [46, 22], [128, 32], [46, 42], [60, 62], [0, 38]]); c.fill(); } },
  { key: 'fx-flake', w: 16, h: 16, draw: (c) => { c.fillStyle = rgrad(c, 8, 8, 8, [0, '#fff'], [0.5, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 16, 16); } },
  { key: 'fx-leaf', w: 14, h: 8, draw: (c) => { c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(7, -3, 14, 4); c.quadraticCurveTo(7, 11, 0, 4); c.fillStyle = '#fff'; c.fill(); } },
  { key: 'fx-link', w: 10, h: 6, draw: (c) => { c.fillStyle = '#4a505c'; c.fillRect(0, 0, 10, 6); c.fillStyle = '#8b93a1'; c.fillRect(1, 1, 8, 2); } },
];
