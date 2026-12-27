import { z } from 'zod';
import { ITEM_IDS, LOADOUT_SIZE, MAP_IDS, MODES, TANK_IDS, type BotLevel, type GameMode, type ItemId, type MapId, type TankTypeId } from '@tl/shared';

const mode = z.enum(MODES as [Exclude<GameMode, 'practice'>, ...Exclude<GameMode, 'practice'>[]]);
export const LoadoutSchema = z.object({
  type: z.enum(TANK_IDS as [TankTypeId, ...TankTypeId[]]),
  paint: z.string().regex(/^#[0-9a-f]{6}$/i),
  loadout: z.array(z.enum(ITEM_IDS as [ItemId, ...ItemId[]])).max(LOADOUT_SIZE).refine((a) => new Set(a).size === a.length),
});
export type Loadout = z.infer<typeof LoadoutSchema>;

export const RoomSettingsSchema = z.object({
  mode, map: z.union([z.enum(MAP_IDS as [MapId, ...MapId[]]), z.literal('RANDOM')]),
  turnSeconds: z.number().int().min(10).max(60),
  items: z.boolean(), friendlyFire: z.boolean(), crates: z.boolean(),
});
export type RoomSettings = z.infer<typeof RoomSettingsSchema>;
export const RoomCreateSchema = z.object({ settings: RoomSettingsSchema, password: z.string().max(32).optional(), isPublic: z.boolean().default(false), loadout: LoadoutSchema });
export const RoomJoinSchema = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{5}$/), password: z.string().max(32).optional(), spectate: z.boolean().optional(), loadout: LoadoutSchema });
export const RoomUpdateSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('settings'), settings: RoomSettingsSchema.partial() }),
  z.object({ op: z.literal('team'), team: z.number().int().min(0).max(7) }),
  z.object({ op: z.literal('loadout'), loadout: LoadoutSchema }),
  z.object({ op: z.literal('addBot'), level: z.enum(['easy', 'normal', 'hard', 'expert']) }),
  z.object({ op: z.literal('kick'), playerId: z.string() }),
  z.object({ op: z.literal('host'), playerId: z.string() }),
  z.object({ op: z.literal('spectate'), on: z.boolean() }),
]);
export type RoomUpdate = z.infer<typeof RoomUpdateSchema>;
export const ChatSchema = z.object({ text: z.string().trim().min(1).max(160) });
export const QueueSchema = z.object({ mode, ranked: z.boolean(), loadout: LoadoutSchema });

export interface RoomPlayer {
  id: string; name: string; team: number; ready: boolean; connected: boolean;
  bot: BotLevel | null; type: TankTypeId; paint: string; elo: number;
}
export interface RoomState {
  code: string; hostId: string; settings: RoomSettings; hasPassword: boolean; ranked: boolean;
  players: RoomPlayer[]; spectators: { id: string; name: string }[]; inMatch: boolean; matchId: string | null;
}
export interface ChatMessage { id: string; from: string; name: string; text: string; at: number; system?: boolean }
export type RoomError = 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'BAD_PASSWORD' | 'NOT_HOST' | 'NOT_READY' | 'NEED_PLAYERS' | 'IN_MATCH' | 'INVALID' | 'RATE_LIMITED' | 'NOT_IN_ROOM';
export type Reply<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** Socket.IO event names that are not match events */
export const C2S = {
  roomCreate: 'room:create', roomJoin: 'room:join', roomLeave: 'room:leave', roomUpdate: 'room:update',
  ready: 'player:ready', start: 'match:start', reconnect: 'match:reconnect', chat: 'chat:message',
  move: 'tank:move', aim: 'tank:aim', select: 'weapon:select', fire: 'weapon:fire', item: 'item:use', skill: 'skill:use', fly: 'tank:fly', skip: 'turn:skip',
  queueJoin: 'queue:join', queueLeave: 'queue:leave', ping: 'net:ping', terrain: 'terrain:sync',
} as const;
export const S2C = { room: 'room:update', roomClosed: 'room:closed', snapshot: 'match:snapshot', chat: 'chat:message', queue: 'queue:update', rating: 'match:rating' } as const;
