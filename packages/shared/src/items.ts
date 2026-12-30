import type { LText } from './constants';
import { TANK_IDS, TANKS, type TankTypeId } from './tanks';
import { isBoss } from './progress';
/** What a skill is for. Two of the nine are chosen for a battle, from any group. */
export type SkillGroup = 'attack' | 'defence' | 'tactic';
export type ItemId = 'POWER' | 'DOUBLE' | 'IGNITE' | 'REPAIR' | 'SHIELD' | 'THORNS' | 'TELEPORT' | 'CLOAK' | 'AMMO';
export interface ItemDefinition { id: ItemId; group: SkillGroup; /** how often it works in one battle, at most one skill a turn */ uses: number; name: LText; desc: LText; color: string }

export const ITEMS: Record<ItemId, ItemDefinition> = {
  POWER: { id: 'POWER', group: 'attack', uses: 3, color: '#ff8a3c', name: { vi: 'Đạn nặng', en: 'Power shot' }, desc: { vi: 'Phát này mạnh thêm 60%, vùng nổ rộng thêm 35%.', en: 'This shot hits 60% harder and blasts 35% wider.' } },
  DOUBLE: { id: 'DOUBLE', group: 'attack', uses: 2, color: '#f87171', name: { vi: 'Bắn đúp', en: 'Double shot' }, desc: { vi: 'Phát này bắn 2 lần liền, chỉ tốn 1 viên.', en: 'This shot is fired twice for one round.' } },
  IGNITE: { id: 'IGNITE', group: 'attack', uses: 3, color: '#fbbf24', name: { vi: 'Đạn cháy', en: 'Fire shot' }, desc: { vi: 'Chỗ trúng cháy 3 vòng, 140 sát thương mỗi vòng.', en: 'Where it lands burns for 3 rounds, 140 damage each.' } },
  REPAIR: { id: 'REPAIR', group: 'defence', uses: 2, color: '#4ade80', name: { vi: 'Sửa xe', en: 'Repair kit' }, desc: { vi: 'Hồi 30% máu, ít nhất 300.', en: 'Restores 30% health, at least 300.' } },
  SHIELD: { id: 'SHIELD', group: 'defence', uses: 2, color: '#38bdf8', name: { vi: 'Lá chắn', en: 'Shield' }, desc: { vi: 'Chặn 30% máu tối đa, ít nhất 300.', en: 'Blocks 30% of full health, at least 300.' } },
  THORNS: { id: 'THORNS', group: 'defence', uses: 3, color: '#2dd4bf', name: { vi: 'Phản đòn', en: 'Reflect' }, desc: { vi: 'Tới lượt sau: chỉ chịu nửa sát thương, nửa kia dội lại kẻ bắn.', en: 'Until your next turn you take half of every hit, the shooter takes the other half.' } },
  TELEPORT: { id: 'TELEPORT', group: 'tactic', uses: 3, color: '#c084fc', name: { vi: 'Dịch xe', en: 'Teleport' }, desc: { vi: 'Chạm bản đồ để dịch chuyển tới đó.', en: 'Tap the map to jump there.' } },
  CLOAK: { id: 'CLOAK', group: 'tactic', uses: 3, color: '#a5b4fc', name: { vi: 'Tàng hình', en: 'Cloak' }, desc: { vi: 'Địch không thấy bạn tới lượt sau. Không bị trúng thì phát kế mạnh thêm 60%.', en: 'Unseen until your next turn. If nothing hits you, your next shot is 60% harder.' } },
  AMMO: { id: 'AMMO', group: 'tactic', uses: 2, color: '#fb923c', name: { vi: 'Tiếp tế', en: 'Resupply' }, desc: { vi: 'Thêm 1 viên mỗi loại đạn (trừ bom nguyên tử), hồi 15% máu, đầy xăng.', en: 'One more round of each shell but the nuke, 15% health, full tank.' } },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** What the skills do, in one place for the match, the texts and the tests. */
export const SKILL = { power: 1.6, wide: 1.35, fire: 140, fireRounds: 3, heal: 0.3, supply: 0.15, guard: 0.3, least: 300, reflect: 0.5 } as const;
export const LOADOUT_SIZE = 2;
export const DEFAULT_LOADOUT: ItemId[] = ['POWER', 'REPAIR'];
/** Bots outside the stage run bring what suits their tank. */
export const botPerks = (type: TankTypeId): ItemId[] => [({ RANGER: 'POWER', TITAN: 'THORNS', FALCON: 'SHIELD', PHANTOM: 'CLOAK', THUNDER: 'DOUBLE', INFERNO: 'IGNITE', VIPER: 'CLOAK', MAMMOTH: 'SHIELD', GLACIER: 'POWER', SABER: 'POWER', PHOENIX: 'IGNITE', OVERLORD: 'DOUBLE' } as const)[type], 'REPAIR'];
/** The boss of each fifth stage is always the same tank, in this order. */
export interface Boss { type: TankTypeId; name: LText; /** its own paint, which the player gets for the first win */ paint: string; tough: number; power: number }
export const BOSSES: Boss[] = [
  { type: 'THUNDER', name: { vi: 'Lôi Thần', en: 'Thunderlord' }, paint: '#18a7e8', tough: 4.2, power: 0.88 },
  { type: 'INFERNO', name: { vi: 'Hỏa Vương', en: 'Fire King' }, paint: '#f0561d', tough: 3.7, power: 1.05 },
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
/** Enemies of the stage run hardly heal: repair and shield work on their much larger health, and hits must count. Each boss has its own pair, all of it attack. */
const BOSS_KIT: Partial<Record<TankTypeId, ItemId>> = { INFERNO: 'IGNITE', PHANTOM: 'CLOAK', TITAN: 'THORNS' };
export const stagePerks = (stage: number, type: TankTypeId): ItemId[] => (isBoss(stage) ? [BOSS_KIT[type] ?? 'POWER', 'DOUBLE'] : stage < 3 ? ['DOUBLE', 'TELEPORT'] /* nothing that takes a hit back */ : stage < 16 ? ['SHIELD', 'DOUBLE'] : botPerks(type));
/** The first two stages are won by whoever hits: only tanks with little health. The tanks that cost coins turn up one after the other, so everybody has met one before buying it. */
const FREE = TANK_IDS.filter((t) => !TANKS[t].price), SOLD = TANK_IDS.filter((t) => TANKS[t].price);
export const stageTanks = (stage: number): TankTypeId[] => (stage < 3 ? ['FALCON', 'PHANTOM', 'RANGER', 'THUNDER'] : [...FREE, ...SOLD.slice(0, Math.max(0, Math.floor((stage - 4) / 3)))]);
/** Stage run: which level's name a stage goes by, and how much more health its enemies have. It rises with every stage up to number 50; a boss has more still. */
export const stageLevel = (n: number) => (n < 4 ? 'easy' : n < 9 ? 'normal' : n < 16 ? 'hard' : 'expert') as 'easy' | 'normal' | 'hard' | 'expert';
export const stageTough = (n: number) => (isBoss(n) ? bossOf(n).tough * (1 + 0.15 * lap(n)) : Math.min(3.2, [1, 1.04, 1.15, 1.35][n - 1] ?? 1.12 + 0.03 * (n - 1)));
/** and how much harder they hit: they miss more often than a bot that has found its range, so a hit counts for more */
export const stagePower = (n: number) => (isBoss(n) ? bossOf(n).power * (1 + 0.15 * lap(n)) : Math.min(2.2, [0.76, 0.82, 1.0, 1.2][n - 1] ?? Math.min(1.1 + 0.03 * n, 1.34 + 0.012 * (n - 1))));
export const STAGE_OF = { easy: 1, normal: 5, hard: 11, expert: 20 } as const;
