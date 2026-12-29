import type { LText } from './constants';
import type { WeaponId } from './weapons';

export type TankTypeId = 'TITAN' | 'FALCON' | 'PHANTOM' | 'THUNDER' | 'INFERNO' | 'RANGER';
export type SkillId = 'SHIELD_WALL' | 'OVERDRIVE' | 'CLOAK' | 'PULSE' | 'FLAME_LINE' | 'BALLISTIC_EYE';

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
  skill: { id: SkillId; name: LText; desc: LText; cooldown: number };
  color: string;
  engine: { freq: number; rough: number };
}

export const TANKS: Record<TankTypeId, TankDefinition> = {
  RANGER: {
    id: 'RANGER', name: 'Ranger', shells: ['STANDARD', 'HEAVY', 'TRIPLE', 'BOUNCE', 'AIR_STRIKE', 'NUKE'], hp: 1000, armor: 0.08, fuelPerPx: 0.55, speed: 85, knockbackResist: 0.1, electricBonus: 0, burnResist: 0, color: '#6f8a38',
    role: { vi: 'Cân bằng', en: 'Balanced' }, desc: { vi: 'Chỉ số đều, dễ làm quen cho người mới.', en: 'Even stats, a good first tank.' },
    skill: { id: 'BALLISTIC_EYE', cooldown: 3, name: { vi: 'Ngắm chuẩn', en: 'Dead aim' }, desc: { vi: 'Phát này mạnh thêm 50%, nổ rộng hơn, hiện hết đường đạn.', en: 'This shot hits 50% harder, blasts wider and shows its whole path.' } },
    engine: { freq: 62, rough: 0.4 },
  },
  TITAN: {
    id: 'TITAN', name: 'Titan', shells: ['STANDARD', 'HEAVY', 'DRILL', 'CLUSTER_BOMB', 'BLACK_HOLE', 'NUKE'], hp: 1300, armor: 0.18, fuelPerPx: 0.95, speed: 52, knockbackResist: 0.55, electricBonus: 0, burnResist: 0, color: '#7c858f',
    role: { vi: 'Hạng nặng', en: 'Heavy' }, desc: { vi: 'Giáp dày, chậm, khó bị hất văng.', en: 'Thick armour, slow, hard to push.' },
    skill: { id: 'SHIELD_WALL', cooldown: 4, name: { vi: 'Khiên thép', en: 'Steel shield' }, desc: { vi: 'Lá chắn bằng 35% máu tối đa.', en: 'A shield worth 35% of full health.' } },
    engine: { freq: 38, rough: 0.8 },
  },
  FALCON: {
    id: 'FALCON', name: 'Falcon', shells: ['STANDARD', 'TRIPLE', 'BOUNCE', 'CLUSTER_BOMB', 'ICE', 'AIR_STRIKE'], hp: 850, armor: 0.03, fuelPerPx: 0.34, speed: 135, knockbackResist: 0, electricBonus: 0, burnResist: 0, color: '#d39a35',
    role: { vi: 'Hạng nhẹ', en: 'Light' }, desc: { vi: 'Nhanh nhất, tốn ít nhiên liệu.', en: 'Fastest, sips fuel.' },
    skill: { id: 'OVERDRIVE', cooldown: 3, name: { vi: 'Tăng tốc', en: 'Overdrive' }, desc: { vi: 'Thêm 100 xăng, chạy nhanh hơn, có lá chắn 25% máu.', en: '+100 fuel, faster tracks and a shield worth 25% health.' } },
    engine: { freq: 96, rough: 0.25 },
  },
  PHANTOM: {
    id: 'PHANTOM', name: 'Phantom', shells: ['STANDARD', 'TRIPLE', 'DRILL', 'ICE', 'POISON', 'BLACK_HOLE'], hp: 900, armor: 0.05, fuelPerPx: 0.48, speed: 100, knockbackResist: 0.05, electricBonus: 0, burnResist: 0, color: '#5f4b94',
    role: { vi: 'Tàng hình', en: 'Stealth' }, desc: { vi: 'Ngụy trang quang học, xóa dấu vị trí.', en: 'Optical camouflage hides its position.' },
    skill: { id: 'CLOAK', cooldown: 4, name: { vi: 'Tàng hình', en: 'Cloak' }, desc: { vi: 'Đối thủ không thấy bạn đến lượt kế tiếp.', en: 'Enemies lose sight of you until your next turn.' } },
    engine: { freq: 78, rough: 0.1 },
  },
  THUNDER: {
    id: 'THUNDER', name: 'Thunder', shells: ['STANDARD', 'HEAVY', 'BOUNCE', 'EMP', 'LIGHTNING', 'METEOR'], hp: 1000, armor: 0.07, fuelPerPx: 0.58, speed: 82, knockbackResist: 0.1, electricBonus: 0.25, burnResist: 0, color: '#3a74b8',
    role: { vi: 'Điện', en: 'Electric' }, desc: { vi: 'Đạn điện mạnh hơn 25%.', en: 'Electric weapons hit 25% harder.' },
    skill: { id: 'PULSE', cooldown: 4, name: { vi: 'Xung điện', en: 'Pulse' }, desc: { vi: '200 sát thương và khóa skill mọi xe trong vòng quanh xe.', en: '200 damage and a skill lock for every tank inside the ring.' } },
    engine: { freq: 120, rough: 0.15 },
  },
  INFERNO: {
    id: 'INFERNO', name: 'Inferno', shells: ['STANDARD', 'HEAVY', 'CLUSTER_BOMB', 'NAPALM', 'POISON', 'METEOR'], hp: 1050, armor: 0.08, fuelPerPx: 0.6, speed: 78, knockbackResist: 0.15, electricBonus: 0, burnResist: 0.65, color: '#b5382a',
    role: { vi: 'Lửa', en: 'Fire' }, desc: { vi: 'Kháng 65% sát thương cháy.', en: 'Resists 65% of burn damage.' },
    skill: { id: 'FLAME_LINE', cooldown: 4, name: { vi: 'Phun lửa', en: 'Flame line' }, desc: { vi: 'Đốt mặt đất trước mũi xe trong 2 vòng.', en: 'Ignites the ground ahead for 2 rounds.' } },
    engine: { freq: 52, rough: 0.65 },
  },
};
/** The health bar has a notch every 250 HP, about one direct hit of a standard shell. */
export const HP_NOTCH = 250;
export const TANK_IDS = Object.keys(TANKS) as TankTypeId[];
export const PAINTS = ['#6f8a38', '#7c858f', '#d39a35', '#5f4b94', '#3a74b8', '#b5382a', '#2f8f83', '#c7692b', '#cdbb95', '#34465e', '#2d2f33', '#d8dadb'];
