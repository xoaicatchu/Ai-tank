import type { LText } from './constants';
import type { WeaponId } from './weapons';

export type TankTypeId = 'TITAN' | 'FALCON' | 'PHANTOM' | 'THUNDER' | 'INFERNO' | 'RANGER' | 'VIPER' | 'MAMMOTH' | 'GLACIER' | 'SABER' | 'PHOENIX' | 'OVERLORD';

/** Shell types one tank can carry */
export const MAX_SHELLS = 6;

export interface TankDefinition {
  id: TankTypeId;
  name: string;
  role: LText;
  desc: LText;
  hp: number;
  /** Fraction of incoming damage ignored */
  armor: number;
  /** Fuel burned per pixel on flat ground */
  fuelPerPx: number;
  /** Pixels per second */
  speed: number;
  knockbackResist: number;
  electricBonus: number;
  burnResist: number;
  /** The shells it carries into a match, the unlimited standard shell first. Never more than MAX_SHELLS. */
  shells: WeaponId[];
  /** What only this tank has. It always works; `v` holds its strength, first as the tank comes, then at level 10. `{n}` in the text stands for it. */
  trait: { name: LText; desc: LText; v: [number, number] };
  color: string;
  /** Coins it costs. Without it the tank belongs to everybody. */
  price?: number;
  /** What makes a bought tank stronger: a factor on health and gun, and the level it comes with. Like upgrades it counts only against bots, never online. */
  might?: number; start?: number;
  engine: { freq: number; rough: number };
}

export const TANKS: Record<TankTypeId, TankDefinition> = {
  RANGER: {
    id: 'RANGER', name: 'Ranger', shells: ['STANDARD', 'HEAVY', 'TRIPLE', 'BOUNCE', 'AIR_STRIKE', 'NUKE'], hp: 1000, armor: 0.08, fuelPerPx: 0.55, speed: 85, knockbackResist: 0.1, electricBonus: 0, burnResist: 0, color: '#6f8a38',
    role: { vi: 'Cân bằng', en: 'Balanced' }, desc: { vi: 'Chỉ số đều, dễ làm quen cho người mới.', en: 'Even stats, a good first tank.' },
    trait: { v: [10, 25], name: { vi: 'Thiện xạ', en: 'Marksman' }, desc: { vi: 'Trúng thẳng vào xe địch mạnh thêm {n}%.', en: 'Direct hits deal {n}% more.' } },
    engine: { freq: 62, rough: 0.4 },
  },
  TITAN: {
    id: 'TITAN', name: 'Titan', shells: ['STANDARD', 'HEAVY', 'DRILL', 'CLUSTER_BOMB', 'BLACK_HOLE', 'NUKE'], hp: 1120, armor: 0.13, fuelPerPx: 0.95, speed: 52, knockbackResist: 0.55, electricBonus: 0, burnResist: 0, color: '#7c858f',
    role: { vi: 'Hạng nặng', en: 'Heavy' }, desc: { vi: 'Giáp dày, chậm, khó bị hất văng.', en: 'Thick armour, slow, hard to push.' },
    trait: { v: [20, 35], name: { vi: 'Lì đòn', en: 'Last stand' }, desc: { vi: 'Dưới nửa máu thì chịu ít hơn {n}% sát thương.', en: 'Below half health it takes {n}% less damage.' } },
    engine: { freq: 38, rough: 0.8 },
  },
  FALCON: {
    id: 'FALCON', name: 'Falcon', shells: ['STANDARD', 'TRIPLE', 'BOUNCE', 'CLUSTER_BOMB', 'ICE', 'AIR_STRIKE'], hp: 1060, armor: 0.06, fuelPerPx: 0.34, speed: 135, knockbackResist: 0, electricBonus: 0, burnResist: 0, color: '#d39a35',
    role: { vi: 'Hạng nhẹ', en: 'Light' }, desc: { vi: 'Nhanh nhất, tốn ít nhiên liệu.', en: 'Fastest, sips fuel.' },
    trait: { v: [20, 40], name: { vi: 'Đà chạy', en: 'Run up' }, desc: { vi: 'Chạy một đoạn trước khi bắn thì phát đó mạnh thêm {n}%.', en: 'Drive a stretch before firing and the shot hits {n}% harder.' } },
    engine: { freq: 96, rough: 0.25 },
  },
  PHANTOM: {
    id: 'PHANTOM', name: 'Phantom', shells: ['STANDARD', 'TRIPLE', 'DRILL', 'ICE', 'POISON', 'BLACK_HOLE'], hp: 980, armor: 0.05, fuelPerPx: 0.48, speed: 100, knockbackResist: 0.05, electricBonus: 0, burnResist: 0, color: '#5f4b94',
    role: { vi: 'Tàng hình', en: 'Stealth' }, desc: { vi: 'Mỏng giáp nhưng tự hồi máu khi bắn trúng.', en: 'Thin armour, but it heals with every hit.' },
    trait: { v: [20, 35], name: { vi: 'Khát máu', en: 'Life drain' }, desc: { vi: 'Hồi máu bằng {n}% sát thương gây ra.', en: 'Heals {n}% of the damage it deals.' } },
    engine: { freq: 78, rough: 0.1 },
  },
  THUNDER: {
    id: 'THUNDER', name: 'Thunder', shells: ['STANDARD', 'HEAVY', 'BOUNCE', 'EMP', 'LIGHTNING', 'METEOR'], hp: 1000, armor: 0.07, fuelPerPx: 0.58, speed: 82, knockbackResist: 0.1, electricBonus: 0.25, burnResist: 0, color: '#3a74b8',
    role: { vi: 'Điện', en: 'Electric' }, desc: { vi: 'Đạn điện mạnh hơn 25%.', en: 'Electric weapons hit 25% harder.' },
    trait: { v: [60, 110], name: { vi: 'Giật điện', en: 'Shock' }, desc: { vi: 'Mỗi phát trúng giật thêm {n} sát thương.', en: 'Every shot that hits shocks for {n} more.' } },
    engine: { freq: 120, rough: 0.15 },
  },
  INFERNO: {
    id: 'INFERNO', name: 'Inferno', shells: ['STANDARD', 'HEAVY', 'CLUSTER_BOMB', 'NAPALM', 'POISON', 'METEOR'], hp: 1050, armor: 0.08, fuelPerPx: 0.6, speed: 78, knockbackResist: 0.15, electricBonus: 0, burnResist: 0.65, color: '#b5382a',
    role: { vi: 'Lửa', en: 'Fire' }, desc: { vi: 'Kháng 65% sát thương cháy.', en: 'Resists 65% of burn damage.' },
    trait: { v: [60, 110], name: { vi: 'Bén lửa', en: 'Kindle' }, desc: { vi: 'Trúng thẳng thì đất dưới xe địch cháy 2 vòng, {n} mỗi vòng.', en: 'A direct hit sets the ground on fire for 2 rounds, {n} each.' } },
    engine: { freq: 52, rough: 0.65 },
  },
  VIPER: {
    id: 'VIPER', name: 'Viper', price: 1000, might: 1.1, start: 2, shells: ['STANDARD', 'TRIPLE', 'DRILL', 'CLUSTER_BOMB', 'POISON', 'METEOR'], hp: 1040, armor: 0.06, fuelPerPx: 0.4, speed: 118, knockbackResist: 0, electricBonus: 0, burnResist: 0, color: '#4f9a2f',
    role: { vi: 'Độc', en: 'Venom' }, desc: { vi: 'Thấp và nhanh, trúng thẳng là để lại khói độc.', en: 'Low and fast, a direct hit leaves venom behind.' },
    trait: { v: [60, 105], name: { vi: 'Nọc độc', en: 'Venom' }, desc: { vi: 'Trúng thẳng thì khói độc bám quanh xe địch 2 vòng, {n} mỗi vòng.', en: 'A direct hit leaves gas around the enemy for 2 rounds, {n} each.' } },
    engine: { freq: 104, rough: 0.2 },
  },
  MAMMOTH: {
    id: 'MAMMOTH', name: 'Mammoth', price: 2200, might: 1.15, start: 3, shells: ['STANDARD', 'HEAVY', 'BOUNCE', 'NAPALM', 'EMP', 'NUKE'], hp: 1120, armor: 0.1, fuelPerPx: 1, speed: 48, knockbackResist: 0.65, electricBonus: 0, burnResist: 0.2, color: '#8a6a45',
    role: { vi: 'Siêu nặng', en: 'Super heavy' }, desc: { vi: 'Hai lớp giáp, gần như không bị hất văng.', en: 'Two layers of plate, hardly ever pushed.' },
    trait: { v: [24, 45], name: { vi: 'Giáp phản lực', en: 'Reactive plates' }, desc: { vi: 'Mỗi lần trúng đạn bớt {n} sát thương.', en: 'Every hit it takes is {n} weaker.' } },
    engine: { freq: 32, rough: 0.9 },
  },
  GLACIER: {
    id: 'GLACIER', name: 'Glacier', price: 4000, might: 1.2, start: 4, shells: ['STANDARD', 'HEAVY', 'DRILL', 'ICE', 'EMP', 'BLACK_HOLE'], hp: 1080, armor: 0.09, fuelPerPx: 0.6, speed: 78, knockbackResist: 0.2, electricBonus: 0, burnResist: 0, color: '#8fb9cf',
    role: { vi: 'Băng', en: 'Ice' }, desc: { vi: 'Trúng thẳng là khóa bánh xích của địch.', en: 'A direct hit locks the enemy tracks.' },
    trait: { v: [15, 30], name: { vi: 'Đóng băng', en: 'Deep freeze' }, desc: { vi: 'Trúng thẳng thì địch bị đóng băng 1 lượt. Bắn xe đang đóng băng mạnh thêm {n}%.', en: 'A direct hit freezes the enemy for 1 turn. Frozen tanks take {n}% more.' } },
    engine: { freq: 70, rough: 0.3 },
  },
  SABER: {
    id: 'SABER', name: 'Saber', price: 6500, might: 1.3, start: 5, shells: ['STANDARD', 'HEAVY', 'TRIPLE', 'DRILL', 'AIR_STRIKE', 'NUKE'], hp: 1050, armor: 0.08, fuelPerPx: 0.42, speed: 112, knockbackResist: 0.05, electricBonus: 0, burnResist: 0, color: '#74142a',
    role: { vi: 'Kết liễu', en: 'Finisher' }, desc: { vi: 'Địch càng yếu, đòn càng nặng.', en: 'The weaker the enemy, the harder it hits.' },
    trait: { v: [20, 35], name: { vi: 'Nhát chém', en: 'Execute' }, desc: { vi: 'Địch dưới nửa máu thì trúng đạn đau thêm {n}%.', en: 'Enemies below half health take {n}% more.' } },
    engine: { freq: 90, rough: 0.5 },
  },
  PHOENIX: {
    id: 'PHOENIX', name: 'Phoenix', price: 10000, might: 1.4, start: 6, shells: ['STANDARD', 'HEAVY', 'BOUNCE', 'NAPALM', 'AIR_STRIKE', 'METEOR'], hp: 860, armor: 0.06, fuelPerPx: 0.5, speed: 95, knockbackResist: 0.1, electricBonus: 0, burnResist: 0.5, color: '#e0702a',
    role: { vi: 'Tái sinh', en: 'Reborn' }, desc: { vi: 'Bị hạ một lần vẫn đứng dậy đánh tiếp.', en: 'Shot down once, it gets up and fights on.' },
    trait: { v: [30, 50], name: { vi: 'Tái sinh', en: 'Rebirth' }, desc: { vi: 'Hết máu lần đầu thì sống lại với {n}% máu, mỗi trận 1 lần.', en: 'The first time its health runs out it comes back with {n}%, once a battle.' } },
    engine: { freq: 84, rough: 0.45 },
  },
  OVERLORD: {
    id: 'OVERLORD', name: 'Overlord', price: 15000, might: 1.5, start: 7, shells: ['STANDARD', 'HEAVY', 'CLUSTER_BOMB', 'BLACK_HOLE', 'METEOR', 'NUKE'], hp: 980, armor: 0.08, fuelPerPx: 0.75, speed: 66, knockbackResist: 0.4, electricBonus: 0, burnResist: 0, color: '#2f333d',
    role: { vi: 'Hai nòng', en: 'Twin guns' }, desc: { vi: 'Xe mạnh nhất, hai khẩu pháo và giàn tên lửa.', en: 'The strongest of all, two guns and a missile rack.' },
    trait: { v: [4, 3], name: { vi: 'Song pháo', en: 'Twin salvo' }, desc: { vi: 'Cứ {n} phát thì phát cuối bắn 2 lần liền (trừ bom nguyên tử).', en: 'One shot in {n} is fired twice (not the nuke).' } },
    engine: { freq: 40, rough: 0.7 },
  },
};
/** a Falcon that has driven this far in its turn hits harder, px */
export const RUN_UP = 60;
/** The health bar has a notch every 250 HP, about one direct hit of a standard shell. */
export const HP_NOTCH = 250;
export const TANK_IDS = Object.keys(TANKS) as TankTypeId[];
/** the level a tank has before anything was spent on it */
export const startLevel = (t: TankTypeId) => TANKS[t].start ?? 1;
export const PAINTS = ['#6f8a38', '#7c858f', '#d39a35', '#5f4b94', '#3a74b8', '#b5382a', '#2f8f83', '#c7692b', '#cdbb95', '#34465e', '#2d2f33', '#d8dadb'];
