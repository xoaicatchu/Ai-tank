import { rgrad, type Ctx } from './color';
export interface TexDef { key: string; w: number; h: number; draw: (c: Ctx) => void }

const soft = (key: string, size: number, stops: [number, string][]): TexDef => ({ key, w: size, h: size, draw: (c) => { c.fillStyle = rgrad(c, size / 2, size / 2, size / 2, ...stops); c.fillRect(0, 0, size, size); } });

/** Plain light shapes. Everything with a surface (fire, smoke, earth, steel, ice) is a rendered picture, see art/vfx.py. */
export const FX_TEXTURES: TexDef[] = [
  // falls off like real light: a small hot heart and a long faint skirt
  soft('fx-glow', 128, [[0, 'rgba(255,255,255,1)'], [0.08, 'rgba(255,255,255,.82)'], [0.2, 'rgba(255,255,255,.46)'], [0.4, 'rgba(255,255,255,.17)'], [0.65, 'rgba(255,255,255,.05)'], [1, 'rgba(255,255,255,0)']]),
  soft('fx-core', 64, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.95)'], [0.55, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]),
  { key: 'fx-ring', w: 256, h: 256, draw: (c) => { c.fillStyle = rgrad(c, 128, 128, 128, [0.6, 'rgba(255,255,255,0)'], [0.86, 'rgba(255,255,255,.3)'], [0.94, 'rgba(255,255,255,1)'], [0.965, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 256, 256); } },
  // a streak with a bright head on the right and a long tail
  { key: 'fx-spark', w: 64, h: 8, draw: (c) => { for (let i = 0; i < 64; i++) { const t = i / 63, h = t < 0.9 ? 0.6 + 2.4 * t * t : 3 * Math.sqrt(Math.max(0, (1 - t) / 0.1)), g = c.createLinearGradient(0, 4 - h, 0, 4 + h), a = Math.min(1, t * t * 1.25); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(i, 4 - h, 1, h * 2); } } },
  { key: 'fx-flake', w: 16, h: 16, draw: (c) => { c.fillStyle = rgrad(c, 8, 8, 8, [0, '#fff'], [0.4, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 16, 16); } },
  { key: 'fx-leaf', w: 14, h: 8, draw: (c) => { c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(7, -3, 14, 4); c.quadraticCurveTo(7, 11, 0, 4); c.fillStyle = '#fff'; c.fill(); c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(7, 11, 14, 4); c.closePath(); c.fill(); } },
];
