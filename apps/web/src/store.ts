import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { startLevel, DEFAULT_LOADOUT, LOADOUT_SIZE, fromBars, ITEM_IDS, TANK_IDS, TANKS, UP_MAX, WEAPON_IDS, type MissionKind, type Shells, type TankUps, type ItemId, type Lang, type TankTypeId, type WeaponId } from '@tl/shared';
import type { ChatMessage, Loadout, MatchConfig, MatchResult, Phase, RoomState, TankState } from '@tl/protocol';


export interface Prefs {
  lang: Lang; music: number; sfx: number; ambient: number; muted: boolean;
  reduceShake: boolean; reduceFlash: boolean; /** the stick was explained once */ stickSeen: boolean; /** shots fired with mouse and keyboard while the guide was up */ deskShots: number;
  name: string; tank: TankTypeId; paints: Record<TankTypeId, string>; loadout: ItemId[]; /** the stage reached against bots */ stage: number;
  coins: number; ups: TankUps; shells: Shells; /** battles won in a row */ streak: number; daily: { day: number; done: Partial<Record<MissionKind, number>>; claimed: MissionKind[] }; gift: { day: number; row: number }; /** coin hunts played on that day */ hunt: { day: number; runs: number };
  set: (p: Partial<Omit<Prefs, 'set'>>) => void;
}
const randomName = () => `Pháo thủ ${Math.floor(1000 + Math.random() * 9000)}`;
/** The name everybody starts with follows the language; a name of one's own stays. */
const named = <T extends { name: string; lang: Lang }>(p: T): T => { const n = /^(?:Pháo thủ|Gunner) (\d{4})$/.exec(p.name)?.[1]; return n ? { ...p, name: `${p.lang === 'vi' ? 'Pháo thủ' : 'Gunner'} ${n}` } : p; };
/** What was stored may be damaged or edited by hand: every field that makes no sense goes back to its default, the others stay. */
export function clean(saved: unknown, d: Prefs): Prefs {
  const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, unknown>, s = obj(saved);
  const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or), int = (v: unknown, lo: number, hi: number, or: number) => Math.floor(num(v, lo, hi, or)), yes = (v: unknown, or: boolean) => (typeof v === 'boolean' ? v : or);
  const some = <K extends string>(keys: readonly K[], from: unknown, f: (v: unknown) => number) => { const o = obj(from); return Object.fromEntries(keys.filter((k) => f(o[k]) > 0).map((k) => [k, f(o[k])])) as Partial<Record<K, number>>; };
  const paints = obj(s.paints), ups = obj(s.ups), daily = obj(s.daily), gift = obj(s.gift), hunt = obj(s.hunt), jobs: MissionKind[] = ['win', 'hits', 'damage', 'kills', 'special'], name = typeof s.name === 'string' ? s.name.trim().slice(0, 18) : '';
  return named({
    ...d, lang: s.lang === 'en' || s.lang === 'vi' ? s.lang : d.lang, music: num(s.music, 0, 1, d.music), sfx: num(s.sfx, 0, 1, d.sfx), ambient: num(s.ambient, 0, 1, d.ambient), muted: yes(s.muted, d.muted), reduceShake: yes(s.reduceShake, d.reduceShake), reduceFlash: yes(s.reduceFlash, d.reduceFlash), stickSeen: yes(s.stickSeen, d.stickSeen), deskShots: int(s.deskShots, 0, 99, d.deskShots),
    name: name || d.name, tank: TANK_IDS.includes(s.tank as TankTypeId) && (!TANKS[s.tank as TankTypeId].price || ups[s.tank as string]) ? (s.tank as TankTypeId) : d.tank, paints: Object.fromEntries(TANK_IDS.map((t) => [t, /^#[\da-f]{6}$/i.test(String(paints[t])) ? paints[t] : d.paints[t]])) as Prefs['paints'],
    loadout: Array.isArray(s.loadout) ? [...new Set(s.loadout as ItemId[])].filter((x) => ITEM_IDS.includes(x)).slice(0, LOADOUT_SIZE) : d.loadout, stage: int(s.stage, 1, 9999, d.stage), coins: int(s.coins, 0, 1e9, d.coins),
    ups: Object.fromEntries(TANK_IDS.filter((t) => ups[t]).map((t) => { const u = obj(ups[t]); return [t, { lv: int(u.lv, startLevel(t), UP_MAX, startLevel(t)), pick: [0, 1].map((i) => (Array.isArray(u.pick) && u.pick[i] === 1 ? 1 : 0)) as [0 | 1, 0 | 1] }]; })), shells: some(WEAPON_IDS, s.shells, (v) => int(v, 0, UP_MAX, 0)), streak: int(s.streak, 0, 1e6, d.streak),
    daily: { day: int(daily.day, 0, 1e6, 0), done: some(jobs, daily.done, (v) => int(v, 0, 1e9, 0)), claimed: Array.isArray(daily.claimed) ? jobs.filter((k) => (daily.claimed as unknown[]).includes(k)) : [] }, gift: { day: int(gift.day, 0, 1e6, 0), row: int(gift.row, 0, 1e6, 0) }, hunt: { day: int(hunt.day, 0, 1e6, 0), runs: int(hunt.runs, 0, 1e6, 0) },
  });
}
/** What everybody begins with. */
const earned = () => ({
  tank: 'RANGER' as TankTypeId, paints: Object.fromEntries(Object.values(TANKS).map((t) => [t.id, t.color])) as Prefs['paints'], loadout: [...DEFAULT_LOADOUT], stage: 1,
  coins: 150, ups: {} as TankUps, shells: {} as Shells, streak: 0, daily: { day: 0, done: {}, claimed: [] } as Prefs['daily'], gift: { day: 0, row: 0 }, hunt: { day: 0, runs: 0 },
});
export const fresh = (): Prefs => ({ ...usePrefs.getState(), ...earned() });
export const usePrefs = create<Prefs>()(persist((set) => ({
  lang: 'vi', music: 0.5, sfx: 0.8, ambient: 0.5, muted: false, reduceShake: false,
  reduceFlash: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, stickSeen: false, deskShots: 0,
  name: randomName(), ...earned(),
  set: (p) => set((s) => (p.name !== undefined || p.lang ? named({ ...s, ...p }) : p)),
}), { name: 'tl-prefs', version: 6, merge: (saved, now) => clean(saved, now), migrate: (old, from) => {
    const p = (old ?? {}) as Prefs, kept = (Array.isArray(p.loadout) ? p.loadout : []).filter((x) => ITEM_IDS.includes(x));
    // plating and gun became one path: every coin that was spent counts, what is left over comes back
    if (from < 6 && p.ups && typeof p.ups === 'object') { let back = 0; const ups: TankUps = {}; for (const t of TANK_IDS) { const u = (p.ups as Record<string, { armor?: number; gun?: number }>)[t]; if (!u) continue; const n = (v?: number) => Math.min(UP_MAX, Math.max(0, Math.floor(Number(v)) || 0)), r = fromBars(n(u.armor), n(u.gun)); ups[t] = { lv: r.lv, pick: [0, 0] }; back += r.back; } p.ups = ups; p.coins = (Number(p.coins) || 0) + back; }
    return { ...p, loadout: [...kept, ...DEFAULT_LOADOUT.filter((x) => !kept.includes(x))].slice(0, 2), ...(from < 3 ? { paints: Object.fromEntries(Object.values(TANKS).map((t) => [t.id, t.color])) as Prefs['paints'] } : {}) }; } }));
export const myLoadout = (): Loadout => { const p = usePrefs.getState(); return { type: p.tank, paint: p.paints[p.tank], loadout: p.loadout }; };

export type Screen = 'home' | 'garage' | 'arsenal' | 'quests' | 'solo' | 'room' | 'join' | 'create' | 'queue' | 'leaderboard' | 'history' | 'settings' | 'account' | 'battle';
interface AppState {
  screen: Screen; room: RoomState | null; chat: ChatMessage[]; online: boolean; ping: number; queue: { since: number; mode: string; ranked: boolean; size: number } | null;
  userId: string | null; /** the name of a registered account */ username: string | null; /** does the account hold the coins and tanks of this browser */ saved: 'yes' | 'no' | 'wait'; /** the tank the garage opens on */ look: TankTypeId | null; elo: number; notice: string | null; joinCode: string; /** another round is wanted as soon as this many players sit in the room */ again: number; /** players whose connection is lost, and until when (server clock) their place is kept */ away: Record<string, number>;
  go: (s: Screen) => void; patch: (p: Partial<AppState>) => void; say: (msg: string) => void;
}
let noticeTimer = 0;
export const useApp = create<AppState>((set) => ({
  screen: 'home', room: null, chat: [], online: false, ping: 0, queue: null, userId: null, username: null, saved: 'no', look: null, elo: 1200, notice: null, joinCode: '', again: 0, away: {},
  go: (screen) => set({ screen }), patch: (p) => set(p),
  say: (notice) => { set({ notice }); clearTimeout(noticeTimer); noticeTimer = window.setTimeout(() => set({ notice: null }), 2800); },
}));

export interface HudTank extends Pick<TankState, 'id' | 'name' | 'team' | 'type' | 'paint' | 'hp' | 'maxHp' | 'shield' | 'statuses' | 'alive' | 'connected' | 'bot' | 'flyCd' | 'level' | 'boss'> {}
export interface Hud {
  ready: boolean; config: MatchConfig | null; mine: string[]; team: number | null; kind: 'local' | 'online' | 'replay';
  tanks: HudTank[]; current: string | null; round: number; turnId: number; wind: number; phase: Phase; endsAt: number; left: number;
  /** the tank the panel shows: mine, or whichever local player has the turn */
  self: string | null; myTurn: boolean; /** the own gun can be laid, also while the others play */ canAim: boolean; fuel: number; angle: number; power: number; dir: 1 | -1; /** the fire button is held and the force runs */ charging: boolean; /** the finger has slid off the fire button: letting go takes the shot back */ out: boolean; last: { angle: number; power: number } | null;
  weapon: WeaponId; ammo: Partial<Record<WeaponId, number>>; items: Partial<Record<ItemId, number>>; itemUsed: boolean; flying: boolean; teleporting: boolean; placing: boolean;
  free: boolean; result: MatchResult | null; /** who ended in the water, the lava, the chasm */ fallen: string[]; eloDelta: Record<string, { before: number; delta: number }>; menu: boolean; /** the page that explains mouse and keyboard */ guide: boolean; chatOpen: boolean; banner: { text: string; sub?: string; key: number; /** the red band that announces a boss */ boss?: boolean } | null; /** the turns of the others run at double speed */ fast: boolean; gravity: number;
}
export const emptyHud: Hud = {
  ready: false, config: null, mine: [], team: null, kind: 'local', tanks: [], current: null, round: 1, turnId: 0, wind: 0, phase: 'aiming', endsAt: 0, left: 0, self: null, myTurn: false, canAim: false,
  fuel: 100, angle: 45, power: 50, dir: 1, charging: false, out: false, last: null, weapon: 'STANDARD', ammo: {}, items: {}, itemUsed: false, flying: false, teleporting: false, placing: false, free: false,
  result: null, fallen: [], eloDelta: {}, menu: false, guide: false, chatOpen: false, banner: null, fast: false, gravity: 1,
};
export const useHud = create<Hud>(() => ({ ...emptyHud }));
