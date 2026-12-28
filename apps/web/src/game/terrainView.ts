import Phaser from 'phaser';
import { rgb, THEMES } from '@tl/assets';
import { art, GROUND, pixels } from './art';
import type { MapId } from '@tl/shared';
import { noise2, type CarveOp, type Rect, type Terrain } from '@tl/physics';

const C = 256, PAD = 1;
/** The rendered strip of grass, snow or dust: its height, and how much of it stands above the ground. */
const CAP = 48, AIR = 16;
const N = 256;
let noiseTile: Uint8Array | null = null, coarseTile: Float32Array | null = null;
const CN = N * 4;
/** Two-pass chamfer distance to the nearest empty cell, 0..255 for 0..110 px. */
function distance(mask: Uint8Array, w: number, h: number) {
  const M = 330, d = new Uint16Array(w * h), out = new Uint8Array(w * h); // 3 units = 1 px straight, 4 = diagonal
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { let v = M; if (y) { v = Math.min(v, d[i - w] + 3); if (x) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); } if (x) v = Math.min(v, d[i - 1] + 3); d[i] = v; }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) if (mask[i]) { let v = d[i]; if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x) v = Math.min(v, d[i + w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); } if (x < w - 1) v = Math.min(v, d[i + 1] + 3); d[i] = v; out[i] = (v * 255) / M; }
  return out;
}
/** The same noise magnified 4x with smooth interpolation, for veins and strata. */
function coarse() {
  if (coarseTile) return coarseTile;
  const n = noise(); coarseTile = new Float32Array(CN * CN);
  for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) {
    const a = x >> 2, b = y >> 2, a1 = (a + 1) % N, b1 = (b + 1) % N, s = (k: number) => k * k * (3 - 2 * k), u = s((x & 3) / 4), v = s((y & 3) / 4);
    coarseTile[y * CN + x] = ((n[b * N + a] * (1 - u) + n[b * N + a1] * u) * (1 - v) + (n[b1 * N + a] * (1 - u) + n[b1 * N + a1] * u) * v) / 255;
  }
  return coarseTile;
}
function noise() {
  if (noiseTile) return noiseTile;
  noiseTile = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // blend across the seam so the tile repeats cleanly
    const f = (a: number, b: number) => noise2(a / 23, b / 14, 5) * 0.5 + noise2(a / 6, b / 5, 9) * 0.3 + noise2(a / 2, b / 2, 13) * 0.2;
    const u = x / N, v = y / N;
    noiseTile[y * N + x] = 255 * ((f(x, y) * (1 - u) + f(x - N, y) * u) * (1 - v) + (f(x, y - N) * (1 - u) + f(x - N, y - N) * u) * v);
  }
  return noiseTile;
}

/**
 * Draws the destructible mask. The world is split into 256 px chunks and only
 * the dirty rectangle of a crater is repainted and re-uploaded.
 */
export class TerrainView {
  private chunks: ({ tex: Phaser.Textures.CanvasTexture; img: Phaser.GameObjects.Image } | null)[] = [];
  private cols: number; private rows: number;
  private edge: Uint8Array; // distance to open air in any direction, for shading
  private depth: Uint8Array; // depth below the original surface, fixed at creation
  private burn: Uint8Array;
  private air: Uint8Array; // how far below this empty cell the original surface lies, up to AIR
  private pal;
  private t: Terrain;
  constructor(private scene: Phaser.Scene, terrain: Terrain, map: MapId, pristine: Terrain) {
    this.t = terrain;
    const { width: w, height: h } = terrain;
    this.cols = Math.ceil(w / C); this.rows = Math.ceil(h / C);
    this.depth = new Uint8Array(w * h); this.edge = distance(pristine.mask, w, h);
    this.burn = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) { let d = 0; for (let y = 0, i = x; y < h; y++, i += w) { if (pristine.mask[i]) { d = Math.min(255, d + 1); this.depth[i] = d; } else d = 0; } }
    this.air = new Uint8Array(w * h);
    for (let y = 1, i = w; y < h; y++) for (let x = 0; x < w; x++, i++) if (this.depth[i] === 1) for (let k = 1; k <= Math.min(AIR, y) && !pristine.mask[i - k * w]; k++) this.air[i - k * w] = k;
    const p = THEMES[map].terrain, tile = (n: string) => pixels(`tile-${n}`).data, g = GROUND[map], soil = tile(`${g}_soil`);
    const cap = document.createElement('canvas'); cap.width = 512; cap.height = CAP; const cc = cap.getContext('2d', { willReadFrequently: true })!; cc.imageSmoothingQuality = 'high'; cc.drawImage(art(`cap-${map}`), 0, 0, 512, CAP);
    this.pal = { cap: cc.getImageData(0, 0, 512, CAP).data, tiles: [soil, soil, tile(`${g}_rock`), tile('brick'), tile('ice')], burn: rgb(p.burn), lava: map === 'VOLCANO_ISLAND' };
    this.repaint({ x: 0, y: 0, w, h });
  }
  destroy() { for (const c of this.chunks) if (c) { c.img.destroy(); this.scene.textures.remove(c.tex); } this.chunks = []; }

  replace(t: Terrain) { this.t = t; this.repaint({ x: 0, y: 0, w: t.width, h: t.height }); }

  scorch(op: CarveOp) {
    const { width: w, height: h } = this.t, x2 = op.x2 ?? op.x, y2 = op.y2 ?? op.y;
    const band = op.k === 'dig' ? 7 : 10 + op.r * 0.22, R = op.r * 1.1 + band;
    const x0 = Math.max(0, Math.floor(Math.min(op.x, x2) - R)), x1 = Math.min(w, Math.ceil(Math.max(op.x, x2) + R));
    const y0 = Math.max(0, Math.floor(Math.min(op.y, y2) - R)), y1 = Math.min(h, Math.ceil(Math.max(op.y, y2) + R));
    const dx = x2 - op.x, dy = y2 - op.y, l2 = dx * dx + dy * dy;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = l2 ? Phaser.Math.Clamp(((x - op.x) * dx + (y - op.y) * dy) / l2, 0, 1) : 0;
      const d = Math.hypot(x - op.x - dx * k, y - op.y - dy * k);
      const v = 1 - (d - op.r * 0.95) / band;
      if (v <= 0) continue;
      const i = y * w + x;
      this.burn[i] = Math.max(this.burn[i], Math.min(1, v) * (op.k === 'dig' ? 110 : op.k === 'ice' ? 1 : 235));
    }
    this.repaint({ x: x0 - 10, y: y0 - 10 - AIR, w: x1 - x0 + 20, h: y1 - y0 + 20 + AIR });
  }

  private repaint(r: Rect) {
    const { width: w, height: h } = this.t;
    const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(w, r.x + r.w), y1 = Math.min(h, r.y + r.h);
    for (let cy = Math.floor(y0 / C); cy * C < y1; cy++) for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) {
      // one extra pixel around each chunk hides filtering seams
      const ax = Math.max(x0 - PAD, cx * C - PAD), ay = Math.max(y0 - PAD, cy * C - PAD), bx = Math.min(x1 + PAD, (cx + 1) * C + PAD), by = Math.min(y1 + PAD, (cy + 1) * C + PAD);
      if (bx > ax && by > ay) this.paint(cx, cy, ax, ay, bx - ax, by - ay); // a crater past the border leaves nothing to paint
    }
  }

  private paint(cx: number, cy: number, x0: number, y0: number, w: number, h: number) {
    const idx = cy * this.cols + cx;
    let ch = this.chunks[idx];
    const { mask, width: W, height: H } = this.t;
    if (!ch) {
      let any = false;
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + h) && !any; y += 1) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) if (mask[y * W + x] || this.air[y * W + x]) { any = true; break; }
      if (!any) return;
      const key = `chunk-${idx}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      const tex = this.scene.textures.createCanvas(key, C + PAD * 2, C + PAD * 2)!;
      const img = this.scene.add.image(cx * C - PAD, cy * C - PAD, key).setOrigin(0).setDepth(0);
      ch = this.chunks[idx] = { tex, img };
      img.setCrop(PAD, PAD, C, C);
    }
    const c = ch.tex.getContext(), data = c.createImageData(w, h), out = data.data, big = coarse(), pal = this.pal;
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W ? 0 : y >= H ? 1 : mask[y * W + x]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + i, y = y0 + j, o = (j * w + i) * 4;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const m = mask[y * W + x];
      // 3x3 coverage gives anti-aliased rims
      const cover = (at(x, y) ? 2 : 0) + (at(x - 1, y) ? 1 : 0) + (at(x + 1, y) ? 1 : 0) + (at(x, y - 1) ? 1 : 0) + (at(x, y + 1) ? 1 : 0);
      const mi = y * W + x;
      if (!m) {
        // blades, snow and rubble that stand above the untouched surface
        const up = this.air[mi];
        if (up && mask[mi + up * W] && mask[mi + up * W] !== 3 && this.burn[mi + up * W] < 90) { const q = ((AIR - up) * 512 + (x & 511)) * 4, a = pal.cap[q + 3]; if (a > cover * 38) { out[o] = pal.cap[q]; out[o + 1] = pal.cap[q + 1]; out[o + 2] = pal.cap[q + 2]; out[o + 3] = a; continue; } }
      }
      if (!cover || (!m && cover < 2)) continue;
      const mat = m || at(x, y + 1) || at(x + 1, y) || at(x - 1, y) || 1;
      const d = this.depth[mi] || 1, burnt = this.burn[mi], T = pal.tiles[mat], e = this.edge[mi], p1 = ((y & 511) * 512 + (x & 511)) * 4;
      // three flat steps of light: the heart of a hill is darkest
      let lum = mat === 3 ? 1.04 : e > 200 ? 0.84 : e > 96 ? 0.92 : 1;
      if (mat !== 3 && d > 24 && d < 36) lum *= 0.88; // shade under the turf
      let R = T[p1] * lum, G = T[p1 + 1] * lum, B = T[p1 + 2] * lum;
      if (mat !== 3 && d <= CAP - AIR && this.depth[mi]) { const o2 = ((AIR + d - 1) * 512 + (x & 511)) * 4, a = (pal.cap[o2 + 3] / 255) * (burnt < 200 ? 1 - burnt / 200 : 0); R += (pal.cap[o2] - R) * a; G += (pal.cap[o2 + 1] - G) * a; B += (pal.cap[o2 + 2] - B) * a; }
      if (burnt) { const q = (burnt > 150 ? 0.6 : burnt > 60 ? 0.34 : burnt > 1 ? 0.14 : 0); R += (pal.burn[0] - R) * q; G += (pal.burn[1] - G) * q; B += (pal.burn[2] - B) * q; }
      else if (pal.lava && mat === 2 && y > H * 0.8) {
        // glowing veins that widen towards the lava sea
        const w = Math.min(1, (y / H - 0.8) * 4) * 0.028, v = 1 - Math.abs(big[((y + 340) & (CN - 1)) * CN + ((x + 90) & (CN - 1))] - 0.5) / (w + 1e-4);
        if (v > 0) { const q = Math.min(1, v * 1.6), hot = Math.max(0, v - 0.45) * 1.8; R += (205 + hot * 50 - R) * q; G += (48 + hot * 150 - G) * q; B += (14 + hot * 60 - B) * q; }
      }
      // an ink line around everything that is cut open, a light one just inside its upper edge
      const top = !at(x, y - 1) || !at(x, y - 2), side = !at(x - 2, y) || !at(x + 2, y) || !at(x, y + 2);
      if ((side || top) && (burnt || d > 8)) { R = R * 0.18 + 14; G = G * 0.18 + 11; B = B * 0.18 + 16; } else if (!at(x, y - 5) && burnt) { R = R * 0.8 + 50; G = G * 0.8 + 46; B = B * 0.8 + 42; }
      out[o] = R; out[o + 1] = G; out[o + 2] = B; out[o + 3] = m ? 150 + cover * 17.5 : cover * 38;
    }
    c.putImageData(data, x0 - (cx * C - PAD), y0 - (cy * C - PAD));
    ch.tex.refresh();
  }
}
