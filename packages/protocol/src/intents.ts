import { z } from 'zod';
import { ITEM_IDS, WEAPON_IDS, type ItemId, type WeaponId } from '@tl/shared';

const base = { turnId: z.number().int().nonnegative(), actionId: z.string().min(1).max(64) };
const dir = z.union([z.literal(1), z.literal(-1)]);
const angle = z.number().finite().min(0).max(90);
const weaponId = z.enum(WEAPON_IDS as [WeaponId, ...WeaponId[]]);
const itemId = z.enum(ITEM_IDS as [ItemId, ...ItemId[]]);

/** Clients only ever send intentions. Unknown keys (damage, position…) are dropped. */
export const IntentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('FIRE'), ...base, angle, power: z.number().finite().min(0).max(100), direction: dir, weaponId }),
  z.object({ type: z.literal('MOVE'), ...base, direction: dir, steps: z.number().int().min(1).max(60) }),
  z.object({ type: z.literal('AIM'), ...base, angle, direction: dir }),
  /** Fire the tank itself: it lands where a standard shell would have hit. Uses up the shot. */
  z.object({ type: z.literal('FLY'), ...base, angle, power: z.number().finite().min(0).max(100), direction: dir }),
  z.object({ type: z.literal('SELECT'), ...base, weaponId }),
  z.object({ type: z.literal('ITEM'), ...base, itemId, x: z.number().finite().optional() }),
  z.object({ type: z.literal('SKILL'), ...base }),
  z.object({ type: z.literal('SKIP'), ...base }),
  z.object({ type: z.literal('PRACTICE'), ...base, wind: z.number().min(-5).max(5).optional(), gravity: z.number().min(0.2).max(2).optional(), targetX: z.number().finite().optional() }),
]);
export type Intent = z.infer<typeof IntentSchema>;
export type IntentError =
  | 'NOT_IN_MATCH' | 'NOT_YOUR_TURN' | 'WRONG_TURN' | 'TURN_OVER' | 'ALREADY_FIRED' | 'DUPLICATE' | 'NO_AMMO' | 'LOCKED'
  | 'NO_ITEM' | 'ITEM_USED' | 'ITEMS_OFF' | 'BAD_TARGET' | 'FROZEN' | 'NO_FUEL' | 'BLOCKED' | 'NO_SKILL' | 'SKILL_COOLDOWN' | 'SKILL_JAMMED' | 'FLY_COOLDOWN'
  | 'INVALID' | 'RATE_LIMITED' | 'MATCH_OVER';
export type IntentReply = { ok: true } | { ok: false; error: IntentError };
