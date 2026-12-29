import { Match } from '@tl/game-engine';
import { armorMul, bossTank, BOT_NAMES, botPerks, gunMul, isBoss, MAP_IDS, MODE_SLOTS, PAINTS, stageLevel, stagePerks, stagePower, stageTough, tankLevel, TANK_IDS, TANKS, type BotLevel, type GameMode, type MapId, type TankTypeId } from '@tl/shared';
import type { GameEvent, Intent, IntentReply, MatchConfig, MatchSnapshot, PlayerSetup, ReplayData } from '@tl/protocol';
import { myLoadout, usePrefs } from '../store';

export type IntentInput = Intent extends infer I ? (I extends Intent ? Omit<I, 'turnId' | 'actionId'> : never) : never;

/** What the battle scene needs, whoever is running the simulation. */
export interface Session {
  kind: 'local' | 'online' | 'replay';
  matchId: string;
  mine: string[];
  team: number | null;
  /** events are shown this many ms after their timestamp, to absorb jitter */
  delay: number;
  now(): number;
  update(dt: number): void;
  snapshot(): MatchSnapshot;
  /** events received since the last call */
  drain(): GameEvent[];
  /** a full resynchronisation arrived (reconnect or checksum mismatch) */
  takeResync(): MatchSnapshot | null;
  send(i: IntentInput, turnId: number): Promise<IntentReply>;
  requestTerrain?(): void;
  leave(): void;
}
let counter = 0;
export const actionId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

/** Runs the authoritative Match class in this browser: practice, AI and shared-device games. */
export class LocalSession implements Session {
  kind = 'local' as const;
  matchId: string;
  delay = 0;
  team: number | null;
  private clock = 1000;
  private queue: GameEvent[] = [];
  readonly log: GameEvent[] = [];
  readonly match: Match;
  /** belongs to the saved run of stages */
  saved = false;
  private first: MatchSnapshot;
  constructor(readonly config: MatchConfig, readonly players: PlayerSetup[], readonly mine: string[]) {
    this.matchId = `local-${actionId()}`;
    this.match = new Match(this.matchId, config, players, (e) => { this.queue.push(...e); this.log.push(...e); });
    this.team = mine.length === 1 ? players.find((p) => p.id === mine[0])!.team : null;
    this.first = this.match.snapshot(this.clock);
    this.match.start(this.clock + 1200);
  }
  now() { return this.clock; }
  update(dt: number) { this.clock += Math.min(dt, 250); this.match.tick(this.clock); }
  /** A copy: the battle screen keeps changing what it gets, and the replay needs the untouched start. */
  snapshot() { return structuredClone(this.first); }
  drain() { const q = this.queue; this.queue = []; return structuredClone(q); }
  takeResync() { return null; }
  async send(i: IntentInput, turnId: number) { return this.match.handle(this.match.current?.id ?? '', { ...i, turnId, actionId: actionId() } as Intent, this.clock); }
  leave() {}
  replay(): ReplayData { return { version: this.first.engine, start: this.first, events: this.log }; }
}

export class ReplaySession implements Session {
  kind = 'replay' as const;
  matchId: string; mine: string[] = []; team = null; delay = 0; speed = 1; /** the battle it was opened from: its result is shown again at the end */ from?: Session; elo?: Record<string, { before: number; delta: number }>;
  private clock: number; private i = 0; private events: GameEvent[];
  constructor(readonly data: ReplayData) {
    this.matchId = data.start.matchId;
    this.clock = data.start.serverTime;
    // idle thinking time is cut so the replay flows from shot to shot
    let shift = 0, prev = data.start.serverTime;
    this.events = [...data.events].sort((a, b) => a.at - b.at || a.seq - b.seq).map((e) => {
      const gap = e.at - prev; prev = e.at;
      if (gap > 1100) shift += gap - 1100;
      return { ...e, at: e.at - shift };
    });
  }
  now() { return this.clock; }
  update(dt: number) { this.clock += Math.min(dt, 250) * this.speed; }
  snapshot() { return structuredClone(this.data.start); }
  drain() { const out: GameEvent[] = []; while (this.i < this.events.length && this.events[this.i].at <= this.clock + 500) out.push(structuredClone(this.events[this.i++])); return out; }
  /** Closed early: nothing more is played. The result, and who ended in the hazard. */
  finish() { this.i = this.events.length; const end = this.events.find((e) => e.type === 'match:end'); return end?.type === 'match:end' ? { result: structuredClone(end.result), fallen: this.events.flatMap((e) => (e.type === 'tank:damage' && e.tag === 'drown' ? [e.tankId] : [])) } : null; }
  takeResync() { return null; }
  async send(): Promise<IntentReply> { return { ok: false, error: 'NOT_IN_MATCH' }; }
  leave() {}
}

/** Names and tanks of the last opponents; nobody meets the same one again soon, not even after a reload. */
const MET = 'tl-met';
const met = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(MET) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const pick = <T,>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)];
const seed = () => Math.floor(Math.random() * 1e9);
const me = (id: string, team: number): PlayerSetup => ({ id, name: usePrefs.getState().name, team, ...myLoadout() });
/** The player with everything bought so far: only against bots and in practice, never online or against a friend on the same screen. */
const grown = (): PlayerSetup => { const p = usePrefs.getState(), u = p.ups[p.tank]; return { ...me('me', 0), tough: armorMul(u?.armor ?? 0), power: gunMul(u?.gun ?? 0), shells: p.shells, level: tankLevel(u) }; };
export const botSetup = (i: number, team: number, level: BotLevel): PlayerSetup => {
  const old = met(), type = pick(TANK_IDS.filter((t) => t !== usePrefs.getState().tank && !old.slice(0, 4).includes(t))), name = pick(BOT_NAMES.filter((n) => !old.includes(n)));
  try { localStorage.setItem(MET, JSON.stringify([name, type, ...old].slice(0, 24))); } catch { /* private mode: only the memory of the last opponents is lost */ }
  return { id: `bot${i}`, name, team, type, paint: TANKS[type].color, loadout: botPerks(type), bot: level };
};

export function vsAi(mode: Exclude<GameMode, 'practice'>, map: MapId, stage: number, turnSeconds = 25) {
  const n = mode === 'ffa' ? 5 : MODE_SLOTS[mode];
  const boss = isBoss(stage), vi = usePrefs.getState().lang === 'vi', chief = bossTank(stage);
  // the boss of a stage is always the same tank, so a second try meets the same opponent
  const grade = (b: PlayerSetup, i: number): PlayerSetup => { const p = boss && !i ? { ...b, type: chief, paint: TANKS[chief].color, name: `${vi ? 'Trùm' : 'Boss'} ${b.name}` } : b; return { ...p, loadout: stagePerks(stage, p.type), tough: stageTough(stage), power: stagePower(stage) }; };
  const players = [grown(), ...Array.from({ length: n - 1 }, (_, i) => ({ ...botSetup(i, mode === 'ffa' ? i + 1 : (i + 1) % 2, stageLevel(stage)), stage, level: stage })).map((b, i) => (b.team ? grade(b, i) : b))];
  return new LocalSession({ mode, map, seed: seed(), turnSeconds, items: true, friendlyFire: true, crates: true, ranked: false, stage }, players, ['me']);
}
const otherMap = (m: MapId) => pick(MAP_IDS.filter((x) => x !== m));
/** The battlefields take turns; somebody who lost gets another one, never the same battle again. */
export const stageMap = (n: number) => MAP_IDS[(n - 1) % MAP_IDS.length];
/** Makes one battle after the other. It is told how the last one ended: a win leads to the next, harder stage, anything else to another battle of the same stage.
 *  Without `from` it is the saved run, which goes on after a reload; the result screen saves it. */
export function stageRun(mode: Exclude<GameMode, 'practice'>, first?: MapId, from?: number) {
  let n = from ?? 0, map: MapId | null = null;
  return (won?: boolean) => {
    if (from === undefined) n = usePrefs.getState().stage; else if (won) n++;
    map = map === null ? first ?? stageMap(n) : won && !first && stageMap(n) !== map ? stageMap(n) : otherMap(map);
    const s = vsAi(mode, map, n); s.saved = from === undefined; return s;
  };
}
/** Two players: the next battle is somewhere else. */
export function duels(first: MapId, second: TankTypeId) { let map: MapId | null = null; return () => hotseat((map = map === null ? first : otherMap(map)), second); }
/** The second player's tank when nothing else was chosen: another one than the first player's. */
export const otherTank = (): TankTypeId => (usePrefs.getState().tank === 'FALCON' ? 'RANGER' : 'FALCON');
export function hotseat(map: MapId, second = otherTank()) {
  const p2: PlayerSetup = { ...me('p2', 1), name: usePrefs.getState().lang === 'vi' ? 'Người chơi 2' : 'Player 2', type: second };
  // the same tank twice gets two paints, or nobody could tell them apart
  const mine = usePrefs.getState(), own = TANKS[second].color; p2.paint = second === mine.tank && own === mine.paints[second] ? PAINTS.find((c) => c !== own && c === (second === 'INFERNO' ? TANKS.THUNDER : TANKS.INFERNO).color) ?? PAINTS.find((c) => c !== own)! : own;
  return new LocalSession({ mode: '1v1', map, seed: seed(), turnSeconds: 40, items: true, friendlyFire: true, crates: true, ranked: false }, [me('me', 0), p2], ['me', 'p2']);
}
export function practice(map: MapId, gravity: number) {
  const players = [grown(), ...[0, 1, 2].map((i) => ({ ...botSetup(i, 1, 'dummy'), name: `${usePrefs.getState().lang === 'vi' ? 'Bia' : 'Target'} ${i + 1}` }))];
  return new LocalSession({ mode: 'practice', map, seed: seed(), turnSeconds: 0, items: true, friendlyFire: true, crates: false, ranked: false, practice: { gravity, wind: 0 } }, players, ['me']);
}
