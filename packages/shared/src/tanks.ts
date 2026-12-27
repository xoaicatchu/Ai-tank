import type { LText } from './constants';

export type TankTypeId = 'TITAN' | 'FALCON' | 'PHANTOM' | 'THUNDER' | 'INFERNO' | 'RANGER';
export type SkillId = 'SHIELD_WALL' | 'OVERDRIVE' | 'CLOAK' | 'PULSE' | 'FLAME_LINE' | 'BALLISTIC_EYE';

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
  skill: { id: SkillId; name: LText; desc: LText; cooldown: number };
  color: string;
  engine: { freq: number; rough: number };
}

export const TANKS: Record<TankTypeId, TankDefinition> = {
  RANGER: {
    id: 'RANGER', name: 'Ranger', hp: 1000, armor: 0.08, fuelPerPx: 0.55, speed: 85, knockbackResist: 0.1, electricBonus: 0, burnResist: 0, color: '#6b8f47',
    role: { vi: 'Cân bằng', en: 'Balanced' }, desc: { vi: 'Chỉ số đều, dễ làm quen cho người mới.', en: 'Even stats, a good first tank.' },
    skill: { id: 'BALLISTIC_EYE', cooldown: 3, name: { vi: 'Mắt đạn đạo', en: 'Ballistic eye' }, desc: { vi: 'Hiện toàn bộ quỹ đạo trong lượt này.', en: 'Shows the full trajectory this turn.' } },
    engine: { freq: 62, rough: 0.4 },
  },
  TITAN: {
    id: 'TITAN', name: 'Titan', hp: 1300, armor: 0.18, fuelPerPx: 0.95, speed: 52, knockbackResist: 0.55, electricBonus: 0, burnResist: 0, color: '#7a8594',
    role: { vi: 'Hạng nặng', en: 'Heavy' }, desc: { vi: 'Giáp dày, chậm, khó bị hất văng.', en: 'Thick armour, slow, hard to push.' },
    skill: { id: 'SHIELD_WALL', cooldown: 4, name: { vi: 'Lá chắn thép', en: 'Steel shield' }, desc: { vi: 'Lá chắn hấp thụ 350 sát thương.', en: 'Absorbs 350 damage.' } },
    engine: { freq: 38, rough: 0.8 },
  },
  FALCON: {
    id: 'FALCON', name: 'Falcon', hp: 850, armor: 0.03, fuelPerPx: 0.34, speed: 135, knockbackResist: 0, electricBonus: 0, burnResist: 0, color: '#d9a520',
    role: { vi: 'Hạng nhẹ', en: 'Light' }, desc: { vi: 'Nhanh nhất, tốn ít nhiên liệu.', en: 'Fastest, sips fuel.' },
    skill: { id: 'OVERDRIVE', cooldown: 3, name: { vi: 'Tăng tốc', en: 'Overdrive' }, desc: { vi: 'Nạp thêm 100 nhiên liệu, chạy nhanh hơn.', en: '+100 fuel and faster tracks.' } },
    engine: { freq: 96, rough: 0.25 },
  },
  PHANTOM: {
    id: 'PHANTOM', name: 'Phantom', hp: 900, armor: 0.05, fuelPerPx: 0.48, speed: 100, knockbackResist: 0.05, electricBonus: 0, burnResist: 0, color: '#4b4e6d',
    role: { vi: 'Tàng hình', en: 'Stealth' }, desc: { vi: 'Ngụy trang quang học, xóa dấu vị trí.', en: 'Optical camouflage hides its position.' },
    skill: { id: 'CLOAK', cooldown: 4, name: { vi: 'Ngụy trang', en: 'Cloak' }, desc: { vi: 'Đối thủ không thấy bạn đến lượt kế tiếp.', en: 'Enemies lose sight of you until your next turn.' } },
    engine: { freq: 78, rough: 0.1 },
  },
  THUNDER: {
    id: 'THUNDER', name: 'Thunder', hp: 1000, armor: 0.07, fuelPerPx: 0.58, speed: 82, knockbackResist: 0.1, electricBonus: 0.25, burnResist: 0, color: '#2f6fb5',
    role: { vi: 'Điện', en: 'Electric' }, desc: { vi: 'Đạn điện mạnh hơn 25%.', en: 'Electric weapons hit 25% harder.' },
    skill: { id: 'PULSE', cooldown: 4, name: { vi: 'Xung điện', en: 'Pulse' }, desc: { vi: 'Phóng xung quanh xe: 200 sát thương và khóa kỹ năng.', en: 'Shockwave: 200 damage and skill lock nearby.' } },
    engine: { freq: 120, rough: 0.15 },
  },
  INFERNO: {
    id: 'INFERNO', name: 'Inferno', hp: 1050, armor: 0.08, fuelPerPx: 0.6, speed: 78, knockbackResist: 0.15, electricBonus: 0, burnResist: 0.65, color: '#a8341f',
    role: { vi: 'Lửa', en: 'Fire' }, desc: { vi: 'Kháng 65% sát thương cháy.', en: 'Resists 65% of burn damage.' },
    skill: { id: 'FLAME_LINE', cooldown: 4, name: { vi: 'Phun lửa', en: 'Flame line' }, desc: { vi: 'Đốt mặt đất trước mũi xe trong 2 vòng.', en: 'Ignites the ground ahead for 2 rounds.' } },
    engine: { freq: 52, rough: 0.65 },
  },
};
/** The health bar has a notch every 250 HP, about one direct hit of a standard shell. */
export const HP_NOTCH = 250;
export const TANK_IDS = Object.keys(TANKS) as TankTypeId[];
export const PAINTS = ['#6b8f47', '#7a8594', '#d9a520', '#4b4e6d', '#2f6fb5', '#a8341f', '#1f8a70', '#b06a3b', '#8e5aa8', '#c9ccd1', '#33475b', '#d16a86'];
