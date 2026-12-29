import type { LText } from './constants';
import type { TankTypeId } from './tanks';
import { isBoss } from './progress';
export type ItemId = 'REPAIR' | 'SHIELD' | 'TELEPORT' | 'DOUBLE' | 'AMMO';
export interface ItemDefinition { id: ItemId; name: LText; desc: LText; color: string }

export const ITEMS: Record<ItemId, ItemDefinition> = {
  REPAIR: { id: 'REPAIR', color: '#4ade80', name: { vi: 'Sửa xe', en: 'Repair kit' }, desc: { vi: 'Hồi 30% máu, ít nhất 300.', en: 'Restores 30% health, at least 300.' } },
  SHIELD: { id: 'SHIELD', color: '#38bdf8', name: { vi: 'Lá chắn', en: 'Shield' }, desc: { vi: 'Chặn 300 sát thương trở lên.', en: 'Blocks 300 damage or more.' } },
  TELEPORT: { id: 'TELEPORT', color: '#c084fc', name: { vi: 'Dịch xe', en: 'Teleport' }, desc: { vi: 'Chạm bản đồ để dịch chuyển tới đó.', en: 'Tap the map to jump there.' } },
  DOUBLE: { id: 'DOUBLE', color: '#f87171', name: { vi: 'Bắn đúp', en: 'Double shot' }, desc: { vi: 'Phát kế tiếp bắn 2 lần liền, chỉ tốn 1 viên.', en: 'The next shot is fired twice for one round.' } },
  AMMO: { id: 'AMMO', color: '#fb923c', name: { vi: 'Thêm đạn', en: 'Extra ammo' }, desc: { vi: 'Thêm 1 viên cho mọi loại đạn đặc biệt.', en: 'One more round for every special shell.' } },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** What a player may bring: a support item, or the tank's own skill. Fly, driving and shells are always there and do not count. */
export type PerkId = ItemId | 'SKILL';
export const PERK_IDS: PerkId[] = ['SKILL', ...ITEM_IDS];
export const LOADOUT_SIZE = 2;
/** How often an item works in one battle, at most once a turn. */
export const ITEM_USES = 2;
export const DEFAULT_LOADOUT: PerkId[] = ['REPAIR', 'SHIELD'];
/** Bots bring two as well: tanks whose skill a bot can use well take it, the others a shield. */
export const botPerks = (type: TankTypeId): PerkId[] => ['REPAIR', (['TITAN', 'PHANTOM', 'INFERNO'] as TankTypeId[]).includes(type) ? 'SKILL' : 'SHIELD'];
/** The boss of each fifth stage is always the same tank, in this order. */
const BOSSES: TankTypeId[] = ['THUNDER', 'INFERNO', 'FALCON', 'PHANTOM', 'RANGER', 'TITAN'];
export const bossTank = (stage: number): TankTypeId => BOSSES[(Math.round(stage / 5) - 1) % BOSSES.length];
/** Enemies of the stage run hardly heal: repair and shield work on their much larger health, and hits must count. A boss brings its skill and the double shot. */
export const stagePerks = (stage: number, type: TankTypeId): PerkId[] => (isBoss(stage) ? ['SKILL', 'DOUBLE'] : stage < 16 ? ['SHIELD', 'DOUBLE'] : botPerks(type));
/** Stage run: which level's name a stage goes by, and how much more health its enemies have. It rises with every stage up to number 50; a boss has more still. */
export const stageLevel = (n: number) => (n < 4 ? 'easy' : n < 9 ? 'normal' : n < 16 ? 'hard' : 'expert') as 'easy' | 'normal' | 'hard' | 'expert';
export const stageTough = (n: number) => Math.min(3.2, 1 + 0.03 * (n - 1)) * (isBoss(n) ? Math.max(1.55, 2.15 - 0.02 * n) : 1);
/** and how much harder they hit: they miss more often than a bot that has found its range, so a hit counts for more */
export const stagePower = (n: number) => Math.min(2.2, [1.4, 1.45, 1.52, 1.68][n - 1] ?? 1.54 + 0.012 * (n - 1)) * (n % 5 ? 1 : n < 15 ? 1 + 0.008 * n : 0.83);
export const STAGE_OF = { easy: 1, normal: 5, hard: 11, expert: 20 } as const;
