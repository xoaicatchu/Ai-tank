import { TANKS, type WeaponDefinition } from '@tl/shared';
import type { HitTag, TankState } from '@tl/protocol';

export interface DamageContext {
  base: number;
  /** Distance from the blast centre to the hull, in px (0 = touching) */
  distance: number;
  radius: number;
  direct: boolean;
  critical: boolean;
  attacker: TankState | null;
  target: TankState;
  weapon: WeaponDefinition | null;
  multiplier: number;
  tag?: HitTag;
}
export type DamageStrategy = (c: DamageContext) => number;

/** Full damage near the centre, falling to 35% at the rim. */
export const radialDamage: DamageStrategy = (c) => {
  if (c.direct) return c.base * (c.critical ? 1.25 : 1);
  if (c.distance >= c.radius) return 0;
  const k = Math.max(0, c.distance / c.radius - 0.25) / 0.75;
  return c.base * (1 - 0.65 * k);
};
export const flatDamage: DamageStrategy = (c) => c.base;

/** Attacker bonuses, then target mitigation. */
export function finalDamage(strategy: DamageStrategy, c: DamageContext): number {
  let d = strategy(c) * c.multiplier;
  if (d <= 0) return 0;
  const target = TANKS[c.target.type];
  if (c.tag === 'thorns') return Math.max(1, Math.round(d)); // it was weighed once already
  if (c.attacker && c.weapon?.tags.includes('electric')) d *= 1 + TANKS[c.attacker.type].electricBonus;
  if (c.tag === 'burn') d *= 1 - target.burnResist;
  if (c.tag !== 'fall' && c.tag !== 'gas') d *= 1 - target.armor;
  return Math.max(1, Math.round(d));
}
