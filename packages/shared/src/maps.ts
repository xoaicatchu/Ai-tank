import type { LText } from './constants';
export type MapId = 'GREEN_VALLEY' | 'DESERT_WAR' | 'FROZEN_MOUNTAIN' | 'VOLCANO_ISLAND' | 'DESTROYED_CITY' | 'MOON_BASE';
export type Hazard = 'water' | 'sand' | 'icewater' | 'lava' | 'toxic' | 'void';

export type MapHero = 'gorge' | 'arch' | 'ridge' | 'volcano' | 'highway' | 'basin';
export type MapFeature = 'knoll' | 'bowl' | 'terrace' | 'ledge' | 'arch' | 'cave' | 'mesa' | 'pillars' | 'ruins' | 'crag' | 'shelf' | 'channel' | 'building' | 'collapsed' | 'crater' | 'rille' | 'wall';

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
  /** What stands between the two middle tanks, and what fills the ground between the others (mirrored left and right) */
  hero: MapHero;
  features: MapFeature[];
}

export const MAPS: Record<MapId, MapDefinition> = {
  GREEN_VALLEY: {
    id: 'GREEN_VALLEY', gravity: 1, maxWind: 3, slideAngle: 46, hazard: 'water',
    name: { vi: 'Thung lũng xanh', en: 'Green Valley' }, desc: { vi: 'Đồi cỏ thoai thoải, cầu đá bắc qua khe sông.', en: 'Rolling hills and a stone bridge over the river gap.' },
    shape: { base: 0.32, amp: 0.035, freq: 5, octaves: 3, gain: 0.4, ridge: 0 }, hero: 'gorge', features: ['ledge', 'bowl', 'knoll', 'arch', 'cave'],
  },
  DESERT_WAR: {
    id: 'DESERT_WAR', gravity: 1, maxWind: 5, slideAngle: 40, hazard: 'sand',
    name: { vi: 'Sa mạc chiến tranh', en: 'Desert War' }, desc: { vi: 'Cồn cát, vòm đá khổng lồ và cột đền cổ.', en: 'Dunes, a giant rock arch and temple columns.' },
    shape: { base: 0.31, amp: 0.032, freq: 6, octaves: 2, gain: 0.3, ridge: 0 }, hero: 'arch', features: ['mesa', 'ruins', 'pillars', 'terrace'],
  },
  FROZEN_MOUNTAIN: {
    id: 'FROZEN_MOUNTAIN', gravity: 1, maxWind: 4, slideAngle: 30, hazard: 'icewater',
    name: { vi: 'Núi băng', en: 'Frozen Mountain' }, desc: { vi: 'Dốc trơn trượt dưới cực quang.', en: 'Slippery slopes under the aurora.' },
    shape: { base: 0.32, amp: 0.04, freq: 6, octaves: 4, gain: 0.42, ridge: 0.6 }, hero: 'ridge', features: ['shelf', 'bowl', 'crag', 'cave'],
  },
  VOLCANO_ISLAND: {
    id: 'VOLCANO_ISLAND', gravity: 1, maxWind: 3.5, slideAngle: 44, hazard: 'lava',
    name: { vi: 'Đảo núi lửa', en: 'Volcano Island' }, desc: { vi: 'Miệng núi lửa nằm giữa hai dòng dung nham.', en: 'A crater between two rivers of lava.' },
    shape: { base: 0.32, amp: 0.035, freq: 7, octaves: 4, gain: 0.5, ridge: 0.3 }, hero: 'volcano', features: ['ledge', 'pillars', 'channel', 'terrace'],
  },
  DESTROYED_CITY: {
    id: 'DESTROYED_CITY', gravity: 1, maxWind: 2.5, slideAngle: 48, hazard: 'toxic',
    name: { vi: 'Thành phố đổ nát', en: 'Destroyed City' }, desc: { vi: 'Phố đổ nát, cầu cao tốc có thể đánh sập.', en: 'Broken streets and a highway bridge you can drop.' },
    shape: { base: 0.31, amp: 0.008, freq: 5, octaves: 3, gain: 0.4, ridge: 0 }, hero: 'highway', features: ['collapsed', 'building', 'terrace'],
  },
  MOON_BASE: {
    id: 'MOON_BASE', gravity: 0.5, maxWind: 0, slideAngle: 50, hazard: 'void',
    name: { vi: 'Căn cứ Mặt Trăng', en: 'Moon Base' }, desc: { vi: 'Trọng lực thấp, không có gió.', en: 'Low gravity and no wind.' },
    shape: { base: 0.32, amp: 0.028, freq: 5, octaves: 4, gain: 0.42, ridge: 0 }, hero: 'basin', features: ['crater', 'wall', 'rille', 'arch'],
  },
};
export const MAP_IDS = Object.keys(MAPS) as MapId[];
