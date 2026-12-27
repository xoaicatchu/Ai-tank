import type { LText } from './constants';
export type MapId = 'GREEN_VALLEY' | 'DESERT_WAR' | 'FROZEN_MOUNTAIN' | 'VOLCANO_ISLAND' | 'DESTROYED_CITY' | 'MOON_BASE';
export type Hazard = 'water' | 'sand' | 'icewater' | 'lava' | 'toxic' | 'void';

export interface MapDefinition {
  id: MapId;
  name: LText;
  desc: LText;
  gravity: number;
  maxWind: number;
  /** Slope (deg) above which a resting tank slides */
  slideAngle: number;
  hazard: Hazard;
  /** Height-field recipe: heights are fractions of the world height, measured from the bottom */
  shape: { base: number; amp: number; freq: number; octaves: number; gain: number; ridge: number };
  features: ('mountain' | 'gap' | 'bridge' | 'ruins' | 'buildings' | 'caves' | 'islands' | 'volcano' | 'craters' | 'overhang')[];
}

export const MAPS: Record<MapId, MapDefinition> = {
  GREEN_VALLEY: {
    id: 'GREEN_VALLEY', gravity: 1, maxWind: 3, slideAngle: 46, hazard: 'water',
    name: { vi: 'Thung lũng xanh', en: 'Green Valley' }, desc: { vi: 'Đồi cỏ, núi đá và dòng sông bên dưới.', en: 'Grassy hills, a stone ridge, a river below.' },
    shape: { base: 0.36, amp: 0.13, freq: 3.2, octaves: 4, gain: 0.45, ridge: 0 }, features: ['mountain', 'caves', 'islands'],
  },
  DESERT_WAR: {
    id: 'DESERT_WAR', gravity: 1, maxWind: 5, slideAngle: 40, hazard: 'sand',
    name: { vi: 'Sa mạc chiến tranh', en: 'Desert War' }, desc: { vi: 'Đồi cát thoải, tàn tích và bão cát.', en: 'Rolling dunes, ruins and sandstorms.' },
    shape: { base: 0.34, amp: 0.12, freq: 4, octaves: 2, gain: 0.35, ridge: 0 }, features: ['ruins', 'overhang'],
  },
  FROZEN_MOUNTAIN: {
    id: 'FROZEN_MOUNTAIN', gravity: 1, maxWind: 4, slideAngle: 30, hazard: 'icewater',
    name: { vi: 'Núi băng', en: 'Frozen Mountain' }, desc: { vi: 'Dốc trơn trượt dưới cực quang.', en: 'Slippery slopes under the aurora.' },
    shape: { base: 0.36, amp: 0.2, freq: 3.6, octaves: 4, gain: 0.42, ridge: 0.6 }, features: ['mountain', 'caves'],
  },
  VOLCANO_ISLAND: {
    id: 'VOLCANO_ISLAND', gravity: 1, maxWind: 3.5, slideAngle: 44, hazard: 'lava',
    name: { vi: 'Đảo núi lửa', en: 'Volcano Island' }, desc: { vi: 'Dung nham chờ sẵn dưới từng khe nứt.', en: 'Lava waits under every crack.' },
    shape: { base: 0.33, amp: 0.11, freq: 4.4, octaves: 4, gain: 0.5, ridge: 0.3 }, features: ['volcano', 'gap', 'islands'],
  },
  DESTROYED_CITY: {
    id: 'DESTROYED_CITY', gravity: 1, maxWind: 2.5, slideAngle: 48, hazard: 'toxic',
    name: { vi: 'Thành phố đổ nát', en: 'Destroyed City' }, desc: { vi: 'Cao ốc trơ khung, cây cầu có thể đánh sập.', en: 'Hollow towers and a bridge you can drop.' },
    shape: { base: 0.32, amp: 0.05, freq: 3, octaves: 3, gain: 0.4, ridge: 0 }, features: ['bridge', 'buildings'],
  },
  MOON_BASE: {
    id: 'MOON_BASE', gravity: 0.5, maxWind: 0, slideAngle: 50, hazard: 'void',
    name: { vi: 'Căn cứ Mặt Trăng', en: 'Moon Base' }, desc: { vi: 'Trọng lực thấp, không có gió.', en: 'Low gravity and no wind.' },
    shape: { base: 0.34, amp: 0.1, freq: 3.4, octaves: 3, gain: 0.4, ridge: 0 }, features: ['craters', 'overhang', 'islands'],
  },
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];
