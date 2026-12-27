import type { MapId } from '@tl/shared';
import { artRng, css, mix, path, rgb, rgrad, shade, vgrad, type Ctx, type Pt } from './color';

export interface TerrainPalette {
  /** thin living layer on untouched ground */ cap: string; capDepth: number; capLight: string;
  soil: [string, string]; rock: [string, string]; struct: [string, string]; ice: [string, string];
  burn: string; haze: string; ambient: string;
}
export interface SceneTheme {
  sky: [number, string][]; terrain: TerrainPalette; cloud: { tint: string; alpha: number; count: number };
  hazard: { top: string; deep: string; glow: string; alpha: number };
  weather: 'pollen' | 'sand' | 'snow' | 'ash' | 'dust' | 'none';
  props: string[]; light: string;
}
export const THEMES: Record<MapId, SceneTheme> = {
  GREEN_VALLEY: {
    sky: [[0, '#2f86d6'], [0.45, '#79c0ee'], [0.75, '#cfeaf2'], [1, '#f6f1d3']], light: '#fff4cf',
    terrain: { cap: '#5fa62e', capLight: '#a9d84e', capDepth: 11, soil: ['#9a6b3d', '#5e3d22'], rock: ['#7f8288', '#3f434d'], struct: ['#a89a85', '#6e6353'], ice: ['#fff', '#cde'], burn: '#1d1410', haze: '#bfe0ea', ambient: '#fff' },
    cloud: { tint: '#ffffff', alpha: 0.95, count: 9 }, hazard: { top: '#6cc7e8', deep: '#0f4f7d', glow: '#d8f6ff', alpha: 0.82 }, weather: 'pollen', props: ['tree', 'bush', 'rock', 'grass', 'flag'],
  },
  DESERT_WAR: {
    sky: [[0, '#3f7fb0'], [0.4, '#e2b36b'], [0.75, '#f7d99a'], [1, '#fbe9bd']], light: '#ffd98a',
    terrain: { cap: '#e8bd6c', capLight: '#fbe2a0', capDepth: 7, soil: ['#d6a357', '#9b6a33'], rock: ['#a5744a', '#5d3d28'], struct: ['#cbb48c', '#8d7450'], ice: ['#fff', '#cde'], burn: '#2a1a10', haze: '#f0cf95', ambient: '#fff0cf' },
    cloud: { tint: '#ffe6bd', alpha: 0.5, count: 5 }, hazard: { top: '#d9a75c', deep: '#7a4d22', glow: '#ffe3a6', alpha: 0.95 }, weather: 'sand', props: ['cactus', 'rock', 'bones', 'flag'],
  },
  FROZEN_MOUNTAIN: {
    sky: [[0, '#071534'], [0.45, '#17406b'], [0.8, '#5d93b5'], [1, '#c3dfe8']], light: '#c9efff',
    terrain: { cap: '#f4fbff', capLight: '#ffffff', capDepth: 13, soil: ['#8fa3b5', '#51647a'], rock: ['#6a7b8f', '#2f3c4e'], struct: ['#9aa7b5', '#5b6877'], ice: ['#d8f3ff', '#79b9dc'], burn: '#18222e', haze: '#9cc3d6', ambient: '#dff2ff' },
    cloud: { tint: '#b7d3e6', alpha: 0.4, count: 5 }, hazard: { top: '#8fd6ee', deep: '#123f63', glow: '#e8fbff', alpha: 0.85 }, weather: 'snow', props: ['pine', 'icerock', 'flag'],
  },
  VOLCANO_ISLAND: {
    sky: [[0, '#1b0d1a'], [0.4, '#5c1c1c'], [0.75, '#d2541f'], [1, '#ffb04a']], light: '#ffb066',
    terrain: { cap: '#4a3f42', capLight: '#7d6a68', capDepth: 7, soil: ['#51413f', '#2c2224'], rock: ['#3b3236', '#17131a'], struct: ['#6d5b55', '#3b302e'], ice: ['#fff', '#cde'], burn: '#0d0808', haze: '#c4562a', ambient: '#ffd2ae' },
    cloud: { tint: '#5b3a3a', alpha: 0.75, count: 9 }, hazard: { top: '#ffb52e', deep: '#c22a05', glow: '#ffef9e', alpha: 1 }, weather: 'ash', props: ['deadtree', 'rock', 'flag'],
  },
  DESTROYED_CITY: {
    sky: [[0, '#39455c'], [0.45, '#7d7f88'], [0.78, '#c79f78'], [1, '#e8bd84']], light: '#ffd3a1',
    terrain: { cap: '#6c6a66', capLight: '#a19c90', capDepth: 9, soil: ['#6d5e50', '#3c332d'], rock: ['#5b5a5f', '#2a2a31'], struct: ['#9c9a94', '#5a5856'], ice: ['#fff', '#cde'], burn: '#120e0d', haze: '#b89a80', ambient: '#ffe8d0' },
    cloud: { tint: '#8b8482', alpha: 0.75, count: 9 }, hazard: { top: '#7d8f4a', deep: '#2b3520', glow: '#d2e08a', alpha: 0.93 }, weather: 'ash', props: ['lamp', 'wreck', 'rubble', 'flag'],
  },
  MOON_BASE: {
    sky: [[0, '#02030a'], [0.6, '#070b1c'], [1, '#101a36']], light: '#e8f0ff',
    terrain: { cap: '#c9ccd4', capLight: '#f2f4f8', capDepth: 7, soil: ['#a4a7b0', '#6a6d78'], rock: ['#7b7e8a', '#3a3d49'], struct: ['#dfe5ec', '#8b95a5'], ice: ['#fff', '#cde'], burn: '#26272e', haze: '#4b5470', ambient: '#e9eeff' },
    cloud: { tint: '#ffffff', alpha: 0, count: 0 }, hazard: { top: '#1a2140', deep: '#02030a', glow: '#5f7bff', alpha: 0.96 }, weather: 'dust', props: ['dome', 'dish', 'moonrock'],
  },
};

type Ridge = (x: number) => number;
/** Smooth layered noise that tiles over `w`. */
function ridge(seed: number, w: number, freqs: number[], sharp = 0): Ridge {
  const r = artRng(seed), ph = freqs.map(() => r() * 6.283);
  return (x) => {
    let s = 0, n = 0;
    freqs.forEach((f, i) => { const a = 1 / (i + 1.3); const v = Math.sin((x / w) * 6.283 * f + ph[i]); s += (sharp ? 1 - 2 * Math.abs(v) ** (1 - sharp * 0.4) : v) * a; n += a; });
    return s / n;
  };
}
function range(c: Ctx, w: number, h: number, f: Ridge, base: number, amp: number, fill: string | CanvasGradient, step = 3) {
  c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w; x += step) c.lineTo(x, base - f(x) * amp);
  c.lineTo(w, h); c.closePath(); c.fillStyle = fill; c.fill();
}
/** Mountains with lit and shaded faces and optional snow. */
function peaks(c: Ctx, w: number, h: number, seed: number, n: number, base: number, hgt: number, col: string, haze: string, snow?: string) {
  const r = artRng(seed);
  const ps = Array.from({ length: n }, (_, i) => ({ x: ((i + r() * 0.8) / n) * w, h: hgt * (0.45 + r() * 0.55), s: 0.8 + r() * 0.7 })).sort((a, b) => a.h - b.h).reverse();
  for (const p of ps) for (const ox of [-w, 0, w]) {
    const x = p.x + ox, hw = p.h * p.s, top = base - p.h;
    if (x + hw < 0 || x - hw > w) continue;
    const jag = (side: number) => { const pts: Pt[] = []; for (let i = 0; i <= 9; i++) { const t = i / 9; pts.push([x + side * hw * t + (i % 9 ? (r() - 0.5) * hw * 0.12 : 0), top + p.h * t * (0.86 + 0.14 * t) + (i % 9 ? (r() - 0.5) * p.h * 0.05 : 0)]); } return pts; };
    const L = jag(-1), R = jag(1);
    const spine: Pt[] = [[x, top], [x + hw * 0.07, top + p.h * 0.25], [x - hw * 0.05, top + p.h * 0.5], [x + hw * 0.13, base]];
    path(c, [...L, [x + hw * 0.13, base], ...[...spine].reverse()]); c.fillStyle = vgrad(c, top, base, [0, shade(col, 0.22)], [1, haze]); c.fill();
    path(c, [...R, [x, base], ...[...spine].reverse()]); c.fillStyle = vgrad(c, top, base, [0, shade(col, -0.3)], [1, haze]); c.fill();
    if (snow) { path(c, [[x, top], L[1], L[3], [x - hw * 0.2, top + p.h * 0.2], [x - hw * 0.1, top + p.h * 0.36], [x, top + p.h * 0.2], [x + hw * 0.1, top + p.h * 0.32], [x + hw * 0.18, top + p.h * 0.2], R[2], R[1]]); c.fillStyle = snow; c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1; }
  }
}

function tower(c: Ctx, x: number, y: number, w: number, h: number, col: string, r: () => number, lit = 0) {
  const pts: Pt[] = [[x, y], [x, y - h]];
  let px = x; const broken = r() < 0.75;
  while (px < x + w) { px = Math.min(x + w, px + 5 + r() * 12); pts.push([px, y - h + (broken ? r() * h * 0.22 : 0)]); }
  pts.push([x + w, y]);
  path(c, pts); c.fillStyle = col; c.fill();
  c.save(); path(c, pts); c.clip();
  c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x + w * 0.68, y - h, w, h);
  for (let yy = y - h + 9; yy < y - 6; yy += 13) for (let xx = x + 5; xx < x + w - 5; xx += 10) if (r() > 0.25) { c.fillStyle = r() < lit ? 'rgba(255,170,80,.75)' : 'rgba(10,14,24,.42)'; c.fillRect(xx, yy, 5, 7); }
  c.restore();
}

/** layer 0 = sky, 1 = far, 2 = middle, 3 = near silhouettes. 1..3 are transparent above and tile horizontally. */
export function paintScene(c: Ctx, map: MapId, layer: number, w: number, h: number) {
  const t = THEMES[map], r = artRng(map.length * 97 + layer * 13 + 5);
  if (layer === 0) {
    c.fillStyle = vgrad(c, 0, h, ...t.sky); c.fillRect(0, 0, w, h);
    if (map === 'GREEN_VALLEY') sun(c, w * 0.7, h * 0.25, h * 0.055, '#fffbe6', '#fff3b8');
    if (map === 'DESERT_WAR') sun(c, w * 0.32, h * 0.33, h * 0.08, '#fffdf0', '#ffe09a');
    if (map === 'DESTROYED_CITY') sun(c, w * 0.62, h * 0.52, h * 0.07, '#ffe2b5', '#ffb978');
    if (map === 'VOLCANO_ISLAND') { sun(c, w * 0.52, h * 0.62, h * 0.18, 'rgba(255,190,80,.5)', '#ff7a2a'); stars(c, w, h * 0.35, 60, r); }
    if (map === 'FROZEN_MOUNTAIN') {
      stars(c, w, h * 0.55, 190, r);
      for (let b = 0; b < 3; b++) { // aurora curtains
        const f = ridge(b + 40, w, [1, 2, 5]);
        for (let x = 0; x < w; x += 2) { const y = h * (0.2 + b * 0.09) + f(x) * h * 0.08, q = h * (0.16 + 0.07 * Math.sin(x / 37 + b)); const a = 0.1 + 0.09 * Math.sin(x / 19 + b * 2) + 0.05 * Math.sin(x / 7); const g = c.createLinearGradient(0, y - q, 0, y + q * 0.3); g.addColorStop(0, 'rgba(120,80,255,0)'); g.addColorStop(0.55, `rgba(70,230,190,${Math.max(0, a)})`); g.addColorStop(0.92, `rgba(170,255,200,${Math.max(0, a * 1.7)})`); g.addColorStop(1, 'rgba(60,220,190,0)'); c.fillStyle = g; c.fillRect(x, y - q, 2, q * 1.3); }
      }
    }
    if (map === 'MOON_BASE') {
      stars(c, w, h, 620, r);
      c.save(); c.globalAlpha = 0.5; for (let i = 0; i < 46; i++) { const x = r() * w, y = h * 0.5 - (x - w / 2) * 0.35 + (r() - 0.5) * h * 0.16, q = 50 + r() * 110; c.fillStyle = rgrad(c, x, y, q, [0, 'rgba(120,130,220,.09)'], [1, 'rgba(120,130,220,0)']); c.fillRect(x - q, y - q, q * 2, q * 2); } c.restore();
      earth(c, w * 0.66, h * 0.27, h * 0.105);
    }
    return;
  }
  const haze = t.terrain.haze;
  if (map === 'GREEN_VALLEY') {
    if (layer === 1) peaks(c, w, h, 3, 9, h, h * 0.86, '#6f8fae', mix('#6f8fae', haze, 0.8), '#f4fbff');
    if (layer === 2) { range(c, w, h, ridge(8, w, [2, 5, 9]), h * 0.52, h * 0.2, vgrad(c, h * 0.3, h, [0, '#7fb277'], [1, '#a7cf9d'])); for (let i = 0; i < 5; i++) windmill(c, w * (0.1 + i * 0.2) + r() * 60, h * (0.42 + r() * 0.08), h * 0.2); forest(c, w, h, 260, h * 0.62, h * 0.08, '#4c8257', r); }
    if (layer === 3) { range(c, w, h, ridge(15, w, [3, 7, 13]), h * 0.6, h * 0.16, vgrad(c, h * 0.4, h, [0, '#4f9250'], [1, '#79b56b'])); forest(c, w, h, 330, h * 0.66, h * 0.13, '#2f6b41', r); }
  } else if (map === 'DESERT_WAR') {
    if (layer === 1) mesas(c, w, h, r, mix('#b56f45', haze, 0.45), 9, 0.75);
    if (layer === 2) { range(c, w, h, ridge(4, w, [2, 3]), h * 0.6, h * 0.16, vgrad(c, h * 0.35, h, [0, '#dda765'], [1, '#efcf95'])); for (let i = 0; i < 7; i++) ruin(c, (w * (i + r() * 0.5)) / 7, h * 0.66, h * (0.16 + r() * 0.16), mix('#a77b4d', haze, 0.25), r); }
    if (layer === 3) range(c, w, h, ridge(9, w, [1, 3, 4]), h * 0.6, h * 0.2, vgrad(c, h * 0.35, h, [0, '#c98f4b'], [1, '#e2b36d']));
  } else if (map === 'FROZEN_MOUNTAIN') {
    if (layer === 1) peaks(c, w, h, 21, 10, h, h * 0.95, '#4b6d92', mix('#4b6d92', haze, 0.75), '#e8f6ff');
    if (layer === 2) peaks(c, w, h, 33, 13, h, h * 0.6, '#38597c', mix('#6f97b4', haze, 0.6), '#f6fcff');
    if (layer === 3) { range(c, w, h, ridge(12, w, [3, 6, 11]), h * 0.66, h * 0.13, vgrad(c, h * 0.45, h, [0, '#dbeef7'], [1, '#8db4cb'])); forest(c, w, h, 210, h * 0.68, h * 0.18, '#23475a', r, true); }
  } else if (map === 'VOLCANO_ISLAND') {
    if (layer === 1) {
      const cx = w / 2, top = h * 0.16;
      path(c, [[cx - w * 0.3, h], [cx - w * 0.1, h * 0.45], [cx - w * 0.045, top], [cx - w * 0.015, top + 14], [cx + w * 0.02, top + 8], [cx + w * 0.05, top], [cx + w * 0.12, h * 0.5], [cx + w * 0.32, h]]);
      c.fillStyle = vgrad(c, top, h, [0, '#3a1f28'], [1, '#8c3a25']); c.fill();
      for (let k = -1; k <= 1; k++) { c.beginPath(); c.moveTo(cx + k * w * 0.02, top + 8); let x = cx + k * w * 0.02; for (let y = top + 8; y < h; y += 24) { x += (r() - 0.5) * 26 + k * 13; c.lineTo(x, y); } c.strokeStyle = 'rgba(255,120,30,.35)'; c.lineWidth = 13; c.stroke(); c.strokeStyle = '#ffc04d'; c.lineWidth = 4; c.stroke(); }
      for (let i = 0; i < 46; i++) { const u = i / 46, x = cx + (r() - 0.3) * w * 0.16 * u, y = top - u * top * 1.1, q = 24 + u * 90; c.fillStyle = rgrad(c, x, y, q, [0, `rgba(${90 - u * 40},${45 - u * 10},${45},.4)`], [1, 'rgba(60,30,35,0)']); c.fillRect(x - q, y - q, q * 2, q * 2); }
      c.fillStyle = rgrad(c, cx, top, w * 0.12, [0, 'rgba(255,170,60,.75)'], [1, 'rgba(255,90,20,0)']); c.fillRect(0, 0, w, h);
    }
    if (layer === 2) peaks(c, w, h, 51, 12, h, h * 0.6, '#4a2a30', mix('#5a2f2d', haze, 0.45));
    if (layer === 3) { range(c, w, h, ridge(19, w, [3, 7, 17], 0.4), h * 0.66, h * 0.18, vgrad(c, h * 0.4, h, [0, '#2c1a20'], [1, '#6d2f22'])); for (let i = 0; i < 16; i++) deadTree(c, r() * w, h * 0.72, h * (0.14 + r() * 0.12), '#1c1015', r); }
  } else if (map === 'DESTROYED_CITY') {
    const col = [0, mix('#5c6377', haze, 0.5), mix('#4a4c5a', haze, 0.25), '#35343d'][layer] as string;
    const n = [0, 34, 24, 13][layer];
    for (let i = 0; i < n; i++) tower(c, (i * w) / n - 10, h, (w / n) * (0.6 + r() * 0.5), h * (0.3 + r() * [0, 0.62, 0.55, 0.42][layer]), col, r, [0, 0.03, 0.06, 0.02][layer]);
    range(c, w, h, ridge(layer, w, [4, 9, 23]), h * 0.93, h * 0.04, col);
    if (layer === 2) for (let i = 0; i < 6; i++) { const x = r() * w, y = h * (0.5 + r() * 0.3); for (let k = 0; k < 24; k++) { const u = k / 24, q = 12 + u * 46; c.fillStyle = rgrad(c, x + u * 80, y - u * h * 0.42, q, [0, `rgba(30,28,32,${0.24 * (1 - u)})`], [1, 'rgba(30,28,32,0)']); c.fillRect(x - 100, 0, 400, h); } c.fillStyle = rgrad(c, x, y, 34, [0, 'rgba(255,150,50,.7)'], [1, 'rgba(255,90,20,0)']); c.fillRect(x - 40, y - 40, 80, 80); }
  } else {
    if (layer === 1) peaks(c, w, h, 61, 11, h, h * 0.55, '#5c6178', '#3a4058');
    if (layer === 2) { range(c, w, h, ridge(22, w, [2, 5, 11]), h * 0.7, h * 0.12, vgrad(c, h * 0.5, h, [0, '#8a8fa3'], [1, '#4c5168'])); for (let i = 0; i < 6; i++) moonDome(c, w * ((i + 0.3 + r() * 0.4) / 6), h * 0.72, h * (0.09 + r() * 0.08)); }
    if (layer === 3) range(c, w, h, ridge(29, w, [3, 8, 17]), h * 0.68, h * 0.12, vgrad(c, h * 0.5, h, [0, '#a5a9b8'], [1, '#5b6076']));
  }
  // aerial haze settling towards the horizon
  if (map !== 'MOON_BASE') { c.save(); c.globalCompositeOperation = 'source-atop'; const q = rgb(haze); c.fillStyle = vgrad(c, h * 0.3, h, [0, css(q, 0)], [1, css(q, [0, 0.75, 0.55, 0.3][layer])]); c.fillRect(0, 0, w, h); c.restore(); }
}
const sun = (c: Ctx, x: number, y: number, q: number, core: string, glow: string) => { const g = glow.startsWith('#') ? rgb(glow) : [255, 200, 120]; c.fillStyle = rgrad(c, x, y, q * 7, [0, css(g, 0.75)], [0.25, css(g, 0.28)], [1, css(g, 0)]); c.fillRect(x - q * 7, y - q * 7, q * 14, q * 14); c.beginPath(); c.arc(x, y, q, 0, 7); c.fillStyle = core; c.fill(); };
const stars = (c: Ctx, w: number, h: number, n: number, r: () => number) => { for (let i = 0; i < n; i++) { const s = r() ** 3 * 1.9 + 0.5; c.fillStyle = css(r() < 0.2 ? [255, 220, 180] : r() < 0.3 ? [180, 210, 255] : [255, 255, 255], 0.35 + r() * 0.65); c.beginPath(); c.arc(r() * w, r() * h, s, 0, 7); c.fill(); } };
function earth(c: Ctx, x: number, y: number, q: number) {
  c.fillStyle = rgrad(c, x, y, q * 1.7, [0.5, 'rgba(90,170,255,.5)'], [1, 'rgba(90,170,255,0)']); c.fillRect(x - q * 2, y - q * 2, q * 4, q * 4);
  c.save(); c.beginPath(); c.arc(x, y, q, 0, 7); c.clip(); c.fillStyle = '#1d62b8'; c.fillRect(x - q, y - q, q * 2, q * 2);
  const r = artRng(99);
  for (let i = 0; i < 9; i++) { const a = x + (r() - 0.5) * q * 1.7, b = y + (r() - 0.5) * q * 1.7, p: Pt[] = []; for (let k = 0; k < 11; k++) { const t = (k / 11) * 6.283, d = q * (0.12 + r() * 0.26); p.push([a + Math.cos(t) * d, b + Math.sin(t) * d]); } path(c, p); c.fillStyle = i % 3 ? '#4c9a55' : '#b59a5e'; c.fill(); }
  for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(x + (r() - 0.5) * q * 2, y + (r() - 0.5) * q * 2, q * (0.1 + r() * 0.35), q * 0.045, -0.3, 0, 7); c.fill(); }
  const g = c.createRadialGradient(x - q * 0.45, y - q * 0.45, q * 0.3, x, y, q * 1.15); g.addColorStop(0, 'rgba(0,0,10,0)'); g.addColorStop(0.6, 'rgba(0,0,10,.15)'); g.addColorStop(1, 'rgba(0,0,14,.93)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); c.restore();
}
function forest(c: Ctx, w: number, h: number, n: number, y: number, s: number, col: string, r: () => number, pine = false) {
  for (let i = 0; i < n; i++) { const x = r() * w, k = s * (0.5 + r() * 0.6), yy = y + r() * h * 0.14, f = shade(col, (r() - 0.5) * 0.3); if (pine || r() < 0.4) conifer(c, x, yy, k * 1.5, f); else { c.fillStyle = f; for (let q = 0; q < 4; q++) { c.beginPath(); c.arc(x + (r() - 0.5) * k * 0.6, yy - k * (0.4 + r() * 0.4), k * 0.33, 0, 7); c.fill(); } c.fillRect(x - 1, yy - k * 0.4, 2, k * 0.5); } }
}
const conifer = (c: Ctx, x: number, y: number, k: number, f: string) => { c.fillStyle = f; for (let q = 0; q < 4; q++) path(c, [[x, y - k + q * k * 0.18], [x + k * (0.1 + q * 0.055), y - k * 0.62 + q * k * 0.2], [x - k * (0.1 + q * 0.055), y - k * 0.62 + q * k * 0.2]]), c.fill(); };
function windmill(c: Ctx, x: number, y: number, k: number) {
  path(c, [[x - k * 0.12, y], [x - k * 0.07, y - k * 0.55], [x + k * 0.07, y - k * 0.55], [x + k * 0.12, y]]); c.fillStyle = '#e9e3d2'; c.fill(); path(c, [[x, y], [x, y - k * 0.55], [x + k * 0.07, y - k * 0.55], [x + k * 0.12, y]]); c.fillStyle = 'rgba(80,90,110,.3)'; c.fill();
  path(c, [[x - k * 0.1, y - k * 0.54], [x, y - k * 0.7], [x + k * 0.1, y - k * 0.54]]); c.fillStyle = '#b2563c'; c.fill();
  c.save(); c.translate(x, y - k * 0.58); c.rotate(x * 0.7); c.fillStyle = 'rgba(250,246,232,.92)'; for (let q = 0; q < 4; q++) { c.rotate(Math.PI / 2); c.fillRect(k * 0.05, -k * 0.012, k * 0.42, k * 0.024); c.fillRect(k * 0.12, 0, k * 0.34, k * 0.085); } c.fillStyle = '#5a3a2c'; c.beginPath(); c.arc(0, 0, k * 0.03, 0, 7); c.fill(); c.restore();
}
function mesas(c: Ctx, w: number, h: number, r: () => number, col: string, n: number, k: number) {
  for (let i = 0; i < n; i++) { const x = (i / n) * w, ww = (w / n) * (0.5 + r() * 0.7), hh = h * k * (0.4 + r() * 0.6); path(c, [[x - ww * 0.2, h], [x + ww * 0.05, h - hh * 0.5], [x + ww * 0.1, h - hh], [x + ww * 0.8, h - hh * (0.96 + r() * 0.04)], [x + ww * 0.88, h - hh * 0.5], [x + ww * 1.15, h]]); c.fillStyle = vgrad(c, h - hh, h, [0, col], [1, '#f0cf95']); c.fill(); c.save(); c.clip(); for (let q = 0; q < 7; q++) { c.fillStyle = q % 2 ? 'rgba(90,40,20,.13)' : 'rgba(255,230,180,.12)'; c.fillRect(x - ww, h - hh + q * hh * 0.1, ww * 3, hh * 0.05); } c.fillStyle = 'rgba(80,30,20,.18)'; c.fillRect(x + ww * 0.6, 0, ww, h); c.restore(); }
}
function ruin(c: Ctx, x: number, y: number, k: number, col: string, r: () => number) { c.fillStyle = col; const n = 3 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const hh = k * (0.4 + r() * 0.6); c.fillRect(x + i * k * 0.28, y - hh, k * 0.1, hh + 30); c.fillRect(x + i * k * 0.28 - k * 0.03, y - hh, k * 0.16, k * 0.05); } if (r() < 0.6) c.fillRect(x, y - k * 0.42, k * 0.6, k * 0.07); }
function deadTree(c: Ctx, x: number, y: number, k: number, col: string, r: () => number) { c.strokeStyle = col; c.lineCap = 'round'; const br = (a: number, b: number, l: number, t: number, w: number) => { const p = a + Math.cos(t) * l, q = b + Math.sin(t) * l; c.lineWidth = w; c.beginPath(); c.moveTo(a, b); c.lineTo(p, q); c.stroke(); if (w > 0.8) { br(p, q, l * 0.72, t - 0.3 - r() * 0.35, w * 0.65); br(p, q, l * 0.66, t + 0.25 + r() * 0.4, w * 0.6); } }; br(x, y + 6, k * 0.42, -1.57 + (r() - 0.5) * 0.2, k * 0.065); }
function moonDome(c: Ctx, x: number, y: number, k: number) { c.beginPath(); c.arc(x, y, k, Math.PI, 0); c.closePath(); c.fillStyle = vgrad(c, y - k, y, [0, '#e6ecf6'], [1, '#7a849c']); c.fill(); c.strokeStyle = 'rgba(60,70,95,.5)'; c.lineWidth = 1.5; for (let i = 1; i < 4; i++) { c.beginPath(); c.ellipse(x, y, k * (i / 4), k, 0, Math.PI, 0); c.stroke(); } c.fillStyle = '#7fe3ff'; for (let i = -2; i <= 2; i++) c.fillRect(x + i * k * 0.3 - 3, y - k * 0.2, 6, 4); c.fillStyle = '#ff5b4a'; c.fillRect(x - 1, y - k - 9, 2, 9); }

/** Destructible-looking foreground props, planted on the terrain by the client. 3× density. */
export const PROPS: Record<string, { w: number; h: number; draw: (c: Ctx, seed: number) => void }> = {
  tree: { w: 70, h: 92, draw: (c, s) => { const r = artRng(s + 1); c.fillStyle = '#5b3b20'; path(c, [[31, 92], [33, 50], [38, 50], [41, 92]]); c.fill(); for (let i = 0; i < 26; i++) { const x = 35 + (r() - 0.5) * 42, y = 34 + (r() - 0.5) * 38, q = 9 + r() * 8; c.fillStyle = rgrad(c, x - q * 0.3, y - q * 0.4, q * 1.2, [0, i > 14 ? '#8fcf4c' : '#5a9a37'], [1, i > 14 ? '#3f7d2c' : '#2c5f24']); c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); } } },
  pine: { w: 54, h: 100, draw: (c) => { c.fillStyle = '#3f2f26'; c.fillRect(24, 78, 6, 22); for (let q = 0; q < 5; q++) { const y = 6 + q * 16, k = 9 + q * 4; path(c, [[27, y - 6], [27 + k, y + 22], [27 - k, y + 22]]); c.fillStyle = vgrad(c, y, y + 22, [0, '#3f7a72'], [1, '#17403f']); c.fill(); path(c, [[27, y - 6], [27 + k * 0.72, y + 14], [27 + k * 0.2, y + 9], [27 - k * 0.2, y + 15], [27 - k * 0.72, y + 14]]); c.fillStyle = '#f2fbff'; c.fill(); } } },
  bush: { w: 44, h: 24, draw: (c, s) => { const r = artRng(s + 5); for (let i = 0; i < 12; i++) { const x = 9 + r() * 26, y = 12 + r() * 8, q = 5 + r() * 4; c.fillStyle = rgrad(c, x - 2, y - 3, q * 1.3, [0, '#93cf4e'], [1, '#39732a']); c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); } } },
  grass: { w: 30, h: 16, draw: (c, s) => { const r = artRng(s + 9); for (let i = 0; i < 16; i++) { const x = 3 + r() * 24; c.strokeStyle = i % 2 ? '#8fcb3f' : '#4f8f2a'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, 16); c.quadraticCurveTo(x, 9, x + (r() - 0.5) * 9, 2 + r() * 6); c.stroke(); } } },
  rock: { w: 42, h: 26, draw: (c) => stone(c, '#8a8d95') }, moonrock: { w: 42, h: 26, draw: (c) => stone(c, '#b9bcc6') }, icerock: { w: 42, h: 26, draw: (c) => stone(c, '#a9d8ee') },
  cactus: { w: 40, h: 62, draw: (c) => { c.lineCap = 'round'; const limb = (p: Pt[], q: number) => { c.lineJoin = 'round'; path(c, p, false); c.strokeStyle = '#1f4a2a'; c.lineWidth = q; c.stroke(); c.strokeStyle = '#4e9148'; c.lineWidth = q - 2.5; c.stroke(); c.strokeStyle = 'rgba(200,240,160,.5)'; c.lineWidth = 1.2; c.stroke(); }; limb([[20, 60], [20, 10]], 12); limb([[20, 38], [7, 36], [7, 22]], 8); limb([[20, 30], [33, 28], [33, 14]], 8); } },
  bones: { w: 46, h: 22, draw: (c) => { c.strokeStyle = '#efe6cf'; c.lineWidth = 2.6; c.lineCap = 'round'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(12 + i * 6, 22, 14 - Math.abs(i - 2) * 2, Math.PI * 1.15, Math.PI * 1.6); c.stroke(); } c.fillStyle = '#f7efda'; c.beginPath(); c.arc(40, 17, 5, 0, 7); c.fill(); c.fillStyle = '#3a2a1b'; c.fillRect(40, 15, 2.4, 2.4); } },
  deadtree: { w: 60, h: 70, draw: (c, s) => deadTree(c, 30, 64, 62, '#241719', artRng(s + 2)) },
  lamp: { w: 34, h: 78, draw: (c) => { c.strokeStyle = '#2d323c'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(9, 78); c.lineTo(12, 14); c.quadraticCurveTo(14, 5, 28, 9); c.stroke(); c.fillStyle = '#4b5260'; c.fillRect(22, 7, 11, 5); } },
  wreck: { w: 84, h: 34, draw: (c) => { path(c, [[5, 26], [8, 14], [26, 13], [34, 3], [56, 4], [62, 14], [78, 17], [80, 26]]); c.fillStyle = vgrad(c, 3, 28, [0, '#7a5a45'], [1, '#33251f']); c.fill(); c.strokeStyle = '#17110f'; c.lineWidth = 1.6; c.stroke(); path(c, [[31, 13], [36, 6], [44, 6], [44, 13]]); c.fillStyle = '#120e0d'; c.fill(); path(c, [[48, 13], [48, 6], [54, 7], [58, 13]]); c.fill(); for (const x of [20, 64]) { c.fillStyle = '#15110f'; c.beginPath(); c.arc(x, 26, 7.5, 0, 7); c.fill(); c.fillStyle = '#5b5450'; c.beginPath(); c.arc(x, 26, 3.4, 0, 7); c.fill(); } } },
  rubble: { w: 60, h: 22, draw: (c) => { const r = artRng(8); for (let i = 0; i < 15; i++) { const x = 5 + r() * 48, y = 8 + r() * 12, k = 3 + r() * 6; path(c, [[x, y - k], [x + k, y - k * 0.3], [x + k * 0.7, y + k], [x - k * 0.8, y + k * 0.8]]); c.fillStyle = shade('#8d8a84', (r() - 0.6) * 0.7); c.fill(); } } },
  dome: { w: 92, h: 50, draw: (c) => moonDome(c, 46, 50, 38) },
  dish: { w: 50, h: 60, draw: (c) => { c.strokeStyle = '#9aa4b8'; c.lineWidth = 3; c.beginPath(); c.moveTo(16, 60); c.lineTo(25, 30); c.lineTo(34, 60); c.stroke(); c.save(); c.translate(26, 24); c.rotate(-0.6); c.beginPath(); c.ellipse(0, 0, 20, 8, 0, 0, Math.PI); c.closePath(); c.fillStyle = vgrad(c, -8, 8, [0, '#f1f5fb'], [1, '#7d879d']); c.fill(); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -13); c.stroke(); c.restore(); } },
};
function stone(c: Ctx, col: string) { path(c, [[2, 26], [5, 12], [15, 4], [27, 3], [37, 13], [41, 26]]); c.fillStyle = vgrad(c, 3, 26, [0, shade(col, 0.3)], [1, shade(col, -0.5)]); c.fill(); path(c, [[15, 4], [27, 3], [25, 13], [12, 15]]); c.fillStyle = shade(col, 0.45, 0.6); c.fill(); path(c, [[25, 13], [27, 3], [37, 13], [41, 26], [28, 26]]); c.fillStyle = 'rgba(10,12,24,.25)'; c.fill(); }
