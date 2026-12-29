import type { MapId } from '@tl/shared';

/** Colours of the dust and clods that an impact throws up, and of scorched ground. */
export interface TerrainPalette { soil: string; rock: string; burn: string }
export interface SceneTheme {
  sky: [number, string][]; terrain: TerrainPalette;
  /** Extra drifting clouds, for a map whose sky has none of its own (count). Neutral pictures; lit and shaded sides take these two colours. */
  cloud: { light: string; shade: string; alpha: number; count: number };
  hazard: { top: string; deep: string; glow: string; alpha: number };
  /** Effect-system weather. The air of the maps is drawn by game/air.ts, which knows depth, so this stays 'none'. */
  weather: 'pollen' | 'sand' | 'snow' | 'ash' | 'dust' | 'none';
  air: 'pollen' | 'sand' | 'snow' | 'embers' | 'smog' | 'dust' | 'jungle' | 'spray' | 'petals' | 'rain';
  /** One quiet colour that the far, the middle and the near range are drawn towards, and how far. It is light where the ground of the map is dark and dark where
   *  the ground is light, so the battlefield always stands out. Edges stay sharp; only contrast and colour go down. */
  haze: [string, number][];
  /** Light event. x and y are shares of the sky picture, r of the view height; rays is the strength of the shafts. */
  sun: { x: number; y: number; r: number; color: string; bloom: number; rays: number };
  /** Lights in the scenery that burn, breathe or blink: layer (0 sky, 1-3 ranges), place in its picture, size, colour. */
  lamps?: { layer: number; x: number; y: number; r: number; color: string; kind: 'fire' | 'pulse' | 'blink' }[];
  life: ('birds' | 'vultures' | 'aurora' | 'lightning' | 'meteor')[];
  /** Props come in small groups; the first name of a group stands in its middle. */
  groups: string[][]; props: string[]; light: string;
}
const theme = (t: Omit<SceneTheme, 'props' | 'weather'>): SceneTheme => ({ ...t, weather: 'none', props: [...new Set(t.groups.flat())] });
export const THEMES: Record<MapId, SceneTheme> = {
  GREEN_VALLEY: theme({
    sky: [[0, '#1f6fc4'], [0.4, '#5aa6e2'], [0.75, '#aed6f0'], [1, '#d9ecf2']], light: '#fff4cf',
    terrain: { soil: '#8a6038', rock: '#4a3220', burn: '#1d1410' },
    cloud: { light: '#fffaf0', shade: '#8fb0d2', alpha: 0.85, count: 0 }, hazard: { top: '#3f8fb0', deep: '#0b3247', glow: '#c9ecf6', alpha: 0.84 },
    air: 'pollen', haze: [['#cfe6ee', 0.4], ['#c9e2e6', 0.52], ['#c8e2e2', 0.66]], sun: { x: 0.1, y: 0.1, r: 0.8, color: '#ffe0a0', bloom: 0.1, rays: 0.01 }, life: ['birds'],
    groups: [['tree', 'tree', 'bush', 'rock'], ['tree', 'bush', 'bush'], ['rock', 'bush', 'rock'], ['bush', 'tree'], ['sandbag', 'crates', 'banner'], ['trap', 'bush']],
  }),
  DESERT_WAR: theme({
    sky: [[0, '#3f7fb0'], [0.35, '#a9bfb8'], [0.65, '#f3cf97'], [1, '#fbdca6']], light: '#ffd98a',
    terrain: { soil: '#d49a52', rock: '#8a5228', burn: '#2a1a10' },
    cloud: { light: '#ffe6bd', shade: '#b98f86', alpha: 0.5, count: 0 }, hazard: { top: '#c08f4c', deep: '#5e3a18', glow: '#f1cf90', alpha: 0.96 },
    air: 'sand', haze: [['#f6e3bd', 0.38], ['#f6e0b6', 0.5], ['#f5dcae', 0.6]], sun: { x: 0.3, y: 0.235, r: 0.8, color: '#ffc37a', bloom: 0.05, rays: 0.02 }, life: ['vultures'],
    groups: [['cactus', 'sandrock', 'cactus'], ['sandrock', 'bones', 'sandrock'], ['bones', 'sandrock'], ['sandbag', 'crates', 'banner'], ['cactus', 'bones'], ['trap', 'sandrock']],
  }),
  FROZEN_MOUNTAIN: theme({
    sky: [[0, '#0c1f4d'], [0.35, '#1f4a8c'], [0.7, '#5f9acb'], [1, '#a9cfe6']], light: '#c9efff',
    terrain: { soil: '#a9c0da', rock: '#4d6282', burn: '#18222e' },
    cloud: { light: '#b4cbe8', shade: '#3d5784', alpha: 0.45, count: 0 }, hazard: { top: '#8fd6ee', deep: '#123f63', glow: '#e8fbff', alpha: 0.85 },
    air: 'snow', haze: [['#12305c', 0.5], ['#10294f', 0.6], ['#0e2344', 0.66]], sun: { x: 0.5, y: 0.2, r: 0.8, color: '#7fe8d0', bloom: 0.05, rays: 0 }, life: ['aurora', 'meteor'],
    groups: [['pine', 'pine', 'icerock'], ['pine', 'pine', 'pine'], ['icerock', 'pine'], ['icerock', 'icerock'], ['crates', 'sandbag', 'banner'], ['trap', 'icerock']],
  }),
  VOLCANO_ISLAND: theme({
    sky: [[0, '#1d0f22'], [0.35, '#4d1c2c'], [0.65, '#a83f22'], [1, '#f08a3c']], light: '#ffb066',
    terrain: { soil: '#5a3f3c', rock: '#2c1f20', burn: '#0d0808' },
    cloud: { light: '#a85a3e', shade: '#2b1720', alpha: 0.6, count: 0 }, hazard: { top: '#ff9a1f', deep: '#a31c02', glow: '#ffe28a', alpha: 1 },
    air: 'embers', haze: [['#c46a72', 0.36], ['#d98572', 0.54], ['#e0927a', 0.64]], sun: { x: 0.62, y: 0.5, r: 0.5, color: '#ff6a24', bloom: 0.06, rays: 0 },
    lamps: [{ layer: 1, x: 0.518, y: 0.248, r: 0.035, color: '#ff5a14', kind: 'fire' }], life: ['lightning'],
    groups: [['deadtree', 'lavarock', 'lavarock'], ['lavarock', 'lavarock'], ['deadtree', 'deadtree'], ['lavarock', 'deadtree'], ['trap', 'lavarock', 'banner'], ['crates', 'sandbag']],
  }),
  DESTROYED_CITY: theme({
    sky: [[0, '#3a4a66'], [0.35, '#77808f'], [0.65, '#d3a47c'], [1, '#eec08c']], light: '#ffd3a1',
    terrain: { soil: '#7d6a5a', rock: '#46403e', burn: '#120e0d' },
    cloud: { light: '#d9ae8c', shade: '#4d4f5e', alpha: 0.6, count: 0 }, hazard: { top: '#7d8f4a', deep: '#2b3520', glow: '#d2e08a', alpha: 0.93 },
    air: 'smog', haze: [['#f0d3ae', 0.42], ['#eed0ae', 0.54], ['#ebcdae', 0.62]], sun: { x: 0.27, y: 0.43, r: 0.75, color: '#ffb574', bloom: 0.07, rays: 0.02 }, life: ['birds'],
    groups: [['wreck', 'rubble', 'lamp'], ['rubble', 'rubble', 'deadtree'], ['lamp', 'trap', 'rubble'], ['sandbag', 'crates', 'banner'], ['trap', 'trap'], ['rubble', 'wreck']],
  }),
  MOON_BASE: theme({
    sky: [[0, '#02030a'], [0.6, '#070a1c'], [1, '#141a38']], light: '#e8f0ff',
    terrain: { soil: '#a3a3ad', rock: '#66666f', burn: '#26272e' },
    cloud: { light: '#ffffff', shade: '#8890b0', alpha: 0, count: 0 }, hazard: { top: '#1a2140', deep: '#02030a', glow: '#5f7bff', alpha: 0.96 },
    air: 'dust', haze: [['#070d1e', 0.45], ['#080f22', 0.56], ['#091127', 0.62]], sun: { x: 0.707, y: 0.294, r: 0.36, color: '#6fa4ff', bloom: 0.05, rays: 0 }, life: ['meteor'],
    groups: [['dome', 'pod', 'moonrock'], ['moonrock', 'moonrock'], ['dish', 'pod'], ['moonrock', 'pod'], ['pod', 'moonrock', 'moonrock']],
  }),
  JUNGLE_TEMPLE: theme({
    sky: [[0, '#3fa7a8'], [0.45, '#93d6bd'], [0.8, '#dff3cf'], [1, '#f1f8d8']], light: '#fff6c8',
    terrain: { soil: '#7d4c30', rock: '#54665f', burn: '#17120e' },
    cloud: { light: '#f4fbe8', shade: '#c4e6d2', alpha: 0.9, count: 0 }, hazard: { top: '#4fc7b0', deep: '#0c4048', glow: '#dcfff0', alpha: 0.88 },
    air: 'jungle', haze: [['#cfe9cf', 0.4], ['#c0e4bf', 0.52], ['#aedfac', 0.62]], sun: { x: 0.742, y: 0.206, r: 0.7, color: '#fff0b0', bloom: 0.08, rays: 0.01 }, life: ['birds'],
    groups: [['jungletree', 'fern', 'bloom'], ['mossrock', 'fern', 'bloom'], ['jungletree', 'jungletree', 'fern'], ['idol', 'fern', 'mossrock'], ['bloom', 'fern'], ['crates', 'sandbag', 'banner']],
  }),
  CORAL_BAY: theme({
    sky: [[0, '#1f8fdc'], [0.5, '#62c1ec'], [0.85, '#b4e8f0'], [1, '#c9f0ee']], light: '#fff6d8',
    terrain: { soil: '#ecbf7c', rock: '#c8736a', burn: '#2a1c18' },
    cloud: { light: '#ffffff', shade: '#c4e8f6', alpha: 0.9, count: 0 }, hazard: { top: '#4fe3dc', deep: '#0b5c86', glow: '#ffffff', alpha: 0.86 },
    air: 'spray', haze: [['#8fcfd6', 0.4], ['#45b9cf', 0.52], ['#2f9d9f', 0.62]], sun: { x: 0.164, y: 0.156, r: 0.8, color: '#fff2b0', bloom: 0.1, rays: 0.01 }, life: ['birds'],
    groups: [['palm', 'coral', 'beachrock'], ['palm', 'palm', 'coral'], ['boat', 'coral'], ['beachrock', 'coral', 'coral'], ['casks', 'crates', 'banner'], ['palm', 'beachrock']],
  }),
  SAKURA_HILL: theme({
    sky: [[0, '#7f9fe0'], [0.42, '#c3b4e6'], [0.75, '#f7c9da'], [1, '#ffe3da']], light: '#ffeede',
    terrain: { soil: '#91604f', rock: '#6f6484', burn: '#1c1216' },
    cloud: { light: '#fff2f6', shade: '#e6c6e2', alpha: 0.9, count: 0 }, hazard: { top: '#7fc3dc', deep: '#23466e', glow: '#f4fbff', alpha: 0.86 },
    air: 'petals', haze: [['#e4c9e0', 0.4], ['#ecc6da', 0.52], ['#eebfd2', 0.62]], sun: { x: 0.695, y: 0.262, r: 0.75, color: '#ffe0c0', bloom: 0.08, rays: 0.01 }, life: ['birds'],
    groups: [['sakura', 'sakura', 'azalea'], ['sakura', 'azalea', 'rock'], ['torii', 'azalea'], ['bamboo', 'rock', 'azalea'], ['lantern', 'azalea'], ['sakura', 'lantern', 'banner']],
  }),
  NEON_CITY: theme({
    sky: [[0, '#0c0d30'], [0.45, '#1f1a57'], [0.8, '#4a2a80'], [1, '#6b3590']], light: '#cfe0ff',
    terrain: { soil: '#6169ab', rock: '#474b8a', burn: '#0d0b20' },
    cloud: { light: '#35307c', shade: '#292464', alpha: 0.8, count: 0 }, hazard: { top: '#5b4be0', deep: '#140d4a', glow: '#6ff4ff', alpha: 0.94 },
    air: 'rain', haze: [['#2b2462', 0.45], ['#211d52', 0.56], ['#191642', 0.62]], sun: { x: 0.727, y: 0.237, r: 0.5, color: '#a9a4ff', bloom: 0.06, rays: 0 },
    lamps: [{ layer: 2, x: 0.6935, y: 0.0135, r: 0.03, color: '#ff5a8c', kind: 'blink' }], life: [],
    groups: [['neonsign', 'vending', 'cooler'], ['aerial', 'cooler'], ['tank', 'cooler', 'aerial'], ['neonsign', 'cooler'], ['vending', 'neonsign'], ['crates', 'sandbag', 'banner']],
  }),
};
