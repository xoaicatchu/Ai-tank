import type { LText } from './constants';
import { TANK_IDS, TANKS, type TankTypeId } from './tanks';
import { isBoss } from './progress';
/** What a skill is for. Two of the eight are chosen for a battle, from any group. */
export type SkillGroup = 'attack' | 'defence';
/** Repair, shield and teleport work the moment they are pressed and leave the shot of the turn. The others (`rides`) are loaded into the shot of the turn: only an enemy the shell hurts gets their work, a miss wastes them. */
export type ItemId = 'MISSILE' | 'LASER' | 'BURN' | 'DRAIN' | 'REPAIR' | 'SHIELD' | 'FREEZE' | 'TELEPORT';
export interface ItemDefinition { id: ItemId; group: SkillGroup; /** how often it works in one battle, at most one skill a turn */ uses: number; /** wants a place on the map */ aim?: boolean; /** goes with the shell and works only on whom it hits */ rides?: boolean; name: LText; desc: LText; color: string }

export const ITEMS: Record<ItemId, ItemDefinition> = {
  MISSILE: { id: 'MISSILE', group: 'attack', uses: 2, rides: true, color: '#ff8a3c', name: { vi: 'Tên lửa', en: 'Missiles' }, desc: { vi: 'Bắn trúng: thêm 3 tên lửa, 270 sát thương. Trượt là mất.', en: 'On a hit: 3 missiles, 270 damage. Lost on a miss.' } },
  LASER: { id: 'LASER', group: 'attack', uses: 2, rides: true, color: '#f472b6', name: { vi: 'Laser', en: 'Laser' }, desc: { vi: 'Bắn trúng: tia từ trời, 290 sát thương. Trượt là mất.', en: 'On a hit: a beam from the sky, 290 damage. Lost on a miss.' } },
  BURN: { id: 'BURN', group: 'attack', uses: 2, rides: true, color: '#fbbf24', name: { vi: 'Thiêu đốt', en: 'Set ablaze' }, desc: { vi: 'Bắn trúng: địch cháy 160, đứng yên cháy tiếp 110 mỗi lượt. Trượt là mất.', en: 'On a hit: burns for 160, then 110 each turn it stays there. Lost on a miss.' } },
  DRAIN: { id: 'DRAIN', group: 'attack', uses: 2, rides: true, color: '#fb7185', name: { vi: 'Hút máu', en: 'Drain' }, desc: { vi: 'Bắn trúng: hút 200 máu địch về xe mình. Trượt là mất.', en: 'On a hit: takes 200 health for your tank. Lost on a miss.' } },
  REPAIR: { id: 'REPAIR', group: 'defence', uses: 2, color: '#4ade80', name: { vi: 'Sửa xe', en: 'Repair kit' }, desc: { vi: 'Hồi ngay 30% máu, ít nhất 300.', en: 'Restores 30% health, at least 300.' } },
  SHIELD: { id: 'SHIELD', group: 'defence', uses: 2, color: '#38bdf8', name: { vi: 'Lá chắn', en: 'Shield' }, desc: { vi: 'Bọc xe, chặn 25% máu tối đa, ít nhất 250.', en: 'Blocks 25% of full health, at least 250.' } },
  FREEZE: { id: 'FREEZE', group: 'defence', uses: 1, rides: true, color: '#7dd3fc', name: { vi: 'Đóng băng', en: 'Deep freeze' }, desc: { vi: 'Bắn trúng: địch đóng băng, mất lượt kế tiếp. Trượt là mất.', en: 'On a hit: ice locks the enemy for its next turn. Lost on a miss.' } },
  TELEPORT: { id: 'TELEPORT', group: 'defence', uses: 3, aim: true, color: '#c084fc', name: { vi: 'Dịch xe', en: 'Teleport' }, desc: { vi: 'Chạm bản đồ để dịch chuyển tới đó.', en: 'Tap the map to jump there.' } },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** What the skills do, in one place for the match, the texts and the tests. */
export const SKILL = { missiles: 3, missile: 90, laser: 290, laserRadius: 80, laserCrater: 40, burn: 160, fire: 110, fireRounds: 3, fireSize: 45, drain: 200, frost: 80, heal: 0.3, guard: 0.25, least: 300, guardLeast: 250 } as const;
export const LOADOUT_SIZE = 2;
export const DEFAULT_LOADOUT: ItemId[] = ['MISSILE', 'REPAIR'];
/** What was brought, without what does not exist (any more), filled up to two. */
export const fullLoadout = (a: unknown): ItemId[] => { const own = [...new Set(Array.isArray(a) ? (a as ItemId[]) : [])].filter((x) => ITEM_IDS.includes(x)); return [...own, ...[...DEFAULT_LOADOUT, 'SHIELD' as const].filter((x) => !own.includes(x))].slice(0, LOADOUT_SIZE); };
/** Bots outside the stage run bring what suits their tank. None of them freezes: a lost turn is no fun. */
const OWN: Record<TankTypeId, ItemId> = { RANGER: 'MISSILE', TITAN: 'DRAIN', FALCON: 'MISSILE', PHANTOM: 'DRAIN', THUNDER: 'LASER', INFERNO: 'BURN', VIPER: 'BURN', MAMMOTH: 'MISSILE', GLACIER: 'LASER', SABER: 'DRAIN', PHOENIX: 'BURN', OVERLORD: 'LASER' };
export const botPerks = (type: TankTypeId): ItemId[] => [OWN[type], 'REPAIR'];
/** The boss of each fifth stage is always the same tank, in this order. */
export interface Boss { type: TankTypeId; name: LText; /** its own paint, which the player gets for the first win */ paint: string; tough: number; power: number }
export const BOSSES: Boss[] = [
  { type: 'THUNDER', name: { vi: 'Lôi Thần', en: 'Thunderlord' }, paint: '#18a7e8', tough: 3.9, power: 0.88 },
  { type: 'INFERNO', name: { vi: 'Hỏa Vương', en: 'Fire King' }, paint: '#f0561d', tough: 3, power: 1.05 },
  { type: 'FALCON', name: { vi: 'Đại Bàng Vàng', en: 'Golden Eagle' }, paint: '#f3c51f', tough: 3.4, power: 1.5 },
  { type: 'PHANTOM', name: { vi: 'Bóng Ma', en: 'The Ghost' }, paint: '#b03fe0', tough: 3.4, power: 1.15 },
  { type: 'RANGER', name: { vi: 'Thợ Săn', en: 'The Hunter' }, paint: '#1fb765', tough: 3.3, power: 1.15 },
  { type: 'TITAN', name: { vi: 'Núi Thép', en: 'Steel Mountain' }, paint: '#8f1330', tough: 1.35, power: 0.85 },
];
const bossNo = (stage: number) => Math.round(stage / 5) - 1;
export const bossOf = (stage: number): Boss => BOSSES[bossNo(stage) % BOSSES.length];
/** The next boss on the way, or the one that is waiting right now. */
export const nextBoss = (stage: number) => Math.ceil(stage / 5) * 5;
/** Each boss gives its paint once: the stage that must be won for the paint number `i`. */
export const paintStage = (i: number) => (i + 1) * 5;
/** Bosses that come round again are stronger every time. */
const lap = (stage: number) => Math.floor(bossNo(stage) / BOSSES.length);
/** Enemies of the stage run hardly heal: repair and shield work on their much larger health, and hits must count. A boss has two that hurt, the first two of them one. */
export const stagePerks = (stage: number, type: TankTypeId): ItemId[] => (stage < 3 ? ['TELEPORT'] /* nothing that takes a hit back */ : isBoss(stage) ? [OWN[type], stage <= 10 ? 'TELEPORT' : OWN[type] === 'LASER' ? 'MISSILE' : 'LASER'] : stage < 16 ? ['SHIELD', OWN[type]] : botPerks(type));
/** The first two stages are won by whoever hits: only tanks with little health. The tanks that cost coins turn up one after the other, so everybody has met one before buying it. */
const FREE = TANK_IDS.filter((t) => !TANKS[t].price), SOLD = TANK_IDS.filter((t) => TANKS[t].price);
export const stageTanks = (stage: number): TankTypeId[] => (stage < 3 ? ['FALCON', 'PHANTOM', 'RANGER', 'THUNDER'] : [...FREE, ...SOLD.slice(0, Math.max(0, Math.floor((stage - 4) / 3)))]);
/** Stage run: which level's name a stage goes by, and how much more health its enemies have. It rises with every stage up to number 50; a boss has more still. */
export const stageLevel = (n: number) => (n < 4 ? 'easy' : n < 9 ? 'normal' : n < 16 ? 'hard' : 'expert') as 'easy' | 'normal' | 'hard' | 'expert';
export const stageTough = (n: number) => (isBoss(n) ? bossOf(n).tough * (1 + 0.15 * lap(n)) : Math.min(3.2, [1, 1.04, 1.15, 1.35][n - 1] ?? 1.12 + 0.03 * (n - 1)));
/** and how much harder they hit: they miss more often than a bot that has found its range, so a hit counts for more */
export const stagePower = (n: number) => (isBoss(n) ? bossOf(n).power * (1 + 0.15 * lap(n)) : Math.min(2.2, [0.76, 0.82, 1.0, 1.2][n - 1] ?? Math.min(1.1 + 0.03 * n, 1.34 + 0.012 * (n - 1))));
export const STAGE_OF = { easy: 1, normal: 5, hard: 11, expert: 20 } as const;
