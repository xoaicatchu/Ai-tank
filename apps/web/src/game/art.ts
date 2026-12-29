import { hexNum, THEMES } from '@tl/assets';
import { packOf } from './packs';
import type { MapId, TankTypeId } from '@tl/shared';

/** Rendered pictures made by the scripts in /art. The menus and tanks come first; scenery is fetched for one map at a time. */
const urls = Object.fromEntries(Object.entries(import.meta.glob('../art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));
const images = new Map<string, HTMLImageElement>(), loading = new Map<string, Promise<void>>();
/** The offline page carries its pictures in a few packs (scripts/offline.mjs), each fetched when something in it is first asked for. */
const packs = new Map<string, Promise<Record<string, string>>>();
async function source(n: string) {
  if (!import.meta.env.VITE_OFFLINE) return urls[n];
  const g = packOf(n); if (!g) return urls[n];
  let p = packs.get(g); if (!p) packs.set(g, (p = fetch(`assets/pack-${g}.json`).then((r) => { if (!r.ok) throw new Error(`${r.status} ${g}`); return r.json(); }))); 
  try { const d = (await p)[n]; if (!d) throw new Error(`${n} is not in pack ${g}`); return `data:image/webp;base64,${d}`; } catch (e) { packs.delete(g); throw e; }
}
function fetchArt(n: string) {
  let p = loading.get(n);
  if (!p) loading.set(n, (p = (async () => {
    for (let go = 0; ; go++) try { const i = new Image(); i.src = await source(n); await i.decode(); images.set(n, i); return; } catch (e) { if (go === 2) { loading.delete(n); throw e; } await new Promise((r) => setTimeout(r, 400 * (go + 1))); }
  })()));
  return p;
}
async function loadAll(names: string[], onProgress?: (part: number) => void) { let done = 0; await Promise.all(names.map((n) => fetchArt(n).then(() => onProgress?.(++done / names.length)))); }
const names = (re: RegExp) => Object.keys(urls).filter((n) => re.test(n)), there = (list: string[]) => list.filter((n) => n in urls);
/** What the first screen needs: the player's own tank. Everything else follows when something asks for it. */
export const loadArt = (type: TankTypeId, onProgress: (part: number) => void) => loadAll(names(tankRe(type)), onProgress);
const tankRe = (type: TankTypeId) => new RegExp(`^tank-${type}-`);
export const loadTank = (type: TankTypeId) => loadAll(names(tankRe(type)));
export const tankReady = (type: TankTypeId) => names(tankRe(type)).every(hasArt);
/** Fetches, without decoding, what every battle needs while the player looks at the menu. */
export async function warmUp() {
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const n of names(/^(tank|fx|shell|gear)-/)) if (!loading.has(n)) try { if (import.meta.env.VITE_OFFLINE) await source(n); else await (await fetch(urls[n])).blob(); } catch { return; }
}
/** Any other pictures by name, for example the large portrait of one tank. */
export const loadNamed = (...list: string[]) => loadAll(there(list));
const lands = (map: MapId) => there([`sky-${map}`, ...[1, 2, 3].map((i) => `land-${map}-${i}`)]);
const clouds3 = ['cloud-0', 'cloud-1', 'cloud-2'];
/** Menus show one small finished picture of a map. Without it they are put together from the scenery. */
const small = (map: MapId) => (`map-${map}` in urls ? [`map-${map}`] : [...lands(map), ...clouds3]);
export const mapReady = (map: MapId) => small(map).every(hasArt);
export const loadMap = (map: MapId) => loadAll(small(map));
/** The full scenery of a map, for a large picture of it in the menus. */
export const sceneReady = (map: MapId) => lands(map).every(hasArt);
export const loadScene = (map: MapId) => loadAll(lands(map));
/** The liquid at the bottom of each map. */
export const LIQUID: Record<MapId, string> = { GREEN_VALLEY: 'water', DESERT_WAR: 'quicksand', FROZEN_MOUNTAIN: 'icewater', VOLCANO_ISLAND: 'lava', DESTROYED_CITY: 'toxic', MOON_BASE: 'void', JUNGLE_TEMPLE: 'river', CORAL_BAY: 'lagoon', SAKURA_HILL: 'pond', NEON_CITY: 'electric' };
/** Everything a battle on this map with these tanks draws. */
export const loadBattle = (map: MapId, tanks: TankTypeId[]) => { const p = new Set([...THEMES[map].props, LIQUID[map], ...(THEMES[map].props.includes('banner') ? ['cloth'] : [])]); return loadAll([...new Set([...lands(map), ...(THEMES[map].cloud.count ? clouds3 : []), ...names(/^(fx|shell|gear)-/), ...[...new Set(tanks)].flatMap((t) => names(tankRe(t))), `cap-${map}`, ...tilesOf(map), ...names(/^prop-/).filter((n) => p.has(n.split('-')[1]))])]); };
/** The ground pictures of a map: soil, rock, and only the walls and ice that really stand on it. */
export const tilesOf = (map: MapId) => ['soil', 'rock'].map((k) => `tile-${GROUND[map]}_${k}`).concat(WALLS[map] ?? []);
const built = (g: string) => [`tile-${g}_house`, `tile-${g}_span`];
/** Pictures of walls: `_house` for fronts, `_span` for decks and posts, `brick` for masonry, `ice`. */
const WALLS: Partial<Record<MapId, string[]>> = { GREEN_VALLEY: ['tile-brick'], DESERT_WAR: ['tile-brick'], FROZEN_MOUNTAIN: ['tile-ice'], DESTROYED_CITY: built('CITY'), JUNGLE_TEMPLE: ['tile-JUNGLE_brick'], CORAL_BAY: built('CORAL'), SAKURA_HILL: built('SAKURA'), NEON_CITY: built('NEON') };
export const GROUND: Record<MapId, string> = { GREEN_VALLEY: 'GREEN', DESERT_WAR: 'DESERT', FROZEN_MOUNTAIN: 'FROZEN', VOLCANO_ISLAND: 'VOLCANO', DESTROYED_CITY: 'CITY', MOON_BASE: 'MOON', JUNGLE_TEMPLE: 'JUNGLE', CORAL_BAY: 'CORAL', SAKURA_HILL: 'SAKURA', NEON_CITY: 'NEON' };
export const hasArt = (name: string) => images.has(name);
export function art(name: string) { const i = images.get(name); if (!i) throw new Error(`missing picture ${name}`); return i; }

export function sheet(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) { const o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w)); o.height = Math.max(1, Math.round(h)); draw(o.getContext('2d', { willReadFrequently: false })!); return o; }
export function pixels(name: string) { const i = art(name), o = document.createElement('canvas'); o.width = i.width; o.height = i.height; const c = o.getContext('2d', { willReadFrequently: true })!; c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); }

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** Linear light 0..4 back to a screen value, with a soft shoulder so highlights do not clip. */
const OUT = Uint8ClampedArray.from({ length: 4097 }, (_, i) => { let v = i / 1024; if (v > 0.7) v = 0.7 + 0.3 * Math.tanh((v - 0.7) / 0.3); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055); });
const painted = new Map<string, HTMLCanvasElement>();
/**
 * A painted part. It was rendered once with black and once with mid grey paint, so the
 * difference is exactly the light that the player's own colour has to multiply.
 */
export function tankPart(type: TankTypeId, part: 'hull' | 'turret' | 'barrel', paint: string) {
  const key = `${type}-${part}-${paint}`; let o = painted.get(key);
  if (o) return o;
  o = repaint(`tank-${type}-${part}`, paint);
  if (painted.size > 80) painted.delete(painted.keys().next().value!);
  painted.set(key, o); return o;
}
function repaint(name: string, paint: string) {
  const a = pixels(`${name}-a`), b = pixels(`${name}-b`), n = hexNum(paint), p = [LIN[(n >> 16) & 255], LIN[(n >> 8) & 255], LIN[n & 255]], A = a.data, B = b.data;
  for (let i = 0; i < A.length; i += 4) { if (!B[i + 3]) { A[i + 3] = 0; continue; } for (let k = 0; k < 3; k++) { const v = LIN[A[i + k]], d = LIN[B[i + k]] - v; A[i + k] = OUT[Math.min(4096, ((v + (d > 0 ? d * 2 * p[k] : 0)) * 2 * 1024) | 0)]; } A[i + 3] = B[i + 3]; }
  return sheet(a.width, a.height, (c) => c.putImageData(a, 0, 0));
}
/** The same part after heavy fire: burn marks and torn paint. Level 1 and 2 are damage, 3 is the burnt-out wreck. */
export function scorchedPart(type: TankTypeId, part: 'hull' | 'turret', paint: string, level: 1 | 2 | 3) {
  const im = tankPart(type, part, paint), r = rnd(type.length * 7 + part.length * 31), W = im.width, H = im.height;
  return sheet(W, H, (c) => {
    c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-atop';
    if (level > 1) { c.fillStyle = level > 2 ? 'rgba(17,14,12,.72)' : 'rgba(24,18,14,.22)'; c.fillRect(0, 0, W, H); }
    const y0 = part === 'hull' ? 0.6 : 0.36, spot = (x: number, y: number, q: number, a: number) => glow(c, x, y, q, [[0, `rgba(10,8,7,${a})`], [0.45, `rgba(16,12,10,${a * 0.7})`], [1, 'rgba(16,12,10,0)']]);
    for (let i = 0; i < level * 4; i++) {
      const x = W * (0.24 + r() * 0.5), y = H * (y0 + r() * 0.16), q = 13 + r() * 22; for (let j = 0; j < 4; j++) spot(x + (r() - 0.5) * q, y + (r() - 0.5) * q, q * (0.6 + r() * 0.7), 0.6);
      // the hit itself: a dark hole with bright torn steel on its lower lip
      const h = 2.5 + r() * 3; c.fillStyle = 'rgba(190,180,165,.75)'; c.beginPath(); for (let j = 0; j < 9; j++) { const t = (j / 9) * 6.28, d = h * (1.2 + r() * 0.9); c.lineTo(x + Math.cos(t) * d, y + Math.sin(t) * d * 0.9 + 1); } c.fill(); c.fillStyle = '#0a0807'; c.beginPath(); c.ellipse(x, y, h, h * 0.85, 0, 0, 7); c.fill();
    }
  });
}

/** Large 3/4 view for the menus. Not part of the first download: await loadHero(type), then heroTank(type, paint) draws at once. */
export const loadHero = (type: TankTypeId) => loadAll([`hero-${type}-a`, `hero-${type}-b`]);
export const heroReady = (type: TankTypeId) => hasArt(`hero-${type}-a`) && hasArt(`hero-${type}-b`);
const heroes = new Map<string, HTMLCanvasElement>();
export function heroTank(type: TankTypeId, paint: string) {
  const key = `${type}-${paint}`; let o = heroes.get(key);
  if (o) return o;
  o = repaint(`hero-${type}`, paint); if (heroes.size > 7) heroes.delete(heroes.keys().next().value!); // 2 MB each
  heroes.set(key, o); return o;
}

/** The whole tank in one picture for the menus, barrel raised. Same box as the parts, with room for the barrel. */
export function wholeTank(type: TankTypeId, paint: string) {
  const key = `${type}-whole-${paint}`; let o = painted.get(key);
  if (o) return o;
  const b = tankPart(type, 'barrel', paint);
  o = sheet(416, 300, (c) => { c.translate(-34, -20); c.drawImage(art(`tank-${type}-track-0`), 0, 0); c.drawImage(tankPart(type, 'hull', paint), 0, 0); c.save(); c.translate(240, 170); c.rotate(-0.26); c.drawImage(b, -20, -b.height / 2); c.restore(); c.drawImage(tankPart(type, 'turret', paint), 0, 0); });
  painted.set(key, o); return o;
}

// ---------------------------------------------------------------- sky and map pictures
const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]) { const g = c.createRadialGradient(x, y, 0, x, y, r); for (const [k, s] of stops) g.addColorStop(k, s); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
function stars(c: CanvasRenderingContext2D, w: number, h: number, n: number, r: () => number) { for (let i = 0; i < n; i++) { const m = r() ** 6; c.fillStyle = `rgba(${200 + r() * 55 | 0},${215 + r() * 40 | 0},255,${0.25 + 0.75 * m + r() * 0.2})`; const q = 0.5 + m * 1.5; c.beginPath(); c.arc(r() * w, r() * h, q, 0, 7); c.fill(); } }
export function paintSky(c: CanvasRenderingContext2D, map: MapId, w: number, h: number) {
  const t = THEMES[map], r = rnd(map.length * 97), g = c.createLinearGradient(0, 0, 0, h); for (const [k, s] of t.sky) g.addColorStop(k, s); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.save(); c.globalCompositeOperation = 'lighter';
  const sun = (x: number, y: number, s: number, core: string, halo: string) => { glow(c, w * x, h * y, h * s * 7, [[0, `rgba(${halo},.55)`], [0.25, `rgba(${halo},.2)`], [1, `rgba(${halo},0)`]]); glow(c, w * x, h * y, h * s, [[0, core], [0.42, core], [0.6, `rgba(${halo},.5)`], [1, `rgba(${halo},0)`]]); };
  if (map === 'GREEN_VALLEY') sun(0.76, 0.17, 0.075, '#fffdf2', '255,240,200');
  if (map === 'DESERT_WAR') sun(0.3, 0.26, 0.09, '#fff6dd', '255,214,150');
  if (map === 'DESTROYED_CITY') sun(0.64, 0.42, 0.085, '#ffe9c8', '255,176,110');
  if (map === 'VOLCANO_ISLAND') glow(c, w * 0.52, h * 0.62, h * 0.75, [[0, 'rgba(255,120,40,.5)'], [0.4, 'rgba(255,80,20,.2)'], [1, 'rgba(255,60,0,0)']]);
  if (map === 'FROZEN_MOUNTAIN') {
    stars(c, w, h * 0.5, 160, r);
    // aurora: three folded curtains built from thin vertical streaks
    for (let b = 0; b < 3; b++) for (let x = 0; x < w; x += 2) { const u = x / w, y = h * (0.2 + b * 0.05 + 0.07 * Math.sin(u * 7 + b * 2) + 0.03 * Math.sin(u * 19 + b)), q = h * (0.2 + 0.06 * Math.sin(u * 23 + b)), a = 0.1 * (0.55 + 0.45 * Math.sin(u * 31 + b * 3)) * (0.7 + 0.3 * Math.sin(u * 140)); const s = c.createLinearGradient(0, y - q, 0, y + h * 0.05); s.addColorStop(0, 'rgba(90,120,255,0)'); s.addColorStop(0.6, `rgba(60,230,190,${a})`); s.addColorStop(1, 'rgba(120,255,190,0)'); c.fillStyle = s; c.fillRect(x, y - q, 2, q + h * 0.05); }
  }
  if (map === 'MOON_BASE') {
    for (let i = 0; i < 60; i++) { const x = r() * w, y = h * 0.42 - (x - w / 2) * 0.32 + (r() - 0.5) * h * 0.2, q = h * (0.06 + r() * 0.16); glow(c, x, y, q, [[0, `rgba(${90 + r() * 80 | 0},${90 + r() * 40 | 0},200,.055)`], [1, 'rgba(60,60,160,0)']]); }
    stars(c, w, h, 1100, r);
  }
  c.restore();
  if (map === 'MOON_BASE') earth(c, w * 0.7, h * 0.24, h * 0.12);
}
function earth(c: CanvasRenderingContext2D, x: number, y: number, R: number) {
  const n = Math.ceil(R * 2), o = document.createElement('canvas'); o.width = o.height = n; const q = o.getContext('2d')!, d = q.createImageData(n, n), r = rnd(5), G = 64, lat = Float32Array.from({ length: G * G }, r);
  const v = (a: number, b: number) => { const i = Math.floor(a), j = Math.floor(b), s = (k: number) => k * k * (3 - 2 * k), u = s(a - i), w = s(b - j), g = (p: number, t: number) => lat[(t & 63) * G + (p & 63)]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - w) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * w; };
  const f = (a: number, b: number) => v(a, b) * 0.5 + v(a * 2, b * 2) * 0.25 + v(a * 4, b * 4) * 0.13 + v(a * 8, b * 8) * 0.08 + v(a * 16, b * 16) * 0.04;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const X = (i - R) / R, Y = (j - R) / R, k = X * X + Y * Y, e = (j * n + i) * 4; if (k > 1) continue;
    const Z = Math.sqrt(1 - k), lon = Math.atan2(X, Z) * 2.2 + 3, la = Math.asin(Y) * 2.6 + 9, land = f(lon + 20, la) > 0.53, cl = Math.max(0, f(lon * 2 + f(lon, la) * 2, la * 2.6) - 0.5) * 4.4, L = Math.max(0.02, -X * 0.62 - Y * 0.42 + Z * 0.66), rim = (1 - Z) ** 3;
    const base = land ? [70, 105, 55] : [16, 52, 118]; for (let m = 0; m < 3; m++) { const col = base[m] + (245 - base[m]) * Math.min(1, cl); d.data[e + m] = col * L * 1.25 + [70, 140, 255][m] * rim * (0.35 + L); }
    d.data[e + 3] = 255 * Math.min(1, (1 - Math.sqrt(k)) * R);
  }
  q.putImageData(d, 0, 0); c.save(); c.globalCompositeOperation = 'lighter'; glow(c, x, y, R * 1.35, [[0.7, 'rgba(80,150,255,.45)'], [1, 'rgba(60,120,255,0)']]); c.restore(); c.drawImage(o, x - R, y - R, R * 2, R * 2);
}

/** How much larger than the view the sky picture is drawn, so that it can shift a little with the camera. */
export const SKY_FIT = 1.06;
/** Share of the view height: where each range stands and how tall it is. Used by the battle and by every map picture. */
export const RANGES = [{ par: 0.06, base: 0.86, hgt: 0.62, zi: 0.1 }, { par: 0.16, base: 0.96, hgt: 0.56, zi: 0.2 }, { par: 0.34, base: 1.06, hgt: 0.48, zi: 0.36 }];
/** A map as a picture for the menus: the same layers as in battle. */
export function paintMap(c: CanvasRenderingContext2D, map: MapId, w: number, h: number, off = 0.1) {
  const ready = lands(map).every(hasArt), whole = art.bind(null, `map-${map}`), th = THEMES[map];
  c.imageSmoothingQuality = 'high';
  if (hasArt(`map-${map}`) && (w < 900 || !ready)) { const im = whole(), s = Math.max(w / im.width, h / im.height); c.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); return; }
  if (hasArt(`sky-${map}`)) { const im = art(`sky-${map}`), s = Math.max(w / im.width, h / im.height); c.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s); } else paintSky(c, map, w, h);
  const r = rnd(9);
  if (clouds3.every(hasArt)) { c.save(); for (let i = 0; i < th.cloud.count; i++) { const im = cloud(i % 3, map), s = (h * (0.16 + r() * 0.2)) / im.height; c.globalAlpha = th.cloud.alpha * 0.9; c.drawImage(im, r() * w * 1.1 - w * 0.1, h * (0.02 + r() * 0.28), im.width * s, im.height * s); } c.restore(); }
  RANGES.forEach((q, i) => {
    const im = art(`land-${map}-${i + 1}`), H = h * q.hgt, W = (im.width / im.height) * H; for (let x = -((off * (i + 1) * W) % W); x < w; x += W) c.drawImage(im, x, h * (q.base + 0.06) - H, W + 1, H);
  });
}
const clouds = new Map<string, HTMLCanvasElement>();
/** A rendered grey cloud in the colours of this map: its shaded side takes one colour, its lit side the other. */
export function cloud(i: number, map: MapId) {
  const k = `${i}${map}`; let o = clouds.get(k); if (o) return o;
  const d = pixels(`cloud-${i}`), a = d.data, t = THEMES[map].cloud, p = hexNum(t.shade), q = hexNum(t.light), A = [p >> 16, (p >> 8) & 255, p & 255], B = [q >> 16, (q >> 8) & 255, q & 255];
  for (let j = 0; j < a.length; j += 4) { if (!a[j + 3]) continue; const v = Math.min(1, Math.max(0, (a[j + 1] - 70) / 175)); for (let m = 0; m < 3; m++) a[j + m] = A[m] + (B[m] - A[m]) * v; }
  o = sheet(d.width, d.height, (c) => c.putImageData(d, 0, 0)); clouds.set(k, o); return o;
}
