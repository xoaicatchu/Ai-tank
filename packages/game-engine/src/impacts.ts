import { GRAVITY, TANK_CENTER_Y, TANK_HIT_RADIUS, type ImpactSpec } from '@tl/shared';
import type { Hit, Resolver } from './resolver';

/** Impact effects (explosion, terrain, status, zones, strikes), looked up by `impact.type`. */
export type ImpactEffect<T extends ImpactSpec['type']> = (spec: Extract<ImpactSpec, { type: T }>, hit: Hit, r: Resolver) => void;
type Registry = { [K in ImpactSpec['type']]: ImpactEffect<K> };

const near = (r: Resolver, x: number, y: number, radius: number) =>
  r.w.tanks.filter((t) => t.alive && Math.hypot(t.x - x, t.y - TANK_CENTER_Y - y) - TANK_HIT_RADIUS < radius);

export function firePoints(r: Pick<Resolver, 'w'>, x: number, y: number, size: number, from = -1, to = 1) {
  const pts: { x: number; y: number }[] = [];
  for (const side of [-1, 1]) {
    if (side < from || side > to) continue;
    let py = y;
    for (let d = side === 1 ? 0 : 15; d <= size; d += 15) {
      const gx = Math.round(x + side * d);
      const gy = r.w.terrain.scanDown(gx, py - 24, py + 70);
      if (gy === Infinity || gy > r.w.hazardY || r.w.terrain.solid(gx, gy - 6)) break; // fire will not climb walls or leap gaps
      pts.push({ x: gx, y: gy });
      py = gy;
    }
  }
  return pts.sort((a, b) => a.x - b.x);
}

const mark = (r: Resolver, hit: Hit) =>
  r.emit({ type: 'projectile:impact', id: hit.projectile, weaponId: r.weapon!.id, x: Math.round(hit.x), y: Math.round(hit.y), radius: 24, damage: 0, kind: 'mark' });

export const IMPACTS: Registry = {
  explode(s, hit, r) {
    const kind = r.weapon?.id === 'ICE' ? 'ice' : r.weapon?.id === 'BLACK_HOLE' ? 'void' : 'burn';
    if (s.delay) r.after(s.delay, () => r.explode(hit.x, hit.y, s, { ...hit, direct: null }, kind));
    else r.explode(hit.x, hit.y, s, hit, kind);
  },

  zone(s, hit, r) {
    const owner = r.shooter?.id ?? '';
    // wait for the crater so flames sit on the new surface
    r.after(0.15, () => {
      const y = r.w.terrain.scanDown(hit.x, hit.y - 20);
      const points = s.zone === 'fire' ? firePoints(r, hit.x, Math.min(y, r.w.hazardY), s.size) : [{ x: Math.round(hit.x), y: Math.round(hit.y - 20) }];
      r.addZone({ kind: s.zone, owner, rounds: s.rounds, damage: Math.round(s.damage * r.multiplier), points, r: s.zone === 'fire' ? 30 : s.size });
    });
  },

  status(s, hit, r) {
    for (const t of near(r, hit.x, hit.y, s.radius)) {
      if (r.shooter && t !== r.shooter && t.team === r.shooter.team && !r.w.friendlyFire) continue;
      r.applyStatus(t, s.status, s.turns);
    }
  },

  land(_s, hit, r) { r.land(hit); },

  scatter(s, hit, r) {
    r.emit({ type: 'projectile:impact', id: hit.projectile, weaponId: r.weapon!.id, x: Math.round(hit.x), y: Math.round(hit.y), radius: 30, damage: 0, kind: 'split' });
    // thrown up out of the crater, a fan that comes down around it
    for (let i = 0; i < s.count; i++) r.launch(hit.x, hit.y - 8, (i - (s.count - 1) / 2) * s.spread, -r.w.rng.range(210, 290), s.child, { type: 'ballistic' }, s.childImpact, true);
  },

  arcs(s, hit, r) {
    const targets = near(r, hit.x, hit.y, s.radius).map((t) => ({ x: Math.round(t.x), y: Math.round(t.y - TANK_CENTER_Y) }));
    r.emit({ type: 'fx:arcs', x: Math.round(hit.x), y: Math.round(hit.y), targets, radius: s.radius });
  },

  blackhole(s, hit, r) {
    r.emit({ type: 'fx:blackhole', x: Math.round(hit.x), y: Math.round(hit.y), radius: s.radius, duration: s.duration });
    r.addForce({ x: hit.x, y: hit.y - 30, radius: s.radius, force: s.force }, s.duration);
  },

  airstrike(s, hit, r) {
    mark(r, hit);
    const dir = r.shooter?.dir ?? 1, speed = 900, planeY = 70, span = 1400;
    const vx = dir * 130, vy = 260, g = GRAVITY * r.w.env.gravity;
    r.after(0.8, () => {
      const x0 = hit.x - dir * span;
      r.emit({ type: 'fx:plane', kind: 'bomber', x0: Math.round(x0), x1: Math.round(hit.x + dir * span), y: planeY, duration: (span * 2) / speed });
      const drop = Math.max(60, hit.y - planeY);
      const fall = (-vy + Math.sqrt(vy * vy + 2 * g * drop)) / g;
      for (let i = 0; i < s.bombs; i++) {
        const x = hit.x + dir * (i - (s.bombs - 1) / 2) * s.spacing - vx * fall;
        r.after(Math.abs(x - x0) / speed, () => r.launch(x, planeY + 14, vx, vy, s.child, { type: 'ballistic' }, s.childImpact, true));
      }
    });
  },

  storm(s, hit, r) {
    mark(r, hit);
    const top = Math.max(30, hit.y - 340);
    r.emit({ type: 'fx:storm', x: Math.round(hit.x), y: Math.round(top), duration: 0.8 + s.strikes * 0.38 });
    for (let i = 0; i < s.strikes; i++) r.after(0.8 + i * 0.38, () => {
      const x = hit.x + r.w.rng.range(-s.width, s.width);
      const ground = Math.min(r.w.terrain.scanDown(x, top), r.w.hazardY);
      const struck = r.w.tanks.find((t) => t.alive && Math.abs(t.x - x) < TANK_HIT_RADIUS && t.y > top && t.y <= ground + 30) ?? null;
      const y = struck ? struck.y - TANK_CENTER_Y : ground;
      r.emit({ type: 'fx:strike', x: Math.round(x), y0: Math.round(top), y: Math.round(y) });
      r.explode(x, y, { damage: s.damage, radius: s.radius, crater: s.crater, knockback: 60 }, { ...hit, x, y, direct: struck, critical: false });
    });
  },

  meteor(s, hit, r) {
    mark(r, hit);
    const dir = r.shooter?.dir ?? 1;
    const px = hit.x - dir * 430, py = Math.min(-120, hit.y - 950);
    r.emit({ type: 'fx:portal', x: Math.round(px), y: Math.round(py), duration: 1 + s.count * 0.3 });
    for (let i = 0; i < s.count; i++) r.after(0.9 + i * 0.3, () => {
      const tx = hit.x + r.w.rng.range(-s.spread, s.spread), ty = hit.y;
      const time = Math.hypot(tx - px, ty - py) / 1000;
      const g = GRAVITY * r.w.env.gravity * (s.child.gravity ?? 1);
      r.launch(px, py, (tx - px) / time, (ty - py) / time - (g * time) / 2, s.child, { type: 'ballistic' }, s.childImpact, true);
    });
  },
};
