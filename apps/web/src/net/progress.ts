import { TANK_IDS, WEAPON_IDS, type TankUps, type Shells } from '@tl/shared';
import { clean, fresh, useApp, usePrefs, type Prefs } from '../store';
import { api } from './client';

/** What belongs to the player and not to the device: it follows the account. */
const KEYS = ['tank', 'paints', 'loadout', 'stage', 'coins', 'ups', 'shells', 'streak', 'daily', 'gift', 'hunt'] as const;
export type Save = Pick<Prefs, (typeof KEYS)[number]>;
/** in one fixed order, so that equal progress is equal text */
const sort = (v: unknown): unknown => (Array.isArray(v) ? v.map(sort) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sort(x)])) : v);
export const pack = (p: Save) => JSON.stringify(sort(Object.fromEntries(KEYS.map((k) => [k, p[k]]))));
const mine = () => pack(usePrefs.getState());

/** Two places played on without knowing of each other. Nothing that was bought gets lost: the higher level wins, and coins earned or spent here since `base` are added to what the account has. */
export function merge(there: Save, here: Save, base: Save): Save {
  const ups: TankUps = {}, shells: Shells = {};
  for (const t of TANK_IDS) { const a = there.ups[t], b = here.ups[t]; if (a || b) ups[t] = !a || (b && b.lv >= a.lv) ? b : a; }
  for (const w of WEAPON_IDS) { const n = Math.max(there.shells[w] ?? 0, here.shells[w] ?? 0); if (n) shells[w] = n; }
  const day = (a: Save['daily'], b: Save['daily']) => { if (a.day !== b.day) return a.day > b.day ? a : b; const done = { ...a.done }; for (const [k, n] of Object.entries(b.done)) done[k as keyof typeof done] = Math.max(n!, done[k as keyof typeof done] ?? 0); return { day: a.day, done, claimed: [...new Set([...a.claimed, ...b.claimed])] }; };
  return {
    ...here, stage: Math.max(there.stage, here.stage), coins: Math.max(0, there.coins + here.coins - base.coins), ups, shells, daily: day(there.daily, here.daily), gift: there.gift.day > here.gift.day ? there.gift : here.gift,
    hunt: there.hunt.day !== here.hunt.day ? (there.hunt.day > here.hunt.day ? there.hunt : here.hunt) : { day: here.hunt.day, runs: Math.max(there.hunt.runs, here.hunt.runs) },
  };
}

/** The last state that the account and this browser agreed on. */
const META = 'tl-sync';
interface Meta { user: string; rev: number; data: string }
const meta = (): Meta | null => { try { const m = JSON.parse(localStorage.getItem(META) ?? 'null'); return m && typeof m.user === 'string' && typeof m.data === 'string' && Number.isInteger(m.rev) ? m : null; } catch { return null; } };
const agree = (m: Meta) => { try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* storage full or blocked: the next visit merges */ } };
const read = (data: string): Save => { let v: unknown; try { v = JSON.parse(data); } catch { v = {}; } return clean(v, fresh()); };

let running: Promise<boolean> | null = null, timer = 0, member: string | null = null, quiet = false;
const apply = (s: Save) => { quiet = true; usePrefs.getState().set(Object.fromEntries(KEYS.map((k) => [k, s[k]])) as Partial<Save>); quiet = false; };
const mark = (saved: 'yes' | 'no' | 'wait') => { if (useApp.getState().saved !== saved) useApp.getState().patch({ saved }); };

async function round(user: string, first: boolean): Promise<boolean> {
  for (let i = 0; i < 4; i++) {
    let m = meta(); if (m?.user !== user) m = null;
    if (!m || first || i) {
      const s = await api<{ rev: number; data: string | null }>('/save'); if (member !== user) return false;
      // a browser that never met this account starts from what everybody starts with, so all that was earned as a guest comes along
      if (s.data !== null && s.rev !== m?.rev) { const base = m?.data ?? pack(fresh()), there = read(s.data); apply(mine() === base ? there : merge(there, usePrefs.getState(), read(base))); }
      m = { user, rev: s.rev, data: s.data === null ? '' : pack(read(s.data)) }; if (s.data !== null) agree(m); first = false;
    }
    const data = mine(); if (data === m.data) return true;
    try { const { rev } = await api<{ rev: number }>('/save', { method: 'POST', body: { rev: m.rev, data }, keepalive: true }); if (member !== user) return false; agree({ user, rev, data }); if (mine() === data) return true; i = 0; } catch (e) { if ((e as Error).message !== 'STALE') throw e; }
  }
  return false;
}
/** Brings account and browser together. True when both hold the same. */
export function syncNow(first = false): Promise<boolean> {
  clearTimeout(timer); if (!member) return Promise.resolve(false);
  if (running) return running.then(() => (member && (first || mine() !== meta()?.data) ? syncNow(first) : !!member));
  const user = member; mark('wait');
  running = round(user, first).catch(() => false).then((ok) => { running = null; if (member === user) { mark(ok ? 'yes' : 'no'); if (!ok) timer = window.setTimeout(() => void syncNow(true), 15000); } return ok; });
  return running;
}
/** Called with every identity the server gives: only an account with a name of its own keeps progress. */
export function follow(user: string | null) {
  if (member === user) return;
  // what lies here belongs to somebody else's account, where it is already kept
  const m = meta(); if (user && m && m.user !== user) forget();
  member = user; clearTimeout(timer); mark('no'); if (user) void syncNow(true);
}
/** Another player may sit down here: the browser starts from nothing again. */
export function forget() { member = null; clearTimeout(timer); try { localStorage.removeItem(META); } catch { /* nothing was kept */ } apply(fresh()); }

usePrefs.subscribe(() => { if (quiet || !member) return; if (mine() === meta()?.data) return; mark('wait'); clearTimeout(timer); timer = window.setTimeout(() => void syncNow(), 2500); });
document.addEventListener('visibilitychange', () => { if (document.hidden && member && !running && mine() !== meta()?.data) void syncNow(); });
