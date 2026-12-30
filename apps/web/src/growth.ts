import { BOSSES, GIFTS, HUNT, huntPay, startLevel, TANK_IDS, tankCost, missionsOf, paintStage, payFor, TANKS, UP_MAX, upCost, type MissionKind, type TankTypeId, type TankUp, type WeaponId } from '@tl/shared';
import { dropSave, type LocalSession, type Session } from './game/session';
import type { MatchResult } from '@tl/protocol';
import { usePrefs } from './store';

/** What the player earns and what it is spent on. All of it stays in this browser and counts only in battles without a server. */
export const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); };
export interface Daily { day: number; done: Partial<Record<MissionKind, number>>; claimed: MissionKind[] }
export const daily = (d = usePrefs.getState().daily): Daily => (d.day === today() ? d : { day: today(), done: {}, claimed: [] });
/** The gift of today: which day in a row it is, and whether it still waits. */
export const gift = (g = usePrefs.getState().gift) => { const now = today(), row = g.day === now ? g.row : g.day === now - 1 ? g.row + 1 : 1; return { row, open: g.day !== now, coins: GIFTS[Math.min(row, GIFTS.length) - 1] }; };
/** Rewards that wait for a tap */
export const waiting = (d: Daily, open: boolean) => missionsOf(d.day).filter((m) => (d.done[m.kind] ?? 0) >= m.goal && !d.claimed.includes(m.kind)).length + +open;

const add = (coins: number) => usePrefs.getState().set({ coins: usePrefs.getState().coins + coins });
export function takeGift() { const g = gift(); if (!g.open) return; usePrefs.getState().set({ gift: { day: today(), row: g.row } }); add(g.coins); }
export function takeMission(kind: MissionKind) { const d = daily(), m = missionsOf(d.day).find((x) => x.kind === kind); if (!m || (d.done[kind] ?? 0) < m.goal || d.claimed.includes(kind)) return; usePrefs.getState().set({ daily: { ...d, claimed: [...d.claimed, kind] } }); add(m.coins); }

export const upOf = (tank: TankTypeId, ups = usePrefs.getState().ups): TankUp => ups[tank] ?? { lv: startLevel(tank), pick: [0, 0] };
/** A tank with a price belongs to the player once it has a level of its own, which it gets when it is bought. */
export const owns = (tank: TankTypeId, ups = usePrefs.getState().ups) => !TANKS[tank].price || !!ups[tank];
export const myTanks = (ups = usePrefs.getState().ups) => TANK_IDS.filter((t) => owns(t, ups));
/** Pays for a tank, takes it over at its first level and climbs in. */
export function buyTank(tank: TankTypeId) { const p = usePrefs.getState(), price = TANKS[tank].price ?? 0; if (owns(tank) || p.coins < price) return false; p.set({ coins: p.coins - price, ups: { ...p.ups, [tank]: upOf(tank) }, tank }); return true; }
/** The cheapest tank that is still for sale. */
export const nextTank = (ups = usePrefs.getState().ups) => TANK_IDS.filter((t) => !owns(t, ups)).sort((a, b) => TANKS[a].price! - TANKS[b].price!)[0];
/** Hunts of today that still pay double. */
export const doubles = (h = usePrefs.getState().hunt) => Math.max(0, HUNT.double - (h.day === today() ? h.runs : 0));
const pay = (level: number, cost: number) => { const p = usePrefs.getState(); if (level >= UP_MAX || p.coins < cost) return false; p.set({ coins: p.coins - cost }); return true; };
const keep = (tank: TankTypeId, u: TankUp) => usePrefs.getState().set({ ups: { ...usePrefs.getState().ups, [tank]: u } });
export function upTank(tank: TankTypeId) { const u = upOf(tank); if (pay(u.lv, tankCost(u.lv))) keep(tank, { ...u, lv: u.lv + 1 }); }
/** One of the two at a fork of the path; free, and as often as wanted. */
export function pickTalent(tank: TankTypeId, fork: number, k: 0 | 1) { const u = upOf(tank), pick: TankUp['pick'] = [...u.pick]; pick[fork] = k; keep(tank, { ...u, pick }); }
export function upShell(id: WeaponId) { const l = usePrefs.getState().shells[id] ?? 0; if (pay(l, upCost(l))) usePrefs.getState().set({ shells: { ...usePrefs.getState().shells, [id]: l + 1 } }); }

export interface Earned { stage: number; /** a coin hunt */ hunt?: boolean; pay: ReturnType<typeof payFor>; streak: number; /** the shell worth improving next: the one used most, but never the endless one when another was used */ shell: WeaponId; /** number of the boss paint this battle unlocked */ paint?: number }
const settled = new Map<string, Earned | null>();
/** Books a finished battle against bots exactly once, however often the result is shown. */
export function settle(session: Session, r: MatchResult): Earned | null {
  const old = settled.get(session.matchId); if (old !== undefined) return old;
  const local = session.kind === 'local' ? (session as LocalSession) : null;
  // the screen may still hold the result of the battle before: nothing is booked for a battle that is not over
  if (local && !local.match.result) return null;
  if (local) dropSave(); // paid once: a reload must not bring the last shot back
  const stage = local?.config.stage, me = r.players.find((p) => p.id === 'me');
  const hunt = local?.config.hunt;
  if (!local || !(stage || hunt) || !me) { settled.set(session.matchId, null); return null; }
  const p = usePrefs.getState(), won = r.winner === local.team, streak = hunt ? p.streak : won ? p.streak + 1 : 0, own = upOf(me.type, p.ups).lv, low = Math.min(...TANKS[me.type].shells.map((w) => p.shells[w] ?? 0)), cheap = Math.min(own < UP_MAX ? tankCost(own) : Infinity, low < UP_MAX ? upCost(low) : Infinity), double = doubles() > 0, sum = hunt ? huntPay({ level: hunt.level, damage: me.damage, kills: me.kills, cleared: won, left: Math.max(0, hunt.shots - r.rounds), double }) : payFor({ stage: stage!, won, damage: me.damage, streak, cheap: Number.isFinite(cheap) ? cheap : 0 }), used = new Map<WeaponId, number>();
  for (const e of local.log) if (e.type === 'weapon:fire' && e.tankId === 'me') used.set(e.weaponId, (used.get(e.weaponId) ?? 0) + 1);
  const special = [...used].filter(([id]) => id !== 'STANDARD'), d = daily(), done = { ...d.done }, plus = (k: MissionKind, n: number) => { done[k] = (done[k] ?? 0) + n; };
  if (!hunt) plus('win', +won); plus('hits', me.hits); plus('damage', me.damage); plus('kills', me.kills); plus('special', special.reduce((n, [, c]) => n + c, 0));
  p.set({ coins: p.coins + sum.total, streak, daily: { ...d, done }, ...(hunt ? { hunt: { day: today(), runs: (p.hunt.day === today() ? p.hunt.runs : 0) + 1 } } : {}), ...(won && stage && local.saved ? { stage: stage + 1 } : {}) });
  const shell = special.sort((a, b) => b[1] - a[1])[0]?.[0] ?? TANKS[me.type].shells[1], prize = BOSSES.findIndex((_, i) => paintStage(i) === stage), out: Earned = { stage: stage ?? hunt!.level, ...(hunt ? { hunt: true } : {}), pay: sum, streak, shell, ...(won && local.saved && prize >= 0 ? { paint: prize } : {}) };
  settled.set(session.matchId, out); return out;
}
