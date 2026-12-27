import Phaser from 'phaser';
import { FX_TEXTURES, THEMES } from '@tl/assets';
import { TANK_IDS, WEAPONS, type MapId, type TankTypeId } from '@tl/shared';
import { art, cloud, hasArt, paintSky, sheet, tankPart } from './art';

/** Picture pixels per world pixel. */
export const TANK_SCALE = 5;
export const PROP_SCALE = 4;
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
    ...Array.from({ length: BOOM_FRAMES }, (_, i) => ({ key: `boom-${i}`, w: 192, h: 192, draw: (c: CanvasRenderingContext2D) => { c.drawImage(boom, (i % 4) * 192, (i >> 2) * 192, 192, 192, 0, 0, 192, 192); } })),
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

export function buildScene(scene: Phaser.Scene, map: MapId, low: boolean) {
  add(scene, `bg-${map}-0`, () => sheet(low ? 640 : 1280, low ? 400 : 800, (c) => paintSky(c, map, low ? 640 : 1280, low ? 400 : 800)));
  for (const i of [1, 2, 3]) add(scene, `bg-${map}-${i}`, () => { const im = art(`land-${map}-${i}`); return low ? sheet(im.width / 2, im.height / 2, (c) => c.drawImage(im, 0, 0, im.width / 2, im.height / 2)) : im; });
  for (let i = 0; i < 3; i++) add(scene, `cloud-${map}-${i}`, () => cloud(i, THEMES[map].cloud.tint));
}
export function buildProp(scene: Phaser.Scene, name: string, seed: number) {
  const v = hasArt(`prop-${name}-${seed % 3}`) ? seed % 3 : 0, key = `prop-${name}-${v}`;
  add(scene, key, () => art(key));
  return key;
}
export const propWidth = (name: string) => art(`prop-${name}-0`).width / PROP_SCALE;
