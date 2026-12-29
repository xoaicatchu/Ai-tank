import Phaser from 'phaser';
import { hexNum, THEMES, type SceneTheme } from '@tl/assets';
import type { MapId } from '@tl/shared';
import { sheet } from './art';

type C = CanvasRenderingContext2D;
const R = (a: number, b: number) => a + Math.random() * (b - a), ADD = Phaser.BlendModes.ADD, TAU = 6.283;
const ease = (k: number) => k * k * (3 - 2 * k);
/** Smooth one-dimensional noise, 0..1. */
const wave = (seed: number) => { const v = (i: number) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); }; return (x: number) => { const i = Math.floor(x), f = ease(x - i); return v(i) * (1 - f) + v(i + 1) * f; }; };

/** Small crisp shapes for the air: they share one texture, so the whole weather is one or two draw calls. */
const FRAMES: [string, number, number, (c: C) => void][] = [
  // a grain with a real edge; only its last pixel is smooth
  ['dot', 32, 32, (c) => blob(c, 16, [[0, 1], [0.78, 1], [0.94, 0]])],
  ['spark', 32, 32, (c) => { blob(c, 16, [[0, 0.5], [0.95, 0]]); c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 6, 0, TAU); c.fill(); }],
  ['flake', 32, 32, (c) => { c.strokeStyle = '#fff'; c.lineCap = 'round'; c.translate(16, 16); for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -13.5); c.stroke(); c.lineWidth = 2.2; c.beginPath(); c.moveTo(-4, -12); c.lineTo(0, -7.5); c.lineTo(4, -12); c.stroke(); } }],
  ['streak', 128, 6, (c) => { const g = c.createLinearGradient(0, 0, 128, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.9, '#fff'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 3); c.lineTo(118, 0.8); c.quadraticCurveTo(127, 3, 118, 5.2); c.closePath(); c.fill(); }],
  // two tones and a midrib
  ['leaf', 48, 28, (c) => { const half = (y: number, f: string) => { c.fillStyle = f; c.beginPath(); c.moveTo(1, 16); c.bezierCurveTo(14, y, 34, y + (y < 14 ? 3 : -1), 47, 12); c.quadraticCurveTo(24, 14, 1, 16); c.fill(); }; half(-4, '#fff'); half(31, '#a4a4a4'); c.strokeStyle = '#6a6a6a'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(1, 16); c.quadraticCurveTo(24, 14, 46, 12); c.stroke(); }],
  ['ash', 24, 24, (c) => { c.fillStyle = '#fff'; c.beginPath(); for (const [x, y] of [[3, 9], [9, 3], [15, 6], [21, 10], [17, 16], [11, 21], [6, 16]]) c.lineTo(x, y); c.fill(); c.fillStyle = '#9a9a9a'; c.beginPath(); for (const [x, y] of [[6, 16], [12, 12], [21, 10], [17, 16], [11, 21]]) c.lineTo(x, y); c.fill(); }],
  // a gliding bird from the side: near wing up with spread feathers, far wing behind it, head and tail
  ['bird', 96, 40, (c) => { const f = (col: string, p: number[]) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
    f('#8a8a8a', [50, 21, 60, 9, 76, 3, 92, 4, 84, 7, 90, 9, 80, 11, 84, 14, 72, 16, 60, 24]); f('#fff', [22, 25, 34, 19, 52, 18, 66, 21, 74, 24, 66, 27, 50, 30, 34, 28, 20, 31, 26, 27]); f('#d0d0d0', [54, 21, 44, 9, 28, 3, 10, 3, 18, 7, 9, 9, 20, 11, 14, 14, 27, 16, 36, 25, 46, 26]); }],
];
function blob(c: C, r: number, stops: [number, number][]) { const g = c.createRadialGradient(r, r, 0, r, r, r); for (const [k, a] of stops) g.addColorStop(k, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2); }
function perPixel(w: number, h: number, f: (x: number, y: number) => number) { return sheet(w, h, (c) => { const d = c.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = 255 * Phaser.Math.Clamp(f((x + 0.5) / w, (y + 0.5) / h), 0, 1); } c.putImageData(d, 0, 0); }); }

/** A forked bolt with a glow, painted once. */
function bolt(seed: number) {
  const n = wave(seed); let q = 0; const rn = () => n(q += 7.7);
  return sheet(160, 320, (c) => {
    const arm = (x: number, y: number, a: number, len: number, w: number) => {
      const pts = [[x, y]]; for (let i = 0; i < len; i++) { a += (rn() - 0.5) * 1.1; a = Phaser.Math.Clamp(a, 0.5, 2.6); x += Math.cos(a) * 13; y += Math.sin(a) * 13; pts.push([x, y]); if (rn() > 0.8 && w > 1) arm(x, y, a + (rn() > 0.5 ? 0.8 : -0.8), len * 0.4, w * 0.5); }
      for (const [lw, s, b] of [[w * 5, 'rgba(255,150,90,.22)', 7], [w * 2, 'rgba(255,205,170,.6)', 2.5], [w * 0.8, '#fff', 0]] as const) { c.filter = b ? `blur(${b}px)` : 'none'; c.strokeStyle = s; c.lineWidth = lw; c.lineJoin = c.lineCap = 'round'; c.beginPath(); pts.forEach(([a1, b1], i) => (i ? c.lineTo(a1, b1) : c.moveTo(a1, b1))); c.stroke(); }
    };
    arm(80, 8, 1.57, 22, 2.6);
  });
}

/** Painted once and kept for the next battle; only what this map shows is painted at all. */
const kept = new Map<string, HTMLCanvasElement>();
function keep(scene: Phaser.Scene, key: string, make: () => HTMLCanvasElement) { let o = kept.get(key); if (!o) kept.set(key, (o = make())); scene.textures.addCanvas(key, o); }
export function buildAir(scene: Phaser.Scene, map: MapId) {
  const T = scene.textures; if (T.exists('air')) return;
  const tex = T.createCanvas('air', 512, 128)!, c = tex.getContext(); let x = 1;
  for (const [k, w, h, draw] of FRAMES) { c.save(); c.translate(x, 0); draw(c); c.restore(); tex.add(k, 0, x, 0, w, h); x += w + 3; }
  tex.refresh();
  keep(scene, 'air-glow', () => perPixel(128, 128, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return d > 1 ? 0 : (1 - d) ** 2.4; }));
  if (THEMES[map].life.includes('lightning')) for (let i = 0; i < 3; i++) keep(scene, `air-bolt${i}`, () => bolt(i * 9 + 4));
}

/** One population of floating things. Speeds are world px per second, sizes shares of the frame. */
interface Kind { n: number; f: string; s: [number, number]; v: [number, number, number, number]; wind: number; sway: number; a: number; c: number[]; add?: boolean; spin?: number; face?: boolean; twinkle?: number }
const AIR: Record<SceneTheme['air'], Kind[]> = {
  pollen: [{ n: 16, f: 'dot', s: [0.05, 0.09], v: [-6, 6, -9, 4], wind: 2, sway: 16, a: 0.9, c: [0xfff6cf, 0xffe9a0], twinkle: 1.3 }, { n: 9, f: 'leaf', s: [0.15, 0.26], v: [-10, 10, 14, 34], wind: 7, sway: 34, a: 1, c: [0x9bc43d, 0xd9b04a, 0x79a835], spin: 1.6 }],
  sand: [{ n: 26, f: 'streak', s: [0.12, 0.3], v: [90, 260, -6, 14], wind: 34, sway: 4, a: 0.55, c: [0xffedc8, 0xf0c890], face: true }, { n: 16, f: 'dot', s: [0.04, 0.08], v: [20, 90, -8, 8], wind: 24, sway: 8, a: 0.9, c: [0xffe9bd, 0xc98f4c] }],
  snow: [{ n: 46, f: 'dot', s: [0.06, 0.12], v: [-10, 10, 42, 78], wind: 7, sway: 14, a: 0.95, c: [0xffffff, 0xdfefff] }, { n: 14, f: 'flake', s: [0.16, 0.26], v: [-10, 10, 40, 66], wind: 7, sway: 18, a: 1, c: [0xffffff], spin: 0.5 }],
  embers: [{ n: 26, f: 'spark', s: [0.12, 0.24], v: [-10, 14, -74, -22], wind: 6, sway: 20, a: 1, c: [0xffb14a, 0xff7a26, 0xffd98a], add: true, twinkle: 3.2 }, { n: 20, f: 'ash', s: [0.12, 0.26], v: [-12, 12, 16, 40], wind: 6, sway: 24, a: 0.9, c: [0x6d5a58, 0x4a3d40, 0x8d7770], spin: 1.2 }],
  smog: [{ n: 22, f: 'ash', s: [0.1, 0.22], v: [-10, 12, 12, 32], wind: 6, sway: 22, a: 0.9, c: [0x4b4644, 0x716864], spin: 1.1 }, { n: 10, f: 'spark', s: [0.1, 0.2], v: [-6, 12, -46, -14], wind: 5, sway: 18, a: 0.95, c: [0xffb060, 0xff8436], add: true, twinkle: 2.6 }],
  dust: [{ n: 16, f: 'dot', s: [0.03, 0.06], v: [-3, 3, -3, 3], wind: 0, sway: 6, a: 0.8, c: [0xdfe8ff, 0xffffff], twinkle: 0.8 }],
  jungle: [{ n: 12, f: 'spark', s: [0.1, 0.18], v: [-8, 8, -10, 8], wind: 2, sway: 22, a: 0.95, c: [0xf4ff9a, 0xffe98a], twinkle: 1.6 }, { n: 12, f: 'leaf', s: [0.16, 0.3], v: [-10, 10, 16, 36], wind: 7, sway: 34, a: 1, c: [0x4fae4a, 0x8fd24e, 0xd9c04a], spin: 1.6 }],
  spray: [{ n: 18, f: 'dot', s: [0.04, 0.08], v: [20, 80, -10, 8], wind: 22, sway: 10, a: 0.9, c: [0xffffff, 0xd8fbff] }, { n: 10, f: 'streak', s: [0.12, 0.26], v: [110, 240, -5, 8], wind: 30, sway: 5, a: 0.5, c: [0xffffff], face: true }],
  petals: [{ n: 34, f: 'leaf', s: [0.2, 0.34], v: [-8, 14, 16, 38], wind: 9, sway: 36, a: 1, c: [0xffb3d0, 0xffd6e6, 0xff8fb8, 0xffffff], spin: 1.5 }],
  rain: [{ n: 30, f: 'streak', s: [0.1, 0.2], v: [26, 60, 520, 700], wind: 14, sway: 0, a: 0.4, c: [0xaebcff, 0x8fe9ff], face: true }, { n: 9, f: 'spark', s: [0.1, 0.18], v: [-8, 8, -20, -6], wind: 3, sway: 20, a: 0.9, c: [0x4fe9ff, 0xff7ad2], add: true, twinkle: 1.8 }],
};
interface Mote { img: Phaser.GameObjects.Image; k: Kind; x: number; y: number; vx: number; vy: number; d: number; s: number; ph: number }
/** H is the part of the view that the sky fills; an upright phone has its controls below. */
interface View { W: number; H: number; z: number; mx: number; my: number; wind: number; dt: number; t: number }

/**
 * What floats between the viewer and the hills. A fixed set of sprites wraps around the view instead of being born and
 * dying; each has its own depth, so the air slides past at different speeds when the camera moves.
 */
export class Air {
  private motes: Mote[] = [];
  constructor(scene: Phaser.Scene, map: MapId, density: number) {
    for (const k of AIR[THEMES[map].air]) for (let i = 0, n = Math.max(1, Math.round(k.n * density)); i < n; i++) {
      const d = 0.55 + 0.7 * ((i + 0.5) / n), c = k.c[i % k.c.length];
      const img = scene.add.image(0, 0, 'air', k.f).setTint(c).setDepth(d > 1 ? 10 : -0.5); if (k.add) img.setBlendMode(ADD);
      this.motes.push({ img, k, x: R(0, 9e3), y: R(0, 9e3), vx: R(k.v[0], k.v[1]), vy: R(k.v[2], k.v[3]), d, s: R(k.s[0], k.s[1]) * d, ph: R(0, TAU) });
    }
  }
  lite() { this.motes = this.motes.filter((m, i) => i % 3 === 0 || (m.img.destroy(), false)); }
  update({ W, H, z, mx, my, wind, dt, t }: View) {
    const w = W / z + 260, h = H / z + 260, dir = wind < 0 ? -1 : 1, u = Math.max(0.75, H / z / 900);
    for (const m of this.motes) {
      const k = m.k, vx = (k.face ? dir * m.vx : m.vx) + wind * k.wind; m.x += vx * m.d * dt; m.y += m.vy * m.d * dt;
      const sw = Math.sin(t * 0.9 + m.ph) * k.sway, x = ((((m.x - mx * m.d + sw) % w) + w) % w) - w / 2, y = ((((m.y - my * m.d) % h) + h) % h) - h / 2;
      m.img.setPosition(mx + x, my + y).setScale(m.s * u).setAlpha(k.twinkle ? k.a * (0.45 + 0.55 * Math.sin(t * k.twinkle * (1 + m.d) + m.ph * 9)) : k.a);
      if (k.spin) m.img.setRotation(t * k.spin * (m.ph - 3) * 0.4 + m.ph).setScale(m.s * u, m.s * u * (0.35 + 0.65 * Math.abs(Math.cos(t * k.spin + m.ph))));
      else if (k.face) m.img.setRotation(Math.atan2(m.vy, vx));
    }
  }
}

type Place = (img: Phaser.GameObjects.Image, sx: number, sy: number, scx: number, scy?: number) => void;
/** Where a point of a scenery picture is on the screen now: x and y are shares of the picture. */
export type Locate = (layer: number, x: number, y: number) => { x: number; y: number };

/** The quiet things that happen far away: birds, lightning, a meteor, lamps. All of it stays behind the play layer. */
export class Atmosphere {
  private birds: { img: Phaser.GameObjects.Image; x: number; y: number; v: number; ph: number; s: number }[] = []; private flock = 0;
  private lamps: { img: Phaser.GameObjects.Image; ph: number }[] = [];
  private bolt: Phaser.GameObjects.Image | null = null; private flash: Phaser.GameObjects.Image | null = null; private boltAt = 3; private boltAge = 9; private bx = 0;
  private star: Phaser.GameObjects.Image | null = null; private starAt = 5; private starAge = 9; private sx = 0; private sy = 0;
  private th: SceneTheme;
  constructor(scene: Phaser.Scene, map: MapId, private calm: number) {
    const th = (this.th = THEMES[map]), has = (l: SceneTheme['life'][number]) => th.life.includes(l), add = (key: string, depth: number, tint: number) => scene.add.image(0, 0, key).setDepth(depth).setTint(tint).setBlendMode(ADD);
    if (has('birds') || has('vultures')) for (let i = 0; i < (has('birds') ? 7 : 3); i++) this.birds.push({ img: scene.add.image(0, 0, 'air', 'bird').setDepth(-28).setTint(has('birds') ? 0x33414f : 0x3a2a22), x: has('birds') ? -i * 0.02 - Math.random() * 0.012 : i * 2.1, y: (i % 3) * 0.018 + Math.random() * 0.02, v: R(0.9, 1.1), ph: R(0, TAU), s: R(0.7, 1.1) });
    if (has('lightning')) { this.flash = add('air-glow', -37.5, 0xff9c6a).setVisible(false); this.bolt = add('air-bolt0', -37.4, 0xffffff).setVisible(false); }
    if (has('meteor')) this.star = scene.add.image(0, 0, 'air', 'streak').setBlendMode(ADD).setDepth(-38).setVisible(false);
    for (const l of th.lamps ?? []) this.lamps.push({ img: add('air-glow', -39.5 + l.layer * 5, hexNum(l.color)), ph: R(0, 9) });
  }
  update(v: View, place: Place, at: Locate) {
    const { W, H, t, dt, wind } = v, th = this.th, n = (f: number, p: number) => Math.sin(t * f + p) * 0.5 + Math.sin(t * f * 2.3 + p * 3) * 0.3 + Math.sin(t * f * 5.1 + p) * 0.2;
    if (th.life.includes('birds')) {
      this.flock += dt * (0.018 + wind * 0.0004); if (this.flock > 1.35) this.flock = -0.6;
      for (const b of this.birds) { const y = 0.24 + b.y + 0.05 * Math.sin(this.flock * 5) + 0.006 * Math.sin(t + b.ph), g = Math.sin(t * 0.5 + b.ph) > 0.35 ? 0.75 : Math.sin(t * 9 * b.v + b.ph); place(b.img, W * (this.flock + b.x), H * y, (H / 768) * 0.13 * b.s, (H / 768) * 0.13 * b.s * (0.3 + 0.7 * g)); }
    } else for (const b of this.birds) { const a = t * 0.16 * b.v + b.x, c = Math.cos(a); place(b.img, W * 0.62 + c * H * (0.2 + b.y * 3), H * (0.22 + b.y) + Math.sin(a) * H * 0.045, (H / 768) * 0.19 * b.s * (0.75 + 0.25 * Math.abs(Math.sin(a))), (H / 768) * 0.19 * b.s * (0.8 + 0.12 * Math.sin(t * 2 + b.ph))); b.img.setRotation(-c * 0.25); }
    if (this.bolt && this.flash) {
      if ((this.boltAt -= dt) < 0) { this.boltAt = R(6, 14); this.boltAge = 0; this.bx = R(-0.06, 0.06); this.bolt.setTexture(`air-bolt${Math.floor(R(0, 3))}`).setFlipX(Math.random() < 0.5).setRotation(R(-0.5, 0.5)); }
      this.boltAge += dt; const a = this.boltAge, k = a < 0.6 ? (a < 0.07 ? 1 : a < 0.13 ? 0.2 : a < 0.2 ? 0.9 : Math.max(0, 1 - (a - 0.2) / 0.4) ** 2 * 0.8) * this.calm : 0, p = at(0, th.sun.x + this.bx, th.sun.y - 0.24);
      this.flash.setVisible(k > 0.01).setAlpha(k * 0.6); this.bolt.setVisible(k > 0.05 && a < 0.42).setAlpha(k); if (k) { place(this.flash, p.x, p.y, (H * 0.9) / 128, (H * 0.6) / 128); place(this.bolt, p.x, p.y, (H * 0.3) / 320); }
    }
    if (this.star) {
      if ((this.starAt -= dt) < 0) { this.starAt = R(7, 16); this.starAge = 0; this.sx = R(0.15, 0.7); this.sy = R(0.05, 0.22); this.star.setRotation(R(0.25, 0.6)); }
      const a = (this.starAge += dt) / 0.8, r = this.star.rotation; this.star.setVisible(a < 1); if (a < 1) { place(this.star, W * this.sx + Math.cos(r) * a * H * 0.42, H * this.sy + Math.sin(r) * a * H * 0.42, (H / 768) * 1.1 * Math.sin(a * 3.14), H / 768 * 0.55); this.star.setAlpha(Math.sin(a * 3.14)); }
    }
    this.lamps.forEach(({ img, ph }, i) => { const l = th.lamps![i], p = at(l.layer, l.x, l.y), on = l.kind === 'fire' ? 0.75 + 0.25 * n(5, ph) : l.kind === 'pulse' ? 0.65 + 0.35 * Math.sin(t * 0.9 + ph) : (t * 0.6 + ph) % 1 < 0.16 ? 1 : 0.06; place(img, p.x, p.y, (H * l.r * 2) / 128); img.setAlpha(on * (l.kind === 'blink' ? 1 : 0.6)); });
  }
}
