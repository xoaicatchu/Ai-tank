import Phaser from 'phaser';
import { drawBarrel, drawHull, drawShell, drawTracks, drawTurret, FX_TEXTURES, paintScene, PROPS } from '@tl/assets';
import { TANK_IDS, WEAPONS, type MapId, type TankTypeId } from '@tl/shared';

export const TANK_SCALE = 4;
export const PROP_SCALE = 3;
export const SHELL_SCALE = 4;

function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, w, h)!;
  const c = t.getContext();
  c.save(); draw(c); c.restore();
  t.refresh();
}

/** All particles and shells share one atlas, so hundreds of them batch into a few draw calls. */
export function buildAtlas(scene: Phaser.Scene) {
  if (scene.textures.exists('fx')) return;
  const visuals = new Set<string>(['fly']);
  for (const w of Object.values(WEAPONS)) {
    visuals.add(w.projectile.visual);
    if (w.behavior.type === 'cluster') visuals.add(w.behavior.child.visual);
    for (const i of w.impact) if ('child' in i) visuals.add(i.child.visual);
  }
  const S = SHELL_SCALE;
  const defs = [
    ...FX_TEXTURES,
    ...[...visuals].map((v) => ({ key: `shell-${v}`, w: 40 * S, h: 26 * S, draw: (c: CanvasRenderingContext2D) => { c.translate(20 * S, 13 * S); c.scale(S, S); drawShell(c, v); } })),
  ].sort((a, b) => b.h - a.h);
  const W = 1024;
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

export const TANK_FRAMES = 4;
export function buildTank(scene: Phaser.Scene, type: TankTypeId, paint: string) {
  const S = TANK_SCALE, W = 96, H = 64, key = `${type}-${paint}`;
  const base = (draw: (c: CanvasRenderingContext2D) => void) => (c: CanvasRenderingContext2D) => { c.translate((W / 2) * S, (H - 6) * S); c.scale(S, S); draw(c); };
  for (let i = 0; i < TANK_FRAMES; i++) canvas(scene, `track-${type}-${i}`, W * S, H * S, base((c) => drawTracks(c, type, i / TANK_FRAMES)));
  canvas(scene, `hull-${key}`, W * S, H * S, base((c) => drawHull(c, type, paint)));
  canvas(scene, `turret-${key}`, W * S, H * S, base((c) => drawTurret(c, type, paint)));
  canvas(scene, `barrel-${key}`, 52 * S, 16 * S, (c) => { c.translate(4 * S, 8 * S); c.scale(S, S); drawBarrel(c, type, paint); });
  return key;
}
export const allTankTypes = TANK_IDS;

export function buildScene(scene: Phaser.Scene, map: MapId, low: boolean) {
  const k = low ? 0.5 : 1;
  const size: [number, number][] = [[1280, 800], [2048, 620], [2048, 560], [2048, 480]];
  size.forEach(([w, h], i) => canvas(scene, `bg-${map}-${i}`, w * k, h * k, (c) => { c.scale(k, k); paintScene(c, map, i, w, h); }));
}
export function buildProp(scene: Phaser.Scene, name: string, seed: number) {
  const p = PROPS[name], key = `prop-${name}-${seed % 3}`;
  canvas(scene, key, p.w * PROP_SCALE, p.h * PROP_SCALE, (c) => { c.scale(PROP_SCALE, PROP_SCALE); p.draw(c, seed % 3); });
  return key;
}
