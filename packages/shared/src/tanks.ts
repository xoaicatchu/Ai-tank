import type { LText } from './constants';
import type { WeaponId } from './weapons';

export type TankTypeId = 'TITAN' | 'FALCON' | 'PHANTOM' | 'THUNDER' | 'INFERNO' | 'RANGER';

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
    id: 'TITAN', name: 'Titan', shells: ['STANDARD', 'HEAVY', 'DRILL', 'CLUSTER_BOMB', 'BLACK_HOLE', 'NUKE'], hp: 1300, armor: 0.18, fuelPerPx: 0.95, speed: 52, knockbackResist: 0.55, electricBonus: 0, burnResist: 0, color: '#7c858f',
    role: { vi: 'Hạng nặng', en: 'Heavy' }, desc: { vi: 'Giáp dày, chậm, khó bị hất văng.', en: 'Thick armour, slow, hard to push.' },
    trait: { v: [25, 40], name: { vi: 'Lì đòn', en: 'Last stand' }, desc: { vi: 'Dưới nửa máu thì chịu ít hơn {n}% sát thương.', en: 'Below half health it takes {n}% less damage.' } },
    engine: { freq: 38, rough: 0.8 },
  },
  FALCON: {
    id: 'FALCON', name: 'Falcon', shells: ['STANDARD', 'TRIPLE', 'BOUNCE', 'CLUSTER_BOMB', 'ICE', 'AIR_STRIKE'], hp: 900, armor: 0.03, fuelPerPx: 0.34, speed: 135, knockbackResist: 0, electricBonus: 0, burnResist: 0, color: '#d39a35',
    role: { vi: 'Hạng nhẹ', en: 'Light' }, desc: { vi: 'Nhanh nhất, tốn ít nhiên liệu.', en: 'Fastest, sips fuel.' },
    trait: { v: [20, 40], name: { vi: 'Đà chạy', en: 'Run up' }, desc: { vi: 'Chạy một đoạn trước khi bắn thì phát đó mạnh thêm {n}%.', en: 'Drive a stretch before firing and the shot hits {n}% harder.' } },
    engine: { freq: 96, rough: 0.25 },
  },
  PHANTOM: {
    id: 'PHANTOM', name: 'Phantom', shells: ['STANDARD', 'TRIPLE', 'DRILL', 'ICE', 'POISON', 'BLACK_HOLE'], hp: 950, armor: 0.05, fuelPerPx: 0.48, speed: 100, knockbackResist: 0.05, electricBonus: 0, burnResist: 0, color: '#5f4b94',
    role: { vi: 'Tàng hình', en: 'Stealth' }, desc: { vi: 'Mỏng giáp nhưng tự hồi máu khi bắn trúng.', en: 'Thin armour, but it heals with every hit.' },
    trait: { v: [20, 35], name: { vi: 'Hút máu', en: 'Life drain' }, desc: { vi: 'Hồi máu bằng {n}% sát thương gây ra.', en: 'Heals {n}% of the damage it deals.' } },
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
};
/** a Falcon that has driven this far in its turn hits harder, px */
export const RUN_UP = 60;
/** The health bar has a notch every 250 HP, about one direct hit of a standard shell. */
export const HP_NOTCH = 250;
export const TANK_IDS = Object.keys(TANKS) as TankTypeId[];
export const PAINTS = ['#6f8a38', '#7c858f', '#d39a35', '#5f4b94', '#3a74b8', '#b5382a', '#2f8f83', '#c7692b', '#cdbb95', '#34465e', '#2d2f33', '#d8dadb'];
