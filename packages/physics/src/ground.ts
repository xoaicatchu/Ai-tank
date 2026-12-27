import { FUEL_PER_TURN, TANK_HALF_WIDTH } from '@tl/shared';
import { clamp, datan2 } from './math';
import type { Terrain } from './terrain';

const CLIMB = 20;

/** Height the tank rests at in column x, looking from just above its current y. */
export function supportY(t: Terrain, x: number, y: number, reach = 60): number {
  const from = y - CLIMB, to = y + reach;
  const c = t.scanDown(x, from, to);
  const l = t.scanDown(x - TANK_HALF_WIDTH, from, to), r = t.scanDown(x + TANK_HALF_WIDTH, from, to);
  // tracks bridge narrow cracks
  if (l < Infinity && r < Infinity) return Math.min(c, (l + r) / 2);
  return c;
}
export function tiltAt(t: Terrain, x: number, y: number): number {
  const l = t.scanDown(x - TANK_HALF_WIDTH, y - 26, y + 26), r = t.scanDown(x + TANK_HALF_WIDTH, y - 26, y + 26);
  const ly = l === Infinity ? (r === Infinity ? y : y + 10) : l;
  const ry = r === Infinity ? (l === Infinity ? y : y + 10) : r;
  return clamp(datan2(ry - ly, TANK_HALF_WIDTH * 2), -1.05, 1.05);
}

export interface Mover { x: number; y: number; tilt: number; fuel: number }
export type MoveResult = 'ok' | 'blocked' | 'nofuel' | 'falling';

/**
 * Advance one pixel. Client prediction and the server call exactly this,
 * so both end on the same pixel with the same fuel.
 */
export function moveStep(t: Terrain, m: Mover, dir: 1 | -1, fuelPerPx: number): MoveResult {
  if (m.fuel <= 0) return 'nofuel';
  const nx = m.x + dir;
  if (nx < 24 || nx > t.width - 24) return 'blocked';
  // slope measured over a longer baseline than the pixel noise
  const ahead = supportY(t, m.x + dir * 9, m.y, 30);
  if (m.y - ahead > 15) return 'blocked';
  // hull must not enter a wall or ceiling
  if (t.solid(nx + dir * 15, m.y - 26) || t.solid(nx, m.y - 34)) return 'blocked';
  const ny = supportY(t, nx, m.y);
  const slope = ahead === Infinity ? 0 : (m.y - ahead) / 9;
  m.fuel = Math.max(0, m.fuel - fuelPerPx * (slope > 0 ? 1 + slope * 1.3 : Math.max(0.55, 1 + slope * 0.5)));
  m.x = nx;
  if (ny - m.y > 7) return 'falling';
  m.y = ny;
  m.tilt = tiltAt(t, m.x, m.y);
  return 'ok';
}
export const maxFuelSteps = (fuelPerPx: number) => Math.ceil(FUEL_PER_TURN / (fuelPerPx * 0.55));
