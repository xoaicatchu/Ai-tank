import Phaser from 'phaser';
import { hexNum } from '@tl/assets';
import { TEAM_COLORS } from '@tl/shared';

/** Everything the interface draws into the battlefield itself: aim dial, trajectory, damage numbers. */
export const FONT = '"Saira Condensed", "Be Vietnam Pro", sans-serif';
/** Whoever plays sees the own side as team 0: blue, and the rival red, on every device. */
let own = 0; export const setOwn = (team: number | null) => { own = team ?? 0; };
export const seat = (team: number) => (team === own ? 0 : team === 0 ? own : team);
export const teamColor = (team: number) => ['#38a7ff', '#ff4d55'][seat(team)] ?? TEAM_COLORS[seat(team) % 8];

type G = Phaser.GameObjects.Graphics;
type P = { x: number; y: number };
/** Fills a shape as triangles. Phaser would cut a path into triangles anew in every picture; this is done once, when the shape is drawn, with the same edges. */
const poly = (g: G, c: number, al: number, p: P[]) => {
  g.fillStyle(c, al); const n = p.length; let turn = 0, plain = true;
  for (let i = 0; i < n && plain; i++) { const a = p[i], b = p[(i + 1) % n], d = p[(i + 2) % n], q = (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x); if (q * turn < 0) plain = false; else if (q) turn = q; }
  if (plain) { for (let i = 2; i < n; i++) g.fillTriangle(p[0].x, p[0].y, p[i - 1].x, p[i - 1].y, p[i].x, p[i].y); return; }
  const t = Phaser.Geom.Polygon.Earcut(p.flatMap((q) => [q.x, q.y])) as number[]; for (let i = 0; i < t.length; i += 3) { const a = p[t[i]], b = p[t[i + 1]], d = p[t[i + 2]]; g.fillTriangle(a.x, a.y, b.x, b.y, d.x, d.y); }
};
/** The colours of the console (ui/deck/tokens.css) for what is drawn into the field. */
export const INKS = { ink: 0x0b1018, body: 0x1e2a3b, top: 0x26354a, text: 0xf4f7ff, gold: 0xffb52e, blue: 0x3fb8ff, low: 0xf7303c, dim: 0xb4c3d9 };
/** a dot of twelve corners: as round as a circle at this size and a tenth of the work */
const TWELVE = Array.from({ length: 12 }, (_, i) => [Math.cos((i + 0.5) * 0.5236), Math.sin((i + 0.5) * 0.5236)] as const);
const dot = (g: G, x: number, y: number, r: number, c: number, al = 1) => poly(g, c, al, TWELVE.map(([a, b]) => ({ x: x + a * r, y: y + b * r })));
/** The arc at the gun: one unbroken band from flat to upright, in colour up to the angle, with a single pointer on it that shows the way out. A hollow triangle
 *  outside, its tip on the band, is the angle of the last shot. */
export function drawArc(g: G, pt: (a: number, r: number) => P, u: number, r: number, angle: number, last: number | null, hue: number) {
  const ring = (a0: number, a1: number, r0: number, r1: number, c: number) => { const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 3)), p: P[] = []; for (let i = 0; i <= n; i++) p.push(pt(a0 + ((a1 - a0) * i) / n, r1)); for (let i = n; i >= 0; i--) p.push(pt(a0 + ((a1 - a0) * i) / n, r0)); poly(g, c, 1, p); };
  const deg = (w: number) => ((w * u) / r) * 57.3, e = deg(2);
  // all of the ink first, then all of the colour: no seam where two pieces meet. A rest too short to be read as a piece takes the colour of its neighbour
  const split = angle < 8 ? 0 : angle > 82 ? 90 : angle, wedge = (w: number, r0: number, r1: number, c: number, at = angle) => poly(g, c, 1, [pt(at, r + r1 * u), pt(at - deg(w), r + r0 * u), pt(at + deg(w), r + r0 * u)]);
  ring(-e, 90 + e, r - 3.8 * u, r + 3.8 * u, INKS.ink);
  if (split > 0) ring(0, split, r - 1.8 * u, r + 1.8 * u, hue); if (split < 90) ring(split, 90, r - 1.8 * u, r + 1.8 * u, 0xdfe7f3);
  wedge(10.4, -9.4, 17, INKS.ink); wedge(6.4, -6.4, 11.6, hue);
  if (last !== null && Math.abs(last - angle) > deg(13)) { wedge(6.8, 24.6, 4.4, INKS.ink, last); wedge(4.4, 22.4, 9.4, INKS.text, last); wedge(1.8, 20.2, 14.6, INKS.ink, last); }
}
/** Where the drawn gun ends and which way it points (unit vector, down is positive). */
export interface Mouth { x: number; y: number; dx: number; dy: number }
export type Clear = (x: number, y: number) => number;
/** The flight: white beads in a firm edge of ink, seen on snow as well as on the night sky. They start `skip` px from the muzzle and grow on the way, so the eye
 *  runs with the shell. `open` = the end is only a guess, so the last ones fade away. `clear` says how much may be seen at a place: 0 behind a plate, 1 in the open. */
export function drawBeads(g: G, p: ArrayLike<number>, u: number, color: number, from: Mouth, skip: number, open = false, tail = 8, clear?: Clear) {
  const gap = 14 * u, at = walk(p, gap, from, skip, tail * u, u), n = at.length;
  const size = at.map((_, i) => { const f = i / Math.max(1, n - 1), left = n - 1 - i; return (1.7 + Math.min(1, i / 9) * 0.8 + f * 0.6) * (open && left < 5 ? 0.45 + left * 0.11 : 1); });
  const al = at.map(([x, y]) => clear?.(x, y) ?? 1);
  at.forEach(([x, y], i) => al[i] && dot(g, x, y, (size[i] + 1.9) * u, INKS.ink, al[i])); at.forEach(([x, y], i) => al[i] && dot(g, x, y, size[i] * u, color, al[i]));
}
/** The flight of the last shot: short thin strokes, so that it cannot be taken for the one being aimed. */
export function drawGhost(g: G, p: ArrayLike<number>, u: number, from: Mouth, skip: number, clear?: Clear) {
  const at = walk(p, 15 * u, from, skip, 14 * u, u).filter(([x, y]) => (clear?.(x, y) ?? 1) > 0.5), bar = (l: number, w: number, c: number, al: number) => { for (const [x, y, a, b] of at) { const lx = a * l * u, ly = b * l * u, wx = -b * w * u, wy = a * w * u; poly(g, c, al, [{ x: x - lx + wx, y: y - ly + wy }, { x: x + lx + wx, y: y + ly + wy }, { x: x + lx - wx, y: y + ly - wy }, { x: x - lx - wx, y: y - ly - wy }]); } };
  bar(4.4, 1.9, INKS.ink, 0.22); bar(3.3, 0.8, INKS.dim, 0.45);
}
/** Where the last shot came down: a small hollow diamond. */
export function drawSpot(g: G, x: number, y: number, u: number) {
  for (const [r, c] of [[8.4, INKS.ink], [6, INKS.text], [3, INKS.ink]] as const) poly(g, c, 1, [{ x: x - r * u, y }, { x, y: y - r * u }, { x: x + r * u, y }, { x, y: y + r * u }]);
}
/** Points at an even distance along a path [x, y, x, y ...] with its direction there: from `skip` past the muzzle to `tail` before the end. The path of the simulation begins
 *  a few px beside the muzzle that is drawn, so the first stretch is led out of the muzzle; from 90 px on it is the path itself. */
function walk(p: ArrayLike<number>, gap: number, from: Mouth, skip: number, tail: number, u: number) {
  const at: [number, number, number, number][] = [], ahead = (x: number, y: number) => (x - from.x) * from.dx + (y - from.y) * from.dy; let total = 0, walked = 0, next = -1, start = -1, ox = 0, oy = 0; for (let i = 2; i < p.length; i += 2) total += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dy = p[i + 1] - p[i - 1], l = Math.hypot(dx, dy); if (!l) continue;
    // the pieces of a path are long next to the first gap, so the start is looked for in small steps
    if (next < 0) for (let k = 0; k < l; k += gap / 14) { const x = p[i - 2] + (dx * k) / l, y = p[i - 1] + (dy * k) / l, f = ahead(x, y); if (start < 0 && f >= 0) { start = walked + k; ox = from.x + from.dx * f - x; oy = from.y + from.dy * f - y; } if (f >= skip) { next = walked + k; break; } }
    if (next >= 0) while (walked + l >= next && next < total - tail) { const k = (next - walked) / l, x = p[i - 2] + dx * k, y = p[i - 1] + dy * k, w = Math.max(0, 1 - (next - start) / (90 * u)), e = w * w * (3 - 2 * w); at.push([x + ox * e, y + oy * e, dx / l, dy / l]); next += gap; }
    walked += l;
  }
  return at;
}
/** The marks of distance in the ground: a peg each `step` world px and nothing between them, so it lies on rock and over a gap alike. None at `taken`, where the sight is, nor outside `l` to `r`, where the screen would cut it, nor where `clear` is 0. Gives back where the figures of every fifth belong. */
export function drawPegs(g: G, x0: number, step: number, end: number, y: number, u: number, taken: number | null, l: number, r: number, clear?: Clear) {
  const figures: [number, number][] = [], peg = (x: number, w: number, h: number, c: number) => g.fillStyle(c, 1).fillRect(x - w, y - h, w * 2, h * 2);
  for (let n = 1; n <= end; n++) { const x = x0 + n * step; if (x < l || x > r || (taken !== null && Math.abs(x - taken) < 22 * u) || clear?.(x, y) === 0) continue; if (n % 5 === 0) figures.push([n, x]); else { peg(x, 3 * u, 6.4 * u, INKS.ink); peg(x, 1.1 * u, 4.5 * u, INKS.text); } }
  return figures;
}
export type Way = 'down' | 'up' | 'left' | 'right' | null;
/** the faces of a tag: upper half, lower half, pointer */
export const TAGS = { dark: [INKS.top, INKS.body, INKS.body], foe: [INKS.top, INKS.body, INKS.low], gold: [0xffc65c, INKS.gold, INKS.gold], blue: [0x6fcbff, INKS.blue, INKS.blue], low: [0xff5560, INKS.low, INKS.low] } as const;
/** The plate behind words or a figure: a flat inked tile like those of the console, `w` x `h` world px around x, y, with a pointer to what it is about; `off` = how far that lies beside the middle, when the edge of the screen holds the plate back. */
export function drawTag(g: G, x: number, y: number, w: number, h: number, u: number, face: keyof typeof TAGS, way: Way, off = 0) {
  const [top, body, tip] = TAGS[face], W = w / 2, H = h / 2, lean = Math.max(13 * u - W, Math.min(W - 13 * u, off)) || 0;
  const arrow = (r: number, n: number, c: number) => { const f = (a: number, b: number) => (way === 'down' ? { x: x + a + lean, y: y + H + b } : way === 'up' ? { x: x + a + lean, y: y - H - b } : way === 'right' ? { x: x + W + b, y: y + a } : { x: x - W - b, y: y + a }); poly(g, c, 1, [f(-r * u, -0.5 * u), f(r * u, -0.5 * u), f(0, n * u)]); };
  // cut corners top left and bottom right, the other two round; `e` = how far inside the edge, `y1` = where the upper tone ends
  const tile = (e: number, c: number, y1?: number) => {
    const l = x - W + e, r = x + W - e, t = y - H + e, b = y1 ?? y + H - e, cut = 6 * u - e * 0.6, o = Math.max(1 * u, 4.4 * u - e), p: P[] = [], round = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 5; i++) { const a = a0 + (i * Math.PI) / 10; p.push({ x: cx + Math.sin(a) * o, y: cy - Math.cos(a) * o }); } };
    // a side with a pointer keeps round corners, or the pointer would stand on the cut
    if (way === 'left') round(l + o, t + o, -Math.PI / 2); else p.push({ x: l, y: t + cut }, { x: l + cut, y: t });
    round(r - o, t + o, 0);
    if (y1 !== undefined) p.push({ x: r, y: b }, { x: l, y: b }); else { if (way === 'right') round(r - o, b - o, Math.PI / 2); else p.push({ x: r, y: b - cut }, { x: r - cut, y: b }); round(l + o, b - o, Math.PI); }
    poly(g, c, 1, p);
  };
  const side = way === 'left' || way === 'right'; if (way) arrow(side ? 8 : 9.4, 10.4, INKS.ink); tile(0, INKS.ink); tile(2 * u, body); tile(2 * u, top, y); if (way) arrow(side ? 4.8 : 5.6, 6.4, tip);
}
/** Where the shell comes down: a ring in four pieces around a dot. */
export function drawSight(g: G, x: number, y: number, u: number, color: number, r = 12) {
  const arc = (a: number, e: number, w: number, c: number) => { const p: P[] = [], n = 7; for (let i = 0; i <= n; i++) { const t = a - e + (2 * e * i) / n; p.push({ x: x + Math.cos(t) * (r + w) * u, y: y + Math.sin(t) * (r + w) * u }); } for (let i = n; i >= 0; i--) { const t = a - e + (2 * e * i) / n; p.push({ x: x + Math.cos(t) * (r - w) * u, y: y + Math.sin(t) * (r - w) * u }); } poly(g, c, 1, p); };
  for (const [e, w, c] of [[0.56 + 1.9 / r, 3.3, INKS.ink], [0.56, 1.5, color]] as const) for (let i = 0; i < 4; i++) arc((i + 0.5) * 1.5708, e, w, c);
  dot(g, x, y, 4.6 * u, INKS.ink); dot(g, x, y, 2.7 * u, color);
}
/** The sight on a tank: four corners around it, `w` and `h` from its middle, and a small dot where the shell meets it. */
export function drawCorners(g: G, x: number, y: number, w: number, h: number, u: number, color: number, at: P) {
  const L = 10 * u, bar = (e: number, c: number) => { for (const a of [-1, 1]) for (const b of [-1, 1]) { const X = x + a * w, Y = y + b * h, t = 1.4 * u + e, box = (x0: number, y0: number, x1: number, y1: number) => g.fillStyle(c, 1).fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)); box(X + a * t, Y + b * t, X - a * (L + e), Y - b * t); box(X + a * t, Y + b * t, X - a * t, Y - b * (L + e)); } };
  bar(1.8 * u, INKS.ink); bar(0, color); dot(g, at.x, at.y, 4 * u, INKS.ink); dot(g, at.x, at.y, 2.3 * u, color);
}
/** A small arrow that turns back: the place lies behind the tank. */
export function drawBack(g: G, x: number, y: number, u: number, color: number) {
  g.fillStyle(color, 1).fillRect(x - 3 * u, y - 5.5 * u, 8 * u, 2.4 * u).fillRect(x + 2.6 * u, y - 5.5 * u, 2.4 * u, 9.2 * u).fillRect(x - 2 * u, y + 1.3 * u, 7 * u, 2.4 * u);
  g.fillTriangle(x - 6 * u, y + 2.5 * u, x - 1 * u, y - 2 * u, x - 1 * u, y + 7 * u);
}
/** The flag of a rival: a short pole on the back of the hull and a swallow-tailed cloth that waves away from the gun. */
export function drawFlag(g: G, x: number, y: number, u: number, color: number, way: number, time: number) {
  const h = 25 * u, w = 19 * u, t = 11 * u, top = y - h, n = 5, wave = (f: number) => Math.sin(time * 5 - f * 4) * 1.6 * f * u, cloth = (e: number): P[] => {
    const a: P[] = [], b: P[] = []; for (let i = 0; i <= n; i++) { const f = i / n, px = x + way * (f * w + (f - 0.5) * 2 * e); a.push({ x: px, y: top + wave(f) - e }); b.unshift({ x: px, y: top + t + wave(f) + e }); }
    return [...a, { x: x + way * (w - 5.5 * u + e), y: top + t / 2 + wave(0.8) }, ...b]; };
  g.fillStyle(INKS.ink, 1).fillRect(x - 2.1 * u, top - 3 * u, 4.2 * u, h + 3 * u); poly(g, INKS.ink, 1, cloth(1.9 * u)); poly(g, color, 1, cloth(0));
  g.fillStyle(0xdfe7f3, 1).fillRect(x - 0.8 * u, top - 1.8 * u, 1.6 * u, h + 1 * u);
}
/** The crown of a boss, over its name: flat gold with an inked edge and three red stones. */
export function drawCrown(g: G, x: number, y: number, u: number) {
  const at = (pts: [number, number][]) => pts.map(([a, b]) => ({ x: x + a * u, y: y + b * u }));
  poly(g, INKS.ink, 1, at([[-17, -16.5], [-7.2, -9], [0, -21], [7.2, -9], [17, -16.5], [13.6, 3], [-13.6, 3]]));
  poly(g, 0xffc53d, 1, at([[-13.4, -10.4], [-6.4, -5], [0, -15.6], [6.4, -5], [13.4, -10.4], [11.4, 0.6], [-11.4, 0.6]]));
  poly(g, 0xe08a14, 1, at([[-12.1, -3.4], [12.1, -3.4], [11.4, 0.6], [-11.4, 0.6]]));
  for (const [a, b] of [[-14.6, -14], [0, -18.6], [14.6, -14]] as const) { dot(g, x + a * u, y + b * u, 3.4 * u, INKS.ink); dot(g, x + a * u, y + b * u, 1.9 * u, 0xf7303c); }
}
/** The plate behind the name of a rival, leaning like the bar under it. */
export function drawPlateName(g: G, x: number, y: number, w: number, u: number, color: number) {
  const h = 8 * u, s = 3.6 * u, box = (e: number, c: number) => poly(g, c, 1, [{ x: x - w / 2 - e + s, y: y - h - e }, { x: x + w / 2 + e + s, y: y - h - e }, { x: x + w / 2 + e - s, y: y + h + e }, { x: x - w / 2 - e - s, y: y + h + e }]);
  box(1.8 * u, INKS.ink); const { r, g: q, b } = { r: color >> 16, g: (color >> 8) & 255, b: color & 255 }, k = 0.62; box(0, (Math.round(r * k) << 16) | (Math.round(q * k) << 8) | Math.round(b * k));
}
/** Health above a tank: a slanted flat bar in an edge of ink like the big ones, and a badge whose shape as well as colour names the team. */
export function drawPlate(g: G, x: number, y: number, u: number, o: { hp: number; shown: number; step: number; shield: number; team: number; bob: number | null }) {
  const w = 76 * u, h = 8 * u, x0 = x - w / 2, s = 0.45, hp = Math.max(0, Math.min(1, o.hp)), shown = Math.max(hp, Math.min(1, o.shown)), tc = hexNum(teamColor(o.team));
  // a slice of the bar between two parts of its length and of its height; the slant leans the same way at every height
  const cut = (a: number, b: number, t: number, e: number, c: number, al = 1) => { const L = x0 + w * a, R = x0 + w * b; poly(g, c, al, [{ x: L + (1 - t) * h * s, y: y + h * t }, { x: R + (1 - t) * h * s, y: y + h * t }, { x: R + (1 - e) * h * s, y: y + h * e }, { x: L + (1 - e) * h * s, y: y + h * e }]); };
  const m = 1 / (w / u), v = 1 / (h / u);
  cut(-2.4 * m, 1 + 2.4 * m, -2.4 * v, 1 + 2.4 * v, INKS.ink); cut(0, 1, 0, 1, 0x20131a);
  if (shown > hp) cut(hp, shown, 0, 1, 0xffd9a0);
  const [a, b] = hp > 0.5 ? [0x74dc67, 0x4fd13f] : hp > 0.25 ? [0xffc258, 0xffab1f] : [0xf95c66, 0xf7303c];
  if (hp > 0) { cut(0, hp, 0, 0.5, a); cut(0, hp, 0.5, 1, b); }
  for (let k = o.step; k < 0.99; k += o.step) cut(k - 0.6 * m, k + 0.6 * m, 0, 1, INKS.ink, 0.55);
  if (o.shield > 0) cut(0, Math.min(1, o.shield), -0.05, 0.3, 0x58cfff);
  const px = x0 - 10 * u, py = y + h / 2, badge = (r: number, col: number) => { if (seat(o.team) % 2) g.fillStyle(col).fillTriangle(px - r, py + r * 0.85, px + r, py + r * 0.85, px, py - r * 1.1); else poly(g, col, 1, [{ x: px - r, y: py }, { x: px, y: py - r }, { x: px + r, y: py }, { x: px, y: py + r }]); };
  badge(8.4 * u, 0x05080d); badge(6 * u, tc);
  // whose turn it is: a chevron above the name
  if (o.bob !== null) { const ay = y - (30 + o.bob * 3) * u; for (const [r, col] of [[12, 0x05080d], [8.6, 0xffb52e]] as const) poly(g, col, 1, [{ x: x - r * u, y: ay - r * 0.62 * u }, { x: x, y: ay - r * 0.2 * u }, { x: x + r * u, y: ay - r * 0.62 * u }, { x: x, y: ay + r * 0.62 * u }]); }
}

export type Pop = 'hit' | 'critical' | 'burn' | 'gas' | 'shield' | 'heal' | 'word' | 'gold' | 'own';
/** top and bottom of the metal in the figure, then its edge */
const INK: Record<Pop, [string, string, string]> = { hit: ['#ffffff', '#ffc9a8', '#3a0a06'], critical: ['#fff6c2', '#ff8a12', '#4a0d00'], burn: ['#ffe2a0', '#ff6a1c', '#3d0f00'], gas: ['#f2ffb8', '#93d322', '#1b2c02'], shield: ['#f0fcff', '#58cfff', '#04283f'], heal: ['#eafff0', '#4fdc7f', '#04301a'], word: ['#ffe9c4', '#ff9440', '#3a1000'], gold: ['#fff6c2', '#ffb01f', '#4a1c00'], own: ['#ff9a94', '#ff2433', '#3a0006'] };
export function inkText(t: Phaser.GameObjects.Text, text: string, kind: Pop) {
  // Phaser would draw the letters again for each of text, edge and colour: all three are put in place first and drawn once
  const [a, b, edge] = INK[kind], s = t.style; if (s.strokeThickness !== 20) t.setStroke(edge, 20); // from now on the height stays the same
  s.stroke = edge;
  const f = t.context.createLinearGradient(0, t.height * 0.22, 0, t.height * 0.8); f.addColorStop(0, a); f.addColorStop(0.45, a); f.addColorStop(1, b); s.color = f as unknown as string; if (t.text === text) t.updateText(); else t.setText(text); return t;
}
