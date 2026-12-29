import { describe, expect, it } from 'vitest';
import { DISTANCE_UNIT, GRAVITY, MAP_IDS, MAX_SPEED, WEAPONS, worldWidthFor } from '@tl/shared';
import { datan2, dcos, dsin, generateMap, launchVelocity, moveStep, muzzleOf, previewShot, Rng, stepProjectile, surfaceNormal, Terrain, traceCircle, traceTerrain } from '../src';

const std = WEAPONS.STANDARD.projectile;
const flat = (w = 3000, h = 1300, y = 1000) => { const t = new Terrain(w, h); t.mask.fill(1, y * w); return t; };
const shot = (o: object = {}) => ({ x: 300, y: 1000, tilt: 0, angle: 45, power: 60, dir: 1 as const, spec: std, ...o });

describe('deterministic math', () => {
  it('matches Math.* closely', () => {
    for (let a = -10; a < 10; a += 0.0137) {
      expect(dsin(a)).toBeCloseTo(Math.sin(a), 9);
      expect(dcos(a)).toBeCloseTo(Math.cos(a), 9);
      expect(datan2(Math.sin(a), Math.cos(a))).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 8);
    }
  });
  it('seeded rng repeats', () => {
    const a = new Rng(5), b = new Rng(5);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(Array.from({ length: 20 }, () => b.next()));
  });
});

describe('trajectory', () => {
  it('matches the analytic parabola', () => {
    const t = 1.5, v = launchVelocity(50, 70, 1);
    const p = { x: 0, y: 0, ...v };
    for (let i = 0; i < t * 120; i++) stepProjectile(p, { ...std, drag: 0 }, { gravity: 1, wind: 0 });
    expect(p.x).toBeCloseTo(v.vx * t, 3);
    expect(Math.abs(p.y - (v.vy * t + (GRAVITY * t * t) / 2))).toBeLessThan(4);
  });
  it('0 degrees is horizontal, 90 is vertical, direction mirrors', () => {
    expect(launchVelocity(0, 100, 1).vx).toBeCloseTo(MAX_SPEED);
    expect(launchVelocity(0, 100, 1).vy).toBeCloseTo(0);
    expect(launchVelocity(90, 100, 1).vx).toBeCloseTo(0);
    expect(launchVelocity(90, 100, 1).vy).toBeCloseTo(-MAX_SPEED);
    expect(launchVelocity(30, 50, -1).vx).toBeCloseTo(-launchVelocity(30, 50, 1).vx);
  });
  const range = (angle: number, power: number, wind = 0) => {
    const p = { x: 0, y: 0, ...launchVelocity(angle, power, 1) };
    do stepProjectile(p, std, { gravity: 1, wind }); while (p.y < 0);
    return p.x / DISTANCE_UNIT;
  };
  it('follows the classic 30 degree power table', () => {
    for (const [distance, power] of [[3, 24.7], [5, 32.3], [8, 41.8], [10, 47.5], [15, 60.3], [20, 72.1]]) expect(Math.abs(range(30, power) - distance)).toBeLessThan(0.3);
  });
  it('one unit of wind is worth one degree at 30 degrees', () => {
    for (const power of [32.3, 47.5, 60.3]) for (const wind of [-3, -1, 1, 3]) expect(Math.abs(range(30, power, wind) - range(30 + wind, power))).toBeLessThan(0.45);
  });
  it('wind pushes every shell the same way', () => {
    const t = flat();
    const at = (spec: typeof std, wind: number) => previewShot(t, shot({ spec: { ...spec, speed: 1 } }), { gravity: 1, wind }).x;
    expect(at(std, 10)).toBeGreaterThan(at(std, 0) + 60);
    expect(at(std, -10)).toBeLessThan(at(std, 0) - 60);
    for (const w of Object.values(WEAPONS)) expect(at(w.projectile, 10), w.id).toBe(at(std, 10));
  });
  it('muzzle follows angle and tilt', () => {
    expect(muzzleOf(0, 0, 0, 90, 1).y).toBeCloseTo(-58);
    expect(muzzleOf(0, 0, 0, 0, -1).x).toBeCloseTo(-34);
  });
});

describe('collision', () => {
  it('never tunnels through a one pixel wall at any speed', () => {
    const t = new Terrain(400, 100);
    for (let y = 0; y < 100; y++) t.mask[y * 400 + 200] = 1;
    expect(traceTerrain(t, 0, 50, 399, 55)).toBeCloseTo(200 / 399, 2);
  });
  it('finds circle entry', () => {
    expect(traceCircle(0, 0, 100, 0, 50, 0, 10)).toBeCloseTo(0.4);
    expect(traceCircle(0, 0, 100, 0, 50, 20, 10)).toBe(-1);
  });
  it('estimates normals', () => {
    const n = surfaceNormal(flat(200, 200, 100), 100, 100);
    expect(n.y).toBeLessThan(-0.95);
    expect(Math.abs(n.x)).toBeLessThan(0.05);
  });
});

describe('terrain', () => {
  it('drops the crumbs a blast cuts loose, keeps islands and replays old battles as they were', () => {
    const make = () => { const t = new Terrain(600, 400); const fill = (x0: number, y0: number, w: number, h: number) => { for (let y = y0; y < y0 + h; y++) t.mask.fill(1, y * 600 + x0, y * 600 + x0 + w); }; fill(0, 300, 600, 100); fill(280, 100, 60, 20); fill(100, 100, 150, 40); return t; };
    const op = { x: 265, y: 110, r: 25, seed: 3 }, old = make(), t = make(); old.carve(op); const { rect, gone } = t.carve({ ...op, tidy: 1 as const });
    expect(old.solid(330, 110)).toBe(true); expect(t.solid(330, 110)).toBe(false); // the crumb on the right
    expect(t.solid(120, 120)).toBe(true); expect(t.solid(300, 350)).toBe(true); // an island and the ground
    expect(gone.length).toBeGreaterThan(0); expect(rect.x + rect.w).toBeGreaterThanOrEqual(340);
  });
  it('carves craters, tunnels, and leaves roofs standing', () => {
    const t = flat(600, 600, 200);
    const { removed } = t.carve({ x: 300, y: 200, r: 40, seed: 1 });
    expect(removed).toBeGreaterThan(1500);
    expect(t.solid(300, 210)).toBe(false);
    t.carve({ x: 100, y: 400, x2: 220, y2: 400, r: 15, seed: 2 });
    expect(t.solid(160, 400)).toBe(false);
    expect(t.solid(160, 370)).toBe(true);
    expect(t.scanDown(160, 0)).toBe(200);
  });
  it('replaying the same deltas gives the same checksum; RLE round-trips', () => {
    const a = generateMap('GREEN_VALLEY', 7, 2200, 2).terrain, b = generateMap('GREEN_VALLEY', 7, 2200, 2).terrain;
    const ops = [{ x: 500, y: 800, r: 60, seed: 3 }, { x: 900, y: 850, r: 100, seed: 4 }];
    ops.forEach((o) => a.carve(o)); ops.forEach((o) => b.carve(o));
    expect(a.checksum()).toBe(b.checksum());
    expect(Terrain.fromRle(a.width, a.height, a.toRle()).checksum()).toBe(a.checksum());
    b.carve({ x: 500, y: 900, r: 20, seed: 1 });
    expect(a.checksum()).not.toBe(b.checksum());
  });
});

describe('map generation', () => {
  it.each(MAP_IDS)('%s: every spawn is on dry, gentle ground for many seeds', (map) => {
    for (const n of [2, 4, 8]) for (let seed = 1; seed <= 12; seed++) {
      const g = generateMap(map, seed * 7919, worldWidthFor(n), n);
      expect(g.spawns).toHaveLength(n);
      for (const s of g.spawns) {
        expect(s.y).toBeLessThan(g.hazardY - 60);
        expect(s.y).toBeGreaterThan(100);
        expect(g.terrain.solid(s.x, s.y - 20)).toBe(false);
        const slope = Math.abs(g.terrain.scanDown(s.x - 16, s.y - 60) - g.terrain.scanDown(s.x + 16, s.y - 60));
        expect(slope).toBeLessThan(22);
      }
    }
  });
});

describe('new and old maps', () => {
  // matches in progress and replays rebuild the land from the seed, so work on new maps must not move a pixel of the old ones
  const FROZEN = [
    ['GREEN_VALLEY', 228812415, 3737556648, 200102544, 2539250174],
    ['DESERT_WAR', 151064157, 950675972, 2203105161, 2992378038],
    ['FROZEN_MOUNTAIN', 2065531960, 728334960, 3639464430, 4009538141],
    ['VOLCANO_ISLAND', 623926902, 3964436132, 3466337657, 1495410265],
    ['DESTROYED_CITY', 3963324282, 1143817431, 1532959634, 2278696114],
    ['MOON_BASE', 3633720626, 2303167578, 3385766732, 3544103956],
  ];
  it('the first six maps generate exactly as before', () => {
    const got = MAP_IDS.slice(0, 6).map((map) => [map, ...[2, 3, 4, 8].map((n) => generateMap(map, 3 * 7919, worldWidthFor(n), n).terrain.checksum())]);
    expect(got).toEqual(FROZEN);
  });
  it.each(MAP_IDS)('%s: the same seed gives the same land', (map) => {
    const a = generateMap(map, 77, worldWidthFor(4), 4), b = generateMap(map, 77, worldWidthFor(4), 4);
    expect(a.terrain.checksum()).toBe(b.terrain.checksum()); expect(a.spawns).toEqual(b.spawns); expect(a.terrain.blocks).toEqual(b.terrain.blocks);
  });
  it('the temple can be crossed through its foot', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { terrain: t } = generateMap('JUNGLE_TEMPLE', seed * 7919, worldWidthFor(2), 2), hall = t.blocks.filter((b) => b.kind === 'cave').sort((a, b) => b.w - a.w)[0];
      for (let x = hall.x + 8; x < hall.x + hall.w - 8; x += 4) { const floor = t.scanDown(x, hall.y + 30); for (let y = floor - 34; y < floor; y += 4) expect(t.solid(x, y), `seed ${seed} at ${x},${y}`).toBe(false); }
    }
  });
});

describe('movement', () => {
  it('burns fuel, more uphill, and stops at cliffs', () => {
    const t = flat();
    const m = { x: 500, y: 1000, tilt: 0, fuel: 100 };
    for (let i = 0; i < 50; i++) expect(moveStep(t, m, 1, 0.5)).toBe('ok');
    expect(m.x).toBe(550);
    expect(m.fuel).toBeCloseTo(75);
    const hill = new Terrain(3000, 1300);
    for (let x = 0; x < 3000; x++) for (let y = Math.floor(1100 - x * 0.5); y < 1300; y++) if (y > 0) hill.mask[y * 3000 + x] = 1;
    const up = { x: 500, y: 850, tilt: 0, fuel: 100 }, down = { ...up };
    for (let i = 0; i < 30; i++) { moveStep(hill, up, 1, 0.5); moveStep(hill, down, -1, 0.5); }
    expect(up.fuel).toBeLessThan(down.fuel - 5);
    for (let y = 900; y < 1000; y++) for (let x = 600; x < 700; x++) t.mask[y * 3000 + x] = 1;
    let r = 'ok';
    for (let i = 0; i < 100 && r === 'ok'; i++) r = moveStep(t, m, 1, 0.1);
    expect(r).toBe('blocked');
    expect(m.x).toBeLessThan(600);
  });
});
