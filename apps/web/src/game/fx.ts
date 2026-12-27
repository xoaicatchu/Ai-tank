import Phaser from 'phaser';
import { hexNum, THEMES } from '@tl/assets';
import { WEAPONS, type MapId, type WeaponId } from '@tl/shared';
import type { ZoneState } from '@tl/protocol';
import { Particles, type PDef } from './particles';

const R = (a: number, b: number) => a + Math.random() * (b - a);
interface Flash { img: Phaser.GameObjects.Image; age: number; life: number; s0: number; s1: number; a: number; active: boolean }
interface Boom { img: Phaser.GameObjects.Image; age: number; life: number; s: number; delay: number; rise: number }
interface Bolt { pts: number[][]; age: number; life: number; w: number; color: number }
interface Hole { x: number; y: number; r: number; until: number; age: number; swirl: Phaser.GameObjects.Image; core: Phaser.GameObjects.Image }

export interface FxOptions { density: number; max: number; flash: number; distort: boolean }

/** Layered effects. Each weapon composes its own mix rather than recolouring one explosion. */
export class Fx {
  readonly p: Particles;
  private flashes: Flash[] = [];
  private booms: Boom[] = [];
  private bolts: Bolt[] = [];
  private holes: Hole[] = [];
  private portals: { x: number; y: number; age: number; life: number; a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image }[] = [];
  private storms: { x: number; y: number; age: number; life: number }[] = [];
  private gfx: Phaser.GameObjects.Graphics;
  private soil: number; private soilDark: number;
  time = 0;
  shake: (power: number) => void = () => {};
  constructor(private scene: Phaser.Scene, private map: MapId, public o: FxOptions, solid: (x: number, y: number) => boolean) {
    this.p = new Particles(scene, o.max, solid);
    this.gfx = scene.add.graphics().setDepth(13).setBlendMode(Phaser.BlendModes.ADD);
    const t = THEMES[map].terrain; this.soil = hexNum(t.soil); this.soilDark = hexNum(t.rock);
  }
  private n(k: number) { const v = k * this.o.density; return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0); }
  private many(k: number, f: (i: number) => PDef) { for (let i = 0, n = this.n(k); i < n; i++) this.p.emit(f(i)); }

  // ------------------------------------------------ building blocks
  flash(x: number, y: number, size: number, color: number, life = 0.25, alpha = 1, frame = 'fx-glow', grow = 1.25) {
    let f = this.flashes.find((q) => !q.active);
    if (!f) { f = { img: this.scene.add.image(0, 0, 'fx').setDepth(12).setBlendMode(Phaser.BlendModes.ADD) } as Flash; this.flashes.push(f); }
    f.img.setFrame(frame).setPosition(x, y).setTint(color).setVisible(true).setRotation(0);
    const w = f.img.frame.width;
    Object.assign(f, { age: 0, life, s0: (size * 2) / w, s1: (size * 2 * grow) / w, a: alpha * this.o.flash, active: true });
    f.img.setScale(f.s0).setAlpha(f.a);
  }
  /** The rendered fireball: burns, turns to smoke and drifts away. */
  boom(x: number, y: number, r: number, life = 1, delay = 0, tint = 0xffffff) {
    let b = this.booms.find((q) => !q.img.visible && q.delay <= 0);
    if (!b) { b = { img: this.scene.add.image(0, 0, 'fx').setDepth(11) } as Boom; this.booms.push(b); }
    b.img.setFrame('boom-0').setPosition(x, y).setTint(tint).setRotation(R(-0.5, 0.5)).setFlipX(Math.random() < 0.5).setVisible(false).setAlpha(1);
    Object.assign(b, { age: 0, life, s: (r * 2.9) / 192, delay: Math.max(delay, 0.0001), rise: r * 0.35 });
  }
  ring(x: number, y: number, size: number, color: number, life = 0.45, alpha = 0.8) { this.flash(x, y, size * 0.15, color, life, alpha, 'fx-ring', 6.7); }
  private smoke(x: number, y: number, r: number, k: number, c0: number, c1: number, life = 2.2, up = 46, a0 = 0.7) {
    this.many(k, (i) => { const t = R(0, 6.28), d = Math.sqrt(Math.random()) * r * 0.55; return { frame: i % 2 ? 'fx-smoke1' : 'fx-smoke2', x: x + Math.cos(t) * d, y: y + Math.sin(t) * d * 0.7, vx: Math.cos(t) * r * 0.55, vy: Math.sin(t) * r * 0.3 - R(up * 0.5, up * 1.4), drag: 1.5, wind: 2.6, life: R(0.65, 1.25) * life, s0: r / 150, s1: (r / 62) * R(0.8, 1.2), a0, a1: 0, fadeIn: 0.12, rot: R(0, 6), vr: R(-0.5, 0.5), c0, c1 }; });
  }
  private fireball(x: number, y: number, r: number, k: number, c0: number, c1: number, life = 0.55) {
    this.many(k, () => { const t = R(0, 6.28), v = R(0.3, 1.5) * r; return { frame: 'fx-fire', x: x + Math.cos(t) * r * 0.15, y: y + Math.sin(t) * r * 0.15, vx: Math.cos(t) * v, vy: Math.sin(t) * v - r * 0.35, drag: 3.2, life: R(0.6, 1.2) * life, s0: r / 78, s1: r / 230, a0: 0.95, a1: 0, rot: R(0, 6), vr: R(-3, 3), c0, c1, add: true }; });
  }
  private sparks(x: number, y: number, r: number, k: number, c0: number, c1: number, up = 0.4) {
    this.many(k, () => { const t = R(0, 6.28), v = R(2, 6.5) * r; return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - r * up * 5, g: 520, drag: 0.8, life: R(0.35, 1), s0: R(0.35, 0.8), s1: 0.1, face: true, c0, c1, add: true, bounce: true }; });
  }
  debris(x: number, y: number, r: number, k: number, c = this.soil) {
    this.many(k, (i) => { const t = R(-2.8, -0.34), v = R(1.6, 6) * Math.sqrt(r) * 8.5; return { frame: `fx-chunk${i % 3}`, x: x + R(-r, r) * 0.4, y: y - 4, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 560, life: R(1.1, 2.4), s0: R(0.18, 0.62), s1: 0.14, a0: 1, a1: 0.35, rot: R(0, 6), vr: R(-11, 11), c0: i % 3 ? c : this.soilDark, bounce: true }; });
  }
  private dust(x: number, y: number, r: number, k: number, a0 = 0.5) {
    this.many(k, (i) => { const s = i % 2 ? 1 : -1; return { frame: 'fx-smoke1', x: x + s * R(0, r * 0.4), y: y + R(-6, 4), vx: s * R(0.7, 2.3) * r, vy: -R(4, 34), drag: 2.4, wind: 2, life: R(0.8, 1.7), s0: r / 240, s1: r / 78, a0, a1: 0, rot: R(0, 6), vr: R(-0.6, 0.6), c0: this.soil, c1: this.soil }; });
  }
  bolt(x0: number, y0: number, x1: number, y1: number, w: number, color: number, life = 0.28) {
    const n = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 24)), pts: number[][] = [], nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
    for (let i = 0; i <= n; i++) { const k = i / n, o = i && i < n ? R(-15, 15) : 0; pts.push([x0 + (x1 - x0) * k + (nx / l) * o, y0 + (y1 - y0) * k + (ny / l) * o]); }
    this.bolts.push({ pts, age: 0, life, w, color });
    for (let i = 0; i < 2 && w > 2; i++) { const q = pts[Math.floor(R(1, n - 1))]; const b = [[...q]]; for (let j = 0; j < 4; j++) b.push([b[j][0] + R(-20, 20), b[j][1] + R(4, 26) * Math.sign(y1 - y0 || 1)]); this.bolts.push({ pts: b, age: 0, life: life * 0.7, w: w * 0.4, color }); }
  }

  // ------------------------------------------------ firing
  muzzle(x: number, y: number, ang: number, w: WeaponId) {
    const d = WEAPONS[w], big = d.projectile.radius / 5, c = hexNum(d.colors[0]), e = d.tags.includes('electric');
    this.flash(x, y, 74 * big, c, 0.13, 0.9);
    this.p.emit({ frame: 'fx-flash', x: x + Math.cos(ang) * 22 * big, y: y + Math.sin(ang) * 22 * big, life: 0.1, s0: 0.42 * big, s1: 0.62 * big, a0: this.o.flash, a1: 0.2, rot: ang, c0: c, add: true });
    this.many(9 * big, () => { const t = ang + R(-0.28, 0.28), v = R(40, 260); return { frame: 'fx-smoke1', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, drag: 3.6, wind: 2.5, life: R(0.5, 1.3), s0: 0.1, s1: 0.42 * big, a0: 0.55, c0: e ? 0x9fd8ff : 0xe6e0d6, c1: 0x8c8a88, rot: R(0, 6) }; });
    this.many(10, () => { const t = ang + R(-0.35, 0.35), v = R(150, 620); return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 300, life: R(0.12, 0.4), s0: 0.5, s1: 0.1, face: true, c0: c, c1: hexNum(d.colors[1]), add: true }; });
  }

  // ------------------------------------------------ trails, called every frame of flight
  trail(v: string, x: number, y: number, vx: number, vy: number, dt: number) {
    const per = (rate: number, f: () => PDef) => { const k = rate * dt * Math.min(1, this.o.density + 0.25); for (let i = Math.floor(k + Math.random()); i > 0; i--) { const q = Math.random(); const d = f(); d.x -= vx * dt * q; d.y -= vy * dt * q; this.p.emit(d); } };
    const puff = (rate: number, c0: number, c1: number, s = 0.2, life = 0.9, a = 0.42) => per(rate, () => ({ frame: 'fx-smoke1', x, y, vx: R(-8, 8), vy: R(-12, 4), wind: 3, life: R(0.6, 1.2) * life, s0: s * 0.35, s1: s, a0: a, c0, c1, rot: R(0, 6) }));
    const glow = (rate: number, c0: number, c1: number, s = 0.3, life = 0.3) => per(rate, () => ({ frame: 'fx-fire', x, y, vx: R(-16, 16), vy: R(-16, 16), life: R(0.6, 1.2) * life, s0: s, s1: s * 0.15, a0: 0.8, c0, c1, add: true, rot: R(0, 6) }));
    switch (v) {
      case 'shell': puff(48, 0xf1ece2, 0xa9a49c, 0.17, 0.8); break;
      case 'fly': puff(60, 0xffffff, 0xbcd3ea, 0.3, 1.1, 0.5); break;
      case 'heavy': puff(70, 0x6b6460, 0x2e2b2b, 0.36, 1.4, 0.6); glow(50, 0xffa34d, 0xc22a05, 0.26); break;
      case 'dart': per(80, () => ({ frame: 'fx-spark', x, y, vx: vx * 0.1, vy: vy * 0.1, life: 0.28, s0: 0.5, s1: 0.1, face: true, c0: 0xffe066, c1: 0xff7a1c, add: true })); break;
      case 'canister': puff(40, 0xd8c98f, 0x8c7d4e, 0.2); break;
      case 'bomblet': puff(26, 0xd9c2a0, 0x8a7a66, 0.12, 0.5); break;
      case 'napalm': glow(110, 0xffd36b, 0xe02a00, 0.36, 0.42); puff(46, 0x3a2a26, 0x181414, 0.3, 1.3, 0.55); break;
      case 'ice': per(70, () => ({ frame: 'fx-flake', x: x + R(-5, 5), y: y + R(-5, 5), vx: R(-20, 20), vy: R(0, 40), life: R(0.4, 0.9), s0: 0.5, s1: 0.05, c0: 0xffffff, c1: 0x6fd6ff, add: true })); puff(26, 0xe3faff, 0x9fdcf2, 0.24, 0.8, 0.35); break;
      case 'emp': if (Math.random() < dt * 40) this.bolt(x, y, x + R(-26, 26), y + R(-26, 26), 1.6, 0x8fdcff, 0.12); glow(46, 0xaee9ff, 0x2f4fe0, 0.26); break;
      case 'drill': puff(44, 0xc2a57c, 0x7d6546, 0.19); break;
      case 'bounce': glow(50, 0xb6ffd9, 0x12a08e, 0.22); break;
      case 'void': per(90, () => { const t = R(0, 6.28); return { frame: 'fx-core', x: x + Math.cos(t) * 24, y: y + Math.sin(t) * 24, vx: -Math.cos(t) * 60, vy: -Math.sin(t) * 60, life: 0.4, s0: 0.16, s1: 0.02, c0: 0xe0aaff, c1: 0x5a189a, add: true }; }); break;
      case 'nuke': puff(90, 0xe9e4cf, 0x77736a, 0.46, 2, 0.6); glow(70, 0xfff0a8, 0xff5400, 0.42, 0.35); break;
      case 'flare': glow(80, 0xffb3c4, 0xef1f4d, 0.34, 0.45); puff(46, 0xff8fa8, 0xb8506b, 0.28, 1.7, 0.5); break;
      case 'bomb': puff(16, 0xcfd3d9, 0x8b9099, 0.12, 0.5); break;
      case 'spark': glow(60, 0xffffff, 0x3f83ff, 0.28); if (Math.random() < dt * 26) this.bolt(x, y, x + R(-34, 34), y + R(-34, 34), 1.4, 0xd6ebff, 0.1); break;
      case 'gas': puff(80, 0xb6ea4d, 0x4d8a14, 0.32, 1.5, 0.45); break;
      case 'beacon': glow(60, 0xffc46b, 0x9d0208, 0.3); break;
      case 'meteor': glow(190, 0xffe08a, 0xd62800, 0.85, 0.5); puff(80, 0x3d2620, 0x161012, 0.62, 1.6, 0.6); this.many(dt * 40, () => ({ frame: 'fx-spark', x, y, vx: R(-120, 120), vy: R(-160, 20), g: 300, life: R(0.3, 0.8), s0: 0.5, s1: 0.1, face: true, c0: 0xffd27a, c1: 0xff4d00, add: true })); break;
    }
  }

  // ------------------------------------------------ impacts
  explode(w: WeaponId, x: number, y: number, r: number) {
    const [a, b] = WEAPONS[w].colors.map(hexNum), space = this.map === 'MOON_BASE' ? 0.4 : 1;
    switch (w) {
      case 'ICE':
        this.flash(x, y, r * 2, 0xa5f3fc, 0.4); this.ring(x, y, r * 1.5, 0xe0fbff, 0.6);
        this.many(34, () => { const t = R(0, 6.28), v = R(80, 420); return { frame: 'fx-shard', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - 90, g: 480, life: R(0.7, 1.6), s0: R(0.4, 1.1), s1: 0.3, a0: 0.95, a1: 0, rot: R(0, 6), vr: R(-9, 9), c0: 0xffffff, c1: 0x8be4fb, bounce: true }; });
        this.many(12, (i) => ({ frame: 'fx-shard', x: x + R(-r, r) * 0.6, y: y + R(-4, 10), life: 1.9, s0: 0.2, s1: R(1.2, 2.5), a0: 0.9, a1: 0, rot: (i - 6) * 0.14, c0: 0xc9f6ff, c1: 0x7fd0ee }));
        this.smoke(x, y, r, 13, 0xeafcff, 0xa8dff2, 1.8, 18, 0.5); break;
      case 'EMP':
        this.flash(x, y, r * 1.5, 0x7dd3fc, 0.3); this.ring(x, y, 170, 0x7dd3fc, 0.55, 1); this.ring(x, y, 120, 0xffffff, 0.35, 0.9); this.ring(x, y, 210, 0x4361ee, 0.8, 0.8);
        for (let i = 0; i < 9; i++) { const t = R(0, 6.28); this.bolt(x, y, x + Math.cos(t) * R(70, 160), y + Math.sin(t) * R(60, 130), 2.6, 0xa9e6ff, R(0.2, 0.5)); }
        this.sparks(x, y, r * 0.7, 26, 0xffffff, 0x4361ee); break;
      case 'BLACK_HOLE':
        this.flash(x, y, r * 2.4, 0xd9a6ff, 0.5); this.ring(x, y, r * 2.3, 0xc77dff, 0.8, 1); this.fireball(x, y, r * 1.1, 34, 0xf2ddff, 0x5a189a, 0.9); this.sparks(x, y, r, 50, 0xffffff, 0x9d4edd, 0.2); this.smoke(x, y, r * 1.2, 18, 0x4a2a66, 0x160a22, 2.4); this.debris(x, y, r * 0.6, 26); break;
      case 'NUKE': this.nuke(x, y, r); break;
      case 'NAPALM':
        this.flash(x, y, r * 2.4, 0xffa24d, 0.35); this.boom(x, y - r * 0.2, r * 1.3, 1.6); this.boom(x - r * 0.7, y, r * 0.8, 1.3, 0.08); this.boom(x + r * 0.7, y, r * 0.8, 1.3, 0.14); this.fireball(x, y, r * 1.35, 40, 0xffdf85, 0xd62800, 0.95);
        this.many(34, () => { const t = R(-2.9, -0.24), v = R(120, 380); return { frame: 'fx-fire', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 640, life: R(0.6, 1.2), s0: 0.34, s1: 0.12, a0: 0.95, a1: 0.2, c0: 0xffd36b, c1: 0xe02a00, add: true, bounce: true }; });
        this.smoke(x, y - 20, r * 1.3, 18, 0x2b2220, 0x0e0c0d, 3.2, 90, 0.8); break;
      case 'POISON':
        this.flash(x, y, r, 0xb6ea4d, 0.25, 0.6); this.ring(x, y, r * 1.6, 0xa7f432, 0.7, 0.5); this.smoke(x, y, r * 1.7, 30, 0xc3f25e, 0x3f7d10, 3, 16, 0.62);
        this.many(16, () => ({ frame: 'fx-core', x: x + R(-40, 40), y, vx: R(-30, 30), vy: -R(30, 110), life: R(0.8, 1.8), s0: 0.12, s1: 0.03, c0: 0xdcff8a, c1: 0x6fbf1f, add: true })); break;
      case 'LIGHTNING':
        this.flash(x, y, r * 2.3, 0xcfe6ff, 0.22); this.sparks(x, y, r * 0.9, 24, 0xffffff, 0x60a5fa, 0.7); this.ring(x, y, r, 0xe0f2ff, 0.3); this.debris(x, y, r * 0.4, 9); this.dust(x, y, r, 6, 0.35); break;
      case 'DRILL':
        this.flash(x, y, r * 1.7, 0xffc074, 0.28); this.boom(x, y, r, 1.1); this.fireball(x, y, r * 0.9, 16, 0xffd79a, 0xb0480c); this.debris(x, y, r, 54); this.dust(x, y, r * 1.5, 26, 0.72); this.smoke(x, y, r, 12, this.soil, this.soilDark, 2.4, 70); break;
      case 'BOUNCE':
        this.flash(x, y, r * 2, 0x8bffd6, 0.28); this.ring(x, y, r * 1.4, 0x5fe3cf, 0.4, 1); this.fireball(x, y, r, 22, 0xe6ffd9, 0x0fae93, 0.5); this.sparks(x, y, r, 42, 0xf4ffe6, 0x2ec4b6); this.debris(x, y, r * 0.7, 14); this.smoke(x, y, r, 10, 0x9ab8ae, 0x47534f); break;
      default: {
        const big = r / 62, dark = w === 'HEAVY' || w === 'METEOR';
        this.flash(x, y, r * 2.5, a, 0.24); this.flash(x, y, r * 0.9, 0xffffff, 0.12);
        this.ring(x, y, r * 1.35, dark ? 0xffb27a : 0xfff0cf, 0.4, 0.65);
        this.fireball(x, y, r, 20 * Math.sqrt(big), w === 'TRIPLE' ? 0xfff3b0 : 0xffe1a0, b, dark ? 0.8 : 0.55);
        this.boom(x, y - r * 0.12, r * 1.12, dark ? 1.5 : 1.1); if (big > 0.9) { this.boom(x - r * 0.5, y, r * 0.62, 0.95, 0.06); this.boom(x + r * 0.45, y - r * 0.1, r * 0.7, 1.05, 0.1); }
        this.sparks(x, y, r * 0.8, 18 * big, 0xfff1c4, a);
        this.debris(x, y, r * 0.75, 15 * big * space + 5); this.dust(x, y, r, 9 * big, 0.45);
        this.smoke(x, y - r * 0.2, r, 12 * big, dark ? 0x4a4442 : 0x9a938c, dark ? 0x17161a : 0x55524f, dark ? 3 : 2, 60);
        if (w === 'METEOR') this.many(18, () => { const t = R(-2.8, -0.3), v = R(120, 460); return { frame: 'fx-fire', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 600, life: R(0.6, 1.4), s0: 0.26, s1: 0.06, c0: 0xffd27a, c1: 0xc22000, add: true, bounce: true }; });
      }
    }
  }
  private nuke(x: number, y: number, r: number) {
    this.flash(x, y, r * 5, 0xffffff, 1.1, 1, 'fx-glow', 1.1); this.flash(x, y, r * 2, 0xfff0b8, 1.7, 1);
    this.ring(x, y, r * 2.4, 0xffffff, 0.9, 1); this.ring(x, y, r * 3.6, 0xffd9a0, 1.7, 0.7);
    this.fireball(x, y, r * 0.95, 44, 0xfff3c4, 0xff5400, 1.7);
    for (let i = 0; i < 9; i++) this.boom(x + R(-r, r) * 0.6, y - R(0, r) * 1.1, r * R(0.5, 0.95), R(1.8, 3), i * 0.09);
    this.many(80, () => { const s = Math.random() < 0.5 ? -1 : 1; return { frame: 'fx-smoke1', x: x + s * R(0, 60), y: y - R(0, 26), vx: s * R(170, 620), vy: -R(0, 30), drag: 1.5, life: R(1.6, 3.8), s0: 0.5, s1: 2, a0: 0.62, c0: 0xffd6a1, c1: 0x6d5d52, rot: R(0, 6), vr: R(-0.5, 0.5) }; });
    // stem, then the rolling cap
    this.many(64, (i) => ({ frame: i % 2 ? 'fx-smoke1' : 'fx-smoke2', x: x + R(-34, 34), y: y - R(0, 40), vx: R(-10, 10), vy: -R(90, 330), drag: 0.55, delay: R(0, 1), life: R(2.4, 4.2), s0: 0.6, s1: 1.35, a0: 0.85, fadeIn: 0.15, c0: 0xffb066, c1: 0x4b423e, rot: R(0, 6), vr: R(-0.6, 0.6) }));
    this.many(90, (i) => { const t = R(-Math.PI, 0.25), d = R(20, 165); return { frame: i % 3 ? 'fx-smoke2' : 'fx-smoke1', x: x + Math.cos(t) * d * 0.5, y: y - 300 + Math.sin(t) * d * 0.4, vx: Math.cos(t) * R(40, 130), vy: -R(20, 70), drag: 0.8, delay: R(0.55, 1.2), life: R(2.4, 4.4), s0: 0.9, s1: 2.3, a0: 0.9, fadeIn: 0.3, c0: i % 3 ? 0xff9a4a : 0xffe1a6, c1: 0x514743, rot: R(0, 6), vr: (Math.cos(t) > 0 ? 1 : -1) * R(0.3, 1.1) }; });
    this.many(26, () => ({ frame: 'fx-fire', x: x + R(-100, 100), y: y - 290 + R(-40, 40), vx: R(-50, 50), vy: -R(20, 60), delay: R(0.6, 1.1), life: R(0.9, 1.9), s0: 1.5, s1: 0.6, a0: 0.8, c0: 0xffd98a, c1: 0xd63a00, add: true, rot: R(0, 6) }));
    this.debris(x, y, r * 0.8, 70); this.sparks(x, y, r * 0.6, 60, 0xffffff, 0xff7a00);
  }
  split(x: number, y: number) { this.flash(x, y, 60, 0xffe066, 0.2); this.ring(x, y, 46, 0xffd166, 0.3); this.sparks(x, y, 26, 16, 0xfff3b0, 0xe85d04); }
  mark(x: number, y: number, color: number) { this.flash(x, y, 70, color, 0.9, 0.9); this.ring(x, y, 80, color, 0.7); this.ring(x, y, 46, color, 1.1); }
  bounce(x: number, y: number, nx: number, ny: number) { this.flash(x, y, 40, 0xc1fba4, 0.16); this.many(18, () => { const t = Math.atan2(ny, nx) + R(-1, 1), v = R(80, 420); return { frame: 'fx-spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v, g: 500, life: R(0.2, 0.6), s0: 0.6, s1: 0.1, face: true, c0: 0xffffff, c1: 0xffb02e, add: true }; }); }
  drill(x: number, y: number, dx: number, dy: number, dt: number) {
    if (Math.random() < dt * 60) this.many(2.4, (i) => ({ frame: `fx-chunk${i % 3}`, x, y, vx: -dx * R(60, 260) + R(-70, 70), vy: -dy * R(60, 260) - R(30, 190), g: 560, life: R(0.5, 1.3), s0: R(0.2, 0.55), s1: 0.12, a0: 1, a1: 0.4, vr: R(-12, 12), c0: this.soil }));
    if (Math.random() < dt * 40) this.dust(x, y, 26, 1.5, 0.5);
  }
  arcs(x: number, y: number, targets: { x: number; y: number }[]) { for (const t of targets) for (let i = 0; i < 4; i++) this.bolt(x, y, t.x + R(-10, 10), t.y + R(-8, 8), 3.2, i % 2 ? 0xffffff : 0x7dd3fc, 0.25 + i * 0.14); }
  strike(x: number, y0: number, y: number) { this.bolt(x + R(-20, 20), y0, x, y, 6, 0xdcedff, 0.34); this.bolt(x + R(-20, 20), y0, x, y, 3, 0x7fb4ff, 0.5); this.flash(x, (y0 + y) / 2, 340, 0xb9d6ff, 0.18, 0.75); }
  pulse(x: number, y: number, r: number) { this.ring(x, y, r, 0x7fe3ff, 0.6, 1); this.ring(x, y, r * 0.7, 0xffffff, 0.45, 0.9); this.flash(x, y, r, 0x5fd4ff, 0.3); for (let i = 0; i < 12; i++) { const t = (i / 12) * 6.28; this.bolt(x, y, x + Math.cos(t) * r * 0.9, y + Math.sin(t) * r * 0.6, 2.4, 0xa9e6ff, 0.4); } }
  storm(x: number, y: number, life: number) { this.storms.push({ x, y, age: 0, life }); }
  portal(x: number, y: number, life: number) { const mk = (tint: number) => this.scene.add.image(x, y, 'fx', 'fx-swirl').setDepth(4).setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setScale(0); this.portals.push({ x, y, age: 0, life, a: mk(0xff9e00), b: mk(0xff3c00) }); }
  hole(x: number, y: number, r: number, life: number) {
    this.holes.push({ x, y, r, until: life, age: 0, swirl: this.scene.add.image(x, y, 'fx', 'fx-swirl').setDepth(9).setBlendMode(Phaser.BlendModes.ADD).setTint(0xb14dff).setScale(0), core: this.scene.add.image(x, y, 'fx', 'fx-hole').setDepth(10).setScale(0) });
  }
  /** strongest live gravity lens, for the distortion shader */
  lens(): { x: number; y: number; r: number; k: number } | null { const h = this.holes[0]; return h ? { x: h.x, y: h.y, r: h.r * 0.9, k: Math.min(1, h.age * 3) * Math.min(1, (h.until - h.age) * 6) } : null; }

  // ------------------------------------------------ tanks
  hit(x: number, y: number) { this.sparks(x, y, 34, 14, 0xffffff, 0xffa53a); this.flash(x, y, 46, 0xfff1cf, 0.14); }
  destroyed(x: number, y: number, paint: number) {
    this.flash(x, y - 15, 210, 0xffffff, 0.2); this.fireball(x, y - 15, 86, 34, 0xffe6a6, 0xd62800, 1); this.sparks(x, y - 15, 70, 44, 0xfff1c4, 0xff7a1c, 1); this.ring(x, y - 15, 130, 0xffd9a0, 0.5);
    this.smoke(x, y - 20, 80, 24, 0x2a2524, 0x0f0e10, 3.8, 100, 0.85);
    this.many(18, () => ({ frame: 'fx-link', x: x + R(-26, 26), y: y - 6, vx: R(-280, 280), vy: -R(120, 460), g: 620, life: R(1.6, 3), s0: 1, s1: 0.9, a0: 1, a1: 0, rot: R(0, 6), vr: R(-14, 14), bounce: true }));
    this.many(14, (i) => ({ frame: `fx-chunk${i % 3}`, x: x + R(-20, 20), y: y - 20, vx: R(-330, 330), vy: -R(140, 520), g: 620, life: R(1.4, 2.8), s0: R(0.5, 1), s1: 0.4, a0: 1, a1: 0, vr: R(-12, 12), c0: paint, bounce: true }));
  }
  wreck(x: number, y: number, dt: number) { if (Math.random() < dt * 9) this.smoke(x + R(-12, 12), y - 18, 24, 1.3, 0x3a3432, 0x141315, 2.6, 60, 0.6); if (Math.random() < dt * 15) this.many(1, () => ({ frame: 'fx-fire', x: x + R(-16, 16), y: y - 16, vx: R(-8, 8), vy: -R(20, 60), life: R(0.3, 0.7), s0: 0.26, s1: 0.05, c0: 0xffc25e, c1: 0xd63a00, add: true })); }
  damaged(x: number, y: number, bad: number, dt: number) { if (Math.random() < dt * 12 * bad) this.smoke(x, y - 24, 16, 1.2, 0x2d2a2a, 0x111012, 1.8, 60, 0.55 * bad + 0.15); if (bad > 0.6 && Math.random() < dt * 3) this.sparks(x + R(-14, 14), y - 18, 12, 5, 0xffffff, 0xffa020); }
  exhaust(x: number, y: number, dir: number, moving: boolean, dt: number) { if (Math.random() < dt * (moving ? 22 : 3)) this.many(1.2, () => ({ frame: 'fx-smoke1', x: x - dir * 26, y: y - 20, vx: -dir * R(10, 44), vy: -R(8, 32), wind: 3, life: R(0.6, 1.3), s0: 0.05, s1: moving ? 0.26 : 0.14, a0: 0.34, c0: 0x77736e, c1: 0x3f3d3c })); }
  tracks(x: number, y: number, dir: number, dt: number) { if (Math.random() < dt * 40) this.many(1, () => ({ frame: 'fx-smoke1', x: x - dir * R(10, 28), y: y - 2, vx: -dir * R(10, 70), vy: -R(4, 40), drag: 2, wind: 2, life: R(0.5, 1.1), s0: 0.08, s1: 0.32, a0: 0.5, c0: this.soil })); if (Math.random() < dt * 24) this.many(1, (i) => ({ frame: `fx-chunk${i % 3}`, x: x - dir * 24, y: y - 3, vx: -dir * R(20, 120), vy: -R(40, 150), g: 560, life: 0.6, s0: 0.16, s1: 0.1, a0: 1, a1: 0.5, c0: this.soil })); }
  land(x: number, y: number, k: number) { this.dust(x, y, 34 + 30 * k, 8 + 10 * k, 0.55); if (k > 0.5) this.debris(x, y, 20, 8); }
  splash(x: number, y: number) { const c = THEMES[this.map].hazard; const t = hexNum(c.top), g = hexNum(c.glow); this.many(54, () => { const q = R(-2.4, -0.7), v = R(120, 480); return { frame: 'fx-core', x: x + R(-16, 16), y, vx: Math.cos(q) * v * 0.6, vy: Math.sin(q) * v, g: 620, life: R(0.6, 1.4), s0: R(0.1, 0.28), s1: 0.04, a0: 0.9, c0: g, c1: t }; }); this.ring(x, y, 80, g, 0.6, 0.5); this.smoke(x, y - 10, 46, 9, g, t, 1.6, 40, 0.5); }
  teleport(x: number, y: number) { this.ring(x, y - 18, 70, 0xc084fc, 0.5, 1); this.flash(x, y - 18, 100, 0xc084fc, 0.4); this.many(34, () => ({ frame: 'fx-core', x: x + R(-26, 26), y: y - R(0, 40), vy: -R(40, 220), life: R(0.4, 1), s0: 0.16, s1: 0.02, c0: 0xf0d9ff, c1: 0x7c3aed, add: true })); }
  sparkle(x: number, y: number, c: number, n = 24) { this.many(n, () => ({ frame: 'fx-core', x: x + R(-28, 28), y: y - R(0, 34), vy: -R(20, 90), life: R(0.5, 1.2), s0: 0.13, s1: 0.02, c0: 0xffffff, c1: c, add: true })); }
  zone(z: ZoneState, dt: number) {
    if (z.kind === 'fire') { for (const q of z.points) { if (Math.random() < dt * 16) this.many(1, () => ({ frame: 'fx-fire', x: q.x + R(-9, 9), y: q.y - 2, vx: R(-6, 6), vy: -R(26, 80), wind: 4, life: R(0.35, 0.8), s0: R(0.24, 0.42), s1: 0.06, a0: 0.85, c0: 0xffdc7a, c1: 0xd62800, add: true, rot: R(0, 6) })); if (Math.random() < dt * 1.6) this.smoke(q.x, q.y - 22, 20, 1, 0x2a2322, 0x0f0d0e, 2.4, 60, 0.5); if (Math.random() < dt * 2.4) this.many(1, () => ({ frame: 'fx-core', x: q.x, y: q.y - 8, vx: R(-20, 20), vy: -R(50, 130), wind: 7, life: R(0.8, 1.7), s0: 0.07, s1: 0.02, c0: 0xffd98a, c1: 0xff3c00, add: true })); } }
    else for (const q of z.points) if (Math.random() < dt * 26) this.many(1.4, (i) => { const t = R(0, 6.28), d = Math.sqrt(Math.random()) * z.r; return { frame: i % 2 ? 'fx-smoke1' : 'fx-smoke2', x: q.x + Math.cos(t) * d, y: q.y + Math.sin(t) * d * 0.55, vx: R(-10, 10), vy: R(-9, 6), wind: 1.4, life: R(1.8, 3.4), s0: 0.55, s1: 1.15, a0: 0.4, a1: 0, fadeIn: 0.7, rot: R(0, 6), vr: R(-0.3, 0.3), c0: 0xb9ee55, c1: 0x4d8a14 }; });
  }

  // ------------------------------------------------ ambience
  weather(kind: string, v: Phaser.Geom.Rectangle, dt: number, wind: number) {
    const add = (rate: number, f: () => PDef) => { const k = rate * dt * this.o.density * Math.min(1.6, v.width / 1200); for (let i = Math.floor(k + Math.random()); i > 0; i--) this.p.emit(f()); };
    const x = () => R(v.left - 60, v.right + 60);
    if (kind === 'snow') add(46, () => ({ frame: 'fx-flake', x: x(), y: v.top - 10, vx: R(-14, 14) + wind * 7, vy: R(60, 130), wind: 4, life: v.height / 85, s0: R(0.18, 0.55), s1: 0.3, a0: 0.95, a1: 0.7 }));
    if (kind === 'ash') { add(18, () => ({ frame: 'fx-flake', x: x(), y: v.top - 10, vx: wind * 7, vy: R(30, 70), wind: 4, life: v.height / 45, s0: R(0.1, 0.3), s1: 0.12, a0: 0.8, a1: 0.4, c0: 0x57504f })); if (this.map === 'VOLCANO_ISLAND') add(16, () => ({ frame: 'fx-core', x: x(), y: v.bottom, vx: R(-20, 20), vy: -R(50, 150), wind: 5, life: R(2, 5), s0: 0.07, s1: 0.02, c0: 0xffd27a, c1: 0xff3c00, add: true })); }
    if (kind === 'sand') { const s = Math.sign(wind) || 1; add(24, () => ({ frame: 'fx-spark', x: s > 0 ? v.left - 40 : v.right + 40, y: R(v.top + v.height * 0.25, v.bottom), vx: s * R(260, 560) + wind * 14, vy: R(-14, 26), life: v.width / 380, s0: R(0.4, 0.9), s1: 0.5, a0: 0.45, a1: 0.2, face: true, c0: 0xf8dba2 })); add(3, () => ({ frame: 'fx-smoke1', x: s > 0 ? v.left - 90 : v.right + 90, y: R(v.top + v.height * 0.45, v.bottom), vx: s * R(110, 240) + wind * 8, life: v.width / 210, s0: 2, s1: 3.4, a0: 0.15, a1: 0, fadeIn: 0.6, c0: 0xe9c27c })); }
    if (kind === 'pollen') { add(5, () => ({ frame: 'fx-leaf', x: x(), y: v.top + R(0, v.height * 0.4), vx: R(-14, 14) + wind * 9, vy: R(16, 44), wind: 5, life: R(4, 8), s0: 0.75, s1: 0.75, a0: 0.95, a1: 0, rot: R(0, 6), vr: R(-3, 3), c0: Math.random() < 0.5 ? 0x9bc53d : 0xe9c46a })); add(4, () => ({ frame: 'fx-core', x: x(), y: R(v.top, v.bottom), vx: R(-10, 10), vy: R(-12, 4), wind: 2, life: R(3, 6), s0: 0.05, s1: 0.05, a0: 0.7, a1: 0, fadeIn: 1, c0: 0xfffbd1 })); }
    if (kind === 'dust') add(3, () => ({ frame: 'fx-core', x: x(), y: R(v.top, v.bottom), vx: R(-6, 6), vy: R(-6, 6), life: R(4, 8), s0: 0.04, s1: 0.04, a0: 0.6, a1: 0, fadeIn: 1.5, c0: 0xdfe6ff }));
  }

  update(dt: number) {
    this.time += dt;
    this.p.update(dt);
    for (const b of this.booms) {
      if (b.delay > 0) { b.delay -= dt; if (b.delay > 0) continue; b.delay = 0; b.img.setVisible(true); }
      if (!b.img.visible) continue;
      b.age += dt; const t = b.age / b.life; if (t >= 1) { b.img.setVisible(false); continue; }
      b.img.setFrame(`boom-${Math.min(15, Math.floor(t ** 0.8 * 16))}`).setScale(b.s * (0.8 + 0.35 * t)); b.img.y -= b.rise * dt;
    }
    for (const f of this.flashes) if (f.active) { f.age += dt; const t = f.age / f.life; if (t >= 1) { f.active = false; f.img.setVisible(false); continue; } f.img.setScale(f.s0 + (f.s1 - f.s0) * (1 - (1 - t) ** 2.4)).setAlpha(f.a * (1 - t)); }
    const g = this.gfx; g.clear();
    this.bolts = this.bolts.filter((b) => (b.age += dt) < b.life);
    for (const b of this.bolts) {
      const a = (1 - b.age / b.life) * (Math.random() < 0.25 ? 0.5 : 1);
      for (const [w, al, c] of [[b.w * 4, 0.16, b.color], [b.w * 1.8, 0.45, b.color], [b.w * 0.7, 1, 0xffffff]] as const) { g.lineStyle(w, c, a * al); g.beginPath(); b.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokePath(); }
    }
    this.holes = this.holes.filter((h) => {
      h.age += dt; const k = Math.min(1, h.age * 2.6) * Math.min(1, Math.max(0, (h.until - h.age) * 5));
      h.swirl.setScale((h.r / 118) * k * 1.05).setRotation(-h.age * 7).setAlpha(0.95); h.core.setScale((h.r / 210) * k * (1 + Math.sin(h.age * 30) * 0.03));
      this.many(dt * 120, () => { const t = R(0, 6.28), d = R(0.5, 1) * h.r; return { frame: 'fx-spark', x: h.x + Math.cos(t) * d, y: h.y + Math.sin(t) * d, vx: (-Math.cos(t) - Math.sin(t) * 0.7) * d * 1.6, vy: (-Math.sin(t) + Math.cos(t) * 0.7) * d * 1.6, life: 0.55, s0: 0.75, s1: 0.1, face: true, c0: 0xf2ddff, c1: 0x7b2cbf, add: true }; });
      if (h.age >= h.until) { h.swirl.destroy(); h.core.destroy(); return false; }
      return true;
    });
    this.portals = this.portals.filter((q) => { q.age += dt; const k = Math.min(1, q.age * 2) * Math.min(1, Math.max(0, (q.life - q.age) * 3)); q.a.setScale(1.25 * k, 0.6 * k).setRotation(q.age * 3); q.b.setScale(0.9 * k, 0.42 * k).setRotation(-q.age * 5); if (q.age >= q.life) { q.a.destroy(); q.b.destroy(); return false; } return true; });
    this.storms = this.storms.filter((s) => { s.age += dt; if (s.age < s.life - 0.6) { this.many(dt * 60, (i) => ({ frame: i % 2 ? 'fx-smoke2' : 'fx-smoke1', x: s.x + R(-120, 120), y: s.y + R(-20, 14), vx: R(-10, 10), vy: R(-4, 4), life: R(0.9, 1.7), s0: 0.6, s1: 1.15, a0: 0.8, fadeIn: 0.3, c0: 0x3b4356, c1: 0x1b2030, rot: R(0, 6) })); if (Math.random() < dt * 7) this.bolt(s.x + R(-100, 100), s.y + R(-14, 10), s.x + R(-100, 100), s.y + R(-14, 14), 1.8, 0xbfdcff, 0.16); } return s.age < s.life; });
  }
}
