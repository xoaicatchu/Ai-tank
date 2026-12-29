import { clamp } from './math';
import { noise2 } from './rng';

export const AIR = 0, SOIL = 1, ROCK = 2, STRUCT = 3, ICE = 4;

/** One destruction event. The ordered list of these *is* the terrain delta. */
export interface CarveOp {
  x: number; y: number; r: number; seed: number;
  /** Optional capsule end point, used for tunnels */
  x2?: number; y2?: number;
  /** Visual only: scorch style */
  k?: 'burn' | 'ice' | 'dig' | 'void';
}
/** A man-made block, or a cave with a back wall, as it stood before the battle. Only painting uses it. */
export interface Block { kind: 'house' | 'span' | 'stone' | 'cave'; x: number; y: number; w: number; h: number; seed: number }
export interface Rect { x: number; y: number; w: number; h: number }

/** Per-pixel destructible terrain. Supports caves, tunnels, bridges and floating islands. */
export class Terrain {
  readonly mask: Uint8Array;
  blocks: Block[] = [];
  constructor(readonly width: number, readonly height: number, mask?: Uint8Array) {
    this.mask = mask ?? new Uint8Array(width * height);
  }
  clone() { const t = new Terrain(this.width, this.height, this.mask.slice()); t.blocks = this.blocks; return t; }

  get(x: number, y: number): number {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return AIR;
    return this.mask[y * this.width + x];
  }
  solid(x: number, y: number) { return this.get(x, y) !== AIR; }

  /** First solid pixel at or below y in a column, or Infinity. */
  scanDown(x: number, y: number, maxY = this.height): number {
    x = Math.floor(x);
    if (x < 0 || x >= this.width) return Infinity;
    const end = Math.min(maxY, this.height);
    for (let yy = Math.max(0, Math.floor(y)); yy < end; yy++) if (this.mask[yy * this.width + x]) return yy;
    return Infinity;
  }

  carve(op: CarveOp): { rect: Rect; removed: number } {
    const x2 = op.x2 ?? op.x, y2 = op.y2 ?? op.y;
    const pad = op.r * 1.2 + 2;
    const x0 = clamp(Math.floor(Math.min(op.x, x2) - pad), 0, this.width);
    const x1 = clamp(Math.ceil(Math.max(op.x, x2) + pad), 0, this.width);
    const y0 = clamp(Math.floor(Math.min(op.y, y2) - pad), 0, this.height);
    const y1 = clamp(Math.ceil(Math.max(op.y, y2) + pad), 0, this.height);
    const dx = x2 - op.x, dy = y2 - op.y, len2 = dx * dx + dy * dy;
    const near = (op.r * 0.899) ** 2, far = (op.r * 1.121) ** 2; let removed = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * this.width + x;
        if (!this.mask[i]) continue;
        const t = len2 ? clamp(((x - op.x) * dx + (y - op.y) * dy) / len2, 0, 1) : 0;
        const ex = x - op.x - dx * t, ey = y - op.y - dy * t;
        // ragged, natural looking rim
        const d2 = ex * ex + ey * ey; if (d2 > far) continue; // the noise is slow and decides only on the rim
        const rr = d2 < near ? Infinity : op.r * (0.9 + 0.22 * noise2(x / 9, y / 9, op.seed));
        if (d2 <= rr * rr) { this.mask[i] = AIR; removed++; }
      }
    }
    return { rect: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, removed };
  }

  /** FNV-1a over the whole mask; clients compare this with the server's value. */
  checksum(): number {
    let h = 0x811c9dc5;
    const m = this.mask;
    for (let i = 0; i < m.length; i++) h = Math.imul(h ^ m[i], 0x01000193);
    return h >>> 0;
  }

  toRle(): number[] {
    const out: number[] = [];
    let v = this.mask[0], n = 0;
    for (const c of this.mask) {
      if (c === v) n++;
      else { out.push(v, n); v = c; n = 1; }
    }
    out.push(v, n);
    return out;
  }
  static fromRle(width: number, height: number, rle: number[]): Terrain {
    const t = new Terrain(width, height);
    let i = 0;
    for (let k = 0; k < rle.length; k += 2) { t.mask.fill(rle[k], i, i + rle[k + 1]); i += rle[k + 1]; }
    return t;
  }
}
