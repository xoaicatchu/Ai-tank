import Phaser from 'phaser';
import { FX_TEXTURES, THEMES } from '@tl/assets';
import { TANK_IDS, WEAPONS, type MapId, type TankTypeId } from '@tl/shared';
import { art, cloud, hasArt, LIQUID, paintSky, pixels, sheet, tankPart } from './art';

/** Picture pixels per world pixel. */
export const TANK_SCALE = 5;
export const PROP_SCALE = 3;
export const SHELL_SCALE = 4;
export const BOOM_FRAMES = 16;

/** All particles and shells share one atlas, so hundreds of them batch into a few draw calls. */
export function buildAtlas(scene: Phaser.Scene) {
  if (scene.textures.exists('fx')) return;
  const visuals = new Set<string>(['fly']);
  for (const w of Object.values(WEAPONS)) {
    visuals.add(w.projectile.visual);
    if (w.behavior.type === 'cluster') visuals.add(w.behavior.child.visual);
    for (const i of w.impact) if ('child' in i) visuals.add(i.child.visual);
  }
  const S = SHELL_SCALE, boom = art('boom');
  const defs = [
    ...FX_TEXTURES,
    ...[...visuals].map((v) => ({ key: `shell-${v}`, w: 40 * S, h: 26 * S, draw: (c: CanvasRenderingContext2D) => { c.drawImage(art(`shell-${v}`), 0, 0, 40 * S, 26 * S); } })),
    ...([['crate', 96, 96], ['chute', 160, 130], ['plane', 480, 150]] as const).map(([key, w, h]) => ({ key, w, h, draw: (c: CanvasRenderingContext2D) => { c.drawImage(art(`gear-${key}`), 0, 0, w, h); } })),
    ...Array.from({ length: BOOM_FRAMES }, (_, i) => ({ key: `boom-${i}`, w: 160, h: 160, draw: (c: CanvasRenderingContext2D) => { c.drawImage(boom, (i % 4) * 160, (i >> 2) * 160, 160, 160, 0, 0, 160, 160); } })),
  ].sort((a, b) => b.h - a.h);
  const W = 2048;
  const tex = scene.textures.createCanvas('fx', W, 2048)!;
  const c = tex.getContext();
  let x = 2, y = 2, row = 0;
  for (const d of defs) {
    if (x + d.w + 2 > W) { x = 2; y += row + 4; row = 0; }
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, d.w, d.h); c.clip(); d.draw(c); c.restore();
    tex.add(d.key, 0, x, y, d.w, d.h);
    x += d.w + 4; row = Math.max(row, d.h);
  }
  tex.refresh();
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
