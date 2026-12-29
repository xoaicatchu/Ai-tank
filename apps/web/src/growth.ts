import { BOSSES, GIFTS, missionsOf, paintStage, payFor, TANKS, UP_MAX, upCost, type MissionKind, type TankTypeId, type TankUp, type WeaponId } from '@tl/shared';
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

export const NO_UP: TankUp = { armor: 0, gun: 0 };
export const upOf = (tank: TankTypeId, ups = usePrefs.getState().ups) => ups[tank] ?? NO_UP;
const pay = (level: number) => { const p = usePrefs.getState(); if (level >= UP_MAX || p.coins < upCost(level)) return false; p.set({ coins: p.coins - upCost(level) }); return true; };
export function upTank(tank: TankTypeId, part: keyof TankUp) { const u = upOf(tank); if (pay(u[part])) usePrefs.getState().set({ ups: { ...usePrefs.getState().ups, [tank]: { ...u, [part]: u[part] + 1 } } }); }
export function upShell(id: WeaponId) { const l = usePrefs.getState().shells[id] ?? 0; if (pay(l)) usePrefs.getState().set({ shells: { ...usePrefs.getState().shells, [id]: l + 1 } }); }

export interface Earned { stage: number; pay: ReturnType<typeof payFor>; streak: number; /** the shell worth improving next: the one used most, but never the endless one when another was used */ shell: WeaponId; /** number of the boss paint this battle unlocked */ paint?: number }
const settled = new Map<string, Earned | null>();
/** Books a finished battle against bots exactly once, however often the result is shown. */
export function settle(session: Session, r: MatchResult): Earned | null {
  const old = settled.get(session.matchId); if (old !== undefined) return old;
  const local = session.kind === 'local' ? (session as LocalSession) : null;
  // the screen may still hold the result of the battle before: nothing is booked for a battle that is not over
  if (local && !local.match.result) return null;
  if (local) dropSave(); // paid once: a reload must not bring the last shot back
  const stage = local?.config.stage, me = r.players.find((p) => p.id === 'me');
  if (!local || !stage || !me) { settled.set(session.matchId, null); return null; }
  const p = usePrefs.getState(), won = r.winner === local.team, streak = won ? p.streak + 1 : 0, low = Math.min(...Object.values(upOf(me.type, p.ups)), ...TANKS[me.type].shells.map((w) => p.shells[w] ?? 0)), sum = payFor({ stage, won, damage: me.damage, streak, cheap: low < UP_MAX ? upCost(low) : 0 }), used = new Map<WeaponId, number>();
  for (const e of local.log) if (e.type === 'weapon:fire' && e.tankId === 'me') used.set(e.weaponId, (used.get(e.weaponId) ?? 0) + 1);
  const special = [...used].filter(([id]) => id !== 'STANDARD'), d = daily(), done = { ...d.done }, plus = (k: MissionKind, n: number) => { done[k] = (done[k] ?? 0) + n; };
  plus('win', +won); plus('hits', me.hits); plus('damage', me.damage); plus('kills', me.kills); plus('special', special.reduce((n, [, c]) => n + c, 0));
  p.set({ coins: p.coins + sum.total, streak, daily: { ...d, done }, ...(won && local.saved ? { stage: stage + 1 } : {}) });
  const shell = special.sort((a, b) => b[1] - a[1])[0]?.[0] ?? TANKS[me.type].shells[1], prize = BOSSES.findIndex((_, i) => paintStage(i) === stage), out: Earned = { stage, pay: sum, streak, shell, ...(won && local.saved && prize >= 0 ? { paint: prize } : {}) };
  settled.set(session.matchId, out); return out;
}
