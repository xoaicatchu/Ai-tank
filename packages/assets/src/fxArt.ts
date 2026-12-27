import { artRng, css, path, rgrad, type Ctx, type Pt } from './color';
export interface TexDef { key: string; w: number; h: number; draw: (c: Ctx) => void }

const soft = (key: string, size: number, stops: [number, string][]): TexDef => ({ key, w: size, h: size, draw: (c) => { c.fillStyle = rgrad(c, size / 2, size / 2, size / 2, ...stops); c.fillRect(0, 0, size, size); } });

/** Billowy puff built from many soft lobes; used for smoke, fire and dust. */
const puff = (key: string, seed: number, lobes: number, light: number, dark: number, size = 96): TexDef => ({
  key, w: size, h: size, draw: (c) => {
    const r = artRng(seed);
    for (let i = 0; i < lobes; i++) {
      const t = r() * 6.283, d = Math.sqrt(r()) * size * 0.24, x = size / 2 + Math.cos(t) * d, y = size / 2 + Math.sin(t) * d, q = size * (0.1 + r() * 0.13);
      const v = Math.round(dark + (light - dark) * (0.5 - (y - size / 2) / size + (r() - 0.5) * 0.3));
      c.fillStyle = rgrad(c, x, y, q, [0, css([v, v, v], 0.5)], [0.6, css([v, v, v], 0.26)], [1, css([v, v, v], 0)]);
      c.fillRect(0, 0, size, size);
    }
  },
});

export const FX_TEXTURES: TexDef[] = [
  soft('fx-glow', 128, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.62)'], [0.5, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]),
  soft('fx-core', 64, [[0, 'rgba(255,255,255,1)'], [0.55, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]),
  puff('fx-smoke1', 11, 46, 255, 150), puff('fx-smoke2', 27, 40, 245, 130), puff('fx-fire', 5, 38, 255, 205),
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
  { key: 'fx-cloud', w: 420, h: 150, draw: (c) => { const r = artRng(77); for (let i = 0; i < 70; i++) { const x = 60 + r() * 300, y = 86 - Math.sin(((x - 60) / 300) * 3.14) * 40 * r() + r() * 22, q = 26 + r() * 30; c.fillStyle = rgrad(c, x, y, q, [0, 'rgba(255,255,255,.42)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 420, 150); } } },
  { key: 'crate', w: 96, h: 96, draw: (c) => { c.scale(3, 3); c.fillStyle = '#6b4a24'; c.fillRect(2, 4, 28, 26); const g = c.createLinearGradient(0, 4, 0, 30); g.addColorStop(0, '#c89550'); g.addColorStop(1, '#7c5527'); c.fillStyle = g; c.fillRect(4, 6, 24, 22); c.strokeStyle = '#4a3014'; c.lineWidth = 1; for (let y = 10; y < 28; y += 5) { c.beginPath(); c.moveTo(4, y); c.lineTo(28, y); c.stroke(); } c.lineWidth = 2; c.strokeStyle = '#2b1d0e'; c.strokeRect(3, 5, 26, 24); c.fillStyle = '#e8eef5'; c.fillRect(10, 11, 12, 12); c.fillStyle = '#d43a2f'; c.fillRect(14.500, 12.500, 3, 9); c.fillRect(11.500, 15.500, 9, 3); } },
  { key: 'chute', w: 160, h: 130, draw: (c) => { c.strokeStyle = '#dfe6ee'; c.lineWidth = 1.5; for (const x of [6, 43, 80, 117, 154]) { c.beginPath(); c.moveTo(x, 58); c.lineTo(80, 128); c.stroke(); } for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(80, 4); c.bezierCurveTo(80 + (i - 3) * 30, 6, 4 + i * 25.300, 30, 4 + i * 25.300, 60); c.quadraticCurveTo(17 + i * 25.300, 50, 4 + (i + 1) * 25.300, 60); c.bezierCurveTo(4 + (i + 1) * 25.300, 30, 80 + (i - 2) * 30, 6, 80, 4); c.fillStyle = i % 2 ? '#f3efe2' : '#e2622b'; c.fill(); } } },
  { key: 'plane', w: 480, h: 150, draw: (c) => { c.scale(2, 2); c.lineWidth = 1.4; c.strokeStyle = '#0b0f18';
    path(c, [[12, 34], [4, 8], [22, 8], [44, 30]]); c.fillStyle = '#4c5a6b'; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(10, 36); c.quadraticCurveTo(60, 22, 150, 24); c.quadraticCurveTo(214, 24, 232, 40); c.quadraticCurveTo(210, 54, 140, 54); c.quadraticCurveTo(50, 52, 10, 36); const g = c.createLinearGradient(0, 22, 0, 56); g.addColorStop(0, '#a9b8c8'); g.addColorStop(0.5, '#6b7c90'); g.addColorStop(1, '#2f3b4a'); c.fillStyle = g; c.fill(); c.stroke();
    path(c, [[196, 28], [214, 31], [221, 36], [200, 36]]); c.fillStyle = '#9fe3ff'; c.fill(); c.stroke();
    path(c, [[92, 42], [146, 42], [112, 64], [74, 64]]); c.fillStyle = '#54657a'; c.fill(); c.stroke();
    for (const x of [96, 124]) { c.beginPath(); c.ellipse(x, 58, 15, 5.5, 0, 0, 7); c.fillStyle = '#39465a'; c.fill(); c.stroke(); }
    c.fillStyle = '#e2622b'; c.fillRect(56, 30, 5, 18); c.fillRect(64, 29, 3, 20); } },
];
