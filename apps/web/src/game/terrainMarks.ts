import type { MapId } from '@tl/shared';
import { GROUND } from './art';

/**
 * Everything in the ground that the eye remembers: stones, plates, cracks, lava, ice, roots, shells.
 * The tiles below repeat every 512 px, so they stay quiet; these are placed once per battlefield from its seed,
 * and only where they fit, so nothing is cut by the edge of a tile, by the line between soil and rock or by the surface.
 */
export interface Mark { x0: number; y0: number; x1: number; y1: number; draw: (c: CanvasRenderingContext2D) => void }
/** What the ground is made of at a point. */
export const NONE = 0, EARTH = 1, STONE = 2, FROST = 4;
type P = [number, number];
type Rnd = () => number;
type Ctx = CanvasRenderingContext2D;

const rng = (seed: number): Rnd => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const mix = (a: string, b: string, t: number) => { const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = (s: number) => { const u = (p >> s) & 255, v = (q >> s) & 255; return Math.round(u + (v - u) * t); }; return `rgb(${f(16)},${f(8)},${f(0)})`; };

/** The base colours are the ones of art/flat/ground.mjs. `vein`: rim, body, core. */
interface Skin { soil: string; tone: [string, string]; rock: string; flat?: number; vein?: [string, string, string]; veins?: number; extra?: 'brick' | 'crater' | 'root' | 'shell' | 'vent'; reef?: boolean; relic?: 'basalt' | 'idol' | 'crystal' }
const SKIN: Record<string, Skin> = {
  GREEN: { soil: '#9a5f34', tone: ['#a99c8f', '#cabfb2'], rock: '#6a5560' },
  DESERT: { soil: '#dc9a4c', tone: ['#c07c3e', '#e8b26e'], rock: '#a8552f', flat: 0.4 },
  FROZEN: { soil: '#a6cdea', tone: ['#7fa9d0', '#dff1fc'], rock: '#5a83b8', vein: ['#3d6296', '#8cc8ee', '#e2f6ff'], veins: 340 },
  VOLCANO: { soil: '#5c4148', tone: ['#7c5c62', '#99777b'], rock: '#43303c', relic: 'basalt' /* no lava in it: it would burn behind the controls; the edges glow instead */ },
  CITY: { soil: '#7b6557', tone: ['#9c9a9c', '#c3c1c1'], rock: '#58525c', extra: 'brick' },
  MOON: { soil: '#b9bfd2', tone: ['#969db6', '#dfe3ee'], rock: '#7a81a0', extra: 'crater', relic: 'crystal' },
  JUNGLE: { soil: '#7d4c30', tone: ['#84907a', '#b3bf9c'], rock: '#54665f', extra: 'root', relic: 'idol' },
  CORAL: { soil: '#ecbf7c', tone: ['#d8987a', '#ffe0c0'], rock: '#c8736a', flat: 0.7, extra: 'shell', reef: true },
  SAKURA: { soil: '#91604f', tone: ['#a99aa8', '#d2c4cc'], rock: '#6f6484' },
  NEON: { soil: '#6169ab', tone: ['#7680c6', '#aab4f2'], rock: '#474b8a', extra: 'vent' },
};

/** Closed shape with rounded corners. */
function rounded(c: Ctx | Path2D, p: P[], r: number) {
  const n = p.length, m = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(p[n - 1], p[0]); c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(p[i], p[(i + 1) % n]); c.arcTo(p[i][0], p[i][1], e[0], e[1], r); c.lineTo(e[0], e[1]); }
  c.closePath();
}
/** A band along a line that is sharp at both ends. `w(t)` is half its width. */
function ribbon(p: P[], w: (t: number) => number) {
  const n = p.length - 1, d = new Path2D(), back: P[] = [];
  for (let i = 0; i <= n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = w(i / n), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    if (i) d.lineTo(p[i][0] + nx * h, p[i][1] + ny * h); else d.moveTo(p[i][0] + nx * h, p[i][1] + ny * h);
    back.push([p[i][0] - nx * h, p[i][1] - ny * h]);
  }
  for (let i = n; i >= 0; i--) d.lineTo(back[i][0], back[i][1]);
  d.closePath(); return d;
}
const taper = (t: number, a: number, b: number) => Math.min(1, t / a) ** 0.75 * Math.min(1, (1 - t) / b) ** 0.75;

/** `at` tells the ground at a point, NONE near air, masonry and other ground. */
export function scatter(map: MapId, w: number, h: number, seed: number, at: (x: number, y: number) => number): Mark[] {
  const skin = SKIN[GROUND[map]], r = rng(seed), out: Mark[] = [], taken: [number, number, number][] = [];
  const free = (x: number, y: number, d: number) => taken.every(([a, b, q]) => Math.hypot(a - x, (b - y) * 1.25) > q + d);
  const fits = (x: number, y: number, a: number, b: number, kind: number) => { if (at(x, y) !== kind) return false; for (let i = 0; i < 12; i++) { const q = (i / 12) * 6.2832; if (at(x + Math.cos(q) * a, y + Math.sin(q) * b) !== kind) return false; } return true; };
  const put = (x: number, y: number, a: number, b: number, draw: (c: Ctx) => void) => { out.push({ x0: x - a, y0: y - b, x1: x + a, y1: y + b, draw: (c) => { c.save(); c.translate(x, y); draw(c); c.restore(); } }); taken.push([x, y, Math.max(a, b)]); };

  // --- veins of ice: they wander downwards through the rock and end in a point before they reach its border
  if (skin.vein) {
    const [rim, body, core] = skin.vein, W = 5.4, gap = skin.veins!;
    const walk = (x: number, y: number, a: number, len: number): P[] => { const p: P[] = [[x, y]], home = a, sway = 0.45 + r() * 0.35, long = 20 + r() * 12, at0 = r() * 6; for (let l = 0; l < len; l += 4) { a = home + sway * (Math.sin(l / long + at0) + 0.4 * Math.sin(l / long / 0.43 + at0 * 3)) * Math.min(1, l / 24); x += Math.cos(a) * 4; y += Math.sin(a) * 4; if (at(x, y) !== STONE || at(x + 16, y) !== STONE || at(x - 16, y) !== STONE || at(x, y + 16) !== STONE) break; p.push([x, y]); } return p; };
    const starts: P[] = [];
    for (let n = 0; n < 900; n++) {
      const x = r() * w, y = r() * h, down = 1.57 + (r() < 0.5 ? -1 : 1) * r() * 0.5; if (at(x, y) !== STONE || starts.some(([a, b]) => Math.hypot(a - x, b - y) < gap * (0.75 + r() * 0.5))) continue;
      const p = walk(x, y, down, 130 + r() * 230); if (p.length < 28) continue;
      const mid = p[p.length >> 1]; if (starts.some(([a, b]) => Math.hypot(a - mid[0], b - mid[1]) < gap * 0.6)) continue;
      starts.push(p[0], mid, p[p.length - 1]);
      const lines: [P[], number][] = [[p, W * (0.8 + r() * 0.4)]];
      for (let k = p.length > 60 ? 2 : r() < 0.7 ? 1 : 0, side = r() < 0.5 ? -1 : 1; k > 0; k--, side = -side) { const i = Math.floor(p.length * (0.28 + r() * 0.34)), q = p[i], e = p[i + 2], fork = walk(q[0], q[1], Math.atan2(e[1] - q[1], e[0] - q[0]) + side * (0.5 + r() * 0.25), 36 + r() * 46); if (fork.length > 7) lines.push([fork, W * 0.6]); }
      const s = r() * 6, shape = (k: number, plus: number) => lines.map(([l, m], i) => ribbon(l, (t) => (i ? Math.min(1, (1 - t) / 0.8) ** 0.8 : taper(t, 0.24, 0.45)) * (m * k * (0.86 + 0.14 * Math.sin(t * 9 + s)) + plus)));
      const a = shape(1, 2.4), b = shape(1, 0), c0 = shape(0.36, 0), all = lines.flatMap(([l]) => l), xs = all.map((q) => q[0]), ys = all.map((q) => q[1]);
      out.push({ x0: Math.min(...xs) - 12, y0: Math.min(...ys) - 12, x1: Math.max(...xs) + 12, y1: Math.max(...ys) + 12, draw: (c) => { for (const [set, f] of [[a, rim], [b, body], [c0, core]] as const) { c.fillStyle = f; for (const d of set) c.fill(d); } } });
      for (let i = 0; i < all.length; i += 5) taken.push([all[i][0], all[i][1], 11]);
    }
  }

  const ink = mix(skin.soil, '#120a18', 0.45), joint = mix(skin.rock, '#0c0818', 0.36), pebble = mix(skin.tone[0], '#000000', 0), light = skin.tone[1];
  const stone = (x: number, y: number, R: number) => { const a0 = r() * 6, p: P[] = Array.from({ length: 7 }, (_, i) => { const a = a0 + (i / 7) * 6.2832, q = R * (0.84 + r() * 0.3); return [Math.cos(a) * q, Math.sin(a) * q * 0.76]; }), d = new Path2D(); rounded(d, p, R * 0.3); put(x, y, R * 1.3, R * 1.1, (c) => { c.fillStyle = pebble; c.fill(d); c.save(); c.clip(d); c.translate(-R * 0.16, -R * 0.36); c.fillStyle = light; c.fill(d); c.restore(); c.strokeStyle = ink; c.lineWidth = Math.max(1.6, R * 0.16); c.stroke(d); }); };
  const plate = (x: number, y: number, W: number, H: number) => {
    const t = (r() - 0.4) * 0.14, base = (k: number) => (t > 0 ? mix(skin.rock, '#ffffff', t + k) : k ? mix(skin.rock, '#ffffff', k) : mix(skin.rock, '#0c0818', -t * 1.4)), k = () => (r() - 0.5) * 0.24, m = r() < 0.5 ? -1 : 1, d = new Path2D();
    rounded(d, ([[0.12 + k(), 0.08], [0.62 + k(), 0], [1, 0.34 + k()], [0.9, 0.82 + k() * 0.5], [0.4 + k(), 1], [0, 0.66 + k()]] as P[]).map(([a, b]) => [(a - 0.5) * W * m, (b - 0.5) * H] as P), 11);
    const face = base(0), top = base(0.13), low = mix(skin.rock, '#0c0818', 0.13);
    put(x, y, W * 0.56, H * 0.56 + 6, (c) => { c.globalAlpha = 0.55; c.fillStyle = joint; c.save(); c.translate(1.5, 4.5); c.fill(d); c.restore(); c.globalAlpha = 1; c.fillStyle = face; c.fill(d); c.save(); c.clip(d); c.fillStyle = low; c.beginPath(); c.moveTo(-W, H * 0.24); c.lineTo(W, H * 0.02); c.lineTo(W, H); c.lineTo(-W, H); c.fill();
      // the lit edge goes out towards the shade instead of stopping at it
      const fade = c.createLinearGradient(0, -H * 0.3, 0, H * 0.16); fade.addColorStop(0, top); fade.addColorStop(1, top.replace('rgb(', 'rgba(').replace(')', ',0)')); c.translate(2, 3.5); c.strokeStyle = fade; c.lineWidth = 6.5; c.stroke(d); c.restore(); });
  };
  const crack = (x: number, y: number, L: number) => { const p: P[] = [], m = r() < 0.5 ? -1 : 1, n = 5 + Math.floor(r() * 3); for (let i = 0; i <= n; i++) p.push([(i % 2 ? 1 : -1) * m * (3 + r() * 5) + (i / n - 0.5) * 12 * m, (i / n - 0.5) * L]); const a = ribbon(p, (t) => 2.3 * taper(t, 0.3, 0.6)), q = p[2], b = ribbon([q, [q[0] + 8 * m, q[1] + 5], [q[0] + 13 * m, q[1] + 14]], (t) => 1.5 * (1 - t)); put(x, y, 18, L * 0.55, (c) => { c.fillStyle = joint; c.fill(a); c.fill(b); }); };
  const reef = (x: number, y: number, R: number) => { const f = r() > 0.5 ? '#e79a86' : '#dd8a8a', s = r(); put(x, y, R, R, (c) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.fillStyle = '#a4534f'; for (let i = 0; i < 8; i++) { const a = i * 0.8976 + s, k = i < 7 ? R * 0.6 : 0; c.beginPath(); c.arc(Math.cos(a) * k, Math.sin(a) * k, R * (i < 7 ? 0.17 : 0.2), 0, 7); c.fill(); } }); };
  const extra: Record<NonNullable<Skin['extra']>, (x: number, y: number) => boolean> = {
    brick: (x, y) => { if (!fits(x, y, 18, 16, EARTH)) return false; const a = r() * 1.6 - 0.8; put(x, y, 15, 14, (c) => { c.rotate(a); c.beginPath(); c.roundRect(-11, -6, 22, 11, 2); c.fillStyle = '#b8553c'; c.fill(); c.fillStyle = '#d2745a'; c.fillRect(-9, -4.5, 18, 2.5); c.strokeStyle = '#4d2a26'; c.lineWidth = 2; c.stroke(); }); return true; },
    crater: (x, y) => { const R = 13 + r() * 17; if (!fits(x, y, R + 5, R * 0.62 + 5, EARTH)) return false; put(x, y, R, R * 0.7, (c) => { for (const [f, dx, dy, a, b] of [['#dde1ec', 0, 0, 1, 0.62], ['#8d94ae', 0, 0.06, 0.82, 0.48], ['#a3a9c0', 0.1, 0.16, 0.66, 0.34]] as const) { c.fillStyle = f; c.beginPath(); c.ellipse(dx * R, dy * R, a * R, b * R, 0, 0, 7); c.fill(); } }); return true; },
    vent: (x, y) => { if (!fits(x, y, 26, 18, EARTH)) return false; put(x, y, 23, 16, (c) => { c.beginPath(); c.roundRect(-21, -14, 42, 28, 5); c.fillStyle = '#33356e'; c.fill(); c.fillStyle = '#7680c6'; for (const k of [-7.5, 0, 7.5]) { c.beginPath(); c.roundRect(-15, k - 1.7, 30, 3.4, 1.7); c.fill(); } }); return true; },
    root: (x, y) => { const L = 45 + r() * 40, m = r() < 0.5 ? -1 : 1, b = (r() - 0.5) * 22; if (!fits(x, y, L * 0.5 + 6, 16, EARTH)) return false; const p: P[] = Array.from({ length: 15 }, (_, i) => { const t = i / 14; return [(t - 0.5) * L * m, Math.sin(t * 3.1) * b + Math.sin(t * 7) * 3]; }), q = p[6], f: P[] = Array.from({ length: 8 }, (_, i) => [q[0] + i * 2.8 * m, q[1] + 11 * Math.sin((i / 7) * 1.5)]), e = (k: number) => [ribbon(p, (t) => (1 - t) ** 0.6 * 4.4 * k * Math.min(1, t / 0.06 + 0.3)), ribbon(f, (t) => (1 - t) ** 0.7 * 3 * k)], o = e(1), i = e(0.48); put(x, y, L * 0.5 + 4, 18, (c) => { c.fillStyle = '#50301f'; for (const d of o) c.fill(d); c.fillStyle = '#a8714a'; for (const d of i) c.fill(d); }); return true; },
    shell: (x, y) => { if (!fits(x, y, 20, 18, EARTH)) return false; const a = r(), k = 0.75 + r() * 0.4, star = r() < 0.5; put(x, y, 20, 20, (c) => { c.scale(k, k); c.lineJoin = 'round'; c.lineWidth = 2.5; if (star) { c.rotate(a * 6.28); c.beginPath(); rounded(c, Array.from({ length: 10 }, (_, i) => { const q = i * 0.6283, R = i % 2 ? 7.5 : 18; return [Math.sin(q) * R, -Math.cos(q) * R] as P; }), 3); c.fillStyle = '#f0835c'; c.strokeStyle = '#a84f3c'; c.fill(); c.stroke(); } else { c.rotate(a * 2 - 1); c.beginPath(); c.moveTo(0, 10); c.lineTo(-14, -4); c.quadraticCurveTo(-10, -14, 0, -14); c.quadraticCurveTo(10, -14, 14, -4); c.closePath(); c.fillStyle = '#fff3de'; c.strokeStyle = '#b98558'; c.fill(); c.stroke(); c.beginPath(); for (const q of [-6, 0, 6]) { c.moveTo(0, 8); c.lineTo(q, -11); } c.lineWidth = 2; c.strokeStyle = '#e0b48a'; c.stroke(); } }); return true; },
  };
  const glint = (x: number, y: number) => { const L = 20 + r() * 22, a = ribbon([[L * 0.25, -L * 0.5], [0, 0], [-L * 0.25, L * 0.5]], (t) => 2.6 * taper(t, 0.4, 0.4)), b = ribbon([[L * 0.25 + 9, -L * 0.36], [4, L * 0.14]], (t) => 1.9 * taper(t, 0.4, 0.4) + 0.3); put(x, y, L * 0.3 + 12, L * 0.55, (c) => { c.fillStyle = '#f2fcff'; c.fill(a); c.fill(b); }); };

  /** The large finds that give the plain rock of a map its own face; few, wide apart, two or three flat tones. */
  const relic: Record<NonNullable<Skin['relic']>, (x: number, y: number) => void> = {
    // cooled lava sunk in the rock, close to its colour: the ends of columns seen from the front, broken steps of columns that go under, or a flat dome with an ember in it
    basalt: (x, y) => {
      const kind = Math.floor(r() * 3), R = 27 + r() * 13, t = (r() - 0.5) * 0.5, m = r() < 0.5 ? -1 : 1, v = Array.from({ length: 9 }, () => r()), tone = (c: string, k = 0.6) => mix(c, skin.rock, k), edge = tone('#1f141d', 0.45), body = tone('#75565f'), top = tone('#a07b80'), low = tone('#4d3641', 0.4); if (!fits(x, y, R * 1.4 + 6, R + 8, STONE)) return;
      put(x, y, R * 1.6, R * 1.35, (c) => { c.rotate(t); c.scale(m, 1);
        if (kind === 0) { const q = R * 0.4, hex = (a: number, b: number, k: number, f: string) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(a + Math.cos(i * 1.0472) * k, b + Math.sin(i * 1.0472) * k * 0.86); c.fill(); };
          for (const pass of [0, 1]) [[0, 0], [1.5, 0.75], [1.5, -0.75], [0, 1.5], [0, -1.5], [-1.5, 0.75], [-1.5, -0.75], [3, 0]].forEach(([a, b], i) => { if (i > 2 && v[i] < 0.3) return; const X = a * q - q * 0.6, Y = b * q; if (!pass) hex(X, Y, q + 2, edge); else { hex(X, Y, q - 1, i % 3 ? body : low); hex(X - 1, Y - 1.5, q * 0.62, i % 3 ? top : body); } });
        } else if (kind === 1) { const n = 5, W = R * 0.5, rise = [0.5, 0.95, 0.72, 0.35, 0.1]; for (let i = 0; i < n; i++) { const a = (i - n / 2) * W, h = R * (rise[i] * 1.1 + v[i] * 0.2), g = c.createLinearGradient(0, -h, 0, R * 0.7), f = i % 2 ? body : low; g.addColorStop(0, f); g.addColorStop(1, f.replace('rgb(', 'rgba(').replace(')', ',0)')); c.fillStyle = g; c.fillRect(a, -h, W + 0.5, h + R * 0.7); c.fillStyle = top; c.beginPath(); c.ellipse(a + W / 2, -h, W / 2, W * 0.2, 0, 0, 7); c.fill(); }
        } else { c.fillStyle = edge; c.beginPath(); c.ellipse(0, 0, R * 1.35, R * 0.62, 0, 0, 7); c.fill(); c.fillStyle = body; c.beginPath(); c.ellipse(0, -2, R * 1.25, R * 0.52, 0, 0, 7); c.fill(); c.fillStyle = low; c.beginPath(); c.ellipse(R * 0.1, R * 0.08, R, R * 0.34, 0, 0, 7); c.fill();
          c.lineCap = c.lineJoin = 'round'; for (const [f, w] of [['#a8452b', 4], ['#e08a4a', 1.5]] as const) { c.strokeStyle = tone(f, 0.25); c.lineWidth = w; c.beginPath(); c.moveTo(-R * 0.6, R * 0.1); c.lineTo(-R * 0.2, -R * 0.04); c.lineTo(R * 0.1, R * 0.16); c.lineTo(R * 0.62, R * 0.02); c.stroke(); } }
      }); },
    // a stone face of the old builders, or one of their square blocks with a spiral
    idol: (x, y) => { const face = r() < 0.55, R = face ? 27 + r() * 8 : 19 + r() * 6, t = (r() - 0.5) * 0.5; if (!fits(x, y, R * 1.25, R * 1.35, STONE)) return; put(x, y, R * 1.35, R * 1.45, (c) => { c.rotate(t); const k = R / 30; c.scale(k, k); const e = (f: string, a: number, b: number, w: number, h: number, q: number) => { c.fillStyle = f; c.beginPath(); c.roundRect(a, b, w, h, q); c.fill(); };
      if (face) { e('#26332e', -28, -35, 56, 70, 13); e('#7d917c', -25, -32, 50, 64, 11); e('#687c6b', 6, -32, 19, 64, 11); e('#9aac90', -25, -32, 50, 11, 5); for (const a of [-17, -5, 7]) e('#687c6b', a, -30, 7, 7, 1.5); e('#32423b', -19, -13, 14, 9, 2.5); e('#32423b', 5, -13, 14, 9, 2.5); e('#9aac90', -4, -12, 8, 20, 2.5); e('#687c6b', -7, 5, 14, 5, 2); e('#32423b', -15, 15, 30, 9, 2.5); for (const a of [-10, -3, 4]) e('#9aac90', a, 15, 5, 4, 1); }
      else { e('#26332e', -29, -29, 58, 58, 7); e('#74886f', -26, -26, 52, 52, 5); e('#93a58a', -26, -26, 52, 6, 3); c.strokeStyle = '#3c4d43'; c.lineWidth = 5.5; c.lineJoin = 'round'; c.beginPath(); for (const [a, b] of [[-15, 17], [-15, -13], [15, -13], [15, 15], [-3, 15], [-3, 0], [5, 0]]) c.lineTo(a, b); c.stroke(); } }); },
    // frozen water: a fan of clear crystals in a dark hollow
    crystal: (x, y) => { const R = 26 + r() * 14; if (!fits(x, y, R * 1.25, R + 6, STONE)) return; const rays = [-1.05, -0.55, -0.08, 0.42, 0.95].map((a) => [a + (r() - 0.5) * 0.16, R * (0.85 + r() * 0.5) * (1 - Math.abs(a) * 0.25)]); put(x, y, R * 1.35, R * 1.2, (c) => { c.fillStyle = '#4b5273'; c.beginPath(); c.ellipse(0, R * 0.12, R * 1.18, R * 0.86, 0, 0, 7); c.fill(); c.fillStyle = '#3b4162'; c.beginPath(); c.ellipse(0, R * 0.2, R * 1.02, R * 0.7, 0, 0, 7); c.fill();
      for (const i of [0, 4, 1, 3, 2]) { const [a, L] = rays[i], w = R * 0.17; c.save(); c.translate(a * R * 0.32, R * 0.62); c.rotate(a * 0.8); const g = (f: string, q: number[]) => { c.fillStyle = f; c.beginPath(); for (let k = 0; k < q.length; k += 2) c.lineTo(q[k], q[k + 1]); c.fill(); }; g('#2d5f8f', [-w - 2, 2, -w - 2, -L + w, 0, -L - 3, w + 2, -L + w, w + 2, 2]); g('#8fdcf2', [-w, 0, -w, -L + w * 1.2, 0, -L, 0, 0]); g('#55b2dc', [0, 0, 0, -L, w, -L + w * 1.2, w, 0]); g('#e0f9ff', [-w, -L + w * 1.2, 0, -L, 0, -L + w * 1.9]); c.restore(); } }); },
  };
  // --- the rest: darts thrown at random, large ones first, each keeps its distance from the others
  const n = (w * h) / 1000;
  const darts = (count: number, one: (x: number, y: number) => void) => { for (let i = 0; i < count; i++) one(r() * w, r() * h); };
  if (skin.extra) darts(n * 3, (x, y) => { if (at(x, y) === EARTH && free(x, y, 75)) extra[skin.extra!](x, y); });
  // first where they are seen: in the upper rock, above the controls
  if (skin.relic) for (let i = 0; i < w / 6; i++) { const x = r() * w; let y = 0; while (y < h && at(x, y) !== STONE) y += 12; y += 42 + r() * 36; if (at(x, y) === STONE && free(x, y, 128)) relic[skin.relic](x, y); }
  if (skin.relic) darts(n * 2.2, (x, y) => { if (at(x, y) === STONE && free(x, y, 118)) relic[skin.relic!](x, y); });
  darts(n * 0.9, (x, y) => { const W = 46 + r() ** 1.4 * 66, H = W * (skin.flat ?? 0.62) * (0.7 + r() * 0.4); if (at(x, y) === STONE && free(x, y, W * 0.5 + 30) && fits(x, y, W * 0.56 + 4, H * 0.56 + 8, STONE)) plate(x, y, W, H); });
  if (skin.reef) darts(n * 0.5, (x, y) => { const R = 10 + r() * 14; if (at(x, y) === STONE && free(x, y, R + 34) && fits(x, y, R + 5, R + 5, STONE)) reef(x, y, R); });
  darts(n * 0.35, (x, y) => { const L = 34 + r() * 30; if (at(x, y) === STONE && free(x, y, 52) && fits(x, y, 18, L * 0.6, STONE)) crack(x, y, L); });
  if (GROUND[map] !== 'NEON') for (const [lo, hi, m] of [[14, 20, 1.5], [9, 14, 1], [5.5, 9, 0.7]]) darts(n * m, (x, y) => { const R = lo + r() * (hi - lo); if (at(x, y) === EARTH && free(x, y, R + 44) && fits(x, y, R * 1.2, R * 0.9, EARTH)) stone(x, y, R); });
  darts(n * 0.9, (x, y) => { if (at(x, y) === FROST && free(x, y, 26) && fits(x, y, 14, 14, FROST)) glint(x, y); });
  return out;
}
