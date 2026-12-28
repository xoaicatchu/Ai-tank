import type Phaser from 'phaser';
import { hexNum } from '@tl/assets';
import { TEAM_COLORS } from '@tl/shared';

/** Everything the interface draws into the battlefield itself: aim dial, trajectory, damage numbers. */
export const FONT = '"Saira Condensed", "Be Vietnam Pro", sans-serif';
export const teamColor = (team: number) => ['#38a7ff', '#ff4d55'][team] ?? TEAM_COLORS[team % 8];

type G = Phaser.GameObjects.Graphics;
type P = { x: number; y: number };
/** The dial around the turret. `pt(angle, radius)` gives world points, `u` is one screen pixel. */
export function drawDial(g: G, pt: (a: number, r: number) => P, u: number, r: number, angle: number, last: number | null, blue: boolean) {
  const hot = blue ? 0x4cc6ff : 0xffb52e;
  // filled ring pieces instead of thick strokes: translucent strokes show their joints
  const ring = (a0: number, a1: number, r0: number, r1: number, c: number, al: number) => { const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 3)), p: P[] = []; for (let i = 0; i <= n; i++) p.push(pt(a0 + ((a1 - a0) * i) / n, r1)); for (let i = n; i >= 0; i--) p.push(pt(a0 + ((a1 - a0) * i) / n, r0)); g.fillStyle(c, al).fillPoints(p as Phaser.Math.Vector2[], true); };
  // a thin line with ticks, no plate behind it: the battlefield stays in sight. Dark seams keep it readable on snow and sky
  ring(-1, 91, r + 7.2 * u, r + 11.8 * u, 0x05080d, 0.8); ring(-0.5, 90.5, r + 8.6 * u, r + 10.4 * u, 0xffffff, 0.95);
  if (angle > 0.3) { ring(0, angle, r + 5.8 * u, r + 11.8 * u, 0x05080d, 0.9); ring(0, angle, r + 7.2 * u, r + 10.6 * u, hot, 1); }
  for (const [w, e, c, al] of [[3.6, 1.2, 0x05080d, 0.75], [1.5, 0, 0xffffff, 1]] as const) for (let a = 0; a <= 90; a += 5) { const p = pt(a, r + 8 * u), q = pt(a, r + ((a % 30 === 0 ? -2 : a % 15 === 0 ? 1 : 4) - e) * u); g.lineStyle((a % 15 ? w * 0.8 : w) * u, c, al).lineBetween(p.x, p.y, q.x, q.y); }
  if (last !== null) { const a = pt(last, r - 1 * u), b = pt(last - 2.6, r - 9 * u), c = pt(last + 2.6, r - 9 * u); g.fillStyle(0x05080d, 0.9).fillCircle((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, 6 * u); g.fillStyle(0x7ff0ff).fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y); }
  // needle: a thin line out of the turret and a pointer that rides on the scale
  const bar = (w: number, r0: number, r1: number, c: number, al = 1) => { const a = pt(angle, r0), b = pt(angle, r1); g.lineStyle(w * u, c, al).lineBetween(a.x, a.y, b.x, b.y); };
  bar(4.4, r * 0.5, r + 12.5 * u, 0x05080d, 0.85); bar(2, r * 0.51, r + 11.5 * u, 0xffffff);
  const knob = (w: number, r0: number, r1: number, c: number) => { const k = (w / r1) * 57.3, e = pt(angle, r0), a = pt(angle - k, r1), b = pt(angle + k, r1); g.fillStyle(c, 1).fillTriangle(a.x, a.y, b.x, b.y, e.x, e.y); };
  knob(7.4 * u, r + 5.5 * u, r + 19.5 * u, 0x05080d); knob(5 * u, r + 9 * u, r + 18 * u, hot);
}
/** Beads along a path [x, y, x, y ...] at an even distance, smaller and fainter towards the end. */
export function drawPath(g: G, p: ArrayLike<number>, u: number, color: number, skip = 0) {
  let walked = 0, next = skip + 12 * u, total = 0; for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  for (let i = 2; i < p.length && next < total; i += 2) {
    const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], l = Math.hypot(dx, dy); if (!l) continue;
    while (walked + l >= next && next < total) { const k = (next - walked) / l, x = p[i - 2] + dx * k, y = p[i - 1] + dy * k, f = 1 - next / total, r = (1.5 + f * 1.6) * u; g.fillStyle(0x050a12, 0.55 + f * 0.35).fillCircle(x, y, r + 1.1 * u); g.fillStyle(color, 0.75 + f * 0.25).fillCircle(x, y, r); next += 12 * u; }
    walked += l;
  }
}
/** Where the shot lands: a ring with four inward ticks, turning slowly. */
export function drawReticle(g: G, x: number, y: number, u: number, color: number, spin: number) {
  for (const [w, c, a] of [[4.6, 0x050a12, 0.55], [2.1, color, 1]] as const) {
    g.lineStyle(w * u, c, a).strokeCircle(x, y, 13 * u);
    for (let i = 0; i < 4; i++) { const t = spin + (i * Math.PI) / 2, s = Math.sin(t), q = Math.cos(t); g.lineBetween(x + q * 8 * u, y + s * 8 * u, x + q * 19 * u, y + s * 19 * u); }
  }
  g.fillStyle(color).fillCircle(x, y, 2.2 * u);
}
/** Health above a tank: a slanted bar in a steel edge like the big ones, and a badge whose shape as well as colour names the team. */
export function drawPlate(g: G, x: number, y: number, u: number, o: { hp: number; shown: number; step: number; shield: number; team: number; bob: number | null }) {
  const w = 76 * u, h = 8 * u, x0 = x - w / 2, s = 0.45, hp = Math.max(0, Math.min(1, o.hp)), shown = Math.max(hp, Math.min(1, o.shown)), tc = hexNum(teamColor(o.team));
  // a slice of the bar between two parts of its length and of its height; the slant leans the same way at every height
  const cut = (a: number, b: number, t: number, e: number, c: number, al = 1) => { const L = x0 + w * a, R = x0 + w * b; g.fillStyle(c, al).fillPoints([{ x: L + (1 - t) * h * s, y: y + h * t }, { x: R + (1 - t) * h * s, y: y + h * t }, { x: R + (1 - e) * h * s, y: y + h * e }, { x: L + (1 - e) * h * s, y: y + h * e }] as Phaser.Math.Vector2[], true); };
  const m = 1 / (w / u), v = 1 / (h / u);
  cut(-3.2 * m, 1 + 3.2 * m, -3 * v, 1 + 3 * v, 0x05080d, 0.9); cut(-1.8 * m, 1 + 1.8 * m, -1.7 * v, 1 + 1.7 * v, 0x9fb0c8); cut(-0.7 * m, 1 + 0.7 * m, -0.7 * v, 1 + 0.7 * v, 0x0b0f16);
  if (shown > hp) cut(hp, shown, 0, 1, 0xffd9a0);
  const [a, b, c] = hp > 0.5 ? [0xb4f783, 0x4fd13f, 0x1d8a30] : hp > 0.25 ? [0xffe891, 0xffab1f, 0xb35c0c] : [0xffa394, 0xf7303c, 0x96101f];
  if (hp > 0) { cut(0, hp, 0, 0.3, a); cut(0, hp, 0.3, 0.68, b); cut(0, hp, 0.68, 1, c); }
  for (let k = o.step; k < 0.99; k += o.step) cut(k - 0.7 * m, k + 0.7 * m, 0, 1, 0x05080d, 0.85);
  if (o.shield > 0) cut(0, Math.min(1, o.shield), -0.05, 0.3, 0x58cfff);
  const px = x0 - 10 * u, py = y + h / 2, badge = (r: number, col: number) => { g.fillStyle(col); if (o.team % 2) g.fillTriangle(px - r, py + r * 0.85, px + r, py + r * 0.85, px, py - r * 1.1); else g.fillPoints([{ x: px - r, y: py }, { x: px, y: py - r }, { x: px + r, y: py }, { x: px, y: py + r }] as Phaser.Math.Vector2[], true); };
  badge(8.4 * u, 0x05080d); badge(6 * u, tc);
  // whose turn it is: a chevron above the name
  if (o.bob !== null) { const ay = y - (30 + o.bob * 3) * u; for (const [r, col] of [[12, 0x05080d], [8.6, 0xffb52e]] as const) g.fillStyle(col).fillPoints([{ x: x - r * u, y: ay - r * 0.62 * u }, { x: x, y: ay - r * 0.2 * u }, { x: x + r * u, y: ay - r * 0.62 * u }, { x: x, y: ay + r * 0.62 * u }] as Phaser.Math.Vector2[], true); }
}

export type Pop = 'hit' | 'critical' | 'burn' | 'gas' | 'shield' | 'heal' | 'word' | 'gold';
/** top and bottom of the metal in the figure, then its edge */
const INK: Record<Pop, [string, string, string]> = { hit: ['#ffffff', '#ffc9a8', '#3a0a06'], critical: ['#fff6c2', '#ff8a12', '#4a0d00'], burn: ['#ffe2a0', '#ff6a1c', '#3d0f00'], gas: ['#f2ffb8', '#93d322', '#1b2c02'], shield: ['#f0fcff', '#58cfff', '#04283f'], heal: ['#eafff0', '#4fdc7f', '#04301a'], word: ['#ffe9c4', '#ff9440', '#3a1000'], gold: ['#fff6c2', '#ffb01f', '#4a1c00'] };
export function inkText(t: Phaser.GameObjects.Text, text: string, kind: Pop) {
  const [a, b, edge] = INK[kind]; t.setText(text).setStroke(edge, 20);
  const f = t.context.createLinearGradient(0, t.height * 0.22, 0, t.height * 0.8); f.addColorStop(0, a); f.addColorStop(0.45, a); f.addColorStop(1, b); return t.setFill(f as unknown as string);
}
