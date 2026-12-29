import type { LText } from './constants';
import type { TankTypeId } from './tanks';
import { isBoss } from './progress';
export type ItemId = 'REPAIR' | 'SHIELD' | 'TELEPORT' | 'DOUBLE' | 'AMMO';
export interface ItemDefinition { id: ItemId; name: LText; desc: LText; color: string }

export const ITEMS: Record<ItemId, ItemDefinition> = {
  REPAIR: { id: 'REPAIR', color: '#4ade80', name: { vi: 'Sửa xe', en: 'Repair kit' }, desc: { vi: 'Hồi 30% máu, ít nhất 300.', en: 'Restores 30% health, at least 300.' } },
  SHIELD: { id: 'SHIELD', color: '#38bdf8', name: { vi: 'Lá chắn', en: 'Shield' }, desc: { vi: 'Chặn ít nhất 300 sát thương.', en: 'Blocks at least 300 damage.' } },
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
export interface Boss { type: TankTypeId; name: LText; /** its own paint, which the player gets for the first win */ paint: string; tough: number; power: number }
export const BOSSES: Boss[] = [
  { type: 'THUNDER', name: { vi: 'Lôi Thần', en: 'Thunderlord' }, paint: '#18a7e8', tough: 4.2, power: 1.1 },
  { type: 'INFERNO', name: { vi: 'Hỏa Vương', en: 'Fire King' }, paint: '#f0561d', tough: 3.7, power: 1.55 },
  { type: 'FALCON', name: { vi: 'Đại Bàng Vàng', en: 'Golden Eagle' }, paint: '#f3c51f', tough: 3.4, power: 1.05 },
  { type: 'PHANTOM', name: { vi: 'Bóng Ma', en: 'The Ghost' }, paint: '#b03fe0', tough: 3.4, power: 1.4 },
  { type: 'RANGER', name: { vi: 'Thợ Săn', en: 'The Hunter' }, paint: '#1fb765', tough: 3.3, power: 0.85 },
  { type: 'TITAN', name: { vi: 'Núi Thép', en: 'Steel Mountain' }, paint: '#8f1330', tough: 1.35, power: 0.6 },
];
const bossNo = (stage: number) => Math.round(stage / 5) - 1;
export const bossOf = (stage: number): Boss => BOSSES[bossNo(stage) % BOSSES.length];
/** The next boss on the way, or the one that is waiting right now. */
export const nextBoss = (stage: number) => Math.ceil(stage / 5) * 5;
/** Each boss gives its paint once: the stage that must be won for the paint number `i`. */
export const paintStage = (i: number) => (i + 1) * 5;
/** Bosses that come round again are stronger every time. */
const lap = (stage: number) => Math.floor(bossNo(stage) / BOSSES.length);
/** Enemies of the stage run hardly heal: repair and shield work on their much larger health, and hits must count. A boss brings its skill and the double shot. */
export const stagePerks = (stage: number, type: TankTypeId): PerkId[] => (isBoss(stage) ? ['SKILL', 'DOUBLE'] : stage < 3 ? ['DOUBLE', 'AMMO'] /* nothing that takes a hit back */ : stage < 16 ? ['SHIELD', 'DOUBLE'] : botPerks(type));
/** The first two stages are won by whoever hits: only tanks with little health. */
export const stageTanks = (stage: number): TankTypeId[] => (stage < 3 ? ['FALCON', 'PHANTOM', 'RANGER', 'THUNDER'] : ['RANGER', 'TITAN', 'FALCON', 'PHANTOM', 'THUNDER', 'INFERNO']);
/** Stage run: which level's name a stage goes by, and how much more health its enemies have. It rises with every stage up to number 50; a boss has more still. */
export const stageLevel = (n: number) => (n < 4 ? 'easy' : n < 9 ? 'normal' : n < 16 ? 'hard' : 'expert') as 'easy' | 'normal' | 'hard' | 'expert';
export const stageTough = (n: number) => (isBoss(n) ? bossOf(n).tough * (1 + 0.15 * lap(n)) : Math.min(3.2, [1, 1.04, 1.15, 1.35][n - 1] ?? 1.12 + 0.03 * (n - 1)));
/** and how much harder they hit: they miss more often than a bot that has found its range, so a hit counts for more */
export const stagePower = (n: number) => (isBoss(n) ? bossOf(n).power * (1 + 0.15 * lap(n)) : Math.min(2.2, [0.76, 0.82, 1.1, 1.45][n - 1] ?? Math.min(1.12 + 0.04 * n, 1.54 + 0.012 * (n - 1))));
export const STAGE_OF = { easy: 1, normal: 5, hard: 11, expert: 20 } as const;
