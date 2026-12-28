import { MAPS, WORLD_HEIGHT, type MapId } from '@tl/shared';
import { clamp, dsin, lerp, smooth } from './math';
import { hash2, noise2, Rng } from './rng';
import { AIR, ICE, ROCK, SOIL, STRUCT, Terrain } from './terrain';

export interface GeneratedMap { terrain: Terrain; spawns: { x: number; y: number }[]; hazardY: number }
export const HAZARD_DEPTH = 80;

/** Deterministic terrain + fair spawn points from (map, seed, players). */
export function generateMap(mapId: MapId, seed: number, width: number, players: number, height = WORLD_HEIGHT): GeneratedMap {
  const def = MAPS[mapId];
  const rng = new Rng(seed);
  const has = (f: (typeof def.features)[number]) => def.features.includes(f);
  const hazardY = height - HAZARD_DEPTH;
  const s = def.shape;
  const top = new Float64Array(width); // surface y per column
  const n1 = rng.int(1, 1e9);

  const octave = (x: number) => {
    let a = 1, f = s.freq, sum = 0, norm = 0;
    for (let o = 0; o < s.octaves; o++) {
      let v = noise2((x / 2400) * f, o * 13.7, n1);
      if (s.ridge) v = lerp(v, 1 - Math.abs(v * 2 - 1), s.ridge);
      sum += (v * 2 - 1) * a; norm += a; a *= s.gain; f *= 2.1;
    }
    return sum / norm;
  };
  for (let x = 0; x < width; x++) top[x] = height * (1 - s.base) - octave(x) * height * s.amp;

  // --- spawn columns: evenly spaced with jitter, mirrored so both sides are equally exposed
  const margin = players === 2 ? 440 : 380; // far enough in that one blast cannot throw a tank off the island
  const spawnX: number[] = [];
  const gapX = players > 1 ? (width - margin * 2) / (players - 1) : 0;
  const jitter = Array.from({ length: Math.ceil(players / 2) }, () => rng.range(-0.18, 0.18) * Math.min(gapX, 420));
  for (let i = 0; i < players; i++) {
    const mirrored = i >= players / 2;
    const j = jitter[mirrored ? players - 1 - i : i] ?? 0;
    spawnX.push(Math.round(players === 1 ? margin * 1.6 : margin + gapX * i + (mirrored ? -j : j)));
  }

  const cx = width / 2 + (has('bridge') ? 0 : rng.range(-60, 60));
  const half = players > 2 ? 95 : 170;
  if (has('bridge')) for (let i = 0; i < players; i++) if (players > 1 && Math.abs(spawnX[i] - cx) < half + 115) spawnX[i] = Math.round(cx + (i < players / 2 ? -1 : 1) * (half + 115));
  const bump = (center: number, w: number, h: number) => {
    for (let x = Math.max(0, Math.floor(center - w)); x < Math.min(width, center + w); x++) {
      const t = 1 - Math.abs(x - center) / w;
      top[x] -= h * smooth(t) * (0.86 + 0.28 * noise2(x / 60, 5, n1 + 7));
    }
  };
  if (has('mountain')) bump(cx, 330, rng.range(250, 350));
  if (has('volcano')) {
    bump(cx, 400, 400);
    for (let x = Math.floor(cx - 75); x < cx + 75; x++) top[x] += 110 * smooth(1 - Math.abs(x - cx) / 75);
  }
  if (has('gap')) for (const side of [-1, 1]) {
    const g = cx + side * width * 0.21, w = 75;
    if (spawnX.every((p) => Math.abs(p - g) > 150)) for (let x = Math.floor(g - w); x < g + w; x++) if (x >= 0 && x < width) top[x] += 420 * smooth(1 - Math.abs(x - g) / w);
  }
  if (has('craters')) for (let i = 0; i < 9; i++) {
    const c = rng.range(100, width - 100), w = rng.range(45, 120);
    for (let x = Math.max(0, Math.floor(c - w)); x < Math.min(width, c + w); x++) {
      const t = (x - c) / w;
      top[x] += (1 - t * t) * w * 0.42 - (Math.abs(t) > 0.8 ? 14 * (1 - Math.abs(Math.abs(t) - 0.9) * 10) : 0);
    }
  }
  const chasm = { a: cx - half, b: cx + half };
  if (has('bridge')) for (let x = Math.floor(chasm.a - 30); x < chasm.b + 30; x++) {
    const d = Math.min(x - (chasm.a - 30), chasm.b + 30 - x);
    top[x] += 700 * smooth(clamp(d / 40, 0, 1));
  }

  // --- pads: gently flatten around every spawn so nobody starts on a cliff or under water
  for (const sx of spawnX) {
    const y = clamp(top[sx], height * 0.32, hazardY - 130);
    for (let x = sx - 130; x <= sx + 130; x++) {
      if (x < 0 || x >= width) continue;
      const k = smooth(clamp((130 - Math.abs(x - sx)) / 85, 0, 1));
      top[x] = lerp(top[x], y, k);
    }
  }
  for (let x = 0; x < width; x++) {
    // shoreline at both borders
    const e = Math.min(x, width - 1 - x);
    if (e < 70) top[x] = lerp(height + 10, top[x], smooth(e / 70));
    top[x] = clamp(top[x], height * 0.2, height + 10);
  }

  const t = new Terrain(width, height);
  const m = t.mask;
  for (let x = 0; x < width; x++) {
    const y0 = Math.floor(top[x]);
    for (let y = Math.max(0, y0); y < height; y++) {
      const depth = y - y0;
      let mat = depth > 70 + 60 * noise2(x / 50, 9, n1 + 3) ? ROCK : SOIL;
      if (mapId === 'FROZEN_MOUNTAIN' && depth < 26) mat = ICE;
      m[y * width + x] = mat;
    }
  }

  const farFromSpawn = (x: number, d: number) => spawnX.every((p) => Math.abs(p - x) > d);
  if (has('caves')) for (let i = 0; i < 4; i++) {
    const x = rng.range(width * 0.2, width * 0.8);
    const y = top[Math.floor(x)] + rng.range(120, 210);
    const len = rng.range(60, 150), ang = rng.range(-0.5, 0.5);
    if (farFromSpawn(x, 170) && y < hazardY - 40) t.carve({ x: x - len, y: y - ang * len, x2: x + len, y2: y + ang * len, r: rng.range(22, 38), seed: rng.int(1, 1e9) });
  }
  if (has('overhang')) for (let i = 0; i < 3; i++) {
    const x = rng.range(width * 0.15, width * 0.85);
    if (farFromSpawn(x, 160) && farFromSpawn(x + 130, 160)) t.carve({ x, y: top[Math.floor(x)] + 75, x2: x + 130, y2: top[Math.floor(x)] + 45, r: 27, seed: rng.int(1, 1e9) });
  }
  if (has('islands')) for (let i = 0; i < 3; i++) {
    const x = width * (0.25 + 0.25 * i) + rng.range(-70, 70);
    const w = rng.range(70, 125), y = height * rng.range(0.24, 0.33);
    if (top[Math.floor(x)] - y < 170) continue;
    for (let xx = Math.floor(x - w); xx < x + w; xx++) {
      const k = 1 - ((xx - x) / w) ** 2;
      const y0 = y - 12 * k * noise2(xx / 22, 1, n1 + i), y1 = y + 66 * k * (0.6 + 0.7 * noise2(xx / 26, 2, n1 + i));
      for (let yy = Math.floor(y0); yy < y1; yy++) if (xx >= 0 && xx < width) m[yy * width + xx] = yy - y0 < 24 ? (mapId === 'FROZEN_MOUNTAIN' ? ICE : SOIL) : ROCK;
    }
  }
  const block = (x0: number, y0: number, w: number, h: number, mat = STRUCT) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, y0 + h); y++)
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, x0 + w); x++) m[y * width + x] = mat;
  };
  if (has('ruins')) for (let i = 0; i < 6; i++) {
    const x = rng.range(200, width - 260), n = rng.int(2, 4);
    if (!farFromSpawn(x + 40, 190)) continue;
    const base = Math.max(...Array.from({ length: n }, (_, k) => top[Math.floor(x + k * 38)]));
    const h = rng.range(70, 120);
    // columns stand in their own ground; under a lintel they all reach it
    const lintel = rng.chance(0.7);
    for (let k = 0; k < n; k++) { const cx = x + k * 38, y = base - h * (lintel ? 1 : rng.range(0.5, 1)); block(cx, y, 13, top[Math.floor(cx)] + 22 - y); }
    if (lintel) block(x - 8, base - h - 12, (n - 1) * 38 + 29, 14);
  }
  if (has('buildings')) for (let i = 0; i < 9; i++) {
    const x = rng.range(130, width - 220), w = rng.range(64, 104);
    if (!farFromSpawn(x + w / 2, 150) || (x + w > chasm.a - 60 && x < chasm.b + 60)) continue;
    const base = Math.max(top[Math.floor(x)], top[Math.floor(x + w)]) + 14;
    const floors = rng.int(2, 6), fh = 38, topY = base - floors * fh;
    block(x, topY, w, floors * fh);
    for (let f = 0; f < floors; f++) for (let wx = x + 9; wx < x + w - 14; wx += 19)
      if (hash2(wx, f, n1) > 0.18) block(wx, topY + f * fh + 10, 11, 17, AIR);
    // shelled roofline
    for (let k = 0; k < 2; k++) t.carve({ x: x + rng.range(0, w), y: topY + rng.range(-5, 12), r: rng.range(12, 27), seed: rng.int(1, 1e9) });
  }
  if (has('bridge')) {
    const y = Math.min(top[Math.floor(chasm.a - 45)], top[Math.floor(chasm.b + 45)]);
    const yl = top[Math.floor(chasm.a - 45)], yr = top[Math.floor(chasm.b + 45)];
    for (let x = Math.floor(chasm.a - 45); x < chasm.b + 45; x++) {
      const k = (x - chasm.a + 45) / (chasm.b - chasm.a + 90);
      const deck = lerp(yl, yr, smooth(k)) - 10 * dsin(k * 3.14159);
      block(x, deck, 1, 15);
      if (Math.floor(x) % 34 < 5) block(x, deck + 15, 1, 26);
      block(x, deck + 38 , 1, 5);
    }
    for (const px of [cx - half * 0.42, cx + half * 0.42]) block(px - 9, y + 20, 18, height - y);
  }

  const spawns = spawnX.map((x) => ({ x, y: t.scanDown(x, 0) }));
  // an island must never sit on a spawn column
  for (const p of spawns) if (Math.abs(p.y - top[p.x]) > 30) p.y = t.scanDown(p.x, top[p.x] - 30);
  return { terrain: t, spawns, hazardY };
}
