import type { BotLevel, GameMode, ItemId, MapId, StatusKind, TalentId, TankTypeId, WeaponId, ZoneKind } from '@tl/shared';
import type { CarveOp } from '@tl/physics';

export interface TankStats {
  damage: number; shots: number; hits: number; kills: number; taken: number;
  weapons: Partial<Record<WeaponId, number>>;
}
export interface TankState {
  id: string; name: string; team: number; type: TankTypeId; paint: string;
  /** upgrades bought so far, shown beside the name */
  level?: number;
  x: number; y: number; tilt: number;
  hp: number; maxHp: number; shield: number; fuel: number;
  angle: number; dir: 1 | -1; weapon: WeaponId;
  ammo: Record<WeaponId, number>;
  items: Partial<Record<ItemId, number>>;
  flyCd: number;
  statuses: { kind: StatusKind; turns: number }[];
  alive: boolean; connected: boolean; bot: BotLevel | null;
  last: { angle: number; power: number; dir: 1 | -1 } | null;
  stats: TankStats;
  /** Set only in views sent to opponents while the tank is cloaked */
  hidden?: boolean;
  /** the boss of a stage, never online */
  boss?: boolean;
  /** a Phoenix that has already come back once */
  reborn?: boolean;
}
export interface ZoneState {
  id: number; kind: ZoneKind; owner: string; rounds: number; damage: number;
  /** fire: burning ground points. gas: one drifting centre */
  points: { x: number; y: number }[]; r: number;
}
export interface CrateState { id: number; x: number; y: number }

export interface MatchConfig {
  mode: GameMode; map: MapId; seed: number; turnSeconds: number;
  items: boolean; friendlyFire: boolean; crates: boolean; ranked: boolean;
  practice?: { gravity: number; wind: number };
  /** number of the stage in a run against bots */
  stage?: number;
  /** Coin hunt, never online: targets that do not shoot, and this many rounds to destroy them; `level` makes them tougher. */
  hunt?: { shots: number; level: number };
}
export interface PlayerSetup {
  id: string; name: string; team: number; type: TankTypeId; paint: string;
  loadout: ItemId[]; bot?: BotLevel | null; elo?: number;
  /** bots of a stage run: how good they are, and how much tougher than the same tank of a player */
  stage?: number; tough?: number; boss?: boolean;
  /** battles in one browser only, never sent by a client: damage of the gun, level of each shell, the level shown (`tough` is the armour) */
  power?: number; shells?: Partial<Record<WeaponId, number>>; level?: number; talents?: TalentId[];
}
export type Phase = 'aiming' | 'resolving' | 'ended';
export interface MatchSnapshot {
  matchId: string; engine: string; seq: number; serverTime: number;
  config: MatchConfig; width: number; height: number; players: number;
  round: number; turnId: number; current: string | null; phase: Phase;
  turnEndsAt: number; resolveEndsAt: number; wind: number; itemUsed: boolean; /** the skill loaded into the shot of this turn */ armed?: ItemId | null;
  tanks: TankState[]; zones: ZoneState[]; crates: CrateState[];
  /** Terrain = generateMap(map, seed) followed by these operations */
  carves: CarveOp[]; checksum: number;
  result: MatchResult | null;
}
export interface PlayerResult {
  id: string; name: string; team: number; type: TankTypeId; bot: boolean; won: boolean;
  damage: number; shots: number; hits: number; accuracy: number; kills: number;
  favorite: WeaponId | null; mvp: boolean; xp: number; eloBefore?: number; eloDelta?: number;
}
export interface MatchResult { winner: number | null; reason: 'elimination' | 'rounds' | 'forfeit'; players: PlayerResult[]; rounds: number }

/** Everything needed to play a match back, independent of future balance changes. */
export interface ReplayData { version: string; start: MatchSnapshot; events: import('./events').GameEvent[] }
