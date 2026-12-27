import { BARREL_LENGTH, GRAVITY, MAX_SPEED, PIVOT_Y, PROJECTILE_DT, TANK_CENTER_Y, WIND_ACCEL, type ProjectileSpec } from '@tl/shared';
import { dcos, dsin, rad } from './math';
import type { Terrain } from './terrain';

export interface Env { gravity: number; wind: number }
export interface Body { x: number; y: number; vx: number; vy: number }

export const pivotOf = (x: number, y: number, tilt: number) => ({ x: x + dsin(tilt) * PIVOT_Y, y: y - dcos(tilt) * PIVOT_Y });

export function muzzleOf(x: number, y: number, tilt: number, angleDeg: number, dir: 1 | -1) {
  const p = pivotOf(x, y, tilt);
  const a = rad(angleDeg);
  return { x: p.x + dir * dcos(a) * BARREL_LENGTH, y: p.y - dsin(a) * BARREL_LENGTH };
}

export function launchVelocity(angleDeg: number, power: number, dir: 1 | -1, speedMul = 1) {
  const v = (power / 100) * MAX_SPEED * speedMul;
  const a = rad(angleDeg);
  return { vx: dir * v * dcos(a), vy: -v * dsin(a) };
}

/** Semi-implicit Euler at a fixed step: velocity first, then position. */
export function stepProjectile(p: Body, spec: ProjectileSpec, env: Env, dt = PROJECTILE_DT) {
  p.vx += env.wind * WIND_ACCEL * spec.windFactor * dt;
  p.vy += GRAVITY * env.gravity * (spec.gravity ?? 1) * dt;
  if (spec.drag) {
    const f = 1 - spec.drag * dt;
    p.vx *= f; p.vy *= f;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/** Continuous collision: walk the segment pixel by pixel. Returns t in [0,1] or -1. */
export function traceTerrain(t: Terrain, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0, dy = y1 - y0;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    if (t.solid(x0 + dx * k, y0 + dy * k)) return k;
  }
  return -1;
}

/** Analytic segment/circle entry time in [0,1], or -1. */
export function traceCircle(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number): number {
  const dx = x1 - x0, dy = y1 - y0, fx = x0 - cx, fy = y0 - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a === 0) return -1;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < 0) return -1;
  const k = (-b - Math.sqrt(disc)) / (2 * a);
  return k >= 0 && k <= 1 ? k : -1;
}

/** Outward surface normal estimated from the local pixel neighbourhood. */
export function surfaceNormal(t: Terrain, x: number, y: number, r = 7) {
  let nx = 0, ny = 0;
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (i * i + j * j > r * r) continue;
    if (t.solid(x + i, y + j)) { nx -= i; ny -= j; }
  }
  const l = Math.sqrt(nx * nx + ny * ny);
  return l < 1e-6 ? { x: 0, y: -1 } : { x: nx / l, y: ny / l };
}

export interface ShotParams { x: number; y: number; tilt: number; angle: number; power: number; dir: 1 | -1; spec: ProjectileSpec }
export interface TargetCircle { x: number; y: number; r: number }

/** Lightweight forward simulation used by previews and by the AI. */
export function previewShot(t: Terrain, s: ShotParams, env: Env, targets: TargetCircle[] = [], maxTime = 12, every = 4, dt = PROJECTILE_DT) {
  const m = muzzleOf(s.x, s.y, s.tilt, s.angle, s.dir);
  const p: Body = { ...m, ...launchVelocity(s.angle, s.power, s.dir, s.spec.speed) };
  const points: number[] = [p.x, p.y];
  let apex = p.y;
  const steps = Math.floor(maxTime / dt);
  for (let i = 0; i < steps; i++) {
    const x0 = p.x, y0 = p.y;
    stepProjectile(p, s.spec, env, dt);
    apex = Math.min(apex, p.y);
    let k = traceTerrain(t, x0, y0, p.x, p.y);
    let hit = -1;
    targets.forEach((c, idx) => {
      const kc = traceCircle(x0, y0, p.x, p.y, c.x, c.y, c.r);
      if (kc >= 0 && (k < 0 || kc < k)) { k = kc; hit = idx; }
    });
    if (k >= 0) {
      const x = x0 + (p.x - x0) * k, y = y0 + (p.y - y0) * k;
      points.push(x, y);
      return { points, x, y, hit, apex, landed: true, time: i * dt };
    }
    if (i % every === every - 1) points.push(p.x, p.y);
    if (p.y > t.height + 60 || p.x < -700 || p.x > t.width + 700) break;
  }
  return { points, x: p.x, y: p.y, hit: -1, apex, landed: false, time: maxTime };
}
export const tankCircle = (x: number, y: number, r: number): TargetCircle => ({ x, y: y - TANK_CENTER_Y, r });
