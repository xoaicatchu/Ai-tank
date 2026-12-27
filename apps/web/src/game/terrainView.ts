import Phaser from 'phaser';
import { rgb, THEMES } from '@tl/assets';
import type { MapId } from '@tl/shared';
import { noise2, type CarveOp, type Rect, type Terrain } from '@tl/physics';

const C = 256, PAD = 1;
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
  private pal;
  private t: Terrain;
  constructor(private scene: Phaser.Scene, terrain: Terrain, map: MapId, pristine: Terrain) {
    this.t = terrain;
    const { width: w, height: h } = terrain;
    this.cols = Math.ceil(w / C); this.rows = Math.ceil(h / C);
    this.depth = new Uint8Array(w * h); this.edge = distance(pristine.mask, w, h);
    this.burn = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) { let d = 0; for (let y = 0, i = x; y < h; y++, i += w) { if (pristine.mask[i]) { d = Math.min(255, d + 1); this.depth[i] = d; } else d = 0; } }
    const p = THEMES[map].terrain;
    const two = (a: [string, string]) => [rgb(a[0]), rgb(a[1])] as const;
    this.pal = { cap: rgb(p.cap), capL: rgb(p.capLight), capDepth: p.capDepth, mats: [two(p.soil), two(p.soil), two(p.rock), two(p.struct), two(p.ice)], burn: rgb(p.burn), light: rgb(THEMES[map].light), lava: map === 'VOLCANO_ISLAND' };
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
    this.repaint({ x: x0 - 6, y: y0 - 6, w: x1 - x0 + 12, h: y1 - y0 + 12 });
  }

  private repaint(r: Rect) {
    const { width: w, height: h } = this.t;
    const x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), x1 = Math.min(w, r.x + r.w), y1 = Math.min(h, r.y + r.h);
    for (let cy = Math.floor(y0 / C); cy * C < y1; cy++) for (let cx = Math.floor(x0 / C); cx * C < x1; cx++) {
      // one extra pixel around each chunk hides filtering seams
      const ax = Math.max(x0 - PAD, cx * C - PAD), ay = Math.max(y0 - PAD, cy * C - PAD), bx = Math.min(x1 + PAD, (cx + 1) * C + PAD), by = Math.min(y1 + PAD, (cy + 1) * C + PAD);
      this.paint(cx, cy, ax, ay, bx - ax, by - ay);
    }
  }

  private paint(cx: number, cy: number, x0: number, y0: number, w: number, h: number) {
    const idx = cy * this.cols + cx;
    let ch = this.chunks[idx];
    const { mask, width: W, height: H } = this.t;
    if (!ch) {
      let any = false;
      for (let y = Math.max(0, y0); y < Math.min(H, y0 + h) && !any; y += 1) for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) if (mask[y * W + x]) { any = true; break; }
      if (!any) return;
      const key = `chunk-${idx}`;
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key);
      const tex = this.scene.textures.createCanvas(key, C + PAD * 2, C + PAD * 2)!;
      const img = this.scene.add.image(cx * C - PAD, cy * C - PAD, key).setOrigin(0).setDepth(0);
      ch = this.chunks[idx] = { tex, img };
      img.setCrop(PAD, PAD, C, C);
    }
    const c = ch.tex.getContext(), data = c.createImageData(w, h), out = data.data, nz = noise(), big = coarse(), pal = this.pal;
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W ? 0 : y >= H ? 1 : mask[y * W + x]);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + i, y = y0 + j, o = (j * w + i) * 4;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const m = mask[y * W + x];
      // 3x3 coverage gives anti-aliased rims
      const cover = (at(x, y) ? 2 : 0) + (at(x - 1, y) ? 1 : 0) + (at(x + 1, y) ? 1 : 0) + (at(x, y - 1) ? 1 : 0) + (at(x, y + 1) ? 1 : 0);
      if (!cover || (!m && cover < 2)) continue;
      const mi = y * W + x, mat = m || at(x, y + 1) || at(x + 1, y) || at(x - 1, y) || 1;
      const n = nz[(y & 255) * N + (x & 255)] / 255, n2 = big[(y & (CN - 1)) * CN + (x & (CN - 1))];
      const d = this.depth[mi] || 1;
      const [a, b] = pal.mats[mat];
      let k = (this.edge[mi] / 255) * 0.75 + (n2 - 0.5) * 0.5 + 0.1;
      k = k < 0 ? 0 : k > 1 ? 1 : k;
      let R = a[0] + (b[0] - a[0]) * k, G = a[1] + (b[1] - a[1]) * k, B = a[2] + (b[2] - a[2]) * k;
      let lum = 0.84 + n * 0.32;
      if (mat === 1) { if (((y + n2 * 34) & 31) < 2) lum *= 0.9; if (n > 0.76) lum *= 1.13; }
      else if (mat === 2) { const f = big[((y * 2 + 300) & (CN - 1)) * CN + ((x + (y >> 1)) & (CN - 1))]; if (f > 0.56) lum *= 1.1; else if (f < 0.4) lum *= 0.88; if (((y + x * 0.35 + n2 * 70) % 46) < 1.6) lum *= 0.78; }
      else if (mat === 3) { if (y % 13 === 0 || (x + (Math.floor(y / 13) & 1) * 11) % 22 === 0) lum *= 0.76; }
      else if (mat === 4) { if (((x * 2 + y + (n2 * 60)) & 63) < 3) lum *= 1.2; }
      const burnt = this.burn[mi];
      const capped = mat !== 3 && d < pal.capDepth + (n2 - 0.5) * 9 && burnt < 60;
      if (capped) { const q = Math.min(1, d / pal.capDepth); const g = n * 0.35; R = pal.capL[0] + (pal.cap[0] - pal.capL[0]) * q; G = pal.capL[1] + (pal.cap[1] - pal.capL[1]) * q; B = pal.capL[2] + (pal.cap[2] - pal.capL[2]) * q; lum = 0.88 + g - 0.1; }
      // rim light from above, contact shadow from below and the sides
      if (!at(x, y - 3)) lum *= 1.24; else if (!at(x, y - 7)) lum *= 1.1;
      if (!at(x, y + 4)) lum *= 0.6; else if (!at(x, y + 9)) lum *= 0.8;
      if (!at(x + 4, y)) lum *= 0.82;
      R *= lum; G *= lum; B *= lum;
      if (burnt) { const q = (burnt / 255) * (0.75 + n * 0.25); R += (pal.burn[0] - R) * q; G += (pal.burn[1] - G) * q; B += (pal.burn[2] - B) * q; }
      else if (pal.lava && mat === 2 && y > H * 0.66) {
        // glowing veins that widen towards the lava sea
        const w = Math.min(1, (y / H - 0.66) * 4) * 0.028, v = 1 - Math.abs(big[((y + 340) & (CN - 1)) * CN + ((x + 90) & (CN - 1))] - 0.5) / (w + 1e-4);
        if (v > 0) { const q = Math.min(1, v * 1.6), hot = Math.max(0, v - 0.45) * 1.8; R += (205 + hot * 50 - R) * q; G += (48 + hot * 150 - G) * q; B += (14 + hot * 60 - B) * q; }
      }
      out[o] = R; out[o + 1] = G; out[o + 2] = B; out[o + 3] = m ? 150 + cover * 17.5 : cover * 38;
    }
    c.putImageData(data, x0 - (cx * C - PAD), y0 - (cy * C - PAD));
    ch.tex.refresh();
  }
}
