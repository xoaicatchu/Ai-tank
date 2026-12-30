import type { TankTypeId } from './tanks';
import type { WeaponId } from './weapons';

/** Growth between battles against bots. Online everybody fights with the plain values, so nobody wins by upgrades. */
export const UP_MAX = 10;
/** One tank: its level from 1 to 10, and which of the two talents is on at each fork of its path. A shell keeps its own level on every tank that carries it. */
export type TankUp = { lv: number; pick: [0 | 1, 0 | 1] };
export const upCost = (level: number) => 100 + 60 * level;
/** from level `lv` to the next: plating and gun grow together */
export const tankCost = (lv: number) => 2 * upCost(lv - 1);
export const armorMul = (lv: number) => 1 + 0.06 * (lv - 1);
export const gunMul = (lv: number) => 1 + 0.05 * (lv - 1);
export type TalentId = 'FUEL' | 'GUARD' | 'STOCK' | 'KIT' | 'MASTER';
/** The stops of the path: at two of them one of two talents is chosen, which may be changed at any time; the last one doubles what only this tank has. */
export const FORKS: { lv: number; talents: [TalentId, TalentId] }[] = [{ lv: 3, talents: ['FUEL', 'GUARD'] }, { lv: 6, talents: ['STOCK', 'KIT'] }];
export const MASTER_LV = 10;
export const TALENT = { fuel: 60, guard: 0.2 } as const;
export const talentsOf = (u?: TankUp): TalentId[] => (u ? [...FORKS.filter((f) => u.lv >= f.lv).map((f, i) => f.talents[u.pick[i]]), ...(u.lv >= MASTER_LV ? ['MASTER' as const] : [])] : []);
/** What was bought before the two bars became one path: the level the same coins pay for now, and the coins left over. */
export function fromBars(armor: number, gun: number): { lv: number; back: number } {
  let back = 0, lv = 1; for (const n of [armor, gun]) for (let k = 0; k < n; k++) back += upCost(k);
  while (lv < UP_MAX && back >= tankCost(lv)) back -= tankCost(lv++);
  return { lv, back };
}
export const shellMul = (level: number) => 1 + 0.06 * level;
/** An upgraded shell also tears a wider hole; the way it flies never changes. */
export const blastMul = (level: number) => 1 + 0.025 * level;
/** One more round at level 4 and at level 8 */
export const shellExtra = (level: number) => Math.floor(level / 4);
export const tankLevel = (u?: TankUp) => u?.lv ?? 1;

/** Every fifth stage a boss waits. */
export const isBoss = (stage: number) => stage % 5 === 0;
/** A boss battle comes to an end: after this round every hit, on both sides, grows with each further round, and the supply plane comes every round. */
export const SHOWDOWN = 4;
export const showdown = (stage: number | undefined, round: number) => (stage && isBoss(stage) ? 1 + 0.2 * Math.max(0, round - SHOWDOWN) : 1);
export const streakBonus = (streak: number) => Math.min(0.5, 0.1 * Math.max(0, streak - 1));
export interface Pay { base: number; damage: number; boss: number; streak: number; total: number }
/** Coins for one battle. `streak` counts this win. A lost battle pays at least half of `cheap`, the price of the cheapest upgrade, so two of them always buy one; but never as much as a win. */
export function payFor(o: { stage: number; won: boolean; damage: number; streak: number; cheap?: number }): Pay {
  const win = 100 + 10 * Math.min(30, o.stage), base = o.won ? win : Math.max(30, Math.min(win * 0.75, Math.ceil((o.cheap ?? 0) / 2))) | 0, damage = Math.round(Math.min(3000, o.damage) / 20), boss = o.won && isBoss(o.stage) ? 200 : 0, streak = o.won ? Math.round((base + damage) * streakBonus(o.streak)) : 0;
  return { base, damage, boss, streak, total: base + damage + boss + streak };
}

/** Coin hunt: targets that do not shoot back, a fixed number of shots, and coins for whatever is hit. The first runs of a day pay double. */
export const HUNT = { shots: 8, targets: 4, double: 5 } as const;
/** How much health its targets have, as a part of a tank's: they grow with the stage that was reached, like everything else. */
export const huntTough = (level: number) => Math.min(1.6, 0.34 + 0.02 * (level - 1));
/** coins in one van */
export const vanPay = (level: number) => 30 + 2 * Math.min(30, level);
export function huntPay(o: { level: number; damage: number; kills: number; cleared: boolean; left: number; double: boolean }): Pay {
  const s = Math.min(30, o.level), base = o.kills * vanPay(s), damage = Math.round(Math.min(3000, o.damage) / 20), clear = o.cleared ? 40 + 4 * s + 15 * o.left : 0, streak = o.double ? base + damage + clear : 0;
  return { base, damage, boss: clear, streak, total: base + damage + clear + streak };
}

export type MissionKind = 'win' | 'hits' | 'damage' | 'kills' | 'special';
export interface Mission { kind: MissionKind; goal: number; coins: number }
const MISSIONS: Mission[] = [
  { kind: 'win', goal: 2, coins: 120 }, { kind: 'hits', goal: 8, coins: 90 }, { kind: 'damage', goal: 3000, coins: 110 }, { kind: 'special', goal: 6, coins: 90 }, { kind: 'kills', goal: 3, coins: 110 },
];
/** Three jobs for each day, the same all day long. */
export const missionsOf = (day: number): Mission[] => [0, 1, 2].map((i) => MISSIONS[(day * 2 + i) % MISSIONS.length]);
/** What each day in a row brings; after the seventh it stays there. */
export const GIFTS = [60, 80, 100, 130, 160, 200, 300];

export type Shells = Partial<Record<WeaponId, number>>;
export type TankUps = Partial<Record<TankTypeId, TankUp>>;
