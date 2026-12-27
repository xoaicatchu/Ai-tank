import { TANK_CENTER_Y, TANK_HIT_RADIUS, type BehaviorSpec } from '@tl/shared';
import { surfaceNormal } from '@tl/physics';
import type { Hit, Projectile, Resolver } from './resolver';

/** Flight logic, looked up by `weapon.behavior.type`. Register a new key to add a new kind of shell. */
export interface ProjectileBehavior {
  onTick?(p: Projectile, r: Resolver): void;
  /** Return true if the behaviour consumed the hit and the projectile should not detonate now. */
  onTerrain?(p: Projectile, hit: Hit, r: Resolver): boolean;
}
type SpecOf<T extends BehaviorSpec['type']> = Extract<BehaviorSpec, { type: T }>;

export const BEHAVIORS: Record<BehaviorSpec['type'], ProjectileBehavior> = {
  ballistic: {},

  cluster: {
    onTick(p, r) {
      const s = p.behavior as SpecOf<'cluster'>;
      // at the apex, or shortly after launch when fired flat or downhill
      if (p.split || !(p.ascending ? p.vy >= 0 : p.age > 0.35)) return;
      p.split = true;
      r.kill(p, 'split');
      r.emit({ type: 'projectile:impact', id: p.id, weaponId: r.weapon!.id, x: Math.round(p.x), y: Math.round(p.y), radius: 30, damage: 0, kind: 'split' });
      for (let i = 0; i < s.count; i++) {
        const k = i - (s.count - 1) / 2;
        r.launch(p.x, p.y, p.vx + k * s.spread, p.vy - r.w.rng.range(20, 90), s.child, { type: 'ballistic' }, s.childImpact, true);
      }
    },
  },

  drill: {
    onTerrain(p, hit, r) {
      const s = p.behavior as SpecOf<'drill'>;
      const v = Math.hypot(p.vx, p.vy) || 1;
      const ux = p.vx / v, uy = p.vy / v;
      let d = 0, air = 0;
      let x = hit.x, y = hit.y;
      while (d < s.depth && y < r.w.hazardY) {
        d += 2; x += ux * 2; y += uy * 2;
        air = r.w.terrain.solid(x, y) ? 0 : air + 2;
        if (air > 12) break; // broke through the far side
        if (r.w.tanks.some((t) => t.alive && Math.hypot(t.x - x, t.y - TANK_CENTER_Y - y) < TANK_HIT_RADIUS + 6)) break;
      }
      const duration = d / s.speed;
      r.kill(p, 'impact', hit.x, hit.y);
      r.emit({ type: 'projectile:drill', id: p.id, x: Math.round(hit.x), y: Math.round(hit.y), x2: Math.round(x), y2: Math.round(y), duration });
      const parts = Math.max(1, Math.round(d / 38));
      for (let i = 0; i < parts; i++) {
        const a = i / parts, b = (i + 1) / parts;
        r.after(duration * b, () => r.carve({ x: hit.x + (x - hit.x) * a, y: hit.y + (y - hit.y) * a, x2: hit.x + (x - hit.x) * b, y2: hit.y + (y - hit.y) * b, r: s.tunnel, k: 'dig' }));
      }
      r.after(duration + 0.02, () => r.impact(p.impact, { ...hit, x, y }));
      return true;
    },
  },

  bounce: {
    onTerrain(p, hit, r) {
      const s = p.behavior as SpecOf<'bounce'>;
      if (p.bounces >= s.max || Math.hypot(p.vx, p.vy) < 70) return false;
      p.bounces++;
      const n = surfaceNormal(r.w.terrain, hit.x, hit.y);
      const dot = p.vx * n.x + p.vy * n.y;
      p.vx = (p.vx - 2 * dot * n.x) * s.restitution;
      p.vy = (p.vy - 2 * dot * n.y) * s.restitution;
      p.x = hit.x; p.y = hit.y;
      for (let i = 0; i < 24 && r.w.terrain.solid(p.x, p.y); i++) { p.x += n.x; p.y += n.y; }
      p.cleared = true;
      r.emit({ type: 'projectile:bounce', id: p.id, x: Math.round(hit.x), y: Math.round(hit.y), nx: n.x, ny: n.y });
      return true;
    },
  },
};
