import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_LOADOUT, PERK_IDS, TANKS, type MissionKind, type Shells, type TankUps, type ItemId, type Lang, type PerkId, type TankTypeId, type WeaponId } from '@tl/shared';
import type { ChatMessage, Loadout, MatchConfig, MatchResult, Phase, RoomState, TankState } from '@tl/protocol';


interface Prefs {
  lang: Lang; music: number; sfx: number; ambient: number; muted: boolean;
  reduceShake: boolean; reduceFlash: boolean; /** the stick was explained once */ stickSeen: boolean; /** shots fired with mouse and keyboard while the guide was up */ deskShots: number;
  name: string; tank: TankTypeId; paints: Record<TankTypeId, string>; loadout: PerkId[]; /** the stage reached against bots */ stage: number;
  coins: number; ups: TankUps; shells: Shells; /** battles won in a row */ streak: number; daily: { day: number; done: Partial<Record<MissionKind, number>>; claimed: MissionKind[] }; gift: { day: number; row: number };
  set: (p: Partial<Omit<Prefs, 'set'>>) => void;
}
const randomName = () => `Pháo thủ ${Math.floor(1000 + Math.random() * 9000)}`;
export const usePrefs = create<Prefs>()(persist((set) => ({
  lang: 'vi', music: 0.5, sfx: 0.8, ambient: 0.5, muted: false, reduceShake: false,
  reduceFlash: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, stickSeen: false, deskShots: 0,
  name: randomName(), tank: 'RANGER', paints: Object.fromEntries(Object.values(TANKS).map((t) => [t.id, t.color])) as Prefs['paints'], loadout: [...DEFAULT_LOADOUT], stage: 1,
  coins: 150, ups: {}, shells: {}, streak: 0, daily: { day: 0, done: {}, claimed: [] }, gift: { day: 0, row: 0 },
  set: (p) => set(p),
}), { name: 'tl-prefs', version: 5, migrate: (old, from) => { const p = old as Prefs, kept = (p.loadout ?? []).filter((x) => PERK_IDS.includes(x)); return { ...p, loadout: [...kept, ...DEFAULT_LOADOUT.filter((x) => !kept.includes(x))].slice(0, 2), ...(from < 3 ? { paints: Object.fromEntries(Object.values(TANKS).map((t) => [t.id, t.color])) as Prefs['paints'] } : {}) }; } }));
export const myLoadout = (): Loadout => { const p = usePrefs.getState(); return { type: p.tank, paint: p.paints[p.tank], loadout: p.loadout }; };

export type Screen = 'home' | 'garage' | 'arsenal' | 'quests' | 'solo' | 'room' | 'join' | 'create' | 'queue' | 'leaderboard' | 'history' | 'settings' | 'battle';
interface AppState {
  screen: Screen; room: RoomState | null; chat: ChatMessage[]; online: boolean; ping: number; queue: { since: number; mode: string; ranked: boolean; size: number } | null;
  userId: string | null; elo: number; notice: string | null; joinCode: string; /** another round is wanted as soon as this many players sit in the room */ again: number;
  go: (s: Screen) => void; patch: (p: Partial<AppState>) => void; say: (msg: string) => void;
}
let noticeTimer = 0;
export const useApp = create<AppState>((set) => ({
  screen: 'home', room: null, chat: [], online: false, ping: 0, queue: null, userId: null, elo: 1200, notice: null, joinCode: '', again: 0,
  go: (screen) => set({ screen }), patch: (p) => set(p),
  say: (notice) => { set({ notice }); clearTimeout(noticeTimer); noticeTimer = window.setTimeout(() => set({ notice: null }), 2800); },
}));

export interface HudTank extends Pick<TankState, 'id' | 'name' | 'team' | 'type' | 'paint' | 'hp' | 'maxHp' | 'shield' | 'statuses' | 'alive' | 'connected' | 'bot' | 'hasSkill' | 'skillCd' | 'flyCd' | 'level'> {}
export interface Hud {
  ready: boolean; config: MatchConfig | null; mine: string[]; team: number | null; kind: 'local' | 'online' | 'replay';
  tanks: HudTank[]; current: string | null; round: number; turnId: number; wind: number; phase: Phase; endsAt: number; left: number;
  /** the tank the panel shows: mine, or whichever local player has the turn */
  self: string | null; myTurn: boolean; fuel: number; angle: number; power: number; dir: 1 | -1; /** the fire button is held and the force runs */ charging: boolean; last: { angle: number; power: number } | null;
  weapon: WeaponId; ammo: Partial<Record<WeaponId, number>>; items: Partial<Record<ItemId, number>>; itemUsed: boolean; flying: boolean; teleporting: boolean; placing: boolean;
  free: boolean; result: MatchResult | null; /** who ended in the water, the lava, the chasm */ fallen: string[]; eloDelta: Record<string, { before: number; delta: number }>; menu: boolean; /** the page that explains mouse and keyboard */ guide: boolean; chatOpen: boolean; banner: { text: string; sub?: string; key: number } | null; gravity: number;
}
export const emptyHud: Hud = {
  ready: false, config: null, mine: [], team: null, kind: 'local', tanks: [], current: null, round: 1, turnId: 0, wind: 0, phase: 'aiming', endsAt: 0, left: 0, self: null, myTurn: false,
  fuel: 100, angle: 45, power: 50, dir: 1, charging: false, last: null, weapon: 'STANDARD', ammo: {}, items: {}, itemUsed: false, flying: false, teleporting: false, placing: false, free: false,
  result: null, fallen: [], eloDelta: {}, menu: false, guide: false, chatOpen: false, banner: null, gravity: 1,
};
export const useHud = create<Hud>(() => ({ ...emptyHud }));
