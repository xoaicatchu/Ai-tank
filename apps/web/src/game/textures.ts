import Phaser from 'phaser';
import { FX_TEXTURES, THEMES } from '@tl/assets';
import { TANK_IDS, WEAPONS, type MapId, type TankTypeId } from '@tl/shared';
import { art, cloud, hasArt, LIQUID, paintSky, pixels, sheet, tankPart } from './art';

/** Picture pixels per world pixel. */
export const TANK_SCALE = 5;
export const PROP_SCALE = 3;
export const SHELL_SCALE = 5;
/** Big effect sheets (own textures): columns, cell, frames. */
export const CLIPS = { boom: [5, 224, 224, 25], dirt: [5, 192, 192, 20], mush: [4, 320, 360, 16] } as const;
export type ClipName = keyof typeof CLIPS;
export const BOOM_FRAMES = CLIPS.boom[3];
/** Small sheets that go into the shared atlas: picture, columns, cell, frames, first frame in the picture. */
const STRIPS: [string, string, number, number, number, number, number][] = [
  ['smoke', 'fx-smoke', 4, 128, 128, 16, 0], ['flame', 'fx-flame', 8, 96, 144, 16, 0], ['muz', 'fx-muzzle', 3, 160, 100, 6, 0],
  ['earth', 'fx-bits', 8, 80, 80, 8, 0], ['metal', 'fx-bits', 8, 80, 80, 8, 8], ['ice', 'fx-bits', 8, 80, 80, 8, 16],
];
const STILLS = ['fx-shock', 'fx-burst', 'fx-zap', 'fx-swirl', 'fx-hole', 'fx-crack'];

/** The fireball without its smoke and without its colour: the light alone, to be tinted (plasma, violet and teal blasts, small flames). */
let hot: HTMLCanvasElement | null = null;
function plasma() {
  if (hot) return hot;
  const [cols, w] = CLIPS.boom, im = art('fx-boom');
  return (hot = sheet(512, 512, (c) => {
    for (let i = 0; i < 16; i++) { const k = i + 2; c.drawImage(im, (k % cols) * w, Math.floor(k / cols) * w, w, w, (i % 4) * 128, (i >> 2) * 128, 128, 128); }
    const d = c.getImageData(0, 0, 512, 512), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const heat = Math.max(0, Math.min(1, (p[i] - 125) / 110)), v = 150 + p[i + 1] * 0.42; p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] *= heat * heat * (3 - 2 * heat); }
    c.putImageData(d, 0, 0);
  }));
}

/** All particles and shells share one atlas, so hundreds of them batch into a few draw calls. */
export function buildAtlas(scene: Phaser.Scene) {
  if (scene.textures.exists('fx')) return;
  for (const [k, [cols, w, h, n]] of Object.entries(CLIPS)) { const t = scene.textures.addImage(k, art(`fx-${k}`))!; for (let i = 0; i < n; i++) t.add(`${k}-${i}`, 0, (i % cols) * w, Math.floor(i / cols) * h, w, h); }
  const visuals = new Set<string>(['fly']);
  for (const w of Object.values(WEAPONS)) {
    visuals.add(w.projectile.visual);
    if (w.behavior.type === 'cluster') visuals.add(w.behavior.child.visual);
    for (const i of w.impact) if ('child' in i) visuals.add(i.child.visual);
  }
  const glow = plasma();
  const cut = (key: string, im: CanvasImageSource, sx: number, sy: number, w: number, h: number) => ({ key, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(im, sx, sy, w, h, 0, 0, w, h); } });
  const defs = [
    ...FX_TEXTURES,
    ...[...visuals].map((v) => { const im = art(`shell-${v}`), { width: w, height: h } = im; return { key: `shell-${v}`, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(im, 0, 0); } }; }), // in their own size: every resampling costs sharpness
    ...([['crate', 96, 96], ['chute', 240, 195], ['plane', 720, 225]] as const).map(([key, w, h]) => ({ key, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(art(`gear-${key}`), 0, 0, w, h); } })),
    ...STRIPS.flatMap(([key, pic, cols, w, h, n, from]) => Array.from({ length: n }, (_, i) => cut(`${key}-${i}`, art(pic), ((i + from) % cols) * w, Math.floor((i + from) / cols) * h, w, h))),
    ...STILLS.map((key, i) => cut(key, art('fx-stills'), (i % 3) * 256, Math.floor(i / 3) * 256, 256, 256)),
    ...Array.from({ length: 16 }, (_, i) => cut(`plasma-${i}`, glow, (i % 4) * 128, (i >> 2) * 128, 128, 128)),
  ].sort((a, b) => b.h - a.h);
  const W = 2048;
  let x = 2, y = 2, row = 0;
  const at = defs.map((d) => { if (x + d.w + 2 > W) { x = 2; y += row + 4; row = 0; } const p = { d, x, y }; x += d.w + 4; row = Math.max(row, d.h); return p; });
  // painted before it becomes a texture, and no taller than needed: the graphics card gets it once
  const tex = scene.textures.addCanvas('fx', sheet(W, y + row + 2, (c) => { c.imageSmoothingQuality = 'high'; for (const { d, x, y } of at) { c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, d.w, d.h); c.clip(); d.draw(c); c.restore(); } }))!;
  for (const { d, x, y } of at) tex.add(d.key, 0, x, y, d.w, d.h);
  // names that other files use for a still picture
  for (const [name, of] of [['fx-smoke1', 'smoke-5'], ['fx-smoke2', 'smoke-8'], ['fx-shard', 'ice-0'], ['fx-fire', 'plasma-5'], ['fx-chunk0', 'earth-0'], ['fx-chunk1', 'earth-3'], ['fx-chunk2', 'earth-5'], ['fx-link', 'metal-3']]) { const f = tex.get(of); tex.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight); }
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

/** Rendered pixels per world pixel of the liquid strip, and the height of the foreground as a share of the view. */
export const LIQUID_PX = 1.5, FORE_H = 0.28;
export function buildScene(scene: Phaser.Scene, map: MapId, low: boolean) {
  add(scene, `bg-${map}-0`, () => { const w = low ? 960 : 1280, h = low ? 540 : 720; return hasArt(`sky-${map}`) ? (low ? sheet(w, h, (c) => c.drawImage(art(`sky-${map}`), 0, 0, w, h)) : art(`sky-${map}`)) : sheet(w, h, (c) => paintSky(c, map, w, h)); });
  for (const i of [1, 2, 3]) add(scene, `bg-${map}-${i}`, () => art(`land-${map}-${i}`));
  if (!low && hasArt(`fore-${map}`)) add(scene, `fore-${map}`, () => art(`fore-${map}`));
  if (THEMES[map].cloud.count) for (let i = 0; i < 3; i++) add(scene, `cloud-${map}-${i}`, () => cloud(i, map));
  const sea = `prop-${LIQUID[map]}-0`; if (!hasArt(sea)) return;
  add(scene, `sea-${map}`, () => art(sea));
  // the brightest ripples on their own, so they can slide over the surface as moving highlights
  if (!low) add(scene, `sea-${map}-glint`, () => { const d = pixels(sea), a = d.data; for (let i = 0; i < a.length; i += 4) { const l = Math.max(a[i], a[i + 1], a[i + 2]) / 255, k = Math.max(0, (l - 0.5) * 2) ** 1.4; a[i + 3] = a[i + 3] * k; } return sheet(d.width, d.height, (c) => c.putImageData(d, 0, 0)); });
}
/** Picture pixels per world pixel that this screen can use. Showing far more than that makes thin leaves flicker. */
export const propScale = (scene: Phaser.Scene) => Math.min(PROP_SCALE, Math.ceil(2 / scene.scale.zoom - 0.01));
export function buildProp(scene: Phaser.Scene, name: string, seed: number) {
  let n = 1; while (hasArt(`prop-${name}-${n}`)) n++;
  const key = `prop-${name}-${seed % n}`, k = propScale(scene) / PROP_SCALE, fit = (f: string) => { const im = art(f); return k === 1 ? im : sheet(im.width * k, im.height * k, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, Math.round(im.width * k), Math.round(im.height * k)); }); };
  add(scene, key, () => fit(key)); if (name === 'banner') add(scene, 'prop-cloth-0', () => fit('prop-cloth-0'));
  return key;
}
export const propWidth = (name: string) => art(`prop-${name}-0`).width / PROP_SCALE;
