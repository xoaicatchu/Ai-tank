import Phaser from 'phaser';
import { hexNum, THEMES } from '@tl/assets';
import { WEAPONS, type MapId, type WeaponId } from '@tl/shared';
import type { ZoneState } from '@tl/protocol';
import { Particles, type PDef } from './particles';
import { CLIPS, type ClipName } from './textures';

const R = (a: number, b: number) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
/** towards white (k > 0) or black (k < 0) */
const shade = (c: number, k: number) => { const f = (v: number) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)); return (f(c >> 16) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
interface FlashOpt { rot?: number; vr?: number; sy?: number; delay?: number; z?: number; hold?: number }
interface Flash { img: Phaser.GameObjects.Image; age: number; life: number; s0: number; s1: number; a: number; active: boolean; vr: number; sy: number; delay: number; hold: number }
interface ClipOpt { delay?: number; tint?: number; rot?: number; flip?: boolean; z?: number; rise?: number; sy?: number; blend?: boolean; foot?: boolean; pace?: number; a?: number; grow?: number }
interface Clip { img: Phaser.GameObjects.Image; next: Phaser.GameObjects.Image | null; name: ClipName; age: number; life: number; s: number; delay: number; rise: number; sy: number; a: number; pace: number; grow: number; on: boolean }
interface Bolt { x0: number; y0: number; x1: number; y1: number; pts: number[][]; age: number; life: number; w: number; color: number; re: number; rough: number }
interface Hole { x: number; y: number; r: number; until: number; age: number; swirl: Phaser.GameObjects.Image; far: Phaser.GameObjects.Image; core: Phaser.GameObjects.Image; back: Phaser.GameObjects.Image }
/** A burning or smoking lump that draws its own trail through the air. */
interface Comet { x: number; y: number; vx: number; vy: number; g: number; age: number; life: number; kind: CometKind; s: number; left: number }
type CometKind = 'fire' | 'soil' | 'ember' | 'void' | 'ice';
/** Pictures a blast may use at once; when all are busy the oldest is taken over. */
const MAX_CLIPS = 34, MAX_COMETS = 30, MAX_FLASHES = 60;

export interface FxOptions { density: number; max: number; flash: number; distort: boolean }

/** Layered effects. Each weapon composes its own mix rather than recolouring one explosion. */
export class Fx {
  readonly p: Particles;
  private flashes: Flash[] = [];
  private clips: Clip[] = [];
  private bolts: Bolt[] = [];
  private holes: Hole[] = [];
  private comets: Comet[] = [];
  private waves: { x: number; y: number; r: number; age: number; life: number }[] = [];
  private portals: { x: number; y: number; age: number; life: number; a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; back: Phaser.GameObjects.Image }[] = [];
  private storms: { x: number; y: number; age: number; life: number }[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  private soil: number; private soilDark: number; private soilLight: number;
  private stop = 0; private wall = 0; private kick = 0;
  time = 0;
  shake: (power: number) => void = () => {};
  constructor(private scene: Phaser.Scene, private map: MapId, public o: FxOptions, private solid: (x: number, y: number) => boolean) {
    this.p = new Particles(scene, o.max, solid);
    this.gfx = scene.add.graphics().setDepth(13).setBlendMode(Phaser.BlendModes.ADD);
    const t = THEMES[map].terrain; this.soil = hexNum(t.soil); this.soilDark = hexNum(t.rock); this.soilLight = shade(this.soil, 0.28);
  }
  /** Low quality and slow devices get the main layers only. */
  private get rich() { return this.o.density > 0.45; }
  private n(k: number) { const v = k * this.o.density; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  private many(k: number, f: (i: number) => PDef) { for (let i = 0, n = this.n(k); i < n; i++) this.p.emit(f(i)); }

  /** Steps down for a slow device; what is beyond the new limit goes away for good. */
  tune(density: number, max: number) { this.o.density = density; this.o.distort = false; this.p.limit(max); }

  // ------------------------------------------------ building blocks
  flash(x: number, y: number, size: number, color: number, life = 0.25, alpha = 1, frame = 'fx-glow', grow = 1.25, q: FlashOpt = {}) {
    let f = this.flashes.find((e) => !e.active);
    if (!f && this.flashes.length < MAX_FLASHES) { f = { img: this.scene.add.image(0, 0, 'fx').setBlendMode(Phaser.BlendModes.ADD) } as Flash; this.flashes.push(f); }
    f ??= this.flashes.reduce((a, b) => (b.age / b.life > a.age / a.life ? b : a));
    f.img.setFrame(frame).setPosition(x, y).setTint(color).setVisible(!q.delay).setRotation(q.rot ?? 0).setDepth(q.z ?? 12);
    const w = f.img.frame.width, sy = q.sy ?? 1;
    Object.assign(f, { age: 0, life, s0: (size * 2) / w, s1: (size * 2 * grow) / w, a: alpha * this.o.flash, active: true, vr: q.vr ?? 0, sy, delay: q.delay ?? 0, hold: q.hold ?? 0 });
    f.img.setScale(f.s0, f.s0 * sy).setAlpha(f.a);
  }
  /** Plays a rendered sheet: size is the width of its cell in the world. */
  private clip(name: ClipName, x: number, y: number, size: number, life: number, q: ClipOpt = {}) {
    let b = this.clips.find((e) => !e.on);
    if (!b && this.clips.length < MAX_CLIPS) { b = { img: this.scene.add.image(0, 0, 'boom'), next: null } as unknown as Clip; this.clips.push(b); }
    b ??= this.clips.reduce((a, c) => (c.age / c.life > a.age / a.life ? c : a));
    if (q.blend && !b.next) b.next = this.scene.add.image(0, 0, 'boom');
    b.next?.setVisible(false);
    const flip = q.flip ?? Math.random() < 0.5;
    for (const i of q.blend ? [b.img, b.next!] : [b.img]) i.setTexture(name, `${name}-0`).setOrigin(0.5, q.foot ? 0.97 : 0.5).setPosition(x, y).setTint(q.tint ?? 0xffffff).setRotation(q.rot ?? 0).setFlipX(flip).setDepth(q.z ?? 11).setVisible(false).setAlpha(1);
    Object.assign(b, { name, age: 0, life, s: size / CLIPS[name][1], delay: q.delay ?? 0, rise: q.rise ?? 0, sy: q.sy ?? 1, a: q.a ?? 1, pace: q.pace ?? 1, grow: q.grow ?? 0.14, on: true });
    if (!q.blend && b.next) { b.next.destroy(); b.next = null; }
  }
  /** The rendered fireball: white hot, then rolling orange and black, then torn smoke. */
  boom(x: number, y: number, r: number, life = 1.15, delay = 0, tint = 0xffffff, z = 11) { this.clip('boom', x, y, r * 3, life, { delay, tint, z, rot: R(-0.35, 0.35), rise: r * 0.3, pace: 0.86 }); }
  /** Earth thrown up in fingers; stands on (x, y). */
  private dirt(x: number, y: number, r: number, life = 1.5, tint = this.soilLight, z = 10, sy = 1, delay = 0.03) { this.clip('dirt', x, y, r * 3.1, life, { delay, tint, z, sy, foot: true, pace: 0.8, grow: 0.05 }); }
  ring(x: number, y: number, size: number, color: number, life = 0.45, alpha = 0.8, sy = 1, delay = 0) { this.flash(x, y, size * 0.12, color, life, alpha * 0.72, 'fx-shock', 8.6, { rot: sy === 1 ? R(0, TAU) : 0, sy, delay }); }
  /** A dark, coloured breath behind pure light. Without it blue or violet light on a bright sky turns plain white. */
  private veil(x: number, y: number, size: number, color: number, life: number, a = 0.8) { for (const k of [1, 0.6]) this.p.emit({ frame: 'fx-glow', x, y, life, s0: (size * k) / 40, s1: (size * k) / 30, a0: a, a1: 0, c0: color, z: 10.4 }); }
  private zap(x: number, y: number, size: number, color: number, life: number, delay = 0) { this.flash(x, y, size * 0.15, color, life, 1, 'fx-zap', 7.2, { rot: R(0, TAU), vr: R(-3, 3), delay, hold: 0.35 }); }
  private star(x: number, y: number, size: number, color: number, life = 0.13) { this.flash(x, y, size * 0.7, color, life, 1, 'fx-burst', 1.6, { rot: R(0, TAU) }); }
  /** Glowing, cracked ground that cools down after the blast. */
  private scorch(x: number, y: number, r: number, color = 0xff6a1a, life = 2.4) { this.flash(x, y + r * 0.3, r, color, life, 0.85, 'fx-crack', 1.04, { sy: 0.42, rot: 0, hold: 0.25, z: 9 }); }
  private smoke(x: number, y: number, r: number, k: number, c0: number, c1: number, life = 2.2, up = 46, a0 = 0.7, q: { delay?: number; lit?: number; z?: number } = {}) {
    this.many(k, (i) => { const t = R(0, TAU), d = Math.sqrt(Math.random()) * r * 0.55; return { frame: i % 2 ? 'fx-smoke1' : 'fx-smoke2', x: x + Math.cos(t) * d, y: y + Math.sin(t) * d * 0.7, vx: Math.cos(t) * r * 0.55, vy: Math.sin(t) * r * 0.3 - R(up * 0.5, up * 1.4), drag: 1.5, wind: 2.6, life: R(0.65, 1.25) * life, delay: q.delay ? R(0.3, 1) * q.delay : 0, s0: r / 130, s1: (r / 60) * R(0.75, 1.25), a0, a1: 0, fadeIn: 0.14, rot: R(0, 6), vr: R(-0.4, 0.4), c0: q.lit ?? c0, c1: q.lit ? c0 : c1, cp: q.lit ? 3.5 : 1, z: q.z ?? 11 }; });
  }
  /** Tongues of pure light, tinted: plasma, violet and teal blasts. */
  private plasma(x: number, y: number, r: number, k: number, c0: number, c1: number, life = 0.55) {
    this.many(k, () => { const t = R(0, TAU), v = R(0.3, 1.6) * r; return { frame: 'fx-fire', x: x + Math.cos(t) * r * 0.2, y: y + Math.sin(t) * r * 0.2, vx: Math.cos(t) * v, vy: Math.sin(t) * v - r * 0.3, drag: 3, life: R(0.6, 1.25) * life, s0: r / 150, s1: (r / 62) * R(0.7, 1.2), a0: 0.85, a1: 0, rot: R(0, 6), vr: R(-1.5, 1.5), c0, c1, cp: 1.6, add: true }; });
  }
  private sparks(x: number, y: number, r: number, k: number, c0: number, c1: number, up = 0.4) {
    this.many(k, () => { const t = R(0, TAU), v = R(1.5, 7.5) * r * R(0.6, 1); return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - r * up * 5, g: 520, drag: 1.1, life: R(0.3, 1.1), s0: R(0.35, 0.85), s1: 0.08, sy: 0.75, face: true, c0, c1, add: true, bounce: true }; });
  }
  /** Slow glowing ash that hangs in the air after the fire is gone. */
  private embers(x: number, y: number, r: number, k: number, c0 = 0xffc46b, c1 = 0xff3a00) {
    this.many(k, () => ({ frame: 'fx-core', x: x + R(-r, r) * 0.8, y: y + R(-r, r * 0.3) * 0.7, vx: R(-26, 26), vy: -R(14, 95), drag: 0.5, wind: 4, delay: R(0, 0.5), life: R(0.9, 2.8), s0: R(0.05, 0.11), s1: 0.02, a0: 1, a1: 0.1, c0, c1, add: true }));
  }
  /** Rendered lumps. kind: earth is tinted with the soil of the map. */
  debris(x: number, y: number, r: number, k: number, c = this.soil, kind: 'earth' | 'metal' = 'earth') {
    this.many(k, (i) => { const t = R(-2.75, -0.39), v = R(1.6, 6) * Math.sqrt(r) * 8.5, big = Math.random() ** 2.2; return { frame: `${kind}-${(Math.random() * 8) | 0}`, x: x + R(-r, r) * 0.4, y: y - 4, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 560, life: R(1.1, 2.4), s0: 0.05 + big * 0.24 * Math.min(1.5, Math.sqrt(r / 40)), s1: 0.05 + big * 0.18, a0: 1, a1: 0.5, rot: R(0, 6), vr: R(-11, 11), c0: kind === 'metal' ? 0xffffff : shade(i % 3 ? c : this.soilDark, 0.12), bounce: true }; });
  }
  private dust(x: number, y: number, r: number, k: number, a0 = 0.5, c = this.soilLight) {
    this.many(k, (i) => { const s = i % 2 ? 1 : -1; return { frame: 'fx-smoke1', x: x + s * R(0, r * 0.4), y: y + R(-6, 4), vx: s * R(0.7, 2.6) * r, vy: -R(4, 34), drag: 2.2, wind: 2, life: R(0.8, 1.9), s0: r / 170, s1: (r / 60) * R(0.8, 1.3), sy: 0.7, a0: a0 * 0.8, a1: 0, rot: R(-0.6, 0.6), vr: s * R(0.1, 0.7), c0: c, c1: c }; });
  }
  private comet(x: number, y: number, k: number, kind: CometKind, v0: number, v1: number, g = 420, s = 1, spread = 1.15) {
    if (!this.rich) return;
    for (let i = this.n(k); i > 0 && this.comets.length < MAX_COMETS; i--) { const t = -Math.PI / 2 + R(-spread, spread), v = R(v0, v1); this.comets.push({ x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g, age: 0, life: R(0.7, 1.5), kind, s: s * R(0.6, 1.25), left: 0 }); }
  }
  private hitStop(sec: number) { this.stop = Math.max(this.stop, sec); }
  private wave(x: number, y: number, r: number, life: number) { if (this.o.distort) this.waves.push({ x, y, r, age: 0, life }); }
  /** Lightning by halving: every middle point is pushed aside by less than the one before. */
  private zigzag(x0: number, y0: number, x1: number, y1: number, rough: number) {
    let p: number[][] = [[x0, y0], [x1, y1]], l = Math.hypot(x1 - x0, y1 - y0);
    for (let d = l * rough; l > 16 && p.length < 90; d *= 0.54, l /= 2) { const q: number[][] = [p[0]]; for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i], k = Math.hypot(bx - ax, by - ay) || 1, o = R(-d, d); q.push([(ax + bx) / 2 - ((by - ay) / k) * o, (ay + by) / 2 + ((bx - ax) / k) * o], p[i]); } p = q; }
    return p;
  }
  bolt(x0: number, y0: number, x1: number, y1: number, w: number, color: number, life = 0.28, rough = 0.16) {
    if (this.bolts.length > 90) return;
    const pts = this.zigzag(x0, y0, x1, y1, rough), add = (a: number, b: number, c: number, d: number, q: number[][], wd: number, lf: number, r: number) => this.bolts.push({ x0: a, y0: b, x1: c, y1: d, pts: q, age: 0, life: lf, w: wd, color, re: R(0.03, 0.07), rough: r });
    add(x0, y0, x1, y1, pts, w, life, rough);
    if (w > 2) for (let i = this.rich ? 3 : 1; i > 0; i--) { const q = pts[Math.floor(R(0.15, 0.8) * (pts.length - 1))], l = Math.hypot(x1 - x0, y1 - y0) * R(0.16, 0.36), t = Math.atan2(y1 - y0, x1 - x0) + R(-0.9, 0.9), ex = q[0] + Math.cos(t) * l, ey = q[1] + Math.sin(t) * l; add(q[0], q[1], ex, ey, this.zigzag(q[0], q[1], ex, ey, 0.2), w * 0.42, life * R(0.5, 0.8), 0.2); }
  }

  // ------------------------------------------------ firing
  muzzle(x: number, y: number, ang: number, w: WeaponId) {
    const d = WEAPONS[w], big = d.projectile.radius / 5, c = hexNum(d.colors[0]), c1 = hexNum(d.colors[1]), cx = Math.cos(ang), cy = Math.sin(ang), cold = ['ICE', 'EMP', 'LIGHTNING', 'BLACK_HOLE', 'BOUNCE', 'POISON'].includes(w);
    this.flash(x + cx * 14, y + cy * 14, 110 * big, cold ? c : 0xffc27a, 0.16, 0.95); this.flash(x + cx * 8, y + cy * 8, 40 * big, 0xffffff, 0.08); this.star(x + cx * 10, y + cy * 10, 44 * big, cold ? c : 0xffe3b0, 0.09);
    if (cold) this.many(12, () => { const t = ang + R(-0.16, 0.16), v = R(60, 460) * big; return { frame: 'fx-fire', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, drag: 5, life: R(0.14, 0.34), s0: 0.12, s1: 0.42 * big, a0: 0.9 * this.o.flash, c0: shade(c, 0.5), c1, rot: R(0, 6), add: true }; });
    else {
      this.p.emit({ frame: 'fx-muzzle', x: x - cx * 5, y: y - cy * 5, life: 0.22, s0: 0.8 * big, s1: 1.1 * big, a0: 1, a1: 0.7, rot: ang, ox: 0, z: 12 });
      if (this.rich) for (const s of [-1, 1]) this.p.emit({ frame: 'fx-muzzle', x: x - cx * 3, y: y - cy * 3, life: 0.15, s0: 0.3 * big, s1: 0.5 * big, a0: 0.95, a1: 0.3, rot: ang + s * 1.35, ox: 0, z: 11.5 });
    }
    // the gas shoots out, stops and drifts away with the wind
    this.many(13 * big, () => { const t = ang + R(-0.22, 0.22), v = R(30, 420) * big; return { frame: Math.random() < 0.5 ? 'fx-smoke1' : 'fx-smoke2', x: x + cx * 6, y: y + cy * 6, vx: Math.cos(t) * v, vy: Math.sin(t) * v - 6, drag: 4, wind: 2.5, delay: R(0, 0.06), life: R(0.6, 1.7), s0: 0.1, s1: R(0.3, 0.6) * big, a0: 0.5, fadeIn: 0.05, c0: cold ? shade(c, 0.55) : 0xffc890, c1: cold ? 0x9aa4ae : 0xa7a29c, cp: 4, rot: R(0, 6), vr: R(-0.8, 0.8) }; });
    this.many(16, () => { const t = ang + R(-0.3, 0.3), v = R(200, 900); return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 300, drag: 1.5, life: R(0.12, 0.45), s0: R(0.3, 0.6), s1: 0.1, sy: 0.7, face: true, c0: cold ? 0xffffff : 0xfff0c0, c1, add: true }; });
  }

  // ------------------------------------------------ trails, called every frame of flight
  trail(v: string, x: number, y: number, vx: number, vy: number, dt: number) {
    const per = (rate: number, f: () => PDef) => { const k = rate * dt * Math.min(1, this.o.density + 0.25); for (let i = Math.floor(k + Math.random()); i > 0; i--) { const q = Math.random(); const d = f(); d.x -= vx * dt * q; d.y -= vy * dt * q; this.p.emit(d); } };
    const puff = (rate: number, c0: number, c1: number, s = 0.2, life = 0.9, a = 0.42, lit?: number) => per(rate * 1.6, () => ({ frame: Math.random() < 0.5 ? 'fx-smoke1' : 'fx-smoke2', x, y, vx: R(-5, 5) + vx * 0.05, vy: R(-9, 3) + vy * 0.05, wind: 3, life: R(0.7, 1.15) * life, s0: s * 0.7, s1: s * R(1.3, 1.8), a0: a * 0.72, c0: lit ?? c0, c1: lit ? c0 : c1, cp: lit ? 5 : 1, rot: R(0, 6), vr: R(-0.6, 0.6), z: 7.5 }));
    const glow = (rate: number, c0: number, c1: number, s = 0.3, life = 0.3) => per(rate, () => ({ frame: 'fx-fire', x, y, vx: R(-16, 16) + vx * 0.06, vy: R(-16, 16) + vy * 0.06, life: R(0.6, 1.2) * life, s0: s, s1: s * 0.3, a0: 0.8, c0, c1, cp: 1.5, add: true, rot: R(0, 6), z: 7.6 }));
    /** the light the shell carries with it */
    const halo = (size: number, c: number, a = 0.6) => this.p.emit({ frame: 'fx-glow', x, y, life: Math.max(0.034, dt * 1.6), s0: size / 64, s1: size / 64, a0: a * R(0.8, 1), a1: a, c0: c, add: true, z: 7.7 });
    /** a thin bright line where the shell cuts through the air */
    const streak = (rate: number, c0: number, c1: number, s = 0.5, life = 0.22) => per(rate, () => ({ frame: 'fx-spark', x, y, vx: vx * 0.12, vy: vy * 0.12, life, s0: s, s1: s * 0.5, sy: 1.1, face: true, a0: 0.8, c0, c1, add: true, z: 7.6 }));
    const drops = (rate: number, c0: number, c1: number, g = 300) => per(rate, () => ({ frame: 'fx-spark', x, y, vx: R(-90, 90) + vx * 0.15, vy: R(-110, 30) + vy * 0.15, g, life: R(0.3, 0.8), s0: R(0.2, 0.5), s1: 0.08, sy: 0.7, face: true, c0, c1, add: true }));
    switch (v) {
      case 'shell': puff(54, 0xe9e4da, 0xa9a49c, 0.17, 0.9, 0.42, 0xffd9a0); streak(40, 0xffd9a0, 0xff7a1c, 0.55, 0.16); halo(26, 0xffb060, 0.5); break;
      case 'fly': puff(60, 0xffffff, 0xbcd3ea, 0.3, 1.1, 0.5); break;
      case 'heavy': puff(74, 0x55504d, 0x2c2a2a, 0.36, 1.6, 0.62, 0xff9a4a); glow(56, 0xffb357, 0xc22a05, 0.24); drops(18, 0xffc46b, 0xc22a05); halo(46, 0xff7a2a, 0.6); break;
      case 'dart': streak(110, 0xfff0a0, 0xff8a1c, 0.8, 0.26); halo(24, 0xffd84d, 0.7); break;
      case 'canister': puff(44, 0xd8c98f, 0x8c7d4e, 0.2); halo(22, 0xffd166, 0.35); break;
      case 'bomblet': puff(26, 0xc9b79c, 0x8a7a66, 0.12, 0.5); streak(24, 0xffd166, 0xe85d04, 0.3, 0.14); break;
      case 'napalm': glow(120, 0xffd36b, 0xe02a00, 0.3, 0.45); puff(50, 0x2e2623, 0x181414, 0.32, 1.5, 0.6, 0xff7a2a); drops(34, 0xffd36b, 0xe02a00, 500); halo(58, 0xff6a14, 0.75); break;
      case 'ice': per(80, () => ({ frame: 'fx-flake', x: x + R(-5, 5), y: y + R(-5, 5), vx: R(-20, 20), vy: R(0, 40), life: R(0.4, 1), s0: R(0.2, 0.55), s1: 0.05, c0: 0xffffff, c1: 0x6fd6ff, add: true })); puff(36, 0xe3faff, 0xa8dff2, 0.24, 1.1, 0.4); halo(38, 0x7fdcff, 0.6); break;
      case 'emp': if (Math.random() < dt * 40) this.bolt(x, y, x + R(-30, 30), y + R(-30, 30), 1.5, 0x8fdcff, 0.12, 0.3); glow(50, 0xaee9ff, 0x2f4fe0, 0.22); halo(44, 0x4aa8ff, 0.7); break;
      case 'drill': puff(50, 0xc2a57c, 0x8a7356, 0.19); streak(30, 0xffe0b0, 0xc27a30, 0.4, 0.14); break;
      case 'bounce': glow(60, 0xb6ffd9, 0x12a08e, 0.2); streak(50, 0xd8ffe8, 0x18b89c, 0.6, 0.2); halo(38, 0x3fe0b8, 0.65); break;
      case 'void': per(90, () => { const t = R(0, TAU), d = R(16, 30); return { frame: 'fx-spark', x: x + Math.cos(t) * d, y: y + Math.sin(t) * d, vx: -Math.cos(t) * 62 - Math.sin(t) * 40, vy: -Math.sin(t) * 62 + Math.cos(t) * 40, life: 0.38, s0: 0.28, s1: 0.05, sy: 0.7, face: true, c0: 0xf0d0ff, c1: 0x7b2cbf, add: true }; }); glow(40, 0xb060ff, 0x3a0a6a, 0.3, 0.5); puff(26, 0x3a2450, 0x1a0e28, 0.24, 1, 0.5); halo(48, 0x9a40ff, 0.6); break;
      case 'nuke': puff(96, 0xd9d4c2, 0x77736a, 0.46, 2.2, 0.6, 0xffc070); glow(80, 0xfff0a8, 0xff5400, 0.38, 0.36); drops(30, 0xfff0b0, 0xff5400); halo(80, 0xffa030, 0.8); break;
      case 'flare': glow(80, 0xffb3c4, 0xef1f4d, 0.28, 0.45); puff(56, 0xff7f9c, 0xa8445f, 0.28, 2, 0.55); drops(40, 0xffd0da, 0xef1f4d); halo(70, 0xff2f5c, 0.8); break;
      case 'bomb': puff(16, 0xcfd3d9, 0x8b9099, 0.12, 0.5); break;
      case 'spark': glow(64, 0xffffff, 0x3f83ff, 0.24); if (Math.random() < dt * 26) this.bolt(x, y, x + R(-38, 38), y + R(-38, 38), 1.4, 0xd6ebff, 0.1, 0.3); halo(50, 0x7fb4ff, 0.75); break;
      case 'gas': puff(40, 0xc4ea62, 0x86ad3a, 0.36, 1.7, 0.34); drops(16, 0xd8ff7a, 0x5fa315, 400); halo(30, 0x9ae62e, 0.35); break;
      case 'beacon': glow(60, 0xffc46b, 0x9d0208, 0.26); drops(30, 0xffd9a0, 0xd62800); halo(56, 0xff5a1f, 0.8); break;
      case 'meteor': glow(170, 0xffe08a, 0xd62800, 0.72, 0.5); puff(90, 0x3a2620, 0x1a1315, 0.7, 2, 0.66, 0xff7a2a); drops(56, 0xffd27a, 0xff4d00); halo(120, 0xff7a1f, 0.85); break;
      // the turret that a wreck throws into the air
      case 'wreck': puff(46, 0x37312f, 0x171518, 0.34, 1.9, 0.7, 0xff8a3a); glow(60, 0xffc66b, 0xd63000, 0.22, 0.34); halo(44, 0xff7a2a, 0.5); break;
    }
  }

  // ------------------------------------------------ impacts
  explode(w: WeaponId, x: number, y: number, r: number) {
    const [a, b] = WEAPONS[w].colors.map(hexNum), thin = this.map === 'MOON_BASE' ? 0.5 : 1;
    this.kick = Math.min(1, r / 110); if (r >= 90) this.hitStop(Math.min(0.09, r / 1900));
    switch (w) {
      case 'ICE': {
        // no fire at all: a white blast of cold, crystals shoot out of the ground, mist creeps away
        this.flash(x, y, r * 2.6, 0x9fe8ff, 0.42); this.star(x, y, r * 1.5, 0xdffaff); this.ring(x, y, r * 1.7, 0xe0fbff, 0.5); 
        const m = this.rich ? 11 : 6;
        for (let i = 0; i < m; i++) { const q = (i / (m - 1)) * 2 - 1 + R(-0.06, 0.06), h = (1 - Math.abs(q) * 0.55) * R(0.75, 1.15), px = x + q * r * 0.85; let py = y - 26; while (py < y + 60 && !this.solid(px, py)) py += 4; this.p.emit({ frame: `ice-${4 + (i % 4)}`, x: px, y: py + 5, oy: 0.98, life: R(1.7, 2.3), delay: Math.abs(q) * 0.11, s0: 0.1, s1: (r / 82) * h, a0: 0.96, a1: 0, rot: q * 0.62, pop: true, z: 11.4 + Math.random() * 0.3 }); }
        this.many(30, (i) => { const t = R(-2.9, -0.24), v = R(90, 460); return { frame: `ice-${i % 4}`, x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 520, life: R(0.7, 1.7), s0: R(0.06, 0.3), s1: 0.06, a0: 0.95, a1: 0.2, rot: R(0, 6), vr: R(-9, 9), bounce: true }; });
        this.smoke(x, y - 4, r * 0.95, 9, 0xffffff, 0xd4f1fc, 1.9, 26, 0.6, { z: 10.8 }); this.dust(x, y + 6, r * 1.25, 18, 0.6, 0xf2fcff); this.comet(x, y, 5, 'ice', 200, 460);
        this.many(34, () => ({ frame: 'fx-flake', x: x + R(-r, r), y: y - R(0, r), vx: R(-50, 50), vy: R(-70, 20), g: 26, wind: 4, life: R(0.9, 2.4), s0: R(0.12, 0.4), s1: 0.05, c0: 0xffffff, c1: 0x8fe0ff, add: true })); break;
      }
      case 'EMP':
        // no smoke, no earth: a ball of current that jumps outwards
        this.veil(x, y, 230, 0x0a1a6a, 0.95); this.flash(x, y, r * 1.5, 0x2a6cff, 0.5, 0.8); this.flash(x, y, r * 0.5, 0xffffff, 0.12); this.star(x, y, r * 0.8, 0x8fc8ff);
        this.zap(x, y, 190, 0x6fc4ff, 0.75); this.zap(x, y, 125, 0xbfe4ff, 0.45, 0.06); this.zap(x, y, 230, 0x4a62ff, 0.95, 0.14);
        for (let i = 0, m = this.rich ? 12 : 6; i < m; i++) { const t = (i / m) * TAU + R(-0.2, 0.2), d = R(80, 180); this.bolt(x, y, x + Math.cos(t) * d, y + Math.sin(t) * d * 0.8, 2.6, i % 3 ? 0x8fd2ff : 0x7a7dff, R(0.25, 0.6)); }
        this.plasma(x, y, r * 0.55, 8, 0x7fc0ff, 0x1f3fe0, 0.6); this.sparks(x, y, r * 0.6, 34, 0xffffff, 0x4f7bff); this.embers(x, y, r * 0.9, 16, 0xd6efff, 0x3f6bff); break;
      case 'BLACK_HOLE':
        this.veil(x, y, r * 2, 0x1a0540, 1.3, 0.85); this.flash(x, y, r * 2.2, 0x8a30f0, 0.55, 0.8); this.flash(x, y, r * 0.8, 0xffffff, 0.12); this.star(x, y, r * 1.4, 0xc890ff, 0.16); this.ring(x, y, r * 2.4, 0xd9a6ff, 0.7, 1); this.ring(x, y, r * 3, 0x7b2cbf, 1.1, 0.8, 0.28, 0.05); this.wave(x, y, r * 3.4, 0.8);
        this.flash(x, y, r * 0.4, 0xb14dff, 0.9, 0.9, 'fx-swirl', 4.6, { vr: -5 }); this.plasma(x, y, r * 1.05, 20, 0xc27aff, 0x4a10b0, 0.95); this.smoke(x, y, r * 1.1, 14, 0x4e3a66, 0x2a1c3c, 2.2, 60, 0.5, { lit: 0xb06aff, delay: 0.35, z: 10.6 });
        this.dirt(x, y + 14, r * 0.95, 1.6, shade(this.soilDark, 0.1)); this.comet(x, y, 9, 'void', 260, 620); this.sparks(x, y, r * 0.8, 46, 0xffffff, 0x9d4edd, 0.2); this.debris(x, y, r * 0.6, 26); this.scorch(x, y + 10, r * 1.1, 0x9d4edd, 2.6); break;
      case 'NUKE': this.nuke(x, y, r); break;
      case 'NAPALM': {
        // low and wide: the fuel runs along the ground, burns for long and gives black smoke
        this.flash(x, y, r * 3, 0xff8a2a, 0.55); this.star(x, y, r * 1.2, 0xffe0a0); this.ring(x, y, r * 1.5, 0xffb060, 0.4, 0.5);
        this.boom(x, y - r * 0.25, r * 1.25, 1.55); this.boom(x - r * 0.95, y - r * 0.05, r * 0.85, 1.35, 0.09); this.boom(x + r * 0.95, y - r * 0.05, r * 0.85, 1.35, 0.13); if (this.rich) { this.boom(x - r * 1.55, y, r * 0.55, 1.1, 0.22); this.boom(x + r * 1.55, y, r * 0.55, 1.1, 0.26); }
        this.many(20, (i) => ({ frame: 'fx-flame', x: x + R(-1.5, 1.5) * r, y: y + 8, oy: 0.95, wind: 1, life: R(0.9, 2), delay: R(0.15, 0.5), s0: R(0.4, 0.9), s1: R(0.3, 0.6), a0: 1, a1: 0, fadeIn: 0.12, sy: R(0.9, 1.3), z: i % 2 ? 10.8 : 11.6 }));
        this.comet(x, y, 12, 'fire', 170, 420, 560, 1, 1.3); this.smoke(x - r * 0.5, y - 20, r * 0.95, 11, 0x2f2826, 0x1a1718, 3.6, 120, 0.66, { lit: 0xff8a3a, delay: 1.1, z: 10.6 }); this.smoke(x + r * 0.6, y - 20, r * 0.85, 10, 0x38302d, 0x1a1718, 3.2, 95, 0.6, { lit: 0xff8a3a, delay: 1.4, z: 10.6 }); this.embers(x, y, r * 1.5, 40); this.scorch(x, y, r * 1.7, 0xff5a10, 3.2); break;
      }
      case 'POISON':
        // soft and slow: it does not burst, it pours out
        this.flash(x, y, r * 1.4, 0x9ae62e, 0.4, 0.6); this.ring(x, y, r * 1.6, 0xb8f04a, 0.7, 0.45, 0.6);
        this.many(20, (i) => { const q = i % 2 ? 1 : -1; return { frame: i % 3 ? 'fx-smoke1' : 'fx-smoke2', x: x + R(-r, r) * 0.3, y: y - R(0, 14), vx: q * R(10, 175), vy: -R(0, 34), drag: 1.3, wind: 1.6, life: R(2.2, 4), delay: R(0, 0.35), s0: 0.5, s1: R(1.3, 2.1), sy: 0.62, a0: 0.4, a1: 0, fadeIn: 0.25, rot: R(-0.5, 0.5), vr: q * R(0.05, 0.25), c0: 0xe4ff8a, c1: 0x9cc43a }; });
        this.smoke(x, y - 12, r * 0.95, 7, 0xeaff9e, 0xa6cc4a, 2.4, 80, 0.42, { delay: 0.4 }); this.sparks(x, y, r * 0.5, 22, 0xe6ffa0, 0x7fbf2a, 0.8);
        this.many(26, () => ({ frame: 'fx-core', x: x + R(-r, r) * 0.7, y: y + R(-8, 4), vx: R(-20, 20), vy: -R(20, 90), life: R(0.8, 2.2), delay: R(0, 0.9), s0: R(0.05, 0.16), s1: 0.03, a0: 0.8, a1: 0.2, c0: 0xe6ffa0, c1: 0x6fbf1f, add: true })); break;
      case 'LIGHTNING':
        this.veil(x, y, r * 1.8, 0x0c1a50, 0.5, 0.6); this.flash(x, y, r * 2, 0x6fa4ff, 0.3, 0.85); this.star(x, y, r * 1.5, 0xdcebff, 0.14); this.ring(x, y, r * 1.3, 0xbfdcff, 0.26, 0.7); this.sparks(x, y, r * 0.95, 40, 0xffffff, 0x60a5fa, 0.8); this.dirt(x, y + 4, r * 0.62, 1); this.debris(x, y, r * 0.4, 9); this.dust(x, y, r, 6, 0.35);
        for (let i = 0; i < 5; i++) this.bolt(x, y - 4, x + R(-1.4, 1.4) * r, y + R(-0.5, 0.25) * r, 1.8, 0x9fcaff, R(0.2, 0.45), 0.24); this.scorch(x, y, r * 1.1, 0x5f9bff, 1.5); break;
      case 'DRILL':
        // the charge sits deep: hardly any fire, a tower of earth and rock
        this.flash(x, y, r * 2, 0xffb060, 0.22, 0.8); this.dirt(x, y + r * 0.35, r * 1.45, 2, this.soilLight, 11.3, 1.25, 0.02); this.dirt(x, y + r * 0.35, r * 1.2, 1.7, shade(this.soilDark, 0.15), 10, 1.55, 0.05); this.boom(x, y, r * 0.8, 1, 0, 0xffffff, 10.5);
        this.debris(x, y, r * 1.1, 64); this.comet(x, y, 11, 'soil', 320, 640, 560, 1.2, 0.7); this.dust(x, y, r * 1.5, 28, 0.72); this.smoke(x, y, r, 12, this.soilLight, this.soilDark, 2.6, 70, 0.55, { delay: 0.6 }); break;
      case 'BOUNCE':
        this.veil(x, y, r * 1.6, 0x003c38, 0.8, 0.75); this.flash(x, y, r * 1.8, 0x1fcfa8, 0.36, 0.8); this.star(x, y, r * 1.2, 0xa0ffe0, 0.13); this.ring(x, y, r * 1.5, 0x7ff0d8, 0.4, 1); this.ring(x, y, r * 2, 0x2ec4b6, 0.6, 0.7, 1, 0.08); this.plasma(x, y, r * 0.95, 16, 0x8affd0, 0x0a9a84, 0.65); this.sparks(x, y, r, 52, 0xf4ffe6, 0x2ec4b6);
        this.dirt(x, y + 10, r * 0.8, 1.2, this.soilLight); this.debris(x, y, r * 0.7, 14); this.smoke(x, y, r, 9, 0x9ab8ae, 0x5c6a65, 1.9, 46, 0.5, { delay: 0.3, z: 10.6 }); this.embers(x, y, r, 14, 0xd8ffe8, 0x18b89c); break;
      default: {
        const big = r / 62, dark = w === 'HEAVY' || w === 'METEOR', small = r < 58, bomb = w === 'AIR_STRIKE';
        // 1 light, 2 pressure, 3 fire, 4 earth and splinters, 5 smoke, embers and a glowing hole
        this.flash(x, y, r * 3.1, dark ? 0xff8a3a : 0xffb45e, dark ? 0.5 : 0.34); this.flash(x, y, r, 0xffffff, 0.09); this.star(x, y, r * (w === 'TRIPLE' ? 2 : 1.4), w === 'TRIPLE' ? 0xfff3a0 : 0xffeccb);
        this.ring(x, y, r * 1.55, dark ? 0xffc89a : 0xfff0d8, 0.28, 0.5); if (dark) this.ring(x, y + 6, r * 2.3, this.soilLight, 0.6, 0.5, 0.24, 0.03);
        this.dirt(x, y + r * 0.3, r * (bomb ? 1.25 : dark ? 1.15 : 0.95), dark ? 1.8 : 1.35, this.soilLight, 10, bomb ? 1.3 : 1);
        this.boom(x, y - r * 0.12, r * 1.1, dark ? 1.6 : small ? 0.85 : 1.15, 0, w === 'METEOR' ? 0xffd2b8 : 0xffffff);
        if (big > 0.9 && this.rich) { this.boom(x - r * 0.62, y + r * 0.02, r * 0.6, dark ? 1.25 : 0.95, 0.07, 0xffffff, 10.8); this.boom(x + r * 0.58, y - r * 0.12, r * 0.68, dark ? 1.35 : 1.05, 0.11, 0xffffff, 11.2); if (dark) this.boom(x + R(-0.2, 0.2) * r, y - r * 0.8, r * 0.7, 1.4, 0.2); }
        this.sparks(x, y, r * 0.8, (small ? 16 : 24) * big, 0xfff1c4, w === 'TRIPLE' ? 0xffb300 : a); this.debris(x, y + r * 0.2, r * 0.8, 18 * big * thin + 5); if (!small) this.comet(x, y, (dark ? 8 : 4) * big, dark ? 'fire' : 'soil', 240, 540);
        this.dust(x, y + r * 0.2, r, 9 * big, 0.45); this.smoke(x, y - r * 0.25, r * 0.95, 9 * big, dark ? 0x46403e : 0x8d867f, dark ? 0x1d1b1e : 0x66625e, dark ? 3.2 : 2.1, 58, 0.62, { lit: 0xffa45a, delay: dark ? 0.7 : 0.45, z: 10.7 });
        this.embers(x, y, r * 0.9, 12 * big, 0xffd28a, b); this.scorch(x, y + r * 0.25, r * 0.95, 0xff6a1a, dark ? 3 : 1.9);
        if (w === 'METEOR') { this.comet(x, y, 9, 'ember', 200, 560, 560, 1.2); this.wave(x, y, r * 2.6, 0.5); }
      }
    }
  }
  private nuke(x: number, y: number, r: number) {
    this.hitStop(0.07); this.kick = 1;
    // a second sun, then the cloud
    this.flash(x, y, r * 2.8, 0xffe6bd, 0.3, 0.7, 'fx-glow', 1.15); this.flash(x, y, r * 2.8, 0xff9a3a, 2.4, 0.42, 'fx-glow', 1.15, { hold: 0.1 }); this.star(x, y, r * 1.9, 0xffe9c0, 0.26);
    this.ring(x, y, r * 2.4, 0xffffff, 0.7, 1); this.ring(x, y + 20, r * 4.2, 0xffe0b0, 1.5, 0.75, 0.2, 0.05); this.ring(x, y, r * 3.6, 0xffc890, 1.5, 0.5, 1, 0.12); this.wave(x, y, r * 3.6, 1);
    this.clip('mush', x, y + 34, r * 2.1, 4.8, { blend: true, foot: true, pace: 0.82, grow: 0.12, z: 11.4 });
    this.dirt(x, y + 40, r * 1.15, 1.9, this.soilLight, 10.6, 0.5, 0);
    if (this.rich) for (const [k, d] of [[-0.75, 0.12], [0.7, 0.2], [-1.05, 0.34], [1.1, 0.4]]) this.boom(x + k * r, y + 8, r * 0.3, 1.5, d, 0xffffff, 10.95);
    // the pressure front rolls over the ground
    this.many(70, (i) => { const s = i % 2 ? 1 : -1; return { frame: i % 3 ? 'fx-smoke1' : 'fx-smoke2', x: x + s * R(20, 90), y: y - R(-14, 22), vx: s * R(170, 760), vy: -R(0, 34), drag: 1.35, delay: R(0, 0.25), life: R(1.6, 4), s0: 0.45, s1: R(1.2, 2.3), sy: 0.8, a0: 0.62, c0: 0xffc890, c1: shade(this.soilDark, 0.25), cp: 3, rot: R(0, 6), vr: s * R(0.2, 0.9), z: 11.5 }; });
    this.smoke(x, y - r * 0.2, r * 0.6, 12, 0x968c84, 0x7a736d, 3.6, 40, 0.4, { delay: 3.2, z: 11.3 });
    this.comet(x, y, 16, 'fire', 320, 820, 420, 1.7, 1.25); this.debris(x, y, r * 0.8, 70); this.sparks(x, y, r * 0.55, 60, 0xffffff, 0xff7a00); this.embers(x, y - r * 0.4, r * 1.4, 70); this.scorch(x, y + 40, r * 0.95, 0xff5a10, 5);
  }
  split(x: number, y: number) { this.flash(x, y, 90, 0xffc05a, 0.22); this.star(x, y, 60, 0xfff0c0); this.ring(x, y, 60, 0xffe0a0, 0.3); this.boom(x, y, 24, 0.6); this.sparks(x, y, 26, 20, 0xfff3b0, 0xe85d04); this.debris(x, y, 12, 5, this.soil, 'metal'); }
  mark(x: number, y: number, color: number) { this.flash(x, y, 90, color, 0.9, 0.9); this.flash(x, y, 80, color, 1.1, 0.8, 'fx-ring', 0.4); this.flash(x, y, 40, color, 0.7, 0.9, 'fx-ring', 1.9); this.star(x, y, 40, 0xffffff, 0.2); }
  bounce(x: number, y: number, nx: number, ny: number) { this.flash(x, y, 56, 0x8bffd6, 0.2); this.ring(x, y, 44, 0xc1fba4, 0.26, 0.9); this.dust(x, y, 22, 6, 0.45); this.many(22, () => { const t = Math.atan2(ny, nx) + R(-1, 1), v = R(80, 460); return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 500, life: R(0.2, 0.6), s0: R(0.3, 0.6), s1: 0.1, sy: 0.7, face: true, c0: 0xffffff, c1: 0x3fe0b8, add: true }; }); }
  drill(x: number, y: number, dx: number, dy: number, dt: number) {
    if (Math.random() < dt * 60) this.many(2.6, (i) => ({ frame: `earth-${i % 8}`, x, y, vx: -dx * R(60, 300) + R(-70, 70), vy: -dy * R(60, 300) - R(30, 200), g: 560, life: R(0.5, 1.3), s0: R(0.05, 0.16), s1: 0.05, a0: 1, a1: 0.4, rot: R(0, 6), vr: R(-12, 12), c0: shade(this.soil, 0.12) }));
    if (Math.random() < dt * 40) this.dust(x, y, 26, 1.5, 0.55);
    if (Math.random() < dt * 45) this.sparks(x, y, 22, 2, 0xffffff, 0xffa53a, 0.1);
  }
  arcs(x: number, y: number, targets: { x: number; y: number }[]) { for (const t of targets) { for (let i = 0; i < 4; i++) this.bolt(x, y, t.x + R(-10, 10), t.y + R(-8, 8), 3, i % 2 ? 0xbfe6ff : 0x5aa8ff, 0.25 + i * 0.14, 0.13); this.flash(t.x, t.y, 70, 0x6fc0ff, 0.6); this.sparks(t.x, t.y, 26, 12, 0xffffff, 0x4f7bff); } }
  strike(x: number, y0: number, y: number) { this.bolt(x + R(-30, 30), y0, x, y, 6, 0xa9ccff, 0.42, 0.09); this.bolt(x + R(-30, 30), y0, x, y, 3, 0x6f9dff, 0.55, 0.12); this.veil(x, (y0 + y) / 2, 260, 0x101c48, 0.6, 0.45); this.flash(x, (y0 + y) / 2, 340, 0x5f8cff, 0.2, 0.4); this.flash(x, y0, 190, 0xa9c8ff, 0.3, 0.7, 'fx-glow', 1.3, { sy: 0.5 }); this.kick = Math.max(this.kick, 0.5); }
  pulse(x: number, y: number, r: number) { this.zap(x, y, r, 0x7fe3ff, 0.7); this.ring(x, y, r, 0xffffff, 0.45, 0.9); this.flash(x, y, r * 1.2, 0x3fb4ff, 0.4); for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU; this.bolt(x, y, x + Math.cos(t) * r * 0.9, y + Math.sin(t) * r * 0.6, 2.4, 0x8fdcff, 0.4); } }
  storm(x: number, y: number, life: number) { this.storms.push({ x, y, age: 0, life }); }
  portal(x: number, y: number, life: number) { const mk = (tint: number) => this.scene.add.image(x, y, 'fx', 'fx-swirl').setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(0); // the dark mouth keeps the fire readable on a bright sky
    const back = this.scene.add.image(x, y, 'fx', 'fx-core').setDepth(3.9).setTint(0x2a0803).setScale(0); this.portals.push({ x, y, age: 0, life, back, a: mk(0xffa030), b: mk(0xff3c00) }); }
  hole(x: number, y: number, r: number, life: number) {
    const mk = (f: string, z: number) => this.scene.add.image(x, y, 'fx', f).setDepth(z).setScale(0), sw = (z: number, c: number) => mk('fx-swirl', z).setBlendMode(Phaser.BlendModes.ADD).setTint(c);
    this.holes.push({ x, y, r, until: life, age: 0, back: mk('fx-core', 8.8).setTint(0x12042e), far: sw(8.9, 0x5a2ad0), swirl: sw(9, 0xc98aff), core: mk('fx-hole', 10) }); this.flash(x, y, r * 0.6, 0xb566ff, 0.5); this.ring(x, y, r * 0.8, 0xd9a6ff, 0.5);
  }
  /** What bends the picture now: the strongest gravity lens (k > 0) or a pressure front (k < 0). */
  lens(): { x: number; y: number; r: number; k: number } | null {
    const h = this.holes[0]; if (h) return { x: h.x, y: h.y, r: h.r * 0.9, k: Math.min(1, h.age * 3) * Math.min(1, (h.until - h.age) * 6) };
    const v = this.waves[0]; if (!v) return null; const t = v.age / v.life; return { x: v.x, y: v.y, r: Math.max(4, v.r * (1 - (1 - t) ** 2)), k: -(1 - t) };
  }
  /** Where the camera stands while the ground shakes: one hard knock down, then two uneven swings that die out. Unit size. */
  sway() { const t = this.wall, k = this.kick; return { x: Math.sin(t * 61) * 0.62 + Math.sin(t * 37 + 1.3) * 0.38, y: Math.cos(t * 53) * 0.5 + Math.sin(t * 31 + 0.4) * 0.35 + k * 0.9 }; }

  // ------------------------------------------------ tanks
  hit(x: number, y: number) { this.star(x, y, 34, 0xfff1cf, 0.1); this.sparks(x, y, 36, 18, 0xffffff, 0xffa53a); this.flash(x, y, 60, 0xffc27a, 0.18); this.debris(x, y, 14, 4, this.soil, 'metal'); }
  destroyed(x: number, y: number, paint: number) {
    // the ammunition goes up: jet of flame through the turret ring, the turret flies (TankView), then the hull burns out
    this.hitStop(0.08); this.kick = 1; y -= 14;
    this.flash(x, y, 260, 0xffa04a, 0.5); this.flash(x, y, 90, 0xffffff, 0.12); this.star(x, y, 130, 0xfff0d0, 0.16); this.ring(x, y, 170, 0xffe0b8, 0.42, 0.9); this.ring(x, y + 14, 230, this.soilLight, 0.6, 0.55, 0.22, 0.03); this.wave(x, y, 260, 0.5);
    this.boom(x, y - 14, 84, 1.7); this.boom(x + R(-34, 34), y - 62, 58, 1.5, 0.14, 0xffffff, 11.2); if (this.rich) { this.boom(x - 40, y + 4, 40, 1.2, 0.32); this.boom(x + 36, y - 6, 46, 1.2, 0.5); this.boom(x + R(-16, 16), y - 24, 50, 1.3, 0.85); }
    this.flash(x + 36, y - 6, 110, 0xffa04a, 0.3, 0.8, 'fx-glow', 1.2, { delay: 0.5 }); this.flash(x, y - 24, 120, 0xffa04a, 0.3, 0.8, 'fx-glow', 1.2, { delay: 0.85 });
    this.many(9, () => ({ frame: 'fx-flame', x: x + R(-9, 9), y: y + 6, oy: 0.95, delay: R(0, 0.35), life: R(0.5, 1.1), s0: R(0.8, 1.1), s1: R(0.5, 0.7), sy: R(1.2, 1.7), a0: 1, a1: 0, fadeIn: 0.05, z: 10.9 }));
    this.dirt(x, y + 18, 58, 1.5); this.sparks(x, y, 74, 54, 0xfff1c4, 0xff7a1c, 1); this.debris(x, y, 60, 22, this.soil, 'metal'); this.comet(x, y, 11, 'fire', 260, 620, 560, 1.1); this.embers(x, y - 20, 80, 44); this.scorch(x, y + 16, 90, 0xff6a1a, 3.4);
    this.smoke(x, y - 20, 84, 24, 0x332d2b, 0x141214, 4, 105, 0.85, { lit: 0xff8a3a, delay: 0.9, z: 10.6 });
    // splinters in the colour of the player
    this.many(12, () => ({ frame: `metal-${[0, 1, 6][(Math.random() * 3) | 0]}`, x: x + R(-20, 20), y: y - 6, vx: R(-340, 340), vy: -R(160, 540), g: 620, life: R(1.4, 2.8), s0: R(0.12, 0.26), s1: 0.12, a0: 1, a1: 0.3, rot: R(0, 6), vr: R(-12, 12), c0: shade(paint, 0.45), bounce: true }));
  }
  wreck(x: number, y: number, dt: number) {
    if (Math.random() < dt * 8) this.smoke(x + R(-12, 12), y - 22, 24, 1.3, 0x37302e, 0x171518, 3, 62, 0.62, { lit: 0xc46a3a });
    if (Math.random() < dt * 5.5) this.many(1.3, () => ({ frame: 'fx-flame', x: x + R(-15, 15), y: y - 8, oy: 0.95, life: R(0.5, 1.1), s0: R(0.2, 0.42), s1: R(0.15, 0.3), a0: 0.95, a1: 0, fadeIn: 0.12 }));
    if (Math.random() < dt * 5) this.embers(x, y - 24, 16, 1); if (Math.random() < dt * 9) this.many(1, () => ({ frame: 'fx-glow', x, y: y - 16, life: 0.2, s0: 0.9, s1: 0.9, a0: 0.24, a1: 0, c0: 0xff7a2a, add: true }));
  }
  damaged(x: number, y: number, bad: number, dt: number) { if (Math.random() < dt * 12 * bad) this.smoke(x, y - 24, 16, 1.2, 0x3a3534, 0x1a181a, 2, 60, 0.55 * bad + 0.15); if (bad > 0.6 && Math.random() < dt * 3) this.sparks(x + R(-14, 14), y - 18, 12, 6, 0xffffff, 0xffa020); if (bad > 0.8 && Math.random() < dt * 4) this.many(1, () => ({ frame: 'fx-flame', x: x + R(-12, 8), y: y - 16, oy: 0.95, life: R(0.35, 0.7), s0: R(0.14, 0.24), s1: 0.12, a0: 0.9, fadeIn: 0.1 })); }
  exhaust(x: number, y: number, dir: number, moving: boolean, dt: number) { if (Math.random() < dt * (moving ? 22 : 3)) this.many(1.2, () => ({ frame: 'fx-smoke1', x: x - dir * 26, y: y - 20, vx: -dir * R(10, 44), vy: -R(8, 32), wind: 3, life: R(0.6, 1.3), s0: 0.05, s1: moving ? 0.26 : 0.14, a0: 0.34, c0: 0x8a8580, c1: 0x5a5755 })); }
  tracks(x: number, y: number, dir: number, dt: number) { if (Math.random() < dt * 40) this.many(1, () => ({ frame: 'fx-smoke1', x: x - dir * R(10, 28), y: y - 2, vx: -dir * R(10, 70), vy: -R(4, 40), drag: 2, wind: 2, life: R(0.5, 1.2), s0: 0.08, s1: R(0.24, 0.4), a0: 0.5, rot: R(0, 6), c0: this.soilLight })); if (Math.random() < dt * 24) this.many(1, () => ({ frame: `earth-${(Math.random() * 8) | 0}`, x: x - dir * 24, y: y - 3, vx: -dir * R(20, 120), vy: -R(40, 150), g: 560, life: 0.6, s0: R(0.03, 0.07), s1: 0.03, a0: 1, a1: 0.5, rot: R(0, 6), vr: R(-9, 9), c0: shade(this.soil, 0.12) })); }
  land(x: number, y: number, k: number) { this.dust(x, y, 34 + 30 * k, 8 + 10 * k, 0.55); if (k > 0.5) { this.debris(x, y, 20, 10); this.dirt(x, y + 4, 22 + 16 * k, 0.9); } }
  splash(x: number, y: number) {
    const c = THEMES[this.map].hazard, t = hexNum(c.top), g = hexNum(c.glow);
    const hot = this.map === 'VOLCANO_ISLAND', wet = c.alpha < 0.9; if (hot) { this.flash(x, y - 20, 150, 0xff6a1a, 1, 0.9); this.embers(x, y - 30, 60, 26); } // clear liquids turn white where they are torn apart
    for (const [w, l, tint, sy, d] of [[190, 1.3, hot ? 0xff6a1c : shade(g, wet ? 0.7 : 0.25), 0.85, 0], [105, 1.15, hot ? 0xffc04a : shade(wet ? g : t, wet ? 0.85 : 0.35), 1.75, 0.05]]) this.clip('dirt', x, y + 6, w, l, { tint, sy, delay: d, foot: true, pace: 0.8, a: wet ? 0.72 : 1, grow: 0.05, z: 11 });
    this.many(34, () => { const q = R(-2.2, -0.94), v = R(220, 560); return { frame: 'fx-spark', x: x + R(-14, 14), y, vx: Math.cos(q) * v * 0.6, vy: Math.sin(q) * v, g: 620, life: R(0.7, 1.5), s0: R(0.4, 0.9), s1: 0.2, sy: 1.1, face: true, a0: 0.9, c0: shade(g, 0.7), c1: g }; });
    this.many(50, () => { const q = R(-2.4, -0.7), v = R(120, 480); return { frame: 'fx-core', x: x + R(-16, 16), y, vx: Math.cos(q) * v * 0.6, vy: Math.sin(q) * v, g: 620, life: R(0.6, 1.4), s0: R(0.06, 0.2), s1: 0.03, a0: 0.9, c0: shade(g, 0.4), c1: t }; }); this.ring(x, y, 110, g, 0.7, 0.6, 0.25); this.ring(x, y, 70, g, 0.9, 0.5, 0.25, 0.2); this.smoke(x, y - 10, 46, 9, shade(g, 0.4), t, 1.8, 40, 0.5);
  }
  teleport(x: number, y: number) { this.ring(x, y - 18, 90, 0xc084fc, 0.5, 1); this.zap(x, y - 18, 64, 0xd8b0ff, 0.5); this.flash(x, y - 18, 120, 0xa855f7, 0.5); this.star(x, y - 18, 50, 0xffffff, 0.2); this.many(38, () => ({ frame: 'fx-spark', x: x + R(-26, 26), y: y - R(0, 40), vy: -R(60, 320), drag: 1, life: R(0.4, 1), s0: R(0.2, 0.5), s1: 0.1, sy: 0.7, face: true, c0: 0xf0d9ff, c1: 0x7c3aed, add: true })); }
  sparkle(x: number, y: number, c: number, n = 24) { this.flash(x, y - 14, 60, c, 0.5, 0.6); this.many(n, () => ({ frame: 'fx-core', x: x + R(-28, 28), y: y - R(0, 34), vx: R(-10, 10), vy: -R(20, 100), life: R(0.5, 1.3), delay: R(0, 0.2), s0: R(0.05, 0.14), s1: 0.02, c0: 0xffffff, c1: c, cp: 2, add: true })); }
  zone(z: ZoneState, dt: number) {
    if (z.kind === 'fire') for (const q of z.points) {
      // overlapping loops of one flame sheet; each one lives for about a second, so the fire never repeats
      if (Math.random() < dt * 4.2 * Math.min(1, this.o.density + 0.35)) this.p.emit({ frame: 'fx-flame', x: q.x + R(-9, 9), y: q.y + 5, oy: 0.95, wind: 0.6, life: R(0.8, 1.5), s0: R(0.42, 0.86), s1: R(0.32, 0.6), sy: R(0.95, 1.25), a0: 1, a1: 0, fadeIn: 0.2, z: Math.random() < 0.5 ? 10.8 : 11 });
      if (Math.random() < dt * 5) this.many(1, () => ({ frame: 'fx-glow', x: q.x, y: q.y - 6, life: R(0.2, 0.45), s0: 0.95, s1: 1.05, a0: 0.26, a1: 0, fadeIn: 0.08, c0: 0xff7a1f, add: true, z: 10.7 }));
      if (Math.random() < dt * 1.5) this.smoke(q.x, q.y - 40, 40, 1, 0x3a312e, 0x181516, 2.6, 62, 0.3, { lit: 0xb8693a }); if (Math.random() < dt * 2.6) this.embers(q.x, q.y - 14, 12, 1);
    }
    else for (const q of z.points) {
      if (Math.random() < dt * 13) this.many(1.2, (i) => { const t = R(0, TAU), d = Math.sqrt(Math.random()) * z.r; return { frame: i % 2 ? 'fx-smoke1' : 'fx-smoke2', x: q.x + Math.cos(t) * d, y: q.y + Math.sin(t) * d * 0.55, vx: R(-14, 14), vy: R(-10, 5), wind: 1.4, life: R(2, 3.8), s0: 0.8, s1: R(1.3, 1.9), sy: 0.6, a0: 0.3, a1: 0, fadeIn: 0.7, rot: R(-0.5, 0.5), vr: R(-0.2, 0.2), c0: Math.random() < 0.3 ? 0xeaff9e : 0xc8ec60, c1: 0x8fb838 }; });
      if (Math.random() < dt * 5) this.many(1, () => ({ frame: 'fx-core', x: q.x + R(-z.r, z.r) * 0.8, y: q.y + R(-6, 6), vy: -R(14, 50), life: R(0.8, 1.8), s0: R(0.04, 0.1), s1: 0.02, a0: 0.8, a1: 0.1, c0: 0xe6ffa0, c1: 0x6fbf1f, add: true }));
    }
  }

  // ------------------------------------------------ ambience
  weather(kind: string, v: Phaser.Geom.Rectangle, dt: number, wind: number) {
    const add = (rate: number, f: () => PDef) => { const k = rate * dt * this.o.density * Math.min(1.6, v.width / 1200); for (let i = Math.floor(k + Math.random()); i > 0; i--) this.p.emit(f()); };
    const x = () => R(v.left - 60, v.right + 60);
    if (kind === 'snow') add(46, () => ({ frame: 'fx-flake', x: x(), y: v.top - 10, vx: R(-14, 14) + wind * 7, vy: R(60, 130), wind: 4, life: v.height / 85, s0: R(0.18, 0.55), s1: 0.3, a0: 0.95, a1: 0.7 }));
    if (kind === 'ash') { add(18, () => ({ frame: 'fx-flake', x: x(), y: v.top - 10, vx: wind * 7, vy: R(30, 70), wind: 4, life: v.height / 45, s0: R(0.1, 0.3), s1: 0.12, a0: 0.8, a1: 0.4, c0: 0x57504f })); if (this.map === 'VOLCANO_ISLAND') add(16, () => ({ frame: 'fx-core', x: x(), y: v.bottom, vx: R(-20, 20), vy: -R(50, 150), wind: 5, life: R(2, 5), s0: 0.07, s1: 0.02, c0: 0xffd27a, c1: 0xff3c00, add: true })); }
    if (kind === 'sand') { const s = Math.sign(wind) || 1; add(24, () => ({ frame: 'fx-spark', x: s > 0 ? v.left - 40 : v.right + 40, y: R(v.top + v.height * 0.25, v.bottom), vx: s * R(260, 560) + wind * 14, vy: R(-14, 26), life: v.width / 380, s0: R(0.4, 0.9), s1: 0.5, a0: 0.45, a1: 0.2, face: true, c0: 0xf8dba2 })); add(3, () => ({ frame: 'fx-smoke1', x: s > 0 ? v.left - 90 : v.right + 90, y: R(v.top + v.height * 0.45, v.bottom), vx: s * R(110, 240) + wind * 8, life: v.width / 210, s0: 1.8, s1: 3.2, a0: 0.12, a1: 0, fadeIn: 0.6, rot: R(0, 6), c0: 0xf0d4a0 })); }
    if (kind === 'pollen') { add(5, () => ({ frame: 'fx-leaf', x: x(), y: v.top + R(0, v.height * 0.4), vx: R(-14, 14) + wind * 9, vy: R(16, 44), wind: 5, life: R(4, 8), s0: 0.75, s1: 0.75, a0: 0.95, a1: 0, rot: R(0, 6), vr: R(-3, 3), c0: Math.random() < 0.5 ? 0x9bc53d : 0xe9c46a })); add(4, () => ({ frame: 'fx-core', x: x(), y: R(v.top, v.bottom), vx: R(-10, 10), vy: R(-12, 4), wind: 2, life: R(3, 6), s0: 0.05, s1: 0.05, a0: 0.7, a1: 0, fadeIn: 1, c0: 0xfffbd1 })); }
    if (kind === 'dust') add(3, () => ({ frame: 'fx-core', x: x(), y: R(v.top, v.bottom), vx: R(-6, 6), vy: R(-6, 6), life: R(4, 8), s0: 0.04, s1: 0.04, a0: 0.6, a1: 0, fadeIn: 1.5, c0: 0xdfe6ff }));
  }

  private fly(c: Comet, dt: number) {
    c.age += dt; c.vy += c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; const t = c.age / c.life;
    if (t >= 1 || (c.age > 0.12 && this.solid(c.x, c.y))) { if (t < 1 && c.kind === 'fire') this.many(1.2, () => ({ frame: 'fx-flame', x: c.x, y: c.y + 4, oy: 0.95, life: R(0.5, 1.2), s0: 0.24 * c.s, s1: 0.16, a0: 1, fadeIn: 0.08 })); if (t < 1 && c.kind === 'soil') this.dust(c.x, c.y, 13 * c.s, 2, 0.45); return false; }
    // one puff every few pixels of way, so the trail is a ribbon and not a row of dots
    c.left -= Math.hypot(c.vx, c.vy) * dt; const fade = 1 - t * 0.75, s = c.s * fade;
    for (let i = 0; c.left <= 0 && i < 6; i++) {
      c.left += (1.8 + 5.5 * s) / Math.min(1.2, this.o.density + 0.2); const q = (i / 6 + Math.random() * 0.17) * dt, x = c.x - c.vx * q, y = c.y - c.vy * q, base = { frame: 'fx-smoke1', x, y, vx: c.vx * 0.08, vy: c.vy * 0.08, wind: 2.4, rot: R(0, 6), vr: R(-0.8, 0.8) };
      if (c.kind === 'fire' || c.kind === 'ember') this.p.emit({ ...base, life: R(0.5, 1.2) * (0.5 + 0.5 * fade), s0: 0.17 * s, s1: 0.34 * s, a0: 0.55, c0: 0xffa050, c1: 0x3a3331, cp: 4, z: 10.9 });
      else this.p.emit({ ...base, life: R(0.4, 1) * (0.5 + 0.5 * fade), s0: 0.16 * s, s1: 0.32 * s, a0: 0.55, z: 10.9, ...(c.kind === 'void' ? { c0: 0xc890ff, c1: 0x24123a, cp: 3 } : c.kind === 'ice' ? { c0: 0xffffff, c1: 0xa8dff2 } : { c0: this.soilLight, c1: this.soil }) });
    }
    const hot = c.kind === 'fire' ? 0xffb050 : c.kind === 'ember' ? 0xff7a2a : c.kind === 'void' ? 0xc070ff : 0;
    if (hot) { this.p.emit({ frame: 'fx-glow', x: c.x, y: c.y, life: Math.max(0.034, dt * 1.6), s0: 0.34 * s, s1: 0.34 * s, a0: 0.9 * fade, a1: 0.9 * fade, c0: hot, add: true }); this.p.emit({ frame: 'fx-core', x: c.x, y: c.y, life: Math.max(0.034, dt * 1.6), s0: 0.12 * s, s1: 0.12 * s, a0: 1, a1: 1, c0: shade(hot, 0.6), add: true }); }
    return true;
  }
  update(real: number) {
    this.wall += real; this.kick *= Math.exp(-real * 13);
    // hit-stop: the picture of the blast hangs for a moment while the match itself runs on
    let dt = real; if (this.stop > 0) { this.stop -= real; dt = real * 0.12; }
    this.time += dt;
    this.p.update(dt);
    this.comets = this.comets.filter((c) => this.fly(c, dt));
    this.waves = this.waves.filter((v) => (v.age += dt) < v.life);
    for (const b of this.clips) {
      if (!b.on) continue;
      if (b.delay > 0) { b.delay -= dt; if (b.delay > 0) continue; b.delay = 0; }
      b.age += dt; const t = b.age / b.life; if (t >= 1) { b.on = false; b.img.setVisible(false); b.next?.setVisible(false); continue; }
      const n = CLIPS[b.name][3], f = t ** b.pace * n, i = Math.min(n - 1, Math.floor(f)), s = b.s * (1 + b.grow * (t - 0.5)), fade = b.a * Math.min(1, (1 - t) * 7), up = b.rise * dt;
      b.img.y -= up; b.img.setFrame(`${b.name}-${i}`, false, false).setScale(s, s * b.sy).setVisible(true).setAlpha(fade);
      // few pictures over a long time: melt each one into the next
      if (b.next) { const k = f - i; b.next.y -= up; b.next.setFrame(`${b.name}-${Math.min(n - 1, i + 1)}`, false, false).setScale(s, s * b.sy).setVisible(true).setAlpha(fade * Math.min(1, k * 1.6)); b.img.setAlpha(fade * Math.min(1, (1 - k) * 2.6)); }
    }
    for (const f of this.flashes) if (f.active) {
      if (f.delay > 0) { f.delay -= dt; if (f.delay > 0) continue; f.img.setVisible(true); }
      f.age += dt; const t = f.age / f.life; if (t >= 1) { f.active = false; f.img.setVisible(false); continue; }
      const s = f.s0 + (f.s1 - f.s0) * (1 - (1 - t) ** 2.4); if (f.vr) f.img.rotation += f.vr * dt; f.img.setScale(s, s * f.sy).setAlpha(f.a * (t < f.hold ? 1 : (1 - t) / (1 - f.hold)));
    }
    const g = this.gfx; g.clear();
    this.bolts = this.bolts.filter((b) => (b.age += dt) < b.life);
    for (const b of this.bolts) {
      if ((b.re -= dt) < 0) { b.re = R(0.03, 0.08); b.pts = this.zigzag(b.x0, b.y0, b.x1, b.y1, b.rough); }
      const a = (1 - b.age / b.life) ** 0.7 * (Math.random() < 0.25 ? 0.45 : 1);
      for (const [w, al, c] of [[b.w * 5, 0.1, b.color], [b.w * 2.4, 0.3, b.color], [b.w * 0.8, 1, shade(b.color, 0.75)]] as const) { g.lineStyle(w, c, a * al); g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokePath(); }
    }
    this.holes = this.holes.filter((h) => {
      h.age += dt; const k = Math.min(1, h.age * 2.6) * Math.min(1, Math.max(0, (h.until - h.age) * 5)), s = (h.r / 128) * k, e = 1 + Math.sin(h.age * 23) * 0.02;
      h.back.setScale(s * 4.2).setAlpha(0.72); h.far.setScale(s * 1.15).setRotation(-h.age * 2.2).setAlpha(0.6); h.swirl.setScale(s * 0.74).setRotation(-h.age * 5.5).setAlpha(0.95); h.core.setScale(s * 0.62 * e).setRotation(-0.22);
      // light is torn into threads, earth is lifted out of the ground
      this.many(dt * 120, () => { const t = R(0, TAU), d = R(0.5, 1.05) * h.r; return { frame: 'fx-spark', x: h.x + Math.cos(t) * d, y: h.y + Math.sin(t) * d, vx: (-Math.cos(t) - Math.sin(t) * 0.8) * d * 1.6, vy: (-Math.sin(t) + Math.cos(t) * 0.8) * d * 1.6, life: 0.55, s0: R(0.3, 0.8), s1: 0.1, sy: 0.7, face: true, c0: 0xf2ddff, c1: 0x7b2cbf, add: true }; });
      this.many(dt * 34, () => { const q = R(-0.8, 0.8) * h.r, l = Math.max(60, Math.abs(q)); return { frame: `earth-${(Math.random() * 8) | 0}`, x: h.x + q, y: h.y + R(20, 60), vx: -q * 1.3, vy: -R(20, 90) - l * 0.2, life: R(0.5, 0.8), s0: R(0.05, 0.14), s1: 0.01, a0: 1, a1: 0.4, rot: R(0, 6), vr: R(-9, 9), c0: shade(this.soil, 0.1) }; });
      if (h.age >= h.until) { h.swirl.destroy(); h.far.destroy(); h.back.destroy(); h.core.destroy(); return false; }
      return true;
    });
    this.portals = this.portals.filter((q) => { q.age += dt; const k = Math.min(1, q.age * 2) * Math.min(1, Math.max(0, (q.life - q.age) * 3)); q.back.setScale(6 * k, 2.7 * k).setAlpha(0.88); q.a.setScale(1.35 * k, 0.62 * k).setRotation(Math.sin(q.age) * 0.1).setAlpha(0.9); q.b.setScale(0.95 * k * (1 + Math.sin(q.age * 19) * 0.04), 0.44 * k); if (Math.random() < dt * 30) this.many(1, () => ({ frame: 'fx-fire', x: q.x + R(-110, 110) * k, y: q.y + R(-30, 30) * k, vy: R(10, 90), life: R(0.4, 0.9), s0: 0.2, s1: 0.6, a0: 0.7, rot: R(0, 6), c0: 0xffc060, c1: 0xd62800, add: true })); if (Math.random() < dt * 24) this.embers(q.x, q.y, 100, 1); if (q.age >= q.life) { q.a.destroy(); q.b.destroy(); q.back.destroy(); return false; } return true; });
    this.storms = this.storms.filter((s) => { s.age += dt; if (s.age < s.life - 0.6) { this.many(dt * 60, (i) => { const u = R(-1, 1), h = Math.sqrt(1 - u * u), v = R(-1, 0.7); return { frame: `smoke-${3 + (i + Math.floor(R(0, 4))) % 4}`, x: s.x + u * 150, y: s.y + v * h * 34, vx: R(-14, 14), vy: R(-3, 3), life: R(1.2, 2.2), s0: 0.62 + 0.35 * h, s1: 0.85 + 0.5 * h, sy: 0.72, a0: 0.62, fadeIn: 0.45, c0: v < -0.3 ? 0x8c97b0 : 0x596379, c1: v < -0.3 ? 0x5a647c : 0x2f374a, rot: R(-0.5, 0.5), vr: R(-0.15, 0.15), z: v < -0.3 ? 10.8 : 11 }; }); if (Math.random() < dt * 7) { const x = s.x + R(-100, 100); this.bolt(x, s.y + R(-14, 10), x + R(-90, 90), s.y + R(-14, 14), 1.8, 0x9fc4ff, 0.16, 0.2); this.flash(x, s.y, 90, 0x9fc4ff, 0.2, 0.7); } } return s.age < s.life; });
  }
}
