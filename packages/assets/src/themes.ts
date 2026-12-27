import type { MapId } from '@tl/shared';

/** Colours of the dust and clods that an impact throws up, and of scorched ground. */
export interface TerrainPalette { soil: string; rock: string; burn: string }
export interface SceneTheme {
  sky: [number, string][]; terrain: TerrainPalette; cloud: { tint: string; alpha: number; count: number };
  hazard: { top: string; deep: string; glow: string; alpha: number };
  weather: 'pollen' | 'sand' | 'snow' | 'ash' | 'dust' | 'none';
  props: string[]; light: string;
}
export const THEMES: Record<MapId, SceneTheme> = {
  GREEN_VALLEY: {
    sky: [[0, '#1f6fc4'], [0.4, '#5aa6e2'], [0.75, '#aed6f0'], [1, '#d9ecf2']], light: '#fff4cf',
    terrain: { soil: '#8a6038', rock: '#4a3220', burn: '#1d1410' },
    cloud: { tint: '#ffffff', alpha: 0.95, count: 9 }, hazard: { top: '#3f8fb0', deep: '#0b3247', glow: '#c9ecf6', alpha: 0.84 }, weather: 'pollen', props: ['tree', 'bush', 'rock', 'grass', 'flag'],
  },
  DESERT_WAR: {
    sky: [[0, '#3f7fb0'], [0.35, '#a9bfb8'], [0.65, '#f3cf97'], [1, '#fbdca6']], light: '#ffd98a',
    terrain: { soil: '#d49a52', rock: '#8a5228', burn: '#2a1a10' },
    cloud: { tint: '#ffe3bd', alpha: 0.55, count: 5 }, hazard: { top: '#c08f4c', deep: '#5e3a18', glow: '#f1cf90', alpha: 0.96 }, weather: 'sand', props: ['cactus', 'sandrock', 'bones', 'flag'],
  },
  FROZEN_MOUNTAIN: {
    sky: [[0, '#0c1f4d'], [0.35, '#1f4a8c'], [0.7, '#5f9acb'], [1, '#a9cfe6']], light: '#c9efff',
    terrain: { soil: '#a9c0da', rock: '#4d6282', burn: '#18222e' },
    cloud: { tint: '#b9cfea', alpha: 0.5, count: 6 }, hazard: { top: '#8fd6ee', deep: '#123f63', glow: '#e8fbff', alpha: 0.85 }, weather: 'snow', props: ['pine', 'icerock', 'flag'],
  },
  VOLCANO_ISLAND: {
    sky: [[0, '#1d0f22'], [0.35, '#4d1c2c'], [0.65, '#a83f22'], [1, '#f08a3c']], light: '#ffb066',
    terrain: { soil: '#5a3f3c', rock: '#2c1f20', burn: '#0d0808' },
    cloud: { tint: '#6b3a34', alpha: 0.85, count: 10 }, hazard: { top: '#ff9a1f', deep: '#a31c02', glow: '#ffe28a', alpha: 1 }, weather: 'ash', props: ['deadtree', 'lavarock', 'flag'],
  },
  DESTROYED_CITY: {
    sky: [[0, '#3a4a66'], [0.35, '#77808f'], [0.65, '#d3a47c'], [1, '#eec08c']], light: '#ffd3a1',
    terrain: { soil: '#7d6a5a', rock: '#46403e', burn: '#120e0d' },
    cloud: { tint: '#8d8078', alpha: 0.8, count: 10 }, hazard: { top: '#7d8f4a', deep: '#2b3520', glow: '#d2e08a', alpha: 0.93 }, weather: 'ash', props: ['lamp', 'wreck', 'rubble', 'deadtree', 'flag'],
  },
  MOON_BASE: {
    sky: [[0, '#02030a'], [0.6, '#070a1c'], [1, '#141a38']], light: '#e8f0ff',
    terrain: { soil: '#a3a3ad', rock: '#66666f', burn: '#26272e' },
    cloud: { tint: '#ffffff', alpha: 0, count: 0 }, hazard: { top: '#1a2140', deep: '#02030a', glow: '#5f7bff', alpha: 0.96 }, weather: 'dust', props: ['dome', 'dish', 'moonrock'],
  },
};
