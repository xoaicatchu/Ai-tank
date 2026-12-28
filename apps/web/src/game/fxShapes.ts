import type { TexDef } from '@tl/assets';
const poly = (c: CanvasRenderingContext2D, p: number[], f: string) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fillStyle = f; c.fill(); };
/** Small sharp shapes that replace the soft balls of the asset package. White and light grey, because the game tints them. */
export const FX_SHAPES: TexDef[] = [
  // ember: a little splinter with a light and a dark plane
  { key: 'fx-core', w: 24, h: 24, draw: (c) => { poly(c, [11, 1, 20, 8, 22, 14, 13, 23, 4, 18, 2, 9], '#c4c4c4'); poly(c, [11, 1, 20, 8, 12, 14, 4, 18, 2, 9], '#fff'); } },
  // spark: pointed tail, round hot head
  { key: 'fx-spark', w: 64, h: 8, draw: (c) => { c.fillStyle = '#b4b4b4'; c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(38, 1.4, 58, 0.6); c.quadraticCurveTo(64, 2, 63.5, 4); c.quadraticCurveTo(64, 6, 58, 7.4); c.quadraticCurveTo(38, 6.6, 0, 4); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(16, 4); c.quadraticCurveTo(44, 2.6, 58, 2); c.quadraticCurveTo(62, 4, 58, 6); c.quadraticCurveTo(44, 5.4, 16, 4); c.fill(); } },
  // snow: a six pointed star with a solid heart
  { key: 'fx-flake', w: 16, h: 16, draw: (c) => { const p: number[] = []; for (let i = 0; i < 12; i++) { const r = i % 2 ? 3.4 : 7.4, t = (i / 12) * Math.PI * 2; p.push(8 + Math.cos(t) * r, 8 + Math.sin(t) * r); } poly(c, p, '#fff'); } },
  { key: 'fx-ring', w: 256, h: 256, draw: (c) => { for (const [r, w, a] of [[119, 9, 0.45], [120, 4, 1], [110, 1.6, 0.6]]) { c.beginPath(); c.arc(128, 128, r, 0, Math.PI * 2); c.lineWidth = w; c.strokeStyle = `rgba(255,255,255,${a})`; c.stroke(); } } },
];
