import Phaser from 'phaser';
import { rgb, THEMES } from '@tl/assets';
import { art, GROUND, pixels, tilesOf } from './art';
import type { MapId } from '@tl/shared';
import { inPier, interiors, piersOf, type Pier } from './caveArt';
import { EARTH, FROST, NONE, scatter, STONE, type Mark } from './terrainMarks';
import { noise2, type Block, type CarveOp, type Rect, type Terrain } from '@tl/physics';

const C = 256, PAD = 1;
/** Canvas pixels per game pixel: a phone shows about two device pixels for each. */
const D = 2, TN = 1024;
/** Chunks that keep a texture at the same time (2 MB each); the ones furthest from the camera go first. */
const KEEP = 30;
/** The rendered strip of grass, snow or dust: its height, and how much of it stands above the ground. */
const CAP = 48, AIR = 16;
/** How far from open air the ground keeps getting darker, px. */
const REACH = 170;
/** Border that the smoothing of the outline needs around a repainted rectangle. */
const B = 10, FULL = 9 ** 4, FINE = 5 ** 4;
const N = 512;
/** Lines of the cap strip are stored in eighths of a pixel, so that the strip follows a slope without steps. */
const Q = 8, SKY = AIR * Q, LOW = CAP * Q;
/** Where the wall at the back of a cave begins: a clear, ragged rim, not a fade. */
const WALL = 20, LIT = [1, 1, 1];
let noiseTile: Uint8Array | null = null;
/** Smooth noise that repeats every 512 px, one byte per cell. Read at half speed it gives big patches, at full speed crumbs. */
function noise() {
  if (noiseTile) return noiseTile;
  noiseTile = new Uint8Array(N * N);
  const lat = new Map<number, Float64Array>(), oct = (x: number, y: number, s: number, seed: number) => { // lattice wraps, so the tile has no seam
    const n = N / s, u = x / s, v = y / s, i = Math.floor(u), j = Math.floor(v), f = (k: number) => k * k * (3 - 2 * k), a = f(u - i), b = f(v - j); let L = lat.get(s);
    if (!L) { L = Float64Array.from({ length: n * n }, (_, k) => noise2(k % n, Math.floor(k / n), seed)); lat.set(s, L); }
    const l = L, g = (p: number, q: number) => l[(q % n) * n + (p % n)];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) noiseTile[y * N + x] = 255 * (oct(x, y, 64, 5) * 0.5 + oct(x, y, 32, 9) * 0.25 + oct(x, y, 16, 13) * 0.14 + oct(x, y, 4, 17) * 0.11);
  return noiseTile;
}
let waveTile: Uint8Array | null = null;
/** Broad waves without crumbs, repeating every 512 cells, for the line of the bed rock: that is an inked line, not a torn one. */
function waves() {
  if (waveTile) return waveTile;
  waveTile = new Uint8Array(N * N); const f = (k: number) => k * k * (3 - 2 * k);
  for (const [s, seed, amp] of [[64, 5, 0.58], [32, 9, 0.29], [16, 13, 0.13]]) {
    const n = N / s, l = Float64Array.from({ length: n * n }, (_, k) => noise2(k % n, Math.floor(k / n), seed));
    for (let y = 0; y < N; y++) { const j = Math.floor(y / s), b = f(y / s - j), o = j * n, q = ((j + 1) % n) * n; for (let x = 0; x < N; x++) { const i = Math.floor(x / s), a = f(x / s - i), e = (i + 1) % n; waveTile[y * N + x] += 255 * amp * ((l[o + i] * (1 - a) + l[o + e] * a) * (1 - b) + (l[q + i] * (1 - a) + l[q + e] * a) * b); } }
  }
  return waveTile;
}
/**
 * Height above (-) or below (+) the top of the bed rock, in sixteenths of a pixel. `depth` was counted down each column on its own, so it jumps
 * wherever a column starts anew under a ledge. Limiting its slope in all directions turns those jumps into banks of soil; along rows alone they became streaks.
 */
function bedrock(depth: Uint16Array, mask: Uint8Array, w: number, h: number) {
  const wave = waves(), out = new Int16Array(w * h), K = 16, D1 = 23, tmp = new Float32Array(w * h), cnt = new Uint8Array(w * h), R = 6;
  const pass = (from: number, to: number, s: 1 | -1) => { for (let y = from; y !== to; y += s) for (let x = s > 0 ? 0 : w - 1; x >= 0 && x < w; x += s) {
    const i = y * w + x; if (!depth[i]) continue; const k = mask[i] === 2 ? 5 : 1; let v = depth[i], n = x - s >= 0 && x - s < w ? depth[i - s] : 0; if (n) v = Math.min(v, n + K * k);
    if (y !== from) { const u = i - s * w; if (depth[u]) v = Math.min(v, depth[u] + K * k); if (x > 0 && depth[u - 1]) v = Math.min(v, depth[u - 1] + D1 * k); if (x < w - 1 && depth[u + 1]) v = Math.min(v, depth[u + 1] + D1 * k); }
    depth[i] = v;
  } };
  pass(0, h, 1); pass(h - 1, -1, -1);
  // a small blur over solid cells only takes the pixel steps out of the line
  for (let y = 0; y < h; y++) { let s = 0, c = 0; const o = y * w; for (let x = 0; x < w + R; x++) { if (x < w && depth[o + x]) { s += depth[o + x]; c++; } const z = x - 2 * R - 1; if (z >= 0 && depth[o + z]) { s -= depth[o + z]; c--; } const m = x - R; if (m >= 0) { tmp[o + m] = s; cnt[o + m] = c; } } }
  const s = new Float32Array(w), c = new Uint16Array(w);
  for (let y = 0; y < h + R; y++) {
    if (y < h) { const o = y * w; for (let x = 0; x < w; x++) { s[x] += tmp[o + x]; c[x] += cnt[o + x]; } }
    const z = y - 2 * R - 1; if (z >= 0) { const o = z * w; for (let x = 0; x < w; x++) { s[x] -= tmp[o + x]; c[x] -= cnt[o + x]; } }
    const m = y - R; if (m < 0) continue;
    const j = (m >> 1) & 511, j2 = (j + (m & 1)) & 511, o = m * w;
    for (let x = 0; x < w; x++) if (depth[o + x]) { const i = (x >> 1) & 511, i2 = (i + (x & 1)) & 511; out[o + x] = s[x] / c[x] - 36 * K - (wave[j * N + i] + wave[j * N + i2] + wave[j2 * N + i] + wave[j2 * N + i2]) * 0.08 * K; }
  }
  return out;
}
/** Two-pass chamfer distance to the nearest empty cell, 0..255 for 0..REACH px. */
function distance(mask: Uint8Array, w: number, h: number) {
  const M = REACH * 3, d = new Uint16Array(w * h), out = new Uint8Array(w * h); // 3 units = 1 px straight, 4 = diagonal
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { let v = M; if (y) { v = Math.min(v, d[i - w] + 3); if (x) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } if (x) v = Math.min(v, d[i - 1] + 3); d[i] = v; }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (mask[i]) { let v = d[i]; if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x) v = Math.min(v, d[i + w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); } if (x < w - 1) v = Math.min(v, d[i + 1] + 3); d[i] = v; out[i] = (v * 255) / M; }
  return out;
}
/** Colour of the deep shadow inside the ground, and the tint of the neutral masonry. */
const LOOK: Record<MapId, { deep: [number, number, number]; stone: [number, number, number]; edge: number }> = {
  GREEN_VALLEY: { deep: [0.74, 0.73, 0.8], stone: [0.98, 0.96, 0.84], edge: 1 },
  DESERT_WAR: { deep: [0.76, 0.68, 0.7], stone: [1.3, 1.02, 0.7], edge: 1 },
  FROZEN_MOUNTAIN: { deep: [0.68, 0.74, 0.84], stone: [0.9, 1, 1.1], edge: 0.8 },
  VOLCANO_ISLAND: { deep: [0.98, 0.84, 0.92], stone: [1, 1, 1], edge: 1.25 },
  DESTROYED_CITY: { deep: [0.74, 0.72, 0.8], stone: [1, 1, 1], edge: 1 },
  MOON_BASE: { deep: [0.76, 0.79, 0.92], stone: [1, 1, 1], edge: 1 },
  JUNGLE_TEMPLE: { deep: [0.84, 0.9, 0.9], stone: [1, 1, 1], edge: 1.1 },
  CORAL_BAY: { deep: [0.84, 0.72, 0.76], stone: [1, 1, 1], edge: 1 },
  SAKURA_HILL: { deep: [0.76, 0.7, 0.82], stone: [1, 1, 1], edge: 1 },
  NEON_CITY: { deep: [0.76, 0.74, 0.88], stone: [1, 1, 1], edge: 1.5 },
};
/** One scratch picture, as large as a chunk, and what is worked out for it. A repaint that is spread over frames keeps its own, so a chunk that is needed at once does not disturb it. */
const EDGE = (C + PAD * 2) * D;
const bench = () => { const n = (C + 2 * B + 2) ** 2; return { loc: new Uint8Array(n), sa: new Uint16Array(n), sb: new Uint16Array(n), sc: new Uint16Array(n), field: new Float32Array(n), data: new ImageData(EDGE, EDGE) }; };
let atOnce: ReturnType<typeof bench> | null = null, bitByBit: ReturnType<typeof bench> | null = null, sheet: CanvasRenderingContext2D | null = null;
/** ms per frame for the ground that a blast has changed, and rows painted between two looks at the clock */
const SPARE = 4, ROWS = 8;
interface Round { x: number; y: number; x2: number; y2: number; r: number }
const col = new Uint16Array(C + 2 * B + 2);
/** Sum of 2R+1 cells in a row, for every row. The outer cells keep a rough value: they are only margin. */
function across(src: Uint8Array | Uint16Array, dst: Uint16Array, R: number, w: number, h: number) {
  for (let y = 0; y < h; y++) {
    let o = y * w, s = 0; for (let i = 0; i <= 2 * R; i++) s += src[o + i];
    for (let i = 0; i < R; i++) dst[o++] = s;
    for (const end = o + w - 2 * R - 1; o < end; o++) { dst[o] = s; s += src[o + R + 1] - src[o - R]; }
    for (let i = 0; i <= R; i++) dst[o++] = s;
  }
}
/** The same from top to bottom, row by row, because walking down columns is slow. */
function down(src: Uint16Array, dst: Uint16Array, R: number, w: number, h: number) {
  col.fill(0, 0, w); for (let y = 0, o = 0; y <= 2 * R; y++) for (let x = 0; x < w; x++) col[x] += src[o++];
  for (let y = 0, o = 0; y < h; y++) {
    if (y < R || y >= h - R - 1) { for (let x = 0; x < w; x++) dst[o++] = col[x]; continue; }
    for (let x = 0, a = o + (R + 1) * w, b = o - R * w; x < w; x++) { const v = col[x]; dst[o++] = v; col[x] = v + src[a++] - src[b++]; }
  }
}

/**
 * Draws the destructible mask. The world is split into 256 px chunks and only
 * the dirty rectangle of a crater is repainted and re-uploaded.
 */
export class TerrainView {
  private chunks: ({ tex: Phaser.Textures.CanvasTexture; img: Phaser.GameObjects.Image } | null)[] = [];
  private cols: number; private rows: number;
  private edge: Uint8Array; // how deep in shadow: distance to open air, brighter again around new craters
  private rise: Int16Array; // height above (-) or below (+) the top of the bed rock, see bedrock()
  private piers: Pier[] = []; private inside: Mark[]; // pictures at the back of caves
  private marks: Mark[]; // stones, plates, cracks and veins, each placed once
  private burn: Uint8Array;
  private cap: Uint16Array; // line of the cap strip that covers this cell (1..LOW, in eighths), 0 = none
  private wall: Uint8Array; // the wall at the back of a cave: 0 = none, rises by 7 per px from its rim
  private along: Uint16Array; // distance along the slope, so the strip is not stretched on hillsides
  private pal; private t: Terrain; private blocks: Block[]; private born: number; private glows: Phaser.GameObjects.Image[] = []; private serial = 0;
  constructor(private scene: Phaser.Scene, terrain: Terrain, map: MapId, pristine: Terrain) {
    this.t = terrain; this.blocks = pristine.blocks; this.born = scene.game.loop.frame;
    const { width: w, height: h } = terrain, pm = pristine.mask, city = map === 'DESTROYED_CITY' || map === 'NEON_CITY';
    this.cols = Math.ceil(w / C); this.rows = Math.ceil(h / C);
    this.edge = distance(pm, w, h); this.burn = new Uint8Array(w * h); this.cap = new Uint16Array(w * h); this.along = new Uint16Array(w); this.wall = new Uint8Array(w * h);
    const worn = noise(); // bends lines that would be straight
    const late = new Float32Array(w * h), depth = new Uint16Array(w * h), caves = this.blocks.filter((b) => b.kind === 'cave');
    const tops: { y: number; top: number; cos: number; up: boolean }[][] = Array.from({ length: w }, () => []);
    /** Height of the surface near (x, y), at most 16 px up or down. */
    const surf = (x: number, y: number) => { if (x < 0 || x >= w) return y; for (let k = Math.max(0, y - 16); k < Math.min(h, y + 16); k++) if (pm[k * w + x]) return k; return y + 16; };
    for (let x = 0, run = 0; x < w; x++) {
      let top = 0, d = 0, ceil = -9999, cos = 1, rowed = false, dark = 0, first = true, rocky = false, last = 0;
      for (let y = 0, i = x; y < h; y++, i += w) {
        const m = pm[i];
        if (!m) { if (d) { last = d; d = 0; ceil = y; } continue; }
        if (!d) {
          const slope = (surf(x + 6, y) - surf(x - 6, y)) / 12, gap = y - ceil; cos = 1 / Math.sqrt(1 + slope * slope); top = 0; for (let k = -4; k <= 4; k++) top += Phaser.Math.Clamp(surf(x + k, y), y - 1.2 * Math.abs(k) - 1, y + 1.2 * Math.abs(k) + 1) / 9; // without steps
          // no turf in caves, on walls and on masonry; thin on steep faces
          const inner = !first && gap < 900 && caves.some((b) => x >= b.x && x < b.x + b.w && y > b.y && y < b.y + b.h + 40), ledge = !first && !inner && y > h * 0.765; // a ledge low in a cliff is bare rock
          rowed = !ledge && gap > 45 && cos > 0.42 && (m !== 3 || (city && this.blocks.some((b) => b.kind === 'span' && b.seed === 0 && x >= b.x && x < b.x + b.w && Math.abs(y - b.y) < 6)));
          dark = gap < 170 ? 150 * (1 - gap / 170) : 0;
          const notch = !first && !inner && gap <= 45; if (first) { run += 1 / Math.max(0.5, cos); this.along[x] = run * D; first = false; }
          if (rowed) tops[x].push({ y, top, cos: cos / (Math.min(1, (cos - 0.3) / 0.35) * Math.min(1, (gap - 36) / 30)), up: gap > 58 });
          rocky = ledge || (m === 2 && gap > 900); d = rocky ? 130 : notch ? last : 0; // a notch in a cliff does not start new soil
          if (gap < 130 && caves.length && caves.some((b) => x >= b.x && x < b.x + b.w && y > b.y && ceil < b.y + b.h)) { const R = Math.min(gap / 2, 46); for (let k = 1; k <= gap; k++) { const q = Math.max(0, R - Math.min(k, gap - k)); this.wall[i - k * w] = 1; late[i - k * w] = R - Math.sqrt(R * R - q * q); } } // how much later it begins there: its mouth is as round as its end
                  }
        if (rocky && m !== 2 && y < h * 0.765 - 30 * (worn[100 * N + (x & 511)] / 255) + 12) { rocky = false; d = 0; if (tops[x].at(-1)?.y === y) tops[x].pop(); } // the foot of a rock, standing in soil
        d = Math.min(255, d + 1); depth[i] = d * 16;
        const dd = rocky ? d - 130 : d;
        if (dark && dd < 18) this.edge[i] = Math.max(this.edge[i], dark * (1 - (dd / 18) ** 2)); // shade under an overhang
      }
    }
    // the strip of grass or snow: it gets thin and rounds off where the surface ends at a corner
    for (let x = 0; x < w; x++) for (const t of tops[x]) {
      let end = 14; for (const s of [1, -1]) for (let k = 1, y = t.y; k < end; k++) { if (x + s * k < 0 || x + s * k >= w) break; const n = tops[x + s * k].find((o) => Math.abs(o.y - y) < 5); if (!n) { end = k; break; } y = n.y; }
      const thin = end >= 14 ? 1 : Math.max(0.2, Math.sqrt(1 - (1 - end / 14) ** 2));
      if (t.up) for (let k = 1, i = t.y * w + x - w; k <= Math.min(AIR + 2, t.y) && !pm[i]; k++, i -= w) { const q = SKY + 1 + Math.round(((t.y - k - t.top) / thin) * Q); if (q > 0) this.cap[i] = q; }
      for (let y = t.y, i = y * w + x; y < h && pm[i]; y++, i += w) { const o = y - t.top, q = SKY + 1 + Math.round((o / thin) * (o > 0 ? t.cos : 1) * Q); if (q > LOW) break; if (q > 0) this.cap[i] = q; }
    }
    // the back of a cave begins at an even distance from the open air: one rounded line from the roof to the floor of its mouth
    const wave = waves(), wall = this.wall;
    for (const b of caves) {
      const ax = Math.max(0, b.x - 60), ay = Math.max(0, b.y - 160), bw = Math.min(w, b.x + b.w + 60) - ax, bh = Math.min(h, b.y + b.h + 60) - ay, d = new Uint16Array(bw * bh).fill(999);
      const pass = (from: number, to: number, s: 1 | -1) => { for (let y = from; y !== to; y += s) for (let k = 0; k < bw; k++) {
        const x = s > 0 ? k : bw - 1 - k, i = y * bw + x, g = (y + ay) * w + x + ax; if (!pm[g] && !wall[g]) { d[i] = 0; continue; }
        const u = y - s, back = x - s; let v = d[i]; if (back >= 0 && back < bw) v = Math.min(v, d[i - s] + 3); if (u >= 0 && u < bh) { v = Math.min(v, d[i - s * bw] + 3); if (x > 0) v = Math.min(v, d[i - s * bw - 1] + 4); if (x < bw - 1) v = Math.min(v, d[i - s * bw + 1] + 4); } d[i] = v;
      } };
      pass(0, bh, 1); pass(bh - 1, -1, -1);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const g = (y + ay) * w + x + ax; if (wall[g]) wall[g] = Phaser.Math.Clamp((d[y * bw + x] / 3 - 9 - late[g] - wave[((y * 2) & 511) * N + ((x * 2) & 511)] / 34) * 7, 1, 150); }
    }
    this.piers = piersOf(map, this.blocks);
    for (const q of this.piers) for (let y = Math.max(0, q.y); y < h; y++) for (let x = q.x; x < q.x + q.w; x++) if (!pm[y * w + x] && inPier(q, x, y)) wall[y * w + x] = 150;
    this.inside = interiors(map, this.blocks);
    this.rise = bedrock(depth, pm, w, h);
    let seed = map.length * 7919; for (let x = 0; x < w; x += 7) seed = Math.imul(seed ^ (tops[x][0]?.y ?? 0), 0x01000193); // the same field always looks the same
    this.marks = scatter(map, w, h, seed, (px, py) => {
      const x = Math.round(px), y = Math.round(py); if (x < 0 || y < 0 || x >= w || y >= h) return NONE;
      const i = y * w + x, m = pm[i], q = this.cap[i]; if (!m || m === 3 || this.edge[i] < 9 || (q && q <= LOW)) return NONE;
      return m === 4 ? FROST : this.rise[i] < -7 * 16 ? EARTH : this.rise[i] > 12 * 16 ? STONE : NONE;
    });
    const tile = (n: string) => pixels(n).data, names = tilesOf(map), extra = (end: string) => { const n = names.find((k) => k.endsWith(end)); return n ? tile(n) : null; };
    const cap = document.createElement('canvas'); cap.width = N * D; cap.height = CAP * D; const cc = cap.getContext('2d', { willReadFrequently: true })!; cc.imageSmoothingQuality = 'high'; cc.drawImage(art(`cap-${map}`), 0, 0, N * D, CAP * D);
    const look = LOOK[map], shade = [0, 1, 2].map((c) => Float32Array.from({ length: 256 }, (_, e) => { const k = e / 255, q = 1 - (1 - k) ** 1.5; return 1.04 + (look.deep[c] * 0.92 - 1.04) * q; }));
    this.pal = { cap: cc.getImageData(0, 0, N * D, CAP * D).data, soil: tile(names[0]), rock: tile(names[1]), stone: extra('brick'), house: extra('_house'), span: extra('_span'), ice: extra('-ice'), burn: rgb(THEMES[map].terrain.burn), lava: GROUND[map] === 'VOLCANO', shade, look };
    this.all();
  }
  destroy() { this.jobs = []; for (const c of this.chunks) if (c) { c.img.destroy(); this.scene.textures.remove(c.tex); } for (const g of [...this.glows]) this.cool(g); this.chunks = []; }

  /** Only the chunks in the picture are drawn. */
  cull(x0: number, y0: number, x1: number, y1: number) { for (const c of this.chunks) if (c) { const { x, y } = c.img; c.img.visible = x < x1 && y < y1 && x + C + 2 > x0 && y + C + 2 > y0; } }

  /** Chunks that still wait for their first picture. What the camera sees is painted at once, the rest one by one in the following frames. */
  private wait = new Set<number>(); private rest = 0;
  private all() { for (let i = 0; i < this.cols * this.rows; i++) this.wait.add(i); }
  private whole(i: number) { this.wait.delete(i); const cx = i % this.cols, cy = Math.floor(i / this.cols), { width: w, height: h } = this.t, ax = cx * C - PAD, ay = cy * C - PAD; for (const _ of this.paint(cx, cy, ax, ay, Math.min(w, (cx + 1) * C) + PAD - ax, Math.min(h, (cy + 1) * C) + PAD - ay)); }
  show(cam: Phaser.Cameras.Scene2D.Camera) {
    if (this.struck) this.struck = false; // the frame of the blast itself has enough to do
    else if (this.jobs.length) this.work(Phaser.Math.Clamp(this.scene.game.loop.delta * 0.3, SPARE, 9));
    if (!this.wait.size) return;
    const W = cam.width / cam.zoom / 2 + 60, H = cam.height / cam.zoom / 2 + 60, mx = cam.scrollX + cam.width / 2, my = cam.scrollY + cam.height / 2; let next = -1, best = Infinity, seen = false;
    for (const i of [...this.wait]) {
      const x = (i % this.cols) * C, y = Math.floor(i / this.cols) * C;
      if (x < mx + W && x + C > mx - W && y < my + H && y + C > my - H) { this.whole(i); seen = true; } else { const d = Math.hypot(x + C / 2 - mx, y + C / 2 - my); if (d < best) { best = d; next = i; } }
    }
    if (!seen && next >= 0 && ++this.rest % 3 === 0 && this.trim(mx, my, KEEP - 1, best + C)) this.whole(next);
    else if (seen) this.trim(mx, my, KEEP, Math.max(W, H));
  }
  /** Gives back textures further than `min` from the camera until `max` are left. False when that is not possible. */
  private trim(mx: number, my: number, max: number, min: number) {
    for (let live = this.chunks.reduce((n, c) => n + (c ? 1 : 0), 0); live > max; live--) {
      let far = -1, d = min; this.chunks.forEach((c, i) => { const q = c ? Math.hypot(c.img.x + C / 2 - mx, c.img.y + C / 2 - my) : 0; if (q > d) { d = q; far = i; } });
      if (far < 0) return false;
      const c = this.chunks[far]!; c.img.destroy(); this.scene.textures.remove(c.tex); this.chunks[far] = null; this.wait.add(far);
    }
    return true;
  }

  replace(t: Terrain) { this.settle(); this.jobs = []; this.t = t; this.all(); }

  /** What is left to do after blasts, in their order: first the burn marks, then the pictures. Collisions never wait for it, they read the mask. */
  private jobs: { burn: Generator<void> | null; paint: Generator<void> }[] = [];
  private struck = false;
  /** Goes on with it for some ms. A slow device gives more of its longer frames, so the crater is there while the blast still covers it. */
  private work(ms: number) {
    for (const end = performance.now() + ms; this.jobs.length && performance.now() < end;) { const j = this.jobs[0]; if (j.burn) { if (j.burn.next().done) j.burn = null; } else if (j.paint.next().done) this.jobs.shift(); }
  }
  /** Call before the ground changes: burn marks are worked out on the ground that their own blast left. */
  settle() { for (const j of this.jobs) if (j.burn) { while (!j.burn.next().done); j.burn = null; } }
  finish() { this.work(Infinity); }

  scorch(op: CarveOp, gone: Rect[] = []) {
    const { width: w, height: h } = this.t, x2 = op.x2 ?? op.x, y2 = op.y2 ?? op.y, first = this.scene.game.loop.frame === this.born;
    const band = op.k === 'dig' ? 7 : 13 + op.r * 0.24, reach = op.r * 1.1 + Math.max(band, 24);
    const x0 = Math.max(0, Math.floor(Math.min(op.x, x2) - reach)), x1 = Math.min(w, Math.ceil(Math.max(op.x, x2) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(op.y, y2) - reach)), y1 = Math.min(h, Math.ceil(Math.max(op.y, y2) + reach));
    const glow = (!op.k || op.k === 'burn') && op.r > 14 && !first, self = this;
    this.jobs.push({
      burn: (function* () { for (let y = y0; y < y1; y += ROWS) { self.char(op, x0, x1, y, Math.min(y1, y + ROWS), band); yield; } })(),
      paint: (function* () { yield* self.repaint({ x: x0 - B, y: y0 - B - AIR, w: x1 - x0 + 2 * B, h: y1 - y0 + 2 * B + AIR }, { x: op.x, y: op.y, x2, y2, r: reach + B + AIR }); if (glow) yield* self.glow(x0, y0, x1 - x0, y1 - y0); })(),
    });
    for (const g of gone) this.jobs.push({ burn: null, paint: this.repaint({ x: g.x - B, y: g.y - B - AIR, w: g.w + 2 * B, h: g.h + 2 * B + 2 * AIR }, { x: g.x + g.w / 2, y: g.y + g.h / 2, x2: g.x + g.w / 2, y2: g.y + g.h / 2, r: Math.hypot(g.w, g.h) / 2 + 2 * (B + AIR) }) });
    this.struck = !first; if (first) this.finish();
  }
  /** Burn marks, daylight and the walls of caves in the rows `y0` to `y1` around a blast. */
  private char(op: CarveOp, x0: number, x1: number, y0: number, y1: number, band: number) {
    const { width: w, mask } = this.t, { wall, edge, burn } = this, x2 = op.x2 ?? op.x, y2 = op.y2 ?? op.y, n = noise(), heat = op.k === 'dig' ? 100 : op.k === 'ice' ? 1 : 240;
    const dx = x2 - op.x, dy = y2 - op.y, l2 = dx * dx + dy * dy;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x; if (!mask[i] && !wall[i]) continue;
      const k = l2 ? Math.min(1, Math.max(0, ((x - op.x) * dx + (y - op.y) * dy) / l2)) : 0, ex = x - op.x - dx * k, ey = y - op.y - dy * k, d = Math.sqrt(ex * ex + ey * ey) - op.r * 0.95; if (d > band * 1.35 && d > 26 && mask[i]) continue;
      if (!mask[i]) { wall[i] = Math.min(wall[i], WALL - 20 + Math.max(0, d) * 7); continue; }
      // daylight reaches into the new wall
      if (d < 26) edge[i] = Math.min(edge[i], Math.max(0, d) * 6 + 40);
      const v = 1.35 - d / band - n[((y * 2) & 511) * N + ((x * 2) & 511)] / 420;
      if (v > 0) burn[i] = Math.max(burn[i], op.k === 'ice' ? 1 : 2 + Math.min(1, v) * heat);
    }
  }
  /** The fresh rim glows for a moment. One small picture that fades out; the ground itself is painted only once. */
  private *glow(x0: number, y0: number, w: number, h: number) {
    for (const g of [...this.glows]) if (g.x < x0 + w && g.x + g.displayWidth > x0 && g.y < y0 + h && g.y + g.displayHeight > y0) this.cool(g);
    const W = w >> 1, H = h >> 1, { mask, width } = this.t; if (W < 4 || H < 4) return;
    const key = `ember-${this.serial++}`, tex = this.scene.textures.createCanvas(key, W, H)!, c = tex.getContext(), data = c.createImageData(W, H), o = data.data, n = noise();
    const air = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < this.t.height && !mask[y * width + x];
    for (let j = 0; j < H; j++) { if (j % ROWS === 0) yield; for (let i = 0; i < W; i++) {
      const x = x0 + i * 2, y = y0 + j * 2, k = y * width + x; if (!mask[k] || this.burn[k] < 120) continue;
      const a = air(x - 3, y) || air(x + 3, y) || air(x, y - 3) || air(x, y + 3), b = a || air(x - 7, y) || air(x + 7, y) || air(x, y - 7) || air(x, y + 7); if (!b) continue;
      const q = n[((y * 3) & 511) * N + ((x * 3) & 511)] / 255, v = Math.max(0, (q - 0.34) * 2.6) * (a ? 1 : 0.15), e = (j * W + i) * 4;
      o[e] = 255; o[e + 1] = 70 + 130 * Math.min(1, v * v); o[e + 2] = 20 + 40 * v; o[e + 3] = 255 * Math.min(1, v);
    } }
    yield;
    c.putImageData(data, 0, 0); tex.refresh();
    const g = this.scene.add.image(x0, y0, key).setOrigin(0).setScale(2).setDepth(0.5).setBlendMode(Phaser.BlendModes.ADD); this.glows.push(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 2600, ease: 'Quad.In', onComplete: () => this.cool(g) });
  }
  private cool(g: Phaser.GameObjects.Image) { const i = this.glows.indexOf(g); if (i < 0) return; this.glows.splice(i, 1); this.scene.tweens.killTweensOf(g); const key = g.texture.key; g.destroy(); this.scene.textures.remove(key); }

  /** Height above (-) or below (+) the top of the bed rock. */
  private bed(i: number) { return this.rise[i] / 16; }
  /** One cell on the line between soil and bed rock, drawn as a clean edge with a shadow above and a lit lip below it. */
  private seam(out: Uint8ClampedArray, o: number, row: number, t: number, mi: number, x: number, y: number, d: number, mr: number, mg: number, mb: number) {
    const { width: w, height: h, mask } = this.t, { soil, rock } = this.pal, at = (i: number, a: number, b: number) => (a >= 0 && a < w && b >= 0 && b < h && mask[i] ? this.bed(i) : d);
    let gx = (at(mi + 1, x + 1, y) - at(mi - 1, x - 1, y)) / 2, gy = (at(mi + w, x, y + 1) - at(mi - w, x, y - 1)) / 2; gx = Phaser.Math.Clamp(gx, -3, 3); gy = Phaser.Math.Clamp(gy, -3, 3);
    const g = Math.max(0.6, Math.sqrt(gx * gx + gy * gy));
    for (let k = 0; k < 4; k++) {
      const sx = k & 1, sy = k >> 1, a = t + sy * TN * 4 + sx * 4, q = o + sy * row + sx * 4, s = (d + (sx - 0.5) * gx * 0.5 + (sy - 0.5) * gy * 0.5) / g, f = s <= -0.25 ? 0 : s >= 0.25 ? 1 : s * 2 + 0.5, up = s > -2.6 ? 0.66 : 1, lo = s < 1.3 ? 1.34 : 1;
      out[q] = (soil[a] * up * (1 - f) + rock[a] * lo * f) * mr; out[q + 1] = (soil[a + 1] * up * (1 - f) + rock[a + 1] * lo * f) * mg; out[q + 2] = (soil[a + 2] * up * (1 - f) + rock[a + 2] * lo * f) * mb; out[q + 3] = 255;
    }
  }

  private *repaint(r: Rect, round: Round) {
    const { width: w, height: h } = this.t, todo: [number, number, number, number, number, number, number][] = [];
    const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(w, r.x + r.w), y1 = Math.min(h, r.y + r.h);
    for (let cy = Math.floor(y0 / C); cy * C < y1; cy++) for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) {
      // one extra pixel around each chunk hides filtering seams
      const ax = Math.max(x0 - PAD, cx * C - PAD), ay = Math.max(y0 - PAD, cy * C - PAD), bx = Math.min(x1 + PAD, (cx + 1) * C + PAD), by = Math.min(y1 + PAD, (cy + 1) * C + PAD);
      if (bx > ax && by > ay) todo.push([Math.hypot((ax + bx) / 2 - round.x, (ay + by) / 2 - round.y), cx, cy, ax, ay, bx - ax, by - ay]); // a crater past the border leaves nothing to paint
    }
    todo.sort((a, b) => a[0] - b[0]); // from the middle of the blast outwards
    for (const [, cx, cy, ax, ay, bw, bh] of todo) if (!this.wait.has(cy * this.cols + cx)) yield* this.paint(cx, cy, ax, ay, bw, bh, round); // one that waits comes with its first picture
  }

  /** `round` leaves out the corners of the rectangle around a crater, where nothing has changed. */
  private *paint(cx: number, cy: number, x0: number, y0: number, w: number, h: number, round?: Round) {
    const idx = cy * this.cols + cx;
    const ch = this.chunks[idx]; let fresh: HTMLCanvasElement | null = null;
    const { mask, width: W, height: H } = this.t, { cap, wall: rear } = this;
    if (!ch) {
      let any = false;
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + h) && !any; y += 1) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) if (mask[y * W + x] || cap[y * W + x] || rear[y * W + x]) { any = true; break; }
      if (!any) return;
      const key = `chunk-${idx}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      fresh = document.createElement('canvas'); fresh.width = fresh.height = EDGE;
    }
    // the outline, smoothed twice: its slope says which way a cut face looks, its value how close the edge is
    const desk = round ? (bitByBit ??= bench()) : (atOnce ??= bench()), { loc, sa, sb, sc, field, data } = desk, S = w + 2 * B, T = h + 2 * B;
    for (let j = 0; j < T; j++) { const y = y0 - B + j, o = j * S; if (y < 0) { loc.fill(0, o, o + S); continue; } const yy = Math.min(y, H - 1) * W; for (let i = 0; i < S; i++) { const x = x0 - B + i; loc[o + i] = x < 0 || x >= W ? 0 : mask[yy + x] ? 1 : 0; } }
    yield; across(loc, sa, 4, S, T); down(sa, sb, 4, S, T); yield; across(sb, sa, 4, S, T); down(sa, sb, 4, S, T); yield;
    across(loc, sa, 2, S, T); down(sa, sc, 2, S, T); yield; across(sc, sa, 2, S, T); down(sa, sc, 2, S, T); yield;
    // the painted outline: strongly smoothed along straight runs, where the mask has steps, and hardly at corners, so it stays within a pixel of the mask
    for (let j = 3; j < T - 3; j++) for (let p = j * S + 3, end = p + S - 6; p < end; p++) {
      const v = sb[p]; if (v === 0 || v === FULL) { field[p] = v ? 1 : 0; continue; }
      const gx = sb[p + 2] - sb[p - 2], gy = sb[p + 2 * S] - sb[p - 2 * S], k = (Math.sqrt(gx * gx + gy * gy) / FULL - 0.24) * 8, f = sc[p] / FINE;
      field[p] = k <= 0 ? f : k >= 1 ? v / FULL : f + (v / FULL - f) * k;
    }
    yield;
    const blocks = this.blocks.filter((b) => b.kind !== 'cave' && b.x < x0 + w && b.x + b.w > x0 && b.y < y0 + h && b.y + b.h > y0);
    data.data.fill(0, 0, h * D * EDGE * 4);
    // the marks of this rectangle, drawn as vectors over nothing and then laid on the tile below
    const here = this.marks.filter((k) => k.x0 < x0 + w && k.x1 > x0 && k.y0 < y0 + h && k.y1 > y0); let over: Uint8ClampedArray | null = null, deepIn: Uint8ClampedArray | null = null;
    const draw = (list: Mark[]) => { if (!sheet) { const s = document.createElement('canvas'); s.width = s.height = EDGE; sheet = s.getContext('2d', { willReadFrequently: true })!; } sheet.setTransform(1, 0, 0, 1, 0, 0); sheet.clearRect(0, 0, w * D, h * D); sheet.setTransform(D, 0, 0, D, -x0 * D, -y0 * D); for (const k of list) k.draw(sheet); return sheet.getImageData(0, 0, w * D, h * D).data; };
    const dim = this.inside.filter((k) => k.x0 < x0 + w && k.x1 > x0 && k.y0 < y0 + h && k.y1 > y0); if (dim.length) { deepIn = draw(dim); yield; }
    if (here.length) { over = draw(here); yield; }
    const band = 16, from = Math.max(0, -x0), to = Math.min(w, W - x0), spans: [number, number][] = [];
    for (let j = 0; j < h; j += band) {
      let a = from, b = to;
      if (round) { // a band never needs more than the circles around both ends reach
        const m = Phaser.Math.Clamp((round.y + round.y2) / 2, y0 + j, y0 + j + band), half = Math.abs(round.y2 - round.y) / 2, dy = Math.max(0, Math.abs(m - (round.y + round.y2) / 2) - half), q = Math.sqrt(Math.max(0, round.r * round.r - dy * dy));
        a = Math.max(a, Math.floor(Math.min(round.x, round.x2) - q) - x0); b = Math.min(b, Math.ceil(Math.max(round.x, round.x2) + q) - x0);
      }
      spans.push([a, b]);
    }
    for (let j = 0; j < h; j += ROWS) { this.lines(desk, x0, y0, w, j, Math.min(h, j + ROWS), spans, band, blocks, over, deepIn); yield; }
    if (ch && this.chunks[idx] !== ch) return; // given back in the meantime: it is painted anew when it is seen again
    const c = ch ? ch.tex.getContext() : fresh!.getContext('2d')!, px = (x0 - (cx * C - PAD)) * D, py = (y0 - (cy * C - PAD)) * D;
    if (!round) c.putImageData(data, px, py, 0, 0, w * D, h * D); else spans.forEach(([a, b], k) => { if (b > a) c.putImageData(data, px, py, a * D, k * band * D, (b - a) * D, Math.min(band, h - k * band) * D); });
    if (ch) { ch.tex.refresh(); return; }
    // a new chunk becomes a texture after it is painted, so it is uploaded once
    const key = `chunk-${idx}`, tex = this.scene.textures.addCanvas(key, fresh!)!, img = this.scene.add.image(cx * C - PAD, cy * C - PAD, key).setOrigin(0).setScale(1 / D).setDepth(0);
    this.chunks[idx] = { tex, img }; img.setCrop(PAD * D, PAD * D, C * D, C * D);
  }
  private lines({ loc, sb, field, data }: ReturnType<typeof bench>, x0: number, y0: number, w: number, from: number, to: number, spans: [number, number][], band: number, blocks: Block[], over: Uint8ClampedArray | null, deepIn: Uint8ClampedArray | null) {
    const { mask, width: W, height: H } = this.t, { cap, edge, rise: bed, burn, along, wall: rear, pal, piers } = this, S = w + 2 * B, mixed = new Uint8ClampedArray(16), wide = w * D * 4;
    const out = data.data, row = EDGE * 4, { soil, rock, look } = pal, [sr, sg, sbl] = pal.shade, n = noise(), burnC = pal.burn, capPx = pal.cap, lava = pal.lava;
    for (let j = from; j < to; j++) for (let i = spans[(j / band) | 0][0], stop = spans[(j / band) | 0][1]; i < stop; i++) {
      const x = x0 + i, y = y0 + j; if (y < 0 || y >= H) continue;
      const mi = y * W + x, m = mask[mi], p = (j + B) * S + i + B, o = j * D * row + i * D * 4, line = cap[mi], sum = sb[p];
      if (!m && !line && !sum && !rear[mi]) continue;
      const inner = m && sum === FULL, t0 = ((y & 511) * TN + (x & 511)) * D * 4;
      const si = m ? mi : loc[p + S] ? mi + W : loc[p + 1] ? mi + 1 : loc[p - 1] ? mi - 1 : loc[p - S] ? mi - W : mi, burnt = burn[si], e = edge[si];
      let mat = m || mask[si] || 1, src = rock, t = t0, mr = 1, mg = 1, mb = 1, wall = false, border = false, shadow = 1, rise = 0;
      if (mat === 3 && deepIn && piers.length && burnt < 2 && piers.some((q) => y >= q.y + 70 && inPier(q, x, y))) { // the feet of the arch are one with the pier behind them
        for (let k = 0; k < 4; k++) { const z = (j * D + (k >> 1)) * wide + (i * D + (k & 1)) * 4, q = o + (k >> 1) * row + (k & 1) * 4; for (let c = 0; c < 4; c++) out[q + c] = deepIn[z + c]; } continue;
      }
      const crumb = n[((y * 3) & 511) * N + ((x * 3) & 511)];
      if (mat === 3 && sum === FULL && y > 8) { // earth laps over buried masonry in a wavy line with a thin shadow
        const s = mi + ((n[((y * 2) & 511) * N + ((x >> 1) & 511)] - 128) >> 4), up = s - ((n[((x * 2) & 511) * N + ((y >> 1) & 511)] >> 4) - 4) * W, q = mask[s - 2], q2 = mask[s + 2], q3 = mask[up];
        if (q && q < 3) mat = q; else if (q2 && q2 < 3) mat = q2; else if (q3 && q3 < 3) mat = q3; else { const a = mask[s - 4], b = mask[s + 4], c = mask[up - 2 * W]; shadow = (a && a < 3) || (b && b < 3) || (c && c < 3) ? 0.62 : 1; }
      }
      if (mat === 3) {
        wall = true; src = pal.span ?? pal.stone ?? rock; if (pal.stone) [mr, mg, mb] = look.stone; mr *= shadow; mg *= shadow; mb *= shadow;
        for (let k = blocks.length - 1; k >= 0; k--) {
          const b = blocks[k], bx = x - b.x, by = y - b.y; if (bx < 0 || by < 0 || bx >= b.w || by >= b.h) continue;
          if (b.kind === 'house' && pal.house) {
            // a face torn open shows bare concrete, whole faces show windows
            if (by < b.h - 14 && (sum > 0.88 * FULL || bx < 8 || bx > b.w - 9 || by < 8)) { src = pal.house; t = ((by < 13 ? 480 + by : (by + (b.seed % 10) * 48) % 480) * TN + ((bx + (b.seed % 8) * 64) & 511)) * D * 4; }
          } else if (b.kind === 'span') t = (((by + b.seed * 87) & 511) * TN + ((bx + b.seed * 140) & 511)) * D * 4;
          break;
        }
      } else {
        const d = bed[si] / 16; mr = mg = mb = 1;
        if (mat === 4 && pal.ice) src = pal.ice; else { if (d < 0) src = soil; border = d > -9 && d < 6; rise = d; }
      }
      const ee = wall ? 20 + (e >> 2) : e; mr *= sr[ee]; mg *= sg[ee]; mb *= sbl[ee];
      if (border && inner && burnt < 2 && (line === 0 || line > LOW)) { this.seam(out, o, row, t, mi, x, y, rise, mr, mg, mb); continue; }
      let line2 = TN * 4; // bytes to the second row of this cell in `src`
      if (over && !wall) {
        const v = j * D * wide + i * D * 4;
        if (over[v + 3] | over[v + 7] | over[v + wide + 3] | over[v + wide + 7]) {
          for (let k = 0; k < 4; k++) { const z = v + (k >> 1) * wide + (k & 1) * 4, a = t + (k >> 1) * TN * 4 + (k & 1) * 4, f = over[z + 3] / 255; for (let q = 0; q < 3; q++) mixed[k * 4 + q] = src[a + q] + (over[z + q] - src[a + q]) * f; }
          src = mixed; t = 0; line2 = 8;
        }
      }
      const deep = lava ? (y - H * 0.7) / (H * 0.24) : 0, capped = line > 0 && line <= LOW, bq = burnt > 1 ? Math.min(0.78, (burnt / 255) * (0.62 + crumb / 700)) : 0;
      if (inner && !capped) { // most of the ground: the picture times its shade, plus the colour of burns, frost or lava light
        let ar = 0, ag = 0, ab = 0; if (deep > 0) { const k = deep * deep * 0.06; ar = 215 * k; ag = 74 * k; ab = 16 * k; }
        if (bq) { const k = 1 - bq * 0.84; mr *= k; mg *= k; mb *= k; ar = ar * k + burnC[0] * bq; ag = ag * k + burnC[1] * bq; ab = ab * k + burnC[2] * bq; } else if (burnt) { mr *= 0.6; mg *= 0.6; mb *= 0.6; ar = 76; ag = 90; ab = 98; }
        for (let q = o, a = t, r = 0; r < 2; r++, q += row, a += line2) for (let k = 0; k < 8; k += 4) {
          const R = src[a + k], hot = lava && R > 140 && R - src[a + k + 2] > 95; // glowing veins keep their own light
          out[q + k] = (hot ? R : R * mr) + ar; out[q + k + 1] = src[a + k + 1] * (hot ? 1 : mg) + ag; out[q + k + 2] = src[a + k + 2] * (hot ? 1 : mb) + ab; out[q + k + 3] = 255;
        }
        continue;
      }
      const f0 = field[p], fx = (field[p + 1] - field[p - 1]) / 2, fy = (field[p + S] - field[p - S]) / 2, g = inner ? 1 : Math.max(0.05, Math.sqrt(fx * fx + fy * fy));
      // light on the cut faces: warm from the upper left, dark underneath
      const lit = inner ? 0 : (fx * 0.62 + fy * 0.78) / g, back = rear[mi], bx = back ? (rear[mi + 1] - rear[mi - 1]) / 4 : 0, by = back ? (rear[mi + W] - rear[mi - W]) / 4 : 0, turf = capped && burnt < 40 + crumb * 0.6 && (line > SKY ? m : 1), u = along[x] & (TN - 1);
      const blade = turf && line <= SKY ? mi + (((SKY - line) >> 3) + 3) * W : mi, grass = turf && (mask[blade] || mask[mi + W]) && burn[blade] < 40 + crumb * 0.6;
      const nl = grass ? cap[mi - 1] : 0, nr = grass ? cap[mi + 1] : 0;
      let glowR = 0; if (deep > 0) glowR = deep * deep * ((1 - sum / FULL) * 1.5 + Math.max(0, -lit) * 0.7 + 0.06); // the lava lights the walls from below
      for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
        const q = o + sy * row + sx * 4, a = t + sy * line2 + sx * 4; let s = 9, al = 1;
        if (!inner) {
          const px = sx ? p + 1 : p - 1, py = sy ? S : -S;
          s = (f0 * 0.5625 + (field[px] + field[p + py]) * 0.1875 + field[px + py] * 0.0625 - 0.5) / g; al = s * 2 + 0.5; al = al < 0 ? 0 : al > 1 ? 1 : al; // one canvas pixel of anti-aliasing
        }
        let r = 0, gr = 0, bl = 0;
        if (al > 0) {
          r = src[a]; gr = src[a + 1]; bl = src[a + 2];
          if (s < 2.2 || !(lava && !wall && r > 140 && r - bl > 95)) {
            // a dark contour that cuts the ground out of the scenery, then a lit or a shaded plane with a clear edge
            const l = s > 7 ? 1 : s < 2.2 ? (lit > 0.35 ? 0.55 : 0.32) : lit > 0.25 ? (s < 6 ? 1 + (wall ? 0.16 : 0.24) * lit * look.edge : 1) : lit < -0.25 && s < 7 ? 1 + 0.24 * lit : 1;
            r *= mr * l; gr *= mg * l; bl *= mb * (l > 1 ? 1 + (l - 1) * 0.7 : 1 + (l - 1) * 0.85);
          }
          if (glowR) { r += 215 * glowR; gr += 74 * glowR; bl += 16 * glowR; }
          if (bq) { const k = s < 3 && lit > 0 ? 1.5 : 1; r += (burnC[0] * k + r * 0.16 - r) * bq; gr += (burnC[1] * k + gr * 0.16 - gr) * bq; bl += (burnC[2] * k + bl * 0.16 - bl) * bq; }
          else if (burnt) { r += (190 - r) * 0.4; gr += (225 - gr) * 0.4; bl += (245 - bl) * 0.4; } // frost
        }
        if (back && al < 1) { const e = back - WALL + (m ? 40 : Phaser.Math.Clamp((sx - 0.5) * bx + (sy - 0.5) * by, -7, 7)), ba = e < 0 ? 0 : e > 3.5 ? 1 : e / 3.5, k = (1 - al) * (e < 14 ? 0.32 : e < 26 ? 1.2 : sum > 0.1 * FULL ? 0.72 : 1), all = al + ba * (1 - al), pic = deepIn && deepIn[(j * D + sy) * wide + (i * D + sx) * 4 + 3] > 250 ? deepIn : null, b0 = pic ? (j * D + sy) * wide + (i * D + sx) * 4 : t0 + sy * TN * 4 + sx * 4, from = pic ?? rock, [dr, dg, db] = pic ? LIT : look.deep;
          r = (r * al + from[b0] * k * dr * ba) / all; gr = (gr * al + from[b0 + 1] * k * dg * ba) / all; bl = (bl * al + from[b0 + 2] * k * db * ba) / all; al = all; }
        if (grass) {
          const near = sx ? nr : nl, l = (line + (near && near <= LOW && Math.abs(near - line) < 40 ? (near - line) / 4 : 0) - 1 + sy * 4) >> 2;
          if (l < CAP * D) { const k = (l * TN + ((u + sx) & (TN - 1))) * 4, ca = capPx[k + 3] / 255; if (ca > 0) { const all = ca + al * (1 - ca), w1 = ca / all; r += (capPx[k] - r) * w1; gr += (capPx[k + 1] - gr) * w1; bl += (capPx[k + 2] - bl) * w1; al = all; } }
        }
        if (al > 0) { out[q] = r; out[q + 1] = gr; out[q + 2] = bl; out[q + 3] = al * 255; }
      }
    }
  }
}
