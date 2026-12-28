import Phaser from 'phaser';
import { FX_TEXTURES, THEMES } from '@tl/assets';
import { TANK_IDS, WEAPONS, type MapId, type TankTypeId } from '@tl/shared';
import { FX_SHAPES } from './fxShapes';
import { art, cloud, hasArt, LIQUID, paintSky, pixels, sheet, tankPart } from './art';

/** Picture pixels per world pixel. */
export const TANK_SCALE = 5;
export const PROP_SCALE = 6;
export const SHELL_SCALE = 5;
/** Big effect sheets (own textures): columns, cell, frames. */
export const CLIPS = { boom: [4, 448, 448, 16], dirt: [4, 384, 448, 16], mush: [5, 480, 540, 20], void: [4, 320, 320, 12], teal: [4, 320, 320, 12], volt: [4, 320, 320, 12], frost: [4, 320, 320, 12] } as const;
export type ClipName = keyof typeof CLIPS;
export const BOOM_FRAMES = CLIPS.boom[3];
/** Small sheets that go into the shared atlas: picture, columns, cell, frames, first frame in the picture. */
const STRIPS: [string, string, number, number, number, number, number][] = [
  ['smoke', 'fx-smoke', 6, 192, 192, 24, 0], ['flame', 'fx-flame', 6, 160, 240, 12, 0], ['muz', 'fx-muzzle', 3, 320, 200, 6, 0],
  ['earth', 'fx-bits', 8, 160, 160, 8, 0], ['metal', 'fx-bits', 8, 160, 160, 8, 8], ['ice', 'fx-bits', 8, 160, 160, 8, 16],
];
const STILLS = ['fx-bubble', 'fx-burst', 'fx-zap', 'fx-swirl', 'fx-hole', 'fx-disc'];

/** One painted burst of energy in greys, coloured by value: dark rim, colour, white heart. Plain tinting would lose the white. */
const NOVA: Record<'void' | 'teal' | 'volt' | 'frost', string> = { void: '1a0638 4a12a0 8a35f0 c07aff ecd0ff ffffff', teal: '03312f 0a7a70 16b89c 5fe8c4 c8ffe8 ffffff', volt: '0a1a5c 1c46c8 2f86ff 7cc4ff d4f0ff ffffff', frost: '1c5f96 4aa9de 8fd6f5 c8f0ff effcff ffffff' };
const novas = new Map<string, HTMLCanvasElement>();
function nova(k: keyof typeof NOVA) {
  let s = novas.get(k); if (s) return s;
  const im = art('fx-nova'), c = NOVA[k].split(' ').map((h) => parseInt(h, 16)), at = [48, 92, 140, 190, 230, 255], lut = new Uint8ClampedArray(768);
  for (let v = 0; v < 256; v++) { let i = 0; while (i < 4 && v > at[i + 1]) i++; const t = Math.max(0, Math.min(1, (v - at[i]) / (at[i + 1] - at[i]))); for (let q = 0; q < 3; q++) { const f = 16 - q * 8, a = (c[i] >> f) & 255, b = (c[i + 1] >> f) & 255; lut[v * 3 + q] = a + (b - a) * t; } }
  s = sheet(im.width, im.height, (g) => { g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const v = p[i] * 3; p[i] = lut[v]; p[i + 1] = lut[v + 1]; p[i + 2] = lut[v + 2]; } g.putImageData(d, 0, 0); });
  novas.set(k, s); return s;
}

/** All particles and shells share one atlas, so hundreds of them batch into a few draw calls. */
export function buildAtlas(scene: Phaser.Scene) {
  if (scene.textures.exists('fx')) return;
  for (const [k, [cols, w, h, n]] of Object.entries(CLIPS)) { const t = k in NOVA ? scene.textures.addCanvas(k, nova(k as keyof typeof NOVA))! : scene.textures.addImage(k, art(`fx-${k}`))!; for (let i = 0; i < n; i++) t.add(`${k}-${i}`, 0, (i % cols) * w, Math.floor(i / cols) * h, w, h); }
  const visuals = new Set<string>(['fly']);
  for (const w of Object.values(WEAPONS)) {
    visuals.add(w.projectile.visual);
    if (w.behavior.type === 'cluster') visuals.add(w.behavior.child.visual);
    for (const i of w.impact) if ('child' in i) visuals.add(i.child.visual);
  }
  const cut = (key: string, im: CanvasImageSource, sx: number, sy: number, w: number, h: number) => ({ key, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(im, sx, sy, w, h, 0, 0, w, h); } });
  const defs = [
    ...FX_TEXTURES.filter((t) => !FX_SHAPES.some((q) => q.key === t.key)), ...FX_SHAPES,
    ...[...visuals].map((v) => { const im = art(`shell-${v}`), { width: w, height: h } = im; return { key: `shell-${v}`, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(im, 0, 0); } }; }), // in their own size: every resampling costs sharpness
    ...([['crate', 96, 96], ['chute', 240, 195], ['plane', 720, 225]] as const).map(([key, w, h]) => ({ key, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(art(`gear-${key}`), 0, 0, w, h); } })),
    ...STRIPS.flatMap(([key, pic, cols, w, h, n, from]) => Array.from({ length: n }, (_, i) => cut(`${key}-${i}`, art(pic), ((i + from) % cols) * w, Math.floor((i + from) / cols) * h, w, h))),
    ...STILLS.map((key, i) => cut(key, art('fx-stills'), (i % 3) * 512, Math.floor(i / 3) * 512, 512, 512)),
  ].sort((a, b) => b.h - a.h);
  const W = 2048;
  let x = 2, y = 2, row = 0;
  const at = defs.map((d) => { if (x + d.w + 2 > W) { x = 2; y += row + 4; row = 0; } const p = { d, x, y }; x += d.w + 4; row = Math.max(row, d.h); return p; });
  // painted before it becomes a texture, and no taller than needed: the graphics card gets it once
  const tex = scene.textures.addCanvas('fx', sheet(W, y + row + 2, (c) => { c.imageSmoothingQuality = 'high'; for (const { d, x, y } of at) { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, d.w, d.h); c.clip(); d.draw(c); c.restore(); } }))!;
  for (const { d, x, y } of at) tex.add(d.key, 0, x, y, d.w, d.h);
  // names that other files use for a still picture
  for (const [name, of] of [['fx-smoke1', 'smoke-5'], ['fx-smoke2', 'smoke-17'], ['fx-shard', 'ice-0'], ['fx-fire', 'smoke-4'], ['fx-chunk0', 'earth-0'], ['fx-chunk1', 'earth-3'], ['fx-chunk2', 'earth-5'], ['fx-link', 'metal-3']]) { const f = tex.get(of); tex.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight); }
}

function add(scene: Phaser.Scene, key: string, make: () => HTMLImageElement | HTMLCanvasElement) {
  if (scene.textures.exists(key)) return;
  const s = make();
  if (s instanceof HTMLImageElement) scene.textures.addImage(key, s); else scene.textures.addCanvas(key, s);
}
export const TANK_FRAMES = 4;
export function buildTank(scene: Phaser.Scene, type: TankTypeId, paint: string) {
  const key = `${type}-${paint}`;
  for (let i = 0; i < TANK_FRAMES; i++) add(scene, `track-${type}-${i}`, () => art(`tank-${type}-track-${i}`));
  for (const p of ['hull', 'turret', 'barrel'] as const) add(scene, `${p}-${key}`, () => tankPart(type, p, paint));
  return key;
}
export const allTankTypes = TANK_IDS;

/** Width of the liquid strip in world pixels, however many pixels its picture has. */
export const LIQUID_W = 1024;
export function buildScene(scene: Phaser.Scene, map: MapId, low: boolean) {
  add(scene, `bg-${map}-0`, () => { const w = low ? 960 : 1280, h = low ? 540 : 720; return hasArt(`sky-${map}`) ? (low ? sheet(w, h, (c) => c.drawImage(art(`sky-${map}`), 0, 0, w, h)) : art(`sky-${map}`)) : sheet(w, h, (c) => paintSky(c, map, w, h)); });
  for (const i of [1, 2, 3]) add(scene, `bg-${map}-${i}`, () => {
    const im = art(`land-${map}-${i}`), [color, k] = THEMES[map].haze[i - 1];
    return sheet(im.width, im.height, (c) => { c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = k; c.fillStyle = color; c.fillRect(0, 0, im.width, im.height); });
  });
  if (THEMES[map].cloud.count) for (let i = 0; i < 3; i++) add(scene, `cloud-${map}-${i}`, () => cloud(i, map));
  const sea = `prop-${LIQUID[map]}-0`; if (!hasArt(sea)) return;
  add(scene, `sea-${map}`, () => art(sea));
  // the brightest ripples on their own, so they can slide over the surface as moving highlights; ice and crust would show double
  if (!low && LIQUID[map] !== 'lava' && LIQUID[map] !== 'icewater') add(scene, `sea-${map}-glint`, () => { const d = pixels(sea), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = Math.max(a[i], a[i + 1], a[i + 2]) / 255, k = Math.max(0, (l - 0.74) * 3.8); a[i + 3] = a[i + 3] * k; } return sheet(d.width, d.height, (c) => c.putImageData(d, 0, 0)); });
}
/** Picture pixels per world pixel that this screen can use, close-ups included. Showing far more than that makes thin leaves flicker. */
export const propScale = (scene: Phaser.Scene) => Math.min(PROP_SCALE, Math.ceil(1.3 / scene.scale.zoom));
export function buildProp(scene: Phaser.Scene, name: string, seed: number) {
  let n = 1; while (hasArt(`prop-${name}-${n}`)) n++;
  const key = `prop-${name}-${seed % n}`, k = propScale(scene) / PROP_SCALE, fit = (f: string) => { const im = art(f); return k === 1 ? im : sheet(im.width * k, im.height * k, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, Math.round(im.width * k), Math.round(im.height * k)); }); };
  add(scene, key, () => fit(key)); if (name === 'banner') add(scene, 'prop-cloth-0', () => fit('prop-cloth-0'));
  return key;
}
export const propWidth = (name: string) => art(`prop-${name}-0`).width / PROP_SCALE;
