import type { MapId } from '@tl/shared';
import type { Block } from '@tl/physics';
import type { Mark } from './terrainMarks';

/**
 * What stands at the back of caves, halls and tunnels, and the rear piers of the stone bridge: calm flat pictures, a step darker than the
 * ground in front so that they never look like something to stand on, but never black. Only paint: shells and tanks pass before it.
 */
type Ctx = CanvasRenderingContext2D;
const box = (c: Ctx, f: string, x: number, y: number, w: number, h: number, r = 0) => { c.fillStyle = f; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
const poly = (c: Ctx, f: string, p: number[]) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
/** Repeats from the middle outwards, so both ends of a hall look alike. */
const row = (b: Block, step: number, f: (x: number, i: number) => void) => { const m = b.x + b.w / 2, n = Math.ceil(b.w / 2 / step); for (let i = -n; i <= n; i++) f(m + i * step, i); };

/** The hall in the foot of the temple: square stones, columns, carved plates and fires. The floor is 6 px above the end of the block. */
function hall(c: Ctx, b: Block) {
  const top = b.y - 20, foot = b.y + b.h - 6; box(c, '#4c6158', b.x - 20, top, b.w + 40, b.h + 40);
  for (let k = 0, y = foot - 15; y > top; k++, y -= 15) row(b, 30, (x) => { const u = x + (k % 2 ? 15 : 0); box(c, k % 3 === 1 ? '#54695f' : '#506459', u + 1, y + 1, 28, 13, 2); });
  row(b, 84, (x, i) => {
    box(c, '#37483f', x - 13, top, 30, b.h + 20); box(c, '#7c8f7c', x - 10, top, 20, b.h + 20); box(c, '#93a58d', x - 10, top, 6, b.h + 20); box(c, '#5f7264', x + 5, top, 5, b.h + 20);
    box(c, '#93a58d', x - 14, foot - 8, 28, 8, 2); box(c, '#93a58d', x - 14, foot - 44, 28, 7, 2);
    const u = x + 42;
    if (i % 2) { // a carved face
      box(c, '#37483f', u - 14, foot - 37, 28, 28, 3); box(c, '#6f8370', u - 12, foot - 35, 24, 24, 3); box(c, '#37483f', u - 8, foot - 29, 5, 5, 1); box(c, '#37483f', u + 3, foot - 29, 5, 5, 1); box(c, '#37483f', u - 7, foot - 19, 14, 4, 1);
    } else { // a bowl of fire
      c.fillStyle = '#ffb84d30'; c.beginPath(); c.arc(u, foot - 26, 25, 0, 7); c.fill(); c.fillStyle = '#ffb84d38'; c.beginPath(); c.arc(u, foot - 26, 15, 0, 7); c.fill();
      poly(c, '#ff9a34', [u - 7, foot - 19, u - 5, foot - 29, u - 1, foot - 25, u + 1, foot - 36, u + 6, foot - 27, u + 7, foot - 19]); poly(c, '#ffe08a', [u - 3, foot - 19, u, foot - 28, u + 4, foot - 19]);
      poly(c, '#2f3e37', [u - 10, foot - 20, u + 10, foot - 20, u + 6, foot - 13, u - 6, foot - 13]); box(c, '#2f3e37', u - 2, foot - 13, 4, 13);
    }
  });
}
/** A service tunnel below the road: brick lining, ribs of concrete, a pipe and lamps. */
function tunnel(c: Ctx, b: Block) {
  const top = b.y - 10, foot = b.y + b.h - 8; box(c, '#5d4a49', b.x - 20, top, b.w + 40, b.h + 30);
  for (let k = 0, y = foot - 9; y > top; k++, y -= 9) row(b, 22, (x, i) => box(c, (i + k * 2) % 5 ? '#6d5452' : '#7a5d58', x + (k % 2 ? 11 : 0) + 1, y + 1, 20, 7, 1));
  box(c, '#3f3539', b.x - 20, foot - 9, b.w + 40, 20); box(c, '#867a78', b.x - 20, foot - 11, b.w + 40, 3);
  box(c, '#3f3539', b.x - 20, b.y + 14, b.w + 40, 9); box(c, '#a98a5e', b.x - 20, b.y + 15, b.w + 40, 6); box(c, '#c9a970', b.x - 20, b.y + 15, b.w + 40, 2);
  row(b, 58, (x, i) => {
    box(c, '#3f3539', x - 8, top, 18, b.h + 20); box(c, '#938a8c', x - 6, top, 13, b.h + 20); box(c, '#aaa2a2', x - 6, top, 4, b.h + 20);
    if (i % 2) return; const u = x + 29; poly(c, '#ffd98a3d', [u - 6, b.y + 29, u + 6, b.y + 29, u + 19, foot - 11, u - 19, foot - 11]); box(c, '#3f3539', u - 8, b.y + 22, 16, 8, 2); box(c, '#ffe6a6', u - 6, b.y + 25, 12, 4, 2);
  });
}
/** Ice: large facets in three tones. */
function ice(c: Ctx, b: Block) {
  box(c, '#4376b0', b.x - 20, b.y - 20, b.w + 40, b.h + 40);
  row(b, 46, (x, i) => {
    const q = (Math.abs(i * 37) % 17) - 8, y = b.y - 20, e = b.y + b.h + 20, m = b.y + b.h * 0.5 + q;
    poly(c, '#548abf', [x - 23, y, x + 14 + q, y, x + 2, m, x - 15, m + 22]); poly(c, '#3a699f', [x + 2, m, x + 23, m - 12, x + 26, e, x - 8, e]); poly(c, '#6fa6d6', [x - 15, m + 22, x + 2, m, x - 3, m + 34]);
    c.strokeStyle = '#a9d4f0'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 8 + q, m - 26); c.lineTo(x + 2 + q, m - 12); c.stroke();
  });
}
/** Earth: broad layers, set stones and a prop of timber here and there. */
function burrow(c: Ctx, b: Block, [base, layer, stone, light]: string[], timber: boolean) {
  box(c, base, b.x - 20, b.y - 20, b.w + 40, b.h + 60);
  for (const [k, f] of [[0.3, layer], [0.68, layer]] as const) { c.fillStyle = f; c.beginPath(); const y = b.y + b.h * k; c.moveTo(b.x - 20, y); for (let x = b.x - 20; x <= b.x + b.w + 20; x += 8) c.lineTo(x, y + 5 * Math.sin(x / 23 + k * 9)); for (let x = b.x + b.w + 20; x >= b.x - 20; x -= 8) c.lineTo(x, y + 14 + 4 * Math.sin(x / 31 + k * 5)); c.fill(); }
  row(b, 38, (x, i) => { const y = b.y + b.h * (0.36 + 0.13 * (Math.abs(i * 7) % 4)), r = 6 + (Math.abs(i * 5) % 4); c.fillStyle = stone; c.beginPath(); c.ellipse(x + 9, y, r * 1.3, r, 0.2, 0, 7); c.fill(); c.fillStyle = light; c.beginPath(); c.ellipse(x + 7.5, y - r * 0.4, r * 0.8, r * 0.36, 0.2, 0, 7); c.fill(); });
  if (timber) row(b, 62, (x) => { box(c, '#3a241c', x - 6, b.y - 20, 13, b.h + 60); box(c, '#8a5b36', x - 4, b.y - 20, 9, b.h + 60); box(c, '#a87245', x - 4, b.y - 20, 3, b.h + 60); });
}
const EARTHS: Partial<Record<MapId, string[]>> = { GREEN_VALLEY: ['#5b4240', '#6b4c43', '#8a7a78', '#a39490'], JUNGLE_TEMPLE: ['#4b4a40', '#5b5443', '#7b8570', '#95a086'] };

/** The rear piers of the stone bridge: straight courses down to the water, a capital where the arch springs. */
export interface Pier { x: number; y: number; w: number; h: number; side: 1 | -1 }
/** The capital sits this far below the top of the picture. Above it only the gaps behind the masonry are filled. */
const CAPITAL = 70;
export const piersOf = (map: MapId, blocks: Block[]): Pier[] => map !== 'GREEN_VALLEY' ? [] : blocks.filter((b) => b.kind === 'stone' && b.h === 220).flatMap((b) => ([-1, 1] as const).map((side) => { const m = b.x + b.w / 2, q = b.w / 2 - 34, w = 86; return { side, x: Math.round(side < 0 ? m - q + 9 - w : m + q - 9), y: Math.round(b.y + 48 + q * 0.92) - CAPITAL, w, h: 900 }; }));
/** Whether the pier covers this point; it also covers the thin feet of the arch, which ended in spikes. */
export const inPier = (p: Pier, x: number, y: number) => { const d = p.side < 0 ? p.x + p.w - 1 - x : x - p.x, v = y - p.y - CAPITAL; return d >= 0 && d < p.w && v >= -CAPITAL && y < p.y + p.h && (v < 0 ? d > 16 : v < 20 || d >= 6); };
function pier(c: Ctx, p: Pier) {
  const dir = p.side, face = dir < 0 ? p.x + p.w : p.x, at = (d: number, w: number) => (dir < 0 ? face - d - w : face + d), y0 = p.y + CAPITAL; // d: from the face towards the bank
  box(c, '#4b4540', p.x, p.y, p.w, p.h); box(c, '#7d745f', at(8, p.w - 8), p.y, p.w - 8, p.h);
  for (let k = 0, y = y0 + 22 - 21 * 5; y < p.y + p.h; k++, y += 21) for (let d = k % 2 ? -11 : 8; d < p.w; d += 38) { const a = Math.max(8, d), w = d + 36 - a; if (w > 4) { box(c, (k * 5 + d) % 3 ? '#a59a7e' : '#988d73', at(a, w), y + 1, w, 19, 2); box(c, '#bcb193', at(a, w), y + 1, w, 3.5, 2); } }
  box(c, '#4b4540', at(0, p.w), y0, p.w, 21); box(c, '#c6bb9b', at(2, p.w - 2), y0 + 2, p.w - 2, 11, 2); box(c, '#a59a7e', at(2, p.w - 2), y0 + 12, p.w - 2, 7, 1);
}

export function interiors(map: MapId, blocks: Block[]): Mark[] {
  const mark = (x: number, y: number, w: number, h: number, draw: (c: Ctx) => void): Mark => ({ x0: x, y0: y, x1: x + w, y1: y + h, draw: (c) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); draw(c); c.restore(); } });
  return [...piersOf(map, blocks).map((p) => mark(p.x, p.y, p.w, p.h, (c) => pier(c, p))), ...blocks.filter((b) => b.kind === 'cave').map((b) => mark(b.x - 20, b.y - 40, b.w + 40, b.h + 120, (c) => {
    if (map === 'DESTROYED_CITY') tunnel(c, b); else if (map === 'FROZEN_MOUNTAIN') ice(c, b); else if (map === 'JUNGLE_TEMPLE' && b.w > 190 && b.h === 68) hall(c, b); else burrow(c, b, EARTHS[map] ?? EARTHS.GREEN_VALLEY!, map === 'GREEN_VALLEY');
  }))];
}
