import Phaser from 'phaser';
import { rgb, THEMES } from '@tl/assets';
import { art, GROUND, pixels, tilesOf } from './art';
import type { MapId } from '@tl/shared';
import { noise2, type Block, type CarveOp, type Rect, type Terrain } from '@tl/physics';

const C = 256, PAD = 1;
/** The rendered strip of grass, snow or dust: its height, and how much of it stands above the ground. */
const CAP = 48, AIR = 16;
/** How far from open air the ground keeps getting darker, px. */
const REACH = 170;
/** Border that the smoothing of the outline needs around a repainted rectangle. */
const B = 10, R = 4, FULL = (2 * R + 1) ** 4;
const N = 512;
const BACK = 100;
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
/** Two-pass chamfer distance to the nearest empty cell, 0..255 for 0..REACH px. */
function distance(mask: Uint8Array, w: number, h: number) {
  const M = REACH * 3, d = new Uint16Array(w * h), out = new Uint8Array(w * h); // 3 units = 1 px straight, 4 = diagonal
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { let v = M; if (y) { v = Math.min(v, d[i - w] + 3); if (x) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } if (x) v = Math.min(v, d[i - 1] + 3); d[i] = v; }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (mask[i]) { let v = d[i]; if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x) v = Math.min(v, d[i + w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); } if (x < w - 1) v = Math.min(v, d[i + 1] + 3); d[i] = v; out[i] = (v * 255) / M; }
  return out;
}
/** Colour of the deep shadow inside the ground, and the tint of the neutral masonry. */
const LOOK: Record<MapId, { deep: [number, number, number]; stone: [number, number, number]; edge: number }> = {
  GREEN_VALLEY: { deep: [0.2, 0.22, 0.3], stone: [0.98, 0.96, 0.84], edge: 1 },
  DESERT_WAR: { deep: [0.27, 0.21, 0.26], stone: [1.36, 1.02, 0.66], edge: 1 },
  FROZEN_MOUNTAIN: { deep: [0.2, 0.25, 0.33], stone: [0.9, 1, 1.1], edge: 0.8 },
  VOLCANO_ISLAND: { deep: [0.3, 0.2, 0.24], stone: [1, 1, 1], edge: 1.25 },
  DESTROYED_CITY: { deep: [0.24, 0.23, 0.29], stone: [1, 1, 1], edge: 1 },
  MOON_BASE: { deep: [0.16, 0.17, 0.25], stone: [1, 1, 1], edge: 1 },
};
const loc = new Uint8Array((C + 2 * B + 2) ** 2), sa = new Uint16Array(loc.length), sb = new Uint16Array(loc.length);
/** Running sum of 2R+1 cells; `step` walks along a line, `next` to the following line. */
function box(src: Uint8Array | Uint16Array, dst: Uint16Array, lines: number, len: number, step: number, next: number) {
  for (let l = 0; l < lines; l++) {
    // the outer R cells keep a rough value: they are only margin
    let o = l * next, s = 0; for (let i = 0; i <= 2 * R; i++) s += src[o + i * step];
    for (let i = 0; i < R; i++, o += step) dst[o] = s;
    const ahead = (R + 1) * step, behind = R * step;
    for (let i = R; i < len - R - 1; i++, o += step) { dst[o] = s; s += src[o + ahead] - src[o - behind]; }
    for (let i = 0; i <= R; i++, o += step) dst[o] = s;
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
  private depth: Uint8Array; // depth below the original surface; bare rock starts deep
  private burn: Uint8Array;
  private cap: Uint8Array; // line of the cap strip that covers this cell (1..CAP), 0 = none; from BACK on: darkness of the wall at the back of a cave
  private along: Uint16Array; // distance along the slope, so the strip is not stretched on hillsides
  private pal; private t: Terrain; private blocks: Block[]; private born: number; private glows: Phaser.GameObjects.Image[] = []; private serial = 0;
  constructor(private scene: Phaser.Scene, terrain: Terrain, map: MapId, pristine: Terrain) {
    this.t = terrain; this.blocks = pristine.blocks; this.born = scene.game.loop.frame;
    const { width: w, height: h } = terrain, pm = pristine.mask, city = map === 'DESTROYED_CITY';
    this.cols = Math.ceil(w / C); this.rows = Math.ceil(h / C);
    this.edge = distance(pm, w, h); this.burn = new Uint8Array(w * h); this.cap = new Uint8Array(w * h); this.along = new Uint16Array(w);
    const depth = new Uint8Array(w * h), caves = this.blocks.filter((b) => b.kind === 'cave');
    /** Height of the surface near (x, y), at most 16 px up or down. */
    const surf = (x: number, y: number) => { if (x < 0 || x >= w) return y; for (let k = Math.max(0, y - 16); k < Math.min(h, y + 16); k++) if (pm[k * w + x]) return k; return y + 16; };
    for (let x = 0, run = 0; x < w; x++) {
      let d = 0, ceil = -9999, cos = 1, rowed = false, dark = 0, first = true, rocky = false;
      for (let y = 0, i = x; y < h; y++, i += w) {
        const m = pm[i];
        if (!m) { if (d) { d = 0; ceil = y; } continue; }
        if (!d) {
          const slope = (surf(x + 6, y) - surf(x - 6, y)) / 12, gap = y - ceil; cos = 1 / Math.sqrt(1 + slope * slope);
          // no turf in caves, on walls and on masonry; thin on steep faces
          const inner = !first && gap < 900 && caves.some((b) => x >= b.x && x < b.x + b.w && y > b.y && y < b.y + b.h + 40), ledge = !first && !inner && y > h * 0.765; // a ledge low in a cliff is bare rock
          rowed = !ledge && gap > 45 && cos > 0.42 && (m !== 3 || (city && this.blocks.some((b) => b.kind === 'span' && b.seed === 0 && x >= b.x && x < b.x + b.w && Math.abs(y - b.y) < 6)));
          dark = gap < 170 ? 130 * (1 - gap / 170) : 0;
          if (first) { run += 1 / Math.max(0.5, cos); this.along[x] = run; first = false; }
          if (rowed && gap > 58) for (let k = 1; k <= Math.min(AIR, y) && !pm[i - k * w]; k++) this.cap[i - k * w] = AIR + 1 - k;
          rocky = ledge || (m === 2 && gap > 900); d = rocky ? 130 : 0;
          if (gap < 130 && caves.length && caves.some((b) => x >= b.x && x < b.x + b.w && y > b.y && ceil < b.y + b.h)) for (let k = 1; k <= gap; k++) this.cap[i - k * w] = BACK + 1;
          cos /= Math.min(1, (cos - 0.3) / 0.35) * Math.min(1, (gap - 36) / 30);
        }
        if (rocky && m !== 2 && y < h * 0.765) { rocky = false; d = 0; rowed = false; } // the foot of a rock, standing in soil
        d = Math.min(255, d + 1); depth[i] = d;
        const dd = rocky ? d - 130 : d, q = AIR + 1 + Math.floor((dd - 1) * cos);
        if (rowed && q <= CAP) this.cap[i] = q;
        if (dark && dd < 44) this.edge[i] = Math.max(this.edge[i], dark * (1 - dd / 44)); // shade under an overhang
      }
    }
    // the back of a cave comes out of the dark over some distance from its mouth
    const worn = noise(); // its rim is bent and worn, not a straight curtain
    if (caves.length) for (let y = 0; y < h; y++) for (const s of [1, -1]) { const from = -1 - worn[((y >> 1) & 511) * N + 60 + 40 * s] * 1.1 - worn[((y * 2) & 511) * N + 200] * 0.12; for (let k = 0, v = 0; k < w; k++) { const x = s > 0 ? k : w - 1 - k, i = y * w + x; if (this.cap[i] > BACK) { v = v ? Math.min(150, v + 7) : from; const q = Math.max(1, v); this.cap[i] = BACK + (s > 0 ? q : Math.min(q, this.cap[i] - BACK)); } else v = pm[i] ? 150 : 0; } }
    // blend sideways, so the foot of a rock does not end in a straight line
    this.depth = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0, n = 0; for (let x = -16; x < w; x++) { const a = x + 16, b = x - 17; if (a < w && depth[o + a]) { s += depth[o + a]; n++; } if (b >= 0 && depth[o + b]) { s -= depth[o + b]; n--; } if (x >= 0 && depth[o + x]) this.depth[o + x] = s / n; } }
    const tile = (n: string) => pixels(n).data, names = tilesOf(map), extra = (n: string) => (names.includes(n) ? tile(n) : null);
    const cap = document.createElement('canvas'); cap.width = N; cap.height = CAP; const cc = cap.getContext('2d', { willReadFrequently: true })!; cc.imageSmoothingQuality = 'high'; cc.drawImage(art(`cap-${map}`), 0, 0, N, CAP);
    const look = LOOK[map], shade = [0, 1, 2].map((c) => Float32Array.from({ length: 256 }, (_, e) => { const k = e / 255, q = 1 - (1 - k) ** 1.7; return 1.06 + (look.deep[c] - 1.06) * q; }));
    this.pal = { cap: cc.getImageData(0, 0, N, CAP).data, soil: tile(names[0]), rock: tile(names[1]), stone: extra('tile-brick'), house: extra('tile-CITY_house'), span: extra('tile-CITY_span'), ice: extra('tile-ice'), burn: rgb(THEMES[map].terrain.burn), lava: GROUND[map] === 'VOLCANO', shade, look };
    this.all();
  }
  destroy() { for (const c of this.chunks) if (c) { c.img.destroy(); this.scene.textures.remove(c.tex); } for (const g of [...this.glows]) this.cool(g); this.chunks = []; }

  /** Only the chunks in the picture are drawn. */
  cull(x0: number, y0: number, x1: number, y1: number) { for (const c of this.chunks) if (c) { const { x, y } = c.img; c.img.visible = x < x1 && y < y1 && x + C + 2 > x0 && y + C + 2 > y0; } }

  /** Chunks that still wait for their first picture. What the camera sees is painted at once, the rest one by one in the following frames. */
  private wait = new Set<number>(); private rest = 0;
  private all() { for (let i = 0; i < this.cols * this.rows; i++) this.wait.add(i); }
  private whole(i: number) { this.wait.delete(i); const cx = i % this.cols, cy = Math.floor(i / this.cols), { width: w, height: h } = this.t, ax = cx * C - PAD, ay = cy * C - PAD; this.paint(cx, cy, ax, ay, Math.min(w, (cx + 1) * C) + PAD - ax, Math.min(h, (cy + 1) * C) + PAD - ay); }
  show(cam: Phaser.Cameras.Scene2D.Camera) {
    if (!this.wait.size) return;
    const W = cam.width / cam.zoom / 2 + 60, H = cam.height / cam.zoom / 2 + 60, mx = cam.scrollX + cam.width / 2, my = cam.scrollY + cam.height / 2; let next = -1, best = Infinity, seen = false;
    for (const i of [...this.wait]) {
      const x = (i % this.cols) * C, y = Math.floor(i / this.cols) * C;
      if (x < mx + W && x + C > mx - W && y < my + H && y + C > my - H) { this.whole(i); seen = true; } else { const d = Math.hypot(x + C / 2 - mx, y + C / 2 - my); if (d < best) { best = d; next = i; } }
    }
    if (!seen && next >= 0 && ++this.rest % 3 === 0) this.whole(next);
  }

  replace(t: Terrain) { this.t = t; this.all(); }

  scorch(op: CarveOp) {
    const { width: w, height: h, mask } = this.t, x2 = op.x2 ?? op.x, y2 = op.y2 ?? op.y, n = noise();
    const band = op.k === 'dig' ? 7 : 13 + op.r * 0.24, reach = op.r * 1.1 + Math.max(band, 24), heat = op.k === 'dig' ? 100 : op.k === 'ice' ? 1 : 240;
    const x0 = Math.max(0, Math.floor(Math.min(op.x, x2) - reach)), x1 = Math.min(w, Math.ceil(Math.max(op.x, x2) + reach));
    const y0 = Math.max(0, Math.floor(Math.min(op.y, y2) - reach)), y1 = Math.min(h, Math.ceil(Math.max(op.y, y2) + reach));
    const dx = x2 - op.x, dy = y2 - op.y, l2 = dx * dx + dy * dy;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x; if (!mask[i] && this.cap[i] <= BACK) continue;
      const k = l2 ? Phaser.Math.Clamp(((x - op.x) * dx + (y - op.y) * dy) / l2, 0, 1) : 0, d = Math.hypot(x - op.x - dx * k, y - op.y - dy * k) - op.r * 0.95;
      if (!mask[i]) { this.cap[i] = Math.max(BACK, Math.min(this.cap[i], BACK + Math.max(0, d) * 6)); continue; }
      // daylight reaches into the new wall
      if (d < 26) this.edge[i] = Math.min(this.edge[i], Math.max(0, d) * 6 + 40);
      const v = 1.35 - d / band - n[((y * 2) & 511) * N + ((x * 2) & 511)] / 420;
      if (v > 0) this.burn[i] = Math.max(this.burn[i], op.k === 'ice' ? 1 : 2 + Math.min(1, v) * heat);
    }
    this.repaint({ x: x0 - B, y: y0 - B - AIR, w: x1 - x0 + 2 * B, h: y1 - y0 + 2 * B + AIR });
    if ((!op.k || op.k === 'burn') && op.r > 14 && this.scene.game.loop.frame !== this.born) this.glow(x0, y0, x1 - x0, y1 - y0);
  }
  /** The fresh rim glows for a moment. One small picture that fades out; the ground itself is painted only once. */
  private glow(x0: number, y0: number, w: number, h: number) {
    for (const g of [...this.glows]) if (g.x < x0 + w && g.x + g.displayWidth > x0 && g.y < y0 + h && g.y + g.displayHeight > y0) this.cool(g);
    const W = w >> 1, H = h >> 1, { mask, width } = this.t; if (W < 4 || H < 4) return;
    const key = `ember-${this.serial++}`, tex = this.scene.textures.createCanvas(key, W, H)!, c = tex.getContext(), data = c.createImageData(W, H), o = data.data, n = noise();
    const air = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < this.t.height && !mask[y * width + x];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = x0 + i * 2, y = y0 + j * 2, k = y * width + x; if (!mask[k] || this.burn[k] < 120) continue;
      const a = air(x - 3, y) || air(x + 3, y) || air(x, y - 3) || air(x, y + 3), b = a || air(x - 7, y) || air(x + 7, y) || air(x, y - 7) || air(x, y + 7); if (!b) continue;
      const q = n[((y * 3) & 511) * N + ((x * 3) & 511)] / 255, v = Math.max(0, (q - 0.34) * 2.6) * (a ? 1 : 0.4), e = (j * W + i) * 4;
      o[e] = 255; o[e + 1] = 70 + 130 * Math.min(1, v * v); o[e + 2] = 20 + 40 * v; o[e + 3] = 255 * Math.min(1, v);
    }
    c.putImageData(data, 0, 0); tex.refresh();
    const g = this.scene.add.image(x0, y0, key).setOrigin(0).setScale(2).setDepth(0.5).setBlendMode(Phaser.BlendModes.ADD); this.glows.push(g);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 2600, ease: 'Quad.In', onComplete: () => this.cool(g) });
  }
  private cool(g: Phaser.GameObjects.Image) { const i = this.glows.indexOf(g); if (i < 0) return; this.glows.splice(i, 1); this.scene.tweens.killTweensOf(g); const key = g.texture.key; g.destroy(); this.scene.textures.remove(key); }

  private repaint(r: Rect) {
    const { width: w, height: h } = this.t;
    const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(w, r.x + r.w), y1 = Math.min(h, r.y + r.h);
    for (let cy = Math.floor(y0 / C); cy * C < y1; cy++) for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) {
      if (this.wait.has(cy * this.cols + cx)) continue; // comes with its first picture
      // one extra pixel around each chunk hides filtering seams
      const ax = Math.max(x0 - PAD, cx * C - PAD), ay = Math.max(y0 - PAD, cy * C - PAD), bx = Math.min(x1 + PAD, (cx + 1) * C + PAD), by = Math.min(y1 + PAD, (cy + 1) * C + PAD);
      if (bx > ax && by > ay) this.paint(cx, cy, ax, ay, bx - ax, by - ay); // a crater past the border leaves nothing to paint
    }
  }

  private paint(cx: number, cy: number, x0: number, y0: number, w: number, h: number) {
    const idx = cy * this.cols + cx;
    const ch = this.chunks[idx]; let fresh: HTMLCanvasElement | null = null;
    const { mask, width: W, height: H } = this.t, { cap, edge, depth, burn, along } = this;
    if (!ch) {
      let any = false;
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + h) && !any; y += 1) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) if (mask[y * W + x] || cap[y * W + x]) { any = true; break; }
      if (!any) return;
      const key = `chunk-${idx}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      fresh = document.createElement('canvas'); fresh.width = fresh.height = C + PAD * 2;
    }
    // the outline, smoothed twice: its slope says which way a cut face looks, its value how close the edge is
    const S = w + 2 * B, T = h + 2 * B;
    for (let j = 0; j < T; j++) { const y = y0 - B + j, o = j * S; if (y < 0) { loc.fill(0, o, o + S); continue; } const yy = Math.min(y, H - 1) * W; for (let i = 0; i < S; i++) { const x = x0 - B + i; loc[o + i] = x < 0 || x >= W ? 0 : mask[yy + x] ? 1 : 0; } }
    box(loc, sa, T, S, 1, S); box(sa, sb, S, T, S, 1); box(sb, sa, T, S, 1, S); box(sa, sb, S, T, S, 1);
    const c = ch ? ch.tex.getContext() : fresh!.getContext('2d')!, data = c.createImageData(w, h), out = data.data, pal = this.pal, { soil, rock, look } = pal, [sr, sg, sbl] = pal.shade, n = noise(), burnC = pal.burn, capPx = pal.cap;
    const blocks = this.blocks.filter((b) => b.kind !== 'cave' && b.x < x0 + w && b.x + b.w > x0 && b.y < y0 + h && b.y + b.h > y0);
    let tr = 0, tg = 0, tb = 0, x = 0, y = 0, f = 0, p1 = 0;
    /** Two copies of each picture, shifted against each other and mixed in patches, hide the repeat. */
    const pick = (T: Uint8ClampedArray, ox: number, oy: number) => {
      const q = f > 0 ? (((y + oy) & 511) * N + ((x + ox) & 511)) * 4 : p1;
      if (f <= 0 || f >= 1) { tr = T[q]; tg = T[q + 1]; tb = T[q + 2]; } else { tr = T[p1] + (T[q] - T[p1]) * f; tg = T[p1 + 1] + (T[q + 1] - T[p1 + 1]) * f; tb = T[p1 + 2] + (T[q + 2] - T[p1 + 2]) * f; }
    };
    const backed = (i: number) => cap[i + W] > BACK + 60 || cap[i - W] > BACK + 60 || cap[i + 1] > BACK + 60 || cap[i - 1] > BACK + 60;
    const near0 = (p: number) => 1 - sb[p] / FULL;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      x = x0 + i; y = y0 + j; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const mi = y * W + x, m = mask[mi], p = (j + B) * S + i + B, o = (j * w + i) * 4, line = cap[mi];
      if (!m && !line && !sb[p]) continue;
      const cover = (loc[p] ? 2 : 0) + loc[p - 1] + loc[p + 1] + loc[p - S] + loc[p + S], u = along[x] & 511; // cover: anti-aliased rims
      if (!m) {
        // blades, snow and rubble that stand above the untouched surface
        if (line && line <= AIR) { const s = mi + (AIR + 1 - line) * W; if (mask[s] && burn[s] < 90) { const q = ((line - 1) * N + u) * 4, a = capPx[q + 3]; if (a > cover * 38) { out[o] = capPx[q]; out[o + 1] = capPx[q + 1]; out[o + 2] = capPx[q + 2]; out[o + 3] = a; continue; } } }
        if (line > BACK) { const q = ((y & 511) * N + (x & 511)) * 4, k = 0.2 + near0(p) * 0.2; out[o] = rock[q] * k * look.deep[0] * 3; out[o + 1] = rock[q + 1] * k * look.deep[1] * 3; out[o + 2] = rock[q + 2] * k * look.deep[2] * 3; out[o + 3] = (line - BACK) * 1.7; continue; }
        if (cover < 2) continue;
      }
      const mat = m || (y + 1 < H && mask[mi + W]) || mask[mi + 1] || mask[mi - 1] || 1, si = m ? mi : loc[p + S] ? mi + W : loc[p + 1] ? mi + 1 : loc[p - 1] ? mi - 1 : mi;
      const inner = sb[p] === FULL, near = inner ? 1 : sb[p] / FULL, gx = inner ? 0 : (sb[p + 2] - sb[p - 2]) / FULL, gy = inner ? 0 : (sb[p + 2 * S] - sb[p - 2 * S]) / FULL, burnt = burn[si], e = edge[si];
      const big = n[((y >> 1) & 511) * N + ((x >> 1) & 511)], crumb = n[((y * 3) & 511) * N + ((x * 3) & 511)];
      let Rr: number, G: number, Bl: number, wall = false;
      if (mat === 3) {
        wall = true;
        let q = -1, src = pal.span ?? pal.stone ?? rock, tint = pal.stone ? look.stone : null;
        for (let k = blocks.length - 1; k >= 0; k--) {
          const b = blocks[k], bx = x - b.x, by = y - b.y; if (bx < 0 || by < 0 || bx >= b.w || by >= b.h) continue;
          if (b.kind === 'house' && pal.house) {
            // a face torn open shows bare concrete, whole faces show windows
            if (by < b.h - 14 && (near > 0.88 || bx < 8 || bx > b.w - 9 || by < 8)) { src = pal.house; q = (by < 13 ? 480 + by : (by + (b.seed % 10) * 48) % 480) * N + ((bx + (b.seed % 8) * 64) & 511); }
          } else if (b.kind === 'span') q = (by + b.seed * 87 & 511) * N + (bx + b.seed * 140 & 511);
          break;
        }
        if (q < 0) q = (y & 511) * N + (x & 511);
        q *= 4; Rr = src[q]; G = src[q + 1]; Bl = src[q + 2];
        if (tint) { Rr *= tint[0]; G *= tint[1]; Bl *= tint[2]; }
      } else {
        p1 = ((y & 511) * N + (x & 511)) * 4; f = big > 142 ? 1 : big < 114 ? 0 : (big - 114) / 28;
        const d = depth[si] - 34 - big * 0.32 - crumb * 0.06, k = mat === 4 ? 0 : d <= 0 ? 0 : d >= 12 ? 1 : d / 12;
        if (mat === 4 && pal.ice) { const T0 = pal.ice; Rr = T0[p1]; G = T0[p1 + 1]; Bl = T0[p1 + 2]; }
        else {
          if (k < 1) pick(soil, 301, 187); else pick(rock, 233, 171);
          Rr = tr; G = tg; Bl = tb;
          if (k > 0 && k < 1) { pick(rock, 233, 171); Rr += (tr - Rr) * k; G += (tg - G) * k; Bl += (tb - Bl) * k; }
        }
        const tone = 0.84 + big / 800; Rr *= tone; G *= tone; Bl *= tone;
      }
      // light on the cut faces: warm from the upper left, dark underneath, crumbs along the rim
      const lit = gx * 0.62 + gy * 0.78, rim = near < 0.98 ? 1 - near : 0, l = 1 + (lit > 0 ? lit * (wall ? 0.8 : 1.9) * look.edge : lit * 1.35) + rim * (crumb - 128) * 0.007;
      const ember = pal.lava && !wall && Rr > 140 && Rr - Bl > 95, ee = wall ? 30 + (e >> 2) : e;
      if (inner) { if (!ember) { Rr *= sr[ee]; G *= sg[ee]; Bl *= sbl[ee]; } }
      else if (!ember) { Rr *= sr[ee] * l; G *= sg[ee] * (lit > 0 ? 1 + (l - 1) * 0.92 : l); Bl *= sbl[ee] * (lit > 0 ? 1 + (l - 1) * 0.78 : 1 + (l - 1) * 0.9); }
      if (pal.lava) { const k = (y - H * 0.7) / (H * 0.24); if (k > 0) { const g = k * k * (rim * 1.5 + Math.max(0, -gy) * 2 + 0.06); Rr += 215 * g; G += 74 * g; Bl += 16 * g; } } // the lava lights the walls from below
      if (line > AIR && line <= CAP && m && burnt < 200) { const q = ((line - 1) * N + u) * 4, a = (capPx[q + 3] / 255) * (1 - burnt / 200), s = lit < 0 ? 1 + lit : 1; Rr += (capPx[q] * s - Rr) * a; G += (capPx[q + 1] * s - G) * a; Bl += (capPx[q + 2] * s - Bl) * a; }
      if (burnt > 1) { const k = (burnt / 255) * (0.72 + crumb / 700), q = k > 0.88 ? 0.88 : k, a = 1 + rim * (lit > 0 ? 1.4 : 0); Rr += (burnC[0] * a - Rr) * q; G += (burnC[1] * a - G) * q; Bl += (burnC[2] * a - Bl) * q; if (lit > 0.05) { const k2 = lit * (crumb * 0.42); Rr += k2; G += k2 * 0.86; Bl += k2 * 0.72; } }
      else if (burnt) { Rr += (190 - Rr) * 0.4; G += (225 - G) * 0.4; Bl += (245 - Bl) * 0.4; } // frost
      out[o] = Rr; out[o + 1] = G; out[o + 2] = Bl; out[o + 3] = !m ? cover * 38 : backed(mi) ? 255 : 150 + cover * 17.5;
    }
    c.putImageData(data, x0 - (cx * C - PAD), y0 - (cy * C - PAD));
    if (ch) { ch.tex.refresh(); return; }
    // a new chunk becomes a texture after it is painted, so it is uploaded once
    const key = `chunk-${idx}`, tex = this.scene.textures.addCanvas(key, fresh!)!, img = this.scene.add.image(cx * C - PAD, cy * C - PAD, key).setOrigin(0).setDepth(0);
    this.chunks[idx] = { tex, img }; img.setCrop(PAD, PAD, C, C);
  }
}
