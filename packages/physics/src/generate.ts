import { MAPS, WORLD_HEIGHT, type MapFeature, type MapHero, type MapId } from '@tl/shared';
import { clamp, dsin, lerp, smooth } from './math';
import { hash2, noise2, Rng } from './rng';
import { AIR, ICE, ROCK, SOIL, STRUCT, Terrain, type Block } from './terrain';

export interface GeneratedMap { terrain: Terrain; spawns: { x: number; y: number }[]; hazardY: number }
export const HAZARD_DEPTH = 80;
/** Size of one window bay and one floor of a city building. The facade picture is drawn on the same grid. */
export const BAY = 64, FLOOR = 48;

/** Most room each hero feature takes, px */
const HERO: Record<MapHero, number> = { gorge: 500, arch: 540, ridge: 680, volcano: 860, highway: 520, basin: 700, temple: 640, pier: 640, drumbridge: 520, skyline: 620 };

/** Features of one row give about the same cover, so one side may get another member than the other. */
const COVER: MapFeature[][] = [['knoll', 'ledge', 'terrace', 'cave', 'mesa', 'crag', 'shelf', 'wall'], ['building', 'collapsed', 'rooftops'], ['pagoda'], ['arch', 'pillars', 'ruins'], ['bowl', 'crater', 'rille', 'channel']];

/** Half the width of a pagoda at each height from its tip: a spire, then for every storey a roof that spreads downwards and a wall. */
export function pagodaHalf(v: number) {
  if (v < 14) return 2.5;
  if (v < 26) return 5 + (v - 14) * 0.5;
  const s = Math.min(2, Math.floor((v - 26) / FLOOR)), q = v - 26 - s * FLOOR, wall = 25 + s * 8, u = q / 15;
  return q >= 20 ? wall : u >= 1 ? wall + 12 : wall - 13 + 25 * u * Math.sqrt(u);
}

/** Level ground kept free around a spawn, and where it has blended back into the land. */
const FLAT = 58, PAD = 104;

/** One piece of ground between two tanks. `s` points towards the middle of the map, `h` is shared by both mirrored slots. */
interface Slot { c: number; w: number; s: 1 | -1; h: number; seed: number }

/**
 * Deterministic terrain + fair spawn points from (map, seed, players).
 * The land is a gentle height field; medium-sized features stand in the slots between the tanks, the same kind
 * and height on both sides, and one hero feature in the middle. Overhangs, arches and buildings are added to the pixels afterwards.
 */
export function generateMap(mapId: MapId, seed: number, width: number, players: number, height = WORLD_HEIGHT): GeneratedMap {
  const def = MAPS[mapId], s = def.shape, rng = new Rng(seed), hazardY = height - HAZARD_DEPTH;
  const top = new Float64Array(width); // surface y per column
  const n1 = rng.int(1, 1e9), icy = mapId === 'FROZEN_MOUNTAIN', neon = mapId === 'NEON_CITY', soft = mapId === 'SAKURA_HILL' || mapId === 'CORAL_BAY' || mapId === 'JUNGLE_TEMPLE', city = mapId === 'DESTROYED_CITY' || neon;
  const t = new Terrain(width, height), m = t.mask, late: (() => void)[] = [];
  const cols = (a: number, b: number, f: (x: number) => void) => { for (let x = Math.max(0, Math.ceil(a)); x < Math.min(width, b); x++) f(x); };
  const at = (x: number) => top[clamp(Math.round(x), 0, width - 1)];
  const wob = (x: number, size: number, row: number, amp: number) => (noise2(x / size, row, n1) * 2 - 1) * amp;

  // --- spawn columns: mirrored with a little jitter; the middle gap is wider because the hero feature stands there
  // two duellists stand close enough (about 10 distance units) that an upright phone shows both and everything between them
  const margin = players === 2 ? 600 : 380; // far enough in that one blast cannot throw a tank off the island
  const gaps = Array.from({ length: Math.max(0, players - 1) }, (_, i) => (players > 3 && (i * 2 === players - 2) ? 1.55 : 1));
  const unit = (width - margin * 2) / (gaps.reduce((a, b) => a + b, 0) || 1);
  const jitter = Array.from({ length: Math.ceil(players / 2) }, () => rng.range(-0.09, 0.09) * Math.min(unit, 420));
  const level = jitter.map(() => rng.range(-34, 34));
  const spawnX: number[] = [], spawnTop: number[] = [];
  for (let i = 0, x = margin; i < players; x += (gaps[i] ?? 0) * unit, i++) {
    const mirrored = i >= players / 2, k = mirrored ? players - 1 - i : i, middle = i * 2 === players - 1;
    spawnX.push(Math.round(players === 1 ? margin * 1.6 : x + (middle ? 0 : mirrored ? -jitter[k] : jitter[k])));
    spawnTop.push(height * (1 - s.base) + level[k] + rng.range(-7, 7));
  }

  // --- the land between the pads: a smooth line through all spawn levels with low rolling noise on it
  const octave = (x: number) => {
    let a = 1, f = s.freq, sum = 0, norm = 0;
    for (let o = 0; o < s.octaves; o++) {
      let v = noise2((x / 2400) * f, o * 13.7, n1);
      if (s.ridge) v = lerp(v, 1 - Math.abs(v * 2 - 1), s.ridge);
      sum += (v * 2 - 1) * a; norm += a; a *= s.gain; f *= 2.1;
    }
    return sum / norm;
  };
  cols(0, width, (x) => {
    let i = 0; while (i < players - 1 && x > spawnX[i + 1]) i++;
    const j = Math.min(players - 1, i + 1), k = clamp((x - spawnX[i]) / (spawnX[j] - spawnX[i] || 1), 0, 1);
    top[x] = lerp(spawnTop[i], spawnTop[j], smooth(k)) - octave(x) * height * s.amp;
  });

  // ================================================================ shapes on the height field
  /** A hill with its steep side towards `side` (0 = even). */
  const hill = (c: number, w: number, h: number, side = 0, rough = 0.14) => cols(c - w, c + w, (x) => {
    const u = (x - c) / w, q = clamp(u < 0 ? (u + 1) / (1 - side * -0.45) : (1 - u) / (1 - side * 0.45), 0, 1);
    top[x] -= h * smooth(q) * (1 - rough + 2 * rough * noise2(x / 46, 5, n1 + 7));
  });
  /** Flat-topped rock with worn shoulders; each step stands on the one below. */
  const steps = (c: number, w: number, h: number, n: number, lean: number) => { for (let i = 0; i < n; i++) {
    const hw = w * (1 - i / (n + 0.35)), cc = c + lean * (w - hw) * 0.8, cliff = 15 + 9 * noise2(i, 3, n1 + c);
    cols(cc - hw, cc + hw, (x) => { top[x] -= (h / n) * smooth(clamp((hw - Math.abs(x - cc)) / cliff + wob(x, 7, 40 + i, 0.16), 0, 1)); });
  } };
  /** Opens the ground, straight walls with a few ledges. depth beyond the hazard line makes a river, a lava channel or a chasm. */
  const cut = (c: number, w: number, depth: number, wall = 24) => cols(c - w - wall, c + w + wall, (x) => {
    const q = clamp((w + wall - Math.abs(x - c) + wob(x, 9, 61, 5)) / wall, 0, 1), stepped = (Math.floor(q * 3) + smooth(clamp(((q * 3) % 1) * 2.2, 0, 1))) / 3;
    top[x] += depth * Math.min(1, stepped);
  });
  const crater = (c: number, w: number, depth: number, rim: number) => cols(c - w * 1.6, c + w * 1.6, (x) => {
    const q = Math.abs(x - c) / w;
    top[x] += q < 1 ? depth * (1 - q * q * q) - rim * smooth(q) : -rim * smooth(clamp((1.6 - q) / 0.6, 0, 1));
  });
  const peak = (c: number, w: number, h: number, lean: number) => cols(c - w, c + w, (x) => {
    const p = c + lean * w * 0.35, q = x < p ? (x - c + w) / (p - c + w) : (c + w - x) / (c + w - p), r = clamp(q + wob(x, 26, 71, 0.1) * (1 - q) + wob(x, 8, 72, 0.03), 0, 1);
    top[x] -= h * (0.72 * r + 0.28 * r * r);
  });

  // ================================================================ shapes made of pixels, added after the land is solid
  const fill = (x0: number, x1: number, y0: number, y1: number, mat: number, inside: (x: number, y: number) => boolean) => {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, y1); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, x1); x++) if (inside(x, y)) m[y * width + x] = mat;
  };
  const block = (kind: Block['kind'], x: number, y: number, w: number, h: number, sd = 1) => {
    x = Math.floor(x); y = Math.floor(y); w = Math.floor(w); h = Math.floor(h);
    fill(x, x + w, y, y + h, STRUCT, () => true); t.blocks.push({ kind, x, y, w, h, seed: sd });
  };
  const hole = (x: number, y: number, r: number, x2 = x, y2 = y) => t.carve({ x, y, x2, y2, r, seed: rng.int(1, 1e9) });
  const cave = (x0: number, y0: number, x1: number, y1: number) => { const x = Math.floor(Math.min(x0, x1)), y = Math.floor(Math.min(y0, y1)); t.blocks.push({ kind: 'cave', x, y, w: Math.ceil(Math.abs(x1 - x0)), h: Math.ceil(Math.abs(y1 - y0)), seed: 0 }); };
  /** Weathers both walls of a gorge from y0 down: bulges, hollows and broken ledges instead of a straight cut. */
  const chew = (c: number, w: number, y0: number, sd: number) => { for (const d of [-1, 1]) for (let y = y0, i = 0; y < hazardY + 40; y += 13, i++) {
    const r = 13 + 9 * hash2(i, d + 5, sd), deep = 34 * smooth(clamp((y - y0) / 90, 0, 1)) * noise2(y / 46, d + 3, sd) + 15 * noise2(y / 17, d + 7, sd);
    t.carve({ x: c + d * (w + deep - r * 0.7), y, x2: c + d * (w - Math.min(30, w * 0.6)), y2: y, r, seed: sd + i });
  } };
  /** A rock arch: light and low shells pass below the span. */
  const arch = (c: number, w: number, h: number, sd: number, lean = 0) => {
    const foot = (at(c - w * 0.8) + at(c + w * 0.8)) / 2, oc = c + lean * w * 0.12, rx = w * 0.6, ry = h * 0.62;
    fill(c - w - 12, c + w + 12, foot - h - 24, foot + 90, ROCK, (x, y) => {
      const u = (x - c) / w + (noise2(y / 30, 3, sd) - 0.5) * 0.12, u2 = u * u, out = foot - h * (1 - u2 * u2 * u2 * (1 + 0.6 * u * lean)) - (noise2(x / 34, 1, sd) - 0.5) * h * 0.2 - (noise2(x / 9, 2, sd) - 0.5) * 7;
      if (u < -1 || u > 1 || y < out || y > at(x) + 8) return false; // the feet stand in the soil
      const a = (x - oc) / rx + (noise2(y / 24, 7, sd) - 0.5) * 0.16, b = (y - foot - 6) / ry + (noise2(x / 21, 8, sd) - 0.5) * 0.2;
      return y > at(x) - 1 || a * a + b * b > 1;
    });
  };
  /** A shelf that grows out of rising ground at (x, y) towards `dir`; thick at the root, thin at the lip. */
  const shelf = (x: number, y: number, len: number, thick: number, dir: number, sd: number, mat = ROCK, icicles = 0) => fill(Math.min(x, x + dir * len), Math.max(x, x + dir * len), y - 14, y + thick * 2.4, mat, (px, py) => {
    const u = ((px - x) * dir) / len; if (u < 0 || u > 1) return false;
    const up = y - 3 + (noise2(px / 24, 1, sd) - 0.5) * 9 + Math.max(0, u - 0.86) * 60, tip = Math.max(0, u), low = y + thick * (1.95 - 1.65 * Math.sqrt(tip)) * (0.8 + 0.4 * noise2(px / 15, 2, sd)) + (icicles && hash2(Math.floor(px / 9), 4, sd) > 0.45 ? icicles * (1 - Math.abs((px % 9) - 4) / 4.5) * hash2(Math.floor(px / 9), 5, sd) : 0);
    return py >= up && py <= low;
  });
  const undercut = (x: number, y: number, side: number, r: number) => hole(x, y, r, x + side * r * 1.5, y + r * 0.3);
  const pillar = (c: number, w: number, h: number, sd: number, hat: boolean) => { const g = at(c); fill(c - w * 1.7, c + w * 1.7, g - h - 6, g + 40, ROCK, (x, y) => {
    const v = clamp((g - y) / h, -1, 1.1), neck = hat ? (v > 0.8 ? 1.25 : 0.74 + 0.5 * (1 - Math.min(1, Math.max(0, v) * 1.6))) : 1.15 - 0.5 * v, lean = (noise2(sd, 4, sd) - 0.5) * 26 * v;
    return y < at(x) + 10 && y > g - h * (0.94 + 0.12 * noise2(x / 11, 2, sd)) && Math.abs(x - c - lean) < w * neck * (0.84 + 0.32 * noise2(y / 15, 1, sd));
  }); };
  const house = (x: number, bays: number, floors: number, sd: number, fallen: number) => {
    // floors stand on the higher corner; the foundation reaches the lower one
    const g = Math.min(at(x + 6), at(x + bays * BAY - 6)) + 4, low = Math.max(at(x), at(x + bays * BAY - 1));
    if (low > g) fill(x, x + bays * BAY, g, low + 16, SOIL, () => true);
    block('house', x, g - floors * FLOOR, bays * BAY, floors * FLOOR + 14, sd);
    const y0 = g - floors * FLOOR, W = bays * BAY, H = floors * FLOOR;
    // the upper floors have come down on one side: a ragged stair instead of a flat roof
    if (neon) return; // a living city: whole roofs
    if (fallen) fill(x, x + W, y0 - 20, g - FLOOR * 0.8, AIR, (px, py) => { const u = fallen > 0 ? (px - x) / W : 1 - (px - x) / W, q = Math.floor(u * bays * 2 + 0.35) / (bays * 2); return py < y0 + H * 0.86 * q * q + (noise2(px / 8, 3, sd) - 0.4) * 22 * (u > 0.12 ? 1 : 0); });
    else hole(x + W * rng.range(0.1, 0.9), y0 + 2, rng.range(12, 20));
  };

  /** A small tower with flared roofs, one storey of 48 px on the other. Its front is one picture, drawn to this outline. */
  const pagoda = (c: number, storeys: number) => {
    const W = 128, x = Math.floor(c - W / 2), g = Math.min(at(x + 14), at(x + W - 14)) + 4, low = Math.max(at(x + 8), at(x + W - 8)), H = storeys * FLOOR + 26, y0 = Math.floor(g - H);
    if (low > g) fill(x + 8, x + W - 8, g, low + 16, SOIL, () => true);
    block('house', x, y0, W, H + 14, 0);
    fill(x, x + W, y0, y0 + H + 14, AIR, (px, py) => py < at(px) && Math.abs(px + 0.5 - x - W / 2) > pagodaHalf(Math.min(py - y0, H - 1)));
  };

  // ================================================================ features in the slots
  const tall = (q: Slot) => Math.min(1, 0.35 + q.w / 170); // narrow slots get lower forms, not spikes
  const place: Record<MapFeature, (q: Slot) => void> = {
    knoll: (q) => hill(q.c, q.w, (74 + 50 * q.h) * tall(q), soft ? 0 : q.s * 0.7),
    bowl: (q) => { const d = Math.min(70 + 60 * q.h, q.w * 0.85); hill(q.c, q.w, -d); hill(q.c + q.s * q.w * 0.1, q.w * 0.22, 24); },
    terrace: (q) => { if (city) steps(q.c, q.w, 34 + 22 * q.h, 2, -q.s * 0.7); else steps(q.c, q.w, (74 + 46 * q.h) * tall(q), q.w > 90 ? 3 : 2, -q.s); },
    ledge: (q) => {
      const h = (92 + 46 * q.h) * tall(q); hill(q.c - q.s * q.w * 0.25, q.w * 0.75, h, q.s * 0.9);
      late.push(() => { const x = q.c - q.s * q.w * 0.12, y = at(x) + 7; shelf(x, y, Math.min(150, q.w * 0.95), 25, q.s, q.seed); });
    },
    arch: (q) => { late.push(() => arch(q.c, Math.min(130, q.w * 0.92), 104 + 36 * q.h, q.seed, q.s)); },
    cave: (q) => {
      // the mouth faces the middle; a solid back keeps the hill standing on its own ground
      hill(q.c, q.w, (104 + 36 * q.h) * tall(q), 0);
      late.push(() => { const y = at(q.c + q.s * q.w) - 16, r = 19 + 6 * tall(q); hole(q.c + q.s * q.w, y, r, q.c + q.s * q.w * 0.3, y + 8); hole(q.c + q.s * q.w * 0.3, y + 8, r + 5, q.c - q.s * q.w * 0.12, y + 16); cave(q.c + q.s * q.w, y - 60, q.c - q.s * (q.w * 0.12 + 50), y + 60); });
    },
    mesa: (q) => { const w = q.w * 0.86; steps(q.c, w, (92 + 44 * q.h) * tall(q), 2, 0); late.push(() => { if (w > 90) undercut(q.c + q.s * w * 0.98, at(q.c) + 60, -q.s, 13); }); },
    pillars: (q) => { const n = q.w > 100 ? 3 : 2; hill(q.c, q.w, 26); late.push(() => { for (let i = 0; i < n; i++) pillar(q.c + (i - (n - 1) / 2) * q.w * 0.62, 17 + 7 * hash2(i, 1, q.seed), (i === 1 ? 118 : 74) + 34 * q.h * hash2(i, 2, q.seed), q.seed + i, mapId === 'DESERT_WAR'); }); },
    ruins: (q) => {
      const n = q.w > 110 ? 5 : 3, gap = (q.w * 1.5) / n; hill(q.c, q.w, 30, 0, 0.05);
      late.push(() => {
        const x0 = q.c - (gap * (n - 1)) / 2, foot = Math.max(at(x0), at(x0 + gap * (n - 1))) + 4, H = 92 + 26 * q.h, whole = Math.ceil(n / 2);
        for (let i = 0; i < n; i++) { const k = q.s > 0 ? i : n - 1 - i, h = k < whole ? H : H * (0.3 + 0.45 * hash2(i, 1, q.seed)); block('stone', x0 + i * gap - 9, foot - h, 18, h + 16, i); block('stone', x0 + i * gap - 13, foot - 9, 26, 15, i); }
        const a = q.s > 0 ? 0 : n - whole; block('stone', x0 + a * gap - 16, foot - H - 17, (whole - 1) * gap + 32, 18, 9);
      });
    },
    crag: (q) => { peak(q.c - q.w * 0.3, q.w * 0.68, (96 + 50 * q.h) * tall(q), -q.s); peak(q.c + q.w * 0.42, q.w * 0.55, (62 + 30 * q.h) * tall(q), q.s); },
    shelf: (q) => {
      peak(q.c - q.s * q.w * 0.3, q.w * 0.68, (112 + 40 * q.h) * tall(q), 0);
      late.push(() => { const x = q.c - q.s * q.w * 0.22, y = at(x) + 34; shelf(x, y, Math.min(140, q.w * 0.95), 19, q.s, q.seed, ICE, 20); });
    },
    channel: (q) => { hill(q.c, q.w, 34); const w = Math.min(48, q.w * 0.42); cut(q.c, w, 420, neon ? 8 : 20); if (!neon) late.push(() => { undercut(q.c + q.s * (w + 8), at(q.c + q.s * (w + 26)) + 62, q.s, 17); chew(q.c, w, at(q.c + q.s * (w + 30)) + 40, q.seed); }); },
    building: (q) => { const bays = q.w > 118 ? 3 : q.w > 75 ? 2 : 1; late.push(() => house(q.c - (bays * BAY) / 2, bays, q.h > 0.5 ? 3 : 2, q.seed, 0)); },
    collapsed: (q) => { const bays = q.w > 118 ? 3 : q.w > 75 ? 2 : 1; late.push(() => house(q.c - (bays * BAY) / 2, bays, 3, q.seed, q.s)); },
    rooftops: (q) => {
      // one bay beside the other, each with its own number of floors; the tallest one never stands next to the tank it faces
      const n = q.w > 118 ? 4 : q.w > 90 ? 3 : q.w > 62 ? 2 : 1, plan = [[2], [1, 3], [1, 3, 2], [1, 2, 4, 2]][n - 1], tallest = q.h > 0.5 ? 0 : 1;
      late.push(() => { for (let i = 0; i < n; i++) house(q.c - (n * BAY) / 2 + i * BAY, 1, Math.max(1, plan[q.s > 0 ? n - 1 - i : i] - (plan[i] > 2 ? tallest : 0)), q.seed + i * 3, 0); });
    },
    pagoda: (q) => { hill(q.c, q.w, 30, 0, 0.04); if (q.w < 72) return; cols(q.c - 84, q.c + 84, (x) => { top[x] = lerp(top[x], at(q.c), smooth(clamp((84 - Math.abs(x - q.c)) / 20, 0, 1))); }); late.push(() => pagoda(q.c, q.w > 120 && q.h > 0.35 ? 3 : 2)); },
    crater: (q) => crater(q.c, q.w * 0.6, Math.min(56 + 34 * q.h, q.w * 0.42), 22 * tall(q)),
    rille: (q) => { cut(q.c, Math.min(34, q.w * 0.3), 150 + 40 * q.h, 26); late.push(() => undercut(q.c - q.s * 30, at(q.c) - 46, -q.s, 18)); },
    wall: (q) => { steps(q.c, q.w * 0.6, 64 + 34 * q.h, 2, q.s); late.push(() => shelf(q.c + q.s * q.w * 0.1, at(q.c + q.s * q.w * 0.1) + 5, Math.min(90, q.w * 0.7), 18, -q.s, q.seed)); },
  };

  // ================================================================ the hero between the two middle tanks, `L` px wide
  const hero = (c: number, L: number) => {
    const k = clamp(L / HERO[def.hero], 0.36, 1), sd = rng.int(1, 1e9);
    switch (def.hero) {
      case 'gorge': {
        const w = 70 + 72 * k; hill(c - w - 60, 110, 26); hill(c + w + 60, 110, 26); cut(c, w, 420, 32);
        late.push(() => {
          // one wide masonry arch between the banks, its springers resting on the rock
          const a = c - w - 34, b = c + w + 34, yl = at(a), yr = at(b), deck = (x: number) => lerp(yl, yr, smooth((x - a) / (b - a))) - 13 * dsin(((x - a) / (b - a)) * 3.14159), crown = Math.min(yl, yr);
          fill(a, b, crown - 16, crown + 190, STRUCT, (x, y) => { const u = (x - c) / (w + 2), v = (y - crown - 26 - w * 0.92) / (w * 0.92 + 5); return y >= deck(x) && (y <= deck(x) + 21 || u * u + v * v > 1) && Math.abs(x - c) < w + 4 + 30 * (1 - clamp((y - crown - 60) / 130, 0, 1) ** 2) + (y < crown + 60 ? 9 : 0); });
          t.blocks.push({ kind: 'stone', x: Math.floor(a), y: Math.floor(crown - 20), w: Math.ceil(b - a), h: 220, seed: 0 });
          for (const d of [-1, 1]) undercut(c + d * (w + 2), hazardY - 74, d, 25);
          chew(c, w, crown + 205, sd);
        });
        break;
      }
      case 'arch': late.push(() => arch(c, Math.min(120 + 118 * k, L / 2 - 10), 128 + 64 * k, sd, rng.chance(0.5) ? 1 : -1)); hill(c, 200 * k + 80, -26); break;
      case 'ridge': {
        const w = 330 * k, l = rng.chance(0.5) ? 1 : -1;
        hill(c, w, 40); peak(c - l * w * 0.42, w * 0.44, 90 + 70 * k, 0.4 * l); peak(c + l * w * 0.4, w * 0.4, 74 + 58 * k, -0.4 * l); peak(c - l * w * 0.02, w * 0.2, 44 + 30 * k, 0);
        late.push(() => {
          const y = Math.min(at(c - w), at(c + w)) - 4; // a long cave under the ridge from one side and a short one from the other: a drill or a heavy shell opens the way through
          hole(c + l * w * 0.84, y - 6, 20, c + l * w * 0.36, y + 12); hole(c + l * w * 0.36, y + 12, 27, c - l * w * 0.16, y + 30); hole(c - l * w * 0.16, y + 30, 21, c - l * w * 0.3, y + 34); cave(c + l * w * 0.74, y - 34, c - l * w * 0.42, y + 70);
          hole(c - l * w * 0.84, y - 6, 18, c - l * w * 0.58, y + 4); cave(c - l * w * 0.74, y - 34, c - l * w * 0.46, y + 40);
          for (const d of [-1, 1]) { const x = c + d * w * 0.5, yy = at(x) + 26; shelf(x, yy, 70 + 60 * k, 18, d, sd + d, ICE, 22); }
        });
        break;
      }
      case 'volcano': {
        const ch = 16 + 32 * k * k, w = L / 2 - ch * 2 - 48, off = w + ch + 16;
        cols(c - w, c + w, (x) => { const q = 1 - Math.abs(x - c) / w; top[x] -= (62 + 130 * k) * (0.55 * q + 0.45 * q * q) * (1.05 + wob(x, 30, 31, 0.1)); });
        const r = 32 + 34 * k, rim = Math.max(at(c - r), at(c + r)); cols(c - r, c + r, (x) => { const q = Math.abs(x - c) / r; top[x] = Math.max(top[x], rim + (22 + 44 * k) * (1 - q * q * q) + wob(x, 9, 33, 3)); });
        for (const d of [-1, 1]) { cut(c + d * off, ch, 420, 16); late.push(() => { undercut(c + d * (off + ch + 6), at(c + d * (off + ch + 30)) + 58, d, 19); undercut(c + d * (off - ch - 6), at(c + d * (off - ch - 30)) + 88, -d, 15); chew(c + d * off, ch, at(c + d * (off + ch + 30)) + 40, sd + d); }); }
        break;
      }
      case 'highway': {
        const w = Math.min(92 + 88 * k, L / 2 - 48); cut(c, w, 420, 14);
        late.push(() => {
          const a = Math.floor(c - w - 46), b = Math.ceil(c + w + 46), yl = at(a), yr = at(b), y = Math.floor(Math.min(yl, yr)) - 3, broken = rng.chance(0.6) ? 17 + 15 * k : 0;
          // cellars and a sewer open into the chasm on both sides
          for (const d of [-1, 1]) fill(d < 0 ? c - w - 150 * k - 20 : c + w - 20, d < 0 ? c - w + 20 : c + w + 150 * k + 20, y + 92, y + 132, AIR, (x, py) => { const e = (Math.abs(x - c) - w - 150 * k - 14) / 6; return e < 0 || (py - y - 112) * (py - y - 112) < 60; });
          cave(c - w - 150 * k - 30, y + 86, c - w + 4, y + 140); cave(c + w - 4, y + 86, c + w + 150 * k + 30, y + 140);
          chew(c, w, y + 150, sd);
          for (const d of [-1, 1]) block('span', c + d * w * 0.5 - 15, y + 28, 30, height - y - 28, 2);
          for (const d of [-1, 1]) block('span', c + d * w * 0.5 - 34, y + 26, 68, 15, 1);
          block('span', a, y, b - a, 28, 0);
          if (broken) { fill(c - broken - 14, c + broken + 14, y - 4, y + 32, AIR, (x, py) => Math.abs(x - c) < broken + (noise2(x / 5, py / 6, sd) - 0.5) * 16 + (y + 14 - py) * 0.3); hole(c + broken, y + 26, 9); }
        });
        break;
      }
      case 'temple': {
        // a stepped pyramid on level ground. A passage as high as a tank runs through its foot, moss and grass grow on every step
        const w = Math.min(120 + 118 * k, L / 2 - 34), n = k > 0.7 ? 5 : k > 0.5 ? 4 : 3, tier = 31, base = (at(c - w - 40) + at(c + w + 40)) / 2 - 10;
        cols(c - w - 70, c + w + 70, (x) => { top[x] = lerp(top[x], base, smooth(clamp((w + 70 - Math.abs(x - c)) / 66, 0, 1))); });
        late.push(() => {
          const y = Math.floor(base) + 3, half = (i: number) => Math.round(w * (1 - i * (n > 4 ? 0.165 : 0.2)));
          for (let i = 0; i < n; i++) block('stone', c - half(i), y - (i + 1) * tier - (i ? 0 : 27), half(i) * 2, tier + (i ? 0 : 40), 0);
          // the lowest step is higher than the others because the passage runs through it
          for (let i = 1; i < n; i++) block('stone', c - half(i), y - 27 - (i + 1) * tier, half(i) * 2, tier + 2, 0);
          const roof = y - 27 - n * tier, s = Math.round(half(n - 1) * 0.72), hall = 40;
          for (const d of [-1, 0, 1]) block('stone', c + d * (s - 9) - 8, roof - hall, 16, hall + 2, 0);
          block('stone', c - s - 8, roof - hall - 14, s * 2 + 16, 15, 0); block('stone', c - s + 10, roof - hall - 26, s * 2 - 20, 13, 0);
          fill(c - w - 4, c + w + 4, y - 50, y - 1, AIR, (x, py) => py > y - 44 - 5 * noise2(x / 14, 2, sd)); cave(c - w + 5, y - 62, c + w - 5, y + 6);
          // turf on the steps, torn open where the stone is bare
          const green = (a: number, b: number, yy: number, salt: number) => fill(a, b, yy - 6, yy, SOIL, (x, py) => { const v = noise2(x / 26, salt, sd) * 7 + 2.2 * smooth(clamp(Math.min(x - a, b - x) / 9, 0, 1)); return v > 4 && yy - py < v; });
          for (let i = 0; i < n; i++) for (const d of [-1, 1]) { const o = half(i), e = i < n - 1 ? half(i + 1) : s + 4; green(d < 0 ? c - o : c + e, d < 0 ? c - e : c + o, y - 27 - (i + 1) * tier, i * 2 + d); }
          green(c - s + 10, c + s - 10, roof - hall - 26, 40);
          hole(c + (rng.chance(0.5) ? 1 : -1) * half(1), y - 24 - 2 * tier, 11 + 5 * k); // one corner has crumbled
        });
        break;
      }
      case 'pier': {
        // a lagoon with sandy banks; a pier on posts crosses it and carries a hut
        const w = Math.min(96 + 104 * k, L / 2 - 86), sand = 30 + 26 * k, edge = w + sand + 26, bank = (at(c - edge) + at(c + edge)) / 2 - 8;
        cols(c - edge - 70, c + edge + 70, (x) => { top[x] = lerp(top[x], bank, smooth(clamp((edge + 70 - Math.abs(x - c)) / 62, 0, 1))); }); cut(c, w - 14, 420, 14); cols(c - w - sand, c + w + sand, (x) => { top[x] += 34 * smooth(clamp((w + sand - Math.abs(x - c)) / sand, 0, 1)); });
        late.push(() => {
          const a = Math.floor(c - w - sand - 26), b = Math.ceil(c + w + sand + 26), y = Math.floor(Math.min(at(a), at(b))) - 2, n = Math.max(2, Math.round((b - a) / 84));
          for (let i = 0; i <= n; i++) { const x = Math.round(lerp(a + 12, b - 12, i / n)); if (at(x) > y + 34) block('span', x - 7, y + 12, 14, Math.min(height, at(x) + 26) - y - 12, 2); if (i < n && at(x) > hazardY && at(x + (b - a - 24) / n) > hazardY) for (const d of [0, 1]) fill(x, x + (b - a - 24) / n, y + 14, y + 74, STRUCT, (px, py) => { const u = (px - x) / ((b - a - 24) / n), v = (py - y - 16) / 54; return Math.abs((d ? 1 - u : u) - v) < 0.045; }); }
          const hut = k > 0.5 ? 128 : 0, hx = Math.floor(c + (rng.chance(0.5) ? 1 : -1) * w * 0.12 - 64);
          if (hut) { block('house', hx, y - 94, hut, 108, 0); fill(hx, hx + hut, y - 94, y, AIR, (px, py) => { const e = Math.abs(px + 0.5 - hx - 64), v = py - y + 94; return v < 46 ? e > 26 + v * 0.84 : e > 52; }); }
          block('span', a, y, b - a, 14, 0);
        });
        break;
      }
      case 'drumbridge': {
        // a pond in a hollow of the hills and a high arched bridge of red wood
        const w = Math.min(74 + 84 * k, L / 2 - 80), rise = 16 + 42 * k; hill(c - w - 70, 110, 22); hill(c + w + 70, 110, 22); cut(c, w, 420, 30);
        late.push(() => {
          const e = w + 44, a = c - e, b = c + e, yl = at(a), yr = at(b), deck = (x: number) => lerp(yl, yr, (x - a) / (b - a)) - 3 - rise * (1 - ((x - c) * (x - c)) / (e * e)), y0 = Math.floor(Math.min(yl, yr) - rise - 8);
          t.blocks.push({ kind: 'span', x: Math.floor(a), y: y0, w: Math.ceil(b - a), h: height - y0, seed: 0 });
          for (const d of [-1, 1]) { const x = Math.round(c + d * w * 0.5); fill(x - 6, x + 6, deck(x) + 8, height, STRUCT, () => true); fill(x - 19, x + 19, deck(x) + 34, deck(x) + 42, STRUCT, () => true); t.blocks.push({ kind: 'span', x: x - 19, y: Math.floor(deck(x) + 20), w: 38, h: height, seed: 2 }); }
          fill(a, b, y0, Math.max(yl, yr) + 24, STRUCT, (x, y) => y >= deck(x) && y < deck(x) + 17);
        });
        break;
      }
      case 'skyline': {
        // the canal with a tower on an island of concrete; walkways lead over from streets lined with lower houses
        const bays = k > 0.75 ? 2 : 1, w = Math.min(62 + 78 * k, L / 2 - 60); cut(c, w, 420, 6);
        late.push(() => {
          const g = Math.floor(Math.min(at(c - w - 14), at(c + w + 14))) - 3, x = Math.floor(c - (bays * BAY) / 2), W = bays * BAY, floors = 3, side = rng.chance(0.5) ? 1 : -1;
          for (const d of bays > 1 ? [-1, 1] : [0]) block('span', c + d * (W / 2 - 18) - 15, g + 14, 30, height - g - 14, 2);
          block('span', x - 6, g + 14, W + 12, 18, 1); if (bays > 1) for (let y = g + 116; y < hazardY - 20; y += 104) block('span', x + 4, y, W - 8, 13, 1);
          block('house', x, g - floors * FLOOR, W, floors * FLOOR + 14, rng.int(0, 7));
          if (bays > 1) block('house', side > 0 ? x : x + BAY, g - (floors + 1) * FLOOR, BAY, FLOOR + 14, rng.int(0, 7));
          for (const d of [-1, 1]) { const p = d < 0 ? c - w - 30 : c + W / 2 - 1, q = d < 0 ? c - W / 2 + 1 : c + w + 30; block('span', p, g, q - p, 16, 0); }
          if (L / 2 - w > 150) for (const d of [-1, 1]) { const h = d === side ? 1 : 2; house(d < 0 ? c - w - 44 - BAY : c + w + 44, 1, h, rng.int(1, 1e6), 0); }
        });
        break;
      }
      case 'basin': {
        const w = 268 * k; crater(c, w, Math.min(70 + 52 * k, w * 0.5), 26 + 16 * k); if (k > 0.6) hill(c, w * 0.42, 34 + 22 * k);
        late.push(() => { for (const d of [-1, 1]) { const x = c + d * w * 1.02; shelf(x, at(x) + 5, 54 + 56 * k, 21, -d, sd + d); } });
        break;
      }
    }
  };

  // --- share the ground out: hero(es) in the middle, everything else in mirrored slots
  const slots: Slot[] = [], add = (a: number, b: number) => { const L = b - a; if (L < 84) return; const n = Math.max(1, Math.round(L / 290)); for (let i = 0; i < n; i++) slots.push({ c: a + ((i + 0.5) / n) * L, w: Math.min(165, (L / n) * 0.5), s: 1, h: 0, seed: 0 }); };
  add(96, spawnX[0] - PAD + 14); add(spawnX[players - 1] + PAD - 14, width - 96);
  for (let i = 0; i < players - 1; i++) {
    const a = spawnX[i] + PAD - 14, b = spawnX[i + 1] - PAD + 14, mid = (a + b) / 2;
    if (i * 2 === players - 2 || (players % 2 && Math.abs(i * 2 + 1 - (players - 1)) === 1)) { const L = Math.min(HERO[def.hero], b - a); hero(mid + (players % 2 ? 0 : rng.range(-0.04, 0.04) * L), L); add(a, mid - L / 2); add(mid + L / 2, b); } else add(a, b);
  }
  slots.sort((p, q) => p.c - q.c);
  const kinds = rng.shuffle([...def.features]);
  for (let i = 0; i < Math.ceil(slots.length / 2); i++) {
    // counted from the middle, so the two duellists always look at the first kinds of the shuffled list
    const a = Math.ceil(slots.length / 2) - 1 - i, h = rng.next(), kind = kinds[i % kinds.length], twin = rng.pick(COVER.find((c) => c.includes(kind))!.filter((f) => def.features.includes(f)));
    // behind the outer tanks there is no open channel on the newer maps: a heavy shell could push a healthy tank into it
    for (const j of new Set([a, slots.length - 1 - a])) { const q = slots[j]; q.h = h; q.s = q.c < width / 2 ? 1 : -1; q.seed = rng.int(1, 1e9); const f = j === a ? kind : twin; place[(q.c < spawnX[0] || q.c > spawnX[players - 1]) && f === 'channel' && (neon || soft) ? 'terrace' : f](q); }
  }

  // --- pads: level ground around every spawn so nobody starts on a cliff or under water
  spawnX.forEach((sx, i) => cols(sx - PAD, sx + PAD + 1, (x) => { top[x] = lerp(top[x], spawnTop[i] + (city ? 0 : wob(x, 40, 90, 3)), smooth(clamp((PAD - Math.abs(x - sx)) / (PAD - FLAT), 0, 1))); }));
  for (let x = 0; x < width; x++) {
    // the shore at both borders: a beach step, then a broken cliff
    const e = Math.min(x, width - 1 - x) + wob(x, 14, 95, 7);
    if (e < 96) top[x] += e < 34 ? lerp(420, 70, smooth(clamp(e / 34, 0, 1))) : 70 * smooth(clamp((96 - e) / 62, 0, 1));
    top[x] = clamp(top[x], height * 0.42, height + 10);
    const y0 = Math.floor(top[x]), crust = 60 + 60 * noise2(x / 50, 9, n1 + 3);
    for (let y = y0; y < height; y++) m[y * width + x] = icy && y - y0 < 14 ? ICE : y - y0 > crust ? ROCK : SOIL;
  }
  for (const f of late) f();

  // nothing may hang over a spawn or stand on it
  const spawns = spawnX.map((x) => { const g = Math.floor(top[x]); fill(x - 62, x + 63, 0, g - 4, AIR, (px, y) => y < at(px) - 1); return { x, y: t.scanDown(x, 0) }; });
  return { terrain: t, spawns, hazardY };
}
