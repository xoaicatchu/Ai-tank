import type { ItemId, StatusKind, WeaponId } from '@tl/shared';
import type { CarveOp } from '@tl/physics';
import type { CrateState, MatchResult, TankState, ZoneState } from './state';

export type HitTag = 'direct' | 'critical' | 'burn' | 'gas' | 'fall' | 'drown' | 'shock' | 'skill';

/**
 * Server → client match events. The `type` is also the WebSocket event name.
 * `at` is an absolute server timestamp: the client plays each event when its
 * (slightly delayed) copy of the server clock reaches it.
 */
export type EventBody =
  | { type: 'match:start' }
  | { type: 'turn:start'; turnId: number; round: number; tankId: string; wind: number; endsAt: number; fuel: number; tanks: { id: string; statuses: TankState['statuses']; flyCd: number }[]; zones: ZoneState[] }
  | { type: 'turn:end'; turnId: number; tankId: string; reason: 'fired' | 'timeout' | 'skip' | 'iced' }
  | { type: 'tank:move'; tankId: string; x: number; y: number; tilt: number; fuel: number; dir: 1 | -1 }
  | { type: 'tank:aim'; tankId: string; angle: number; dir: 1 | -1 }
  | { type: 'tank:motion'; tankId: string; /** x,y,tilt triplets */ path: number[]; dt: number; splash?: boolean }
  | { type: 'weapon:select'; tankId: string; weaponId: WeaponId }
  | { type: 'weapon:fire'; tankId: string; weaponId: WeaponId; angle: number; power: number; dir: 1 | -1; ammoLeft: number; duration: number }
  | { type: 'projectile:spawn'; id: number; owner: string; weaponId: WeaponId; visual: string; /** x,y pairs */ path: number[]; dt: number; end: 'impact' | 'split' | 'lost'; trimmed?: boolean; /** the skill it carries */ skill?: ItemId }
  | { type: 'projectile:bounce'; id: number; x: number; y: number; nx: number; ny: number }
  | { type: 'projectile:drill'; id: number; x: number; y: number; x2: number; y2: number; duration: number }
  | { type: 'projectile:impact'; id: number; weaponId: WeaponId; x: number; y: number; radius: number; damage: number; kind: 'explode' | 'split' | 'mark' }
  | { type: 'terrain:destroy'; op: CarveOp }
  | { type: 'terrain:checksum'; value: number; carves: number }
  | { type: 'tank:damage'; tankId: string; by: string | null; amount: number; absorbed: number; hp: number; shield: number; tag?: HitTag; x: number; y: number }
  | { type: 'tank:destroyed'; tankId: string; by: string | null; x: number; y: number; multi: number }
  | { type: 'tank:heal'; tankId: string; amount: number; hp: number; /** a Phoenix that got up again */ reborn?: boolean }
  | { type: 'tank:respawn'; tankId: string; x: number; y: number; tilt: number; hp: number }
  | { type: 'tank:shield'; tankId: string; shield: number }
  | { type: 'status:apply'; tankId: string; status: StatusKind; turns: number }
  | { type: 'status:clear'; tankId: string; status: StatusKind; x?: number; y?: number; tilt?: number }
  | { type: 'zone:add'; zone: ZoneState }
  | { type: 'fx:arcs'; x: number; y: number; targets: { x: number; y: number }[]; radius: number }
  | { type: 'fx:blackhole'; x: number; y: number; radius: number; duration: number }
  | { type: 'fx:plane'; kind: 'bomber' | 'cargo'; x0: number; x1: number; y: number; duration: number }
  | { type: 'fx:storm'; x: number; y: number; duration: number }
  | { type: 'fx:strike'; x: number; y0: number; y: number }
  | { type: 'fx:portal'; x: number; y: number; duration: number }
  /** a beam from the sky: it aims for `wait` seconds, then burns down to y */
  | { type: 'fx:laser'; x: number; y: number; wait: number; duration: number }
  | { type: 'fx:drain'; from: string; to: string; duration: number }
  | { type: 'fx:ignite'; x: number; y: number }
  /** a skill was loaded into the shot of this turn, or taken out again */
  | { type: 'item:arm'; tankId: string; itemId: ItemId | null }
  /** the shell that carried a skill hurt an enemy, or nobody */
  | { type: 'item:hit'; tankId: string; itemId: ItemId; target: string }
  | { type: 'item:miss'; tankId: string; itemId: ItemId; x: number; y: number }
  /** used at once, or fired with the shell */
  | { type: 'item:use'; tankId: string; itemId: ItemId; left: number; x?: number; y?: number; tilt?: number }
  | { type: 'tank:fly'; tankId: string; angle: number; power: number; dir: 1 | -1; cd: number }
  | { type: 'tank:land'; tankId: string; x: number; y: number; tilt: number }
  | { type: 'crate:drop'; crate: CrateState; path: number[]; dt: number }
  | { type: 'crate:fall'; id: number; y: number }
  | { type: 'crate:destroy'; id: number; x: number; y: number }
  | { type: 'crate:pickup'; id: number; tankId: string; /** one more round of each; only the owner sees it */ weapons?: WeaponId[] }
  | { type: 'player:connection'; tankId: string; connected: boolean; graceUntil?: number }
  | { type: 'practice:env'; wind: number; gravity: number }
  | { type: 'match:end'; result: MatchResult };

export type GameEvent = EventBody & { seq: number; at: number };
export type EventType = EventBody['type'];
export type EventOf<T extends EventType> = Extract<EventBody, { type: T }>;
