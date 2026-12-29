import type { TankTypeId } from './tanks';
import type { WeaponId } from './weapons';

/** Growth between battles against bots. Online everybody fights with the plain values, so nobody wins by upgrades. */
export const UP_MAX = 10;
/** Armour and gun of one tank; a shell keeps its level on every tank that carries it. */
export type TankUp = { armor: number; gun: number };
export const upCost = (level: number) => 100 + 60 * level;
export const armorMul = (level: number) => 1 + 0.06 * level;
export const gunMul = (level: number) => 1 + 0.05 * level;
export const shellMul = (level: number) => 1 + 0.06 * level;
/** An upgraded shell also tears a wider hole; the way it flies never changes. */
export const blastMul = (level: number) => 1 + 0.025 * level;
/** One more round at level 4 and at level 8 */
export const shellExtra = (level: number) => Math.floor(level / 4);
export const tankLevel = (u?: TankUp) => 1 + (u ? u.armor + u.gun : 0);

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
