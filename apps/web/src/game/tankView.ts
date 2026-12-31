import Phaser from 'phaser';
import { HP_NOTCH, TANKS } from '@tl/shared';
import type { TankState } from '@tl/protocol';
import { rad, supportY, tiltAt, type Terrain } from '@tl/physics';
import { scorchedPart, sheet } from './art';
import type { Fx } from './fx';
import { drawCrown, drawFlag, drawPlate, drawPlateName, teamColor } from './hudInk';
import { buildTank, TANK_FRAMES, TANK_SCALE } from './textures';

const FONT = '"Saira Condensed", "Be Vietnam Pro", sans-serif';

/** The models are drawn a little larger than their hit box so they read well, and larger again on an upright phone. */
export const GROW = 1.16; export const GROW_TALL = 1.5;
/** A boss is drawn bigger still, with a red rim; what a shell hits stays the same. */
const GROW_BOSS = 1.2, RIM = 0xf7303c;
/** Barrel length in the picture, in world pixels before growing, so the flash sits on the muzzle that is drawn. */
const BARREL: Record<TankState['type'], number> = { RANGER: 43, TITAN: 38, FALCON: 49, PHANTOM: 42, THUNDER: 43, INFERNO: 40, VIPER: 45, MAMMOTH: 35, GLACIER: 43, SABER: 50, PHOENIX: 42, OVERLORD: 43 };

/** The pictures hold 5 pixels per world pixel for close views. Seen from afar the graphics card would skip some of them, so there
 *  are copies in steps of the square root of 2, made before the battle starts. Every second one is an exact 2:1 average. */
function level(scene: Phaser.Scene, key: string, lod: number): string {
  if (!lod) return key;
  const name = `${key}@${lod}`, t = scene.textures;
  if (!t.exists(name)) { const im = t.get(level(scene, key, Math.max(0, lod - 2))).getSourceImage() as HTMLCanvasElement, k = lod > 1 ? 0.5 : Math.SQRT1_2, w = Math.round(im.width * k), h = Math.round(im.height * k); t.addCanvas(name, sheet(w, h, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h); })); }
  return name;
}

const LODS = 4;
/** Every picture a tank can need, made while the battlefield loads: one of these in the middle of a shot costs several frames. */
function stock(scene: Phaser.Scene, type: TankState['type'], paint: string, key: string) {
  const all = ['hull', 'turret', 'barrel'].map((p) => `${p}-${key}`); for (let i = 0; i < TANK_FRAMES; i++) all.push(`track-${type}-${i}`);
  for (const p of ['hull', 'turret'] as const) for (const n of [1, 2, 3] as const) { const t = `${p}-${key}-${n}`; if (!scene.textures.exists(t)) scene.textures.addCanvas(t, scorchedPart(type, p, paint, n)); all.push(t); }
  for (const t of [...all, 'iceblock', 'icerow']) for (let l = 1; l <= LODS; l++) level(scene, t, l);
}

/** Track, hull, turret and barrel are separate sprites joined by springs. */
export class TankView {
  x: number; y: number; tilt: number; angle: number; dir: 1 | -1;
  /** where the simulation says the tank is; the sprite eases towards it */
  tx: number; ty: number; tt: number;
  hp: number; maxHp: number; shield = 0; alive = true; hidden = false;
  /** tracks frozen to the ground: it cannot drive */ frozen = false;
  /** locked in a block of ice: it loses its turn */ iced = false;
  motion: { path: number[]; dt: number; t: number; splash?: boolean } | null = null;
  readonly root: Phaser.GameObjects.Container;
  private track: Phaser.GameObjects.Image; private hull: Phaser.GameObjects.Image; private turret: Phaser.GameObjects.Image; private barrel: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image; private bubble: Phaser.GameObjects.Image; private block: Phaser.GameObjects.Image; private row: Phaser.GameObjects.Image; private cold = 0; private coldV = 0; private clad = 0; private cladV = 0;
  /** The aim gauge takes the place of the name while this tank is aiming. */
  aiming = false;
  /** top of the name above the tank */ crown = 0;
  /** how many tanks stand in the same place and come first: then the name goes below the tracks */ under = 0;
  /** the name and the bar as they stand in the world, or null while they are not shown */ sign: { l: number; t: number; r: number; b: number } | null = null;
  private label: Phaser.GameObjects.Text; private flag: Phaser.GameObjects.Graphics; private plate: Phaser.GameObjects.Graphics; private drawn = '';
  private recoil = 0; private kick = 0; private rock = 0; private rockV = 0; private speed = 0; private wear = 0; private readonly key: string; private sus = 0; private susV = 0; private dist = 0; private lastX = 0; private lastY = 0; private shownHp: number; private flash = 0; private vis = 1;
  /** 1 as its turn passes in the ice: it shakes, but cannot get out */ shiver = 0;
  private lost: { img: Phaser.GameObjects.Image; vx: number; vy: number; vr: number; still: boolean } | null = null;
  moving = 0;
  constructor(private scene: Phaser.Scene, readonly s: TankState, private fx: Fx, private solid: (x: number, y: number) => boolean, private land: { terrain: Terrain; hazardY: number }) {
    const key = buildTank(scene, s.type, s.paint), k = 1 / TANK_SCALE, oy = 58 / 64; stock(scene, s.type, s.paint, key);
    const im = (t: string) => scene.add.image(0, 0, t).setOrigin(0.5, oy).setScale(k);
    this.barrel = scene.add.image(0, -24, `barrel-${key}`).setOrigin(4 / 56, 0.5).setScale(k);
    this.turret = im(`turret-${key}`); this.track = im(`track-${s.type}-0`); this.hull = im(`hull-${key}`);
    this.key = key; for (const i of [this.track, this.hull, this.turret, this.barrel]) this.names.set(i, i.texture.key);
    this.block = scene.add.image(0, 0, 'iceblock').setOrigin(0.5, 480 / 520).setDepth(5.5).setVisible(false); this.row = scene.add.image(0, 0, 'icerow').setOrigin(0.5, 486 / 520).setDepth(5.6).setVisible(false);
    this.root = scene.add.container(s.x, s.y, [this.track, this.hull, this.barrel, this.turret]).setDepth(5);
    if (s.boss) { for (const [dx, dy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5], [-1.1, -1.1], [1.1, -1.1]]) for (const of of [this.track, this.hull, this.barrel, this.turret]) this.rim.push({ of, dx, dy, im: scene.add.image(0, 0, of.texture.key).setOrigin(of.originX, of.originY).setTintFill(RIM) }); this.root.addAt(this.rim.map((r) => r.im), 0); }
    this.shadow = scene.add.image(s.x, s.y, 'fx', 'fx-glow').setTint(0x000000).setDepth(1).setAlpha(0.6);
    this.bubble = scene.add.image(0, 0, 'fx', 'fx-ring').setTint(0x5fd4ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(9).setVisible(false);
    this.flag = scene.add.graphics().setDepth(20); this.plate = scene.add.graphics().setDepth(20);
    this.label = scene.add.text(0, 0, s.name, { fontFamily: FONT, fontSize: '52px', fontStyle: '700', color: '#ffffff', stroke: '#05080d', strokeThickness: 11 }).setOrigin(0.5, 1).setDepth(21);
    this.x = this.tx = this.lastX = s.x; this.y = this.ty = this.lastY = s.y; this.tilt = this.tt = s.tilt; this.angle = s.angle; this.dir = s.dir;
    this.hp = this.shownHp = s.hp; this.maxHp = s.maxHp; this.shield = s.shield; this.hidden = !!s.hidden; this.vis = this.hidden ? 0 : 1;
    if (!s.alive) this.wreck(false);
  }
  get cx() { return this.x; }
  get cy() { return this.y - 16; }
  muzzle() { const g = this.grow, L = BARREL[this.s.type] * g, a = rad(this.angle), px = this.x + Math.sin(this.tilt) * 24 * g, py = this.y - Math.cos(this.tilt) * 24 * g; return { px, py, x: px + this.dir * Math.cos(a) * L, y: py - Math.sin(a) * L, rot: this.dir > 0 ? -a : Math.PI + a }; }
  /** On a computer the sprite follows its place like something heavy: it gathers speed, and rolls out instead of stopping dead. Only the picture; the simulation knows nothing of it. */
  glide = false; private vx = 0; private vy = 0; private vt = 0;
  jump(x: number, y: number, tilt: number) { this.vx = this.vy = this.vt = 0; this.x = this.tx = this.lastX = x; this.y = this.ty = this.lastY = y; this.tilt = this.tt = tilt; }
  target(x: number, y: number, tilt: number) { this.tx = x; this.ty = y; this.tt = tilt; }
  fired(power: number) { this.recoil = 1; this.kick = 0.02 + power / 4000; this.susV += 46; this.rockV -= 1.1 + power / 70; }
  hurt() { this.flash = 1; this.hold = 0.45; this.susV += 60; this.rockV += 1.4 * (Math.random() < 0.5 ? -1 : 1); }
  /** Battle scars follow the health: 1 below 60 %, 2 below 30 %, 3 is the wreck. The scarred pictures are made before the battle starts. */
  private scars(level: number) {
    if (level === this.wear) return;
    this.wear = level;
    for (const [p, im] of [['hull', this.hull], ['turret', this.turret]] as const) { const t = `${p}-${this.key}`, n = level ? `${t}-${level}` : t; this.names.set(im, n); this.show(im); }
  }
  private lod = -1; private names = new Map<Phaser.GameObjects.Image, string>();
  private show(im: Phaser.GameObjects.Image) { const n = this.names.get(im)!, w = this.scene.textures.get(n).getSourceImage().width; im.setTexture(level(this.scene, n, this.lod)); const k = w / im.frame.width / TANK_SCALE; im.setScale(k, im === this.barrel ? k * this.thick : k); }
  /** every level gives a visibly heavier gun, up to half as thick again; the muzzle stays where it is */
  private get thick() { return 1 + 0.025 * Math.min(20, (this.s.level ?? 1) - 1); }
  get grow() { const { width, height } = this.scene.scale; return (height > width ? GROW_TALL : GROW) * (this.s.boss ? GROW_BOSS : 1); }
  /** the red rim of a boss: every part once more, in one colour, a little to each side and behind the tank */
  private rim: { of: Phaser.GameObjects.Image; im: Phaser.GameObjects.Image; dx: number; dy: number }[] = [];

  /** The match forgets a wreck, so the picture lets it fall: down to the ground when that is blown away under it, and slowly under in water or lava. */
  private drop = 0; private sunk = false;
  /** it went under: nothing of it is shown any more */
  drown() { this.sunk = true; this.vis = 0; this.lost?.img.destroy(); this.lost = null; }
  private sink(dt: number) {
    const { terrain, hazardY } = this.land; let y = this.y;
    if (y > hazardY + 6) { if (this.drop > 40) this.fx.splash(this.x, hazardY + 12); this.drop = 0; y += 26 * dt; this.tt += this.dir * 0.12 * dt; if (y > hazardY + 74) { this.drown(); return; } }
    else {
      const g = supportY(terrain, this.x, y, 2);
      if (this.drop === 0 && Math.abs(g - y) < 2.5) return;
      this.drop += 620 * dt; const to = y + this.drop * dt;
      for (; y < to; y += 2) { const s = supportY(terrain, this.x, y, 3); if (s <= y + 2) { y = s; this.tt = tiltAt(terrain, this.x, y); if (this.drop > 150) this.fx.land(this.x, y, Math.min(1, this.drop / 600)); this.drop = 0; break; } }
    }
    this.y = this.ty = y; this.vy = 0; this.tilt += (this.tt - this.tilt) * (1 - Math.exp(-dt * 9));
  }

  revive(hp: number) { this.sunk = false; this.drop = 0; this.root.setDepth(5); this.alive = true; this.hp = this.shownHp = hp; this.scars(0); for (const i of [this.hull, this.track, this.turret, this.barrel]) i.clearTint().setVisible(true); this.lost?.img.destroy(); this.lost = null; this.label.setVisible(true); }
  wreck(explode: boolean) {
    this.alive = false; this.hp = 0;
    this.drop = 0; this.root.setDepth(3.5); // behind every tank that still fights
    this.scars(3); this.hull.clearTint().setRotation(0.03); this.hull.y = 2.5; this.track.setTint(0x6a625c);
    this.turret.setVisible(false); this.barrel.setVisible(false); this.label.setVisible(false); this.bubble.setVisible(false);
    const img = this.scene.add.image(this.x - this.dir * 20, this.y - 2, this.turret.texture.key).setOrigin(0.5, 34 / 64).setScale(this.grow * this.turret.scaleX * this.dir, this.grow * this.turret.scaleX).setDepth(3.4);
    this.lost = { img, vx: explode ? -this.dir * 90 + (Math.random() - 0.5) * 120 : 0, vy: explode ? -430 : 0, vr: explode ? 7 * -this.dir : 0, still: false };
    if (explode) img.setPosition(this.x, this.y - 30); else for (let n = 0; n < 240 && !this.sunk; n++) this.sink(0.05); // found like this on loading: it has long come to rest
  }

  /** While flying the scene moves the tank along the path of its glider. */
  flying = false;
  update(dt: number, zoom: number, current: boolean, dpr: number, time: number, icons: { ally: boolean | null }) {
    if (this.motion) {
      const m = this.motion; m.t += dt;
      const n = m.path.length / 3, f = m.t / m.dt, i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), k = Math.min(1, f - i), P = m.path, py = this.y;
      this.x = P[i * 3] + (P[j * 3] - P[i * 3]) * k; this.y = P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * k; this.tilt = P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * k;
      const vy = (this.y - py) / Math.max(dt, 0.001);
      if (dt > 0 && this.fallV > 160 && vy < this.fallV * 0.3 && !this.hidden) { const q = Math.min(1, this.fallV / 600); this.susV += this.fallV * 0.5; this.fx.land(this.x, this.y, q); this.fx.shake(q * 5); }
      if (dt > 0) this.fallV = vy;
      if (f >= n - 1) { this.target(P[(n - 1) * 3], P[(n - 1) * 3 + 1], P[(n - 1) * 3 + 2]); this.motion = null; this.fallV = 0; } this.vx = this.vy = this.vt = 0;
    } else if (this.glide) {
      // a critically damped spring, solved exactly: as steady at 20 pictures a second as at 144
      const w = 17, e = Math.exp(-w * dt), go = (p: number, v: number, to: number): [number, number] => { const o = p - to, c = v + w * o; return Math.abs(o) < 0.01 && Math.abs(v) < 0.5 ? [to, 0] : [to + (o + c * dt) * e, (v - w * c * dt) * e]; };
      [this.x, this.vx] = go(this.x, this.vx, this.tx); [this.y, this.vy] = go(this.y, this.vy, this.ty); [this.tilt, this.vt] = go(this.tilt, this.vt, this.tt);
    } else {
      const e = 1 - Math.exp(-dt * 18);
      this.x += (this.tx - this.x) * e; this.y += (this.ty - this.y) * e; this.tilt += (this.tt - this.tilt) * e;
    }
    if (!this.alive && !this.motion && !this.sunk && dt > 0) this.sink(dt);
    const dx = this.x - this.lastX; this.lastX = this.x; this.lastY = this.y;
    this.dist += dx * this.dir; this.moving = Math.max(0, this.moving - dt * 4);
    if (Math.abs(dx) > 0.12 && this.alive) this.moving = 1;
    const g = this.grow, lod = Phaser.Math.Clamp(Math.floor(2 * Math.log2(TANK_SCALE / (g * zoom))), 0, LODS); // rounded down: never fewer picture pixels than screen pixels
    if (lod !== this.lod) { this.lod = lod; for (const i of this.names.keys()) this.show(i); }
    if (this.alive) { const n = `track-${this.s.type}-${((Math.floor(this.dist / (1.1 * g)) % TANK_FRAMES) + TANK_FRAMES) % TANK_FRAMES}`; if (n !== this.names.get(this.track)) { this.names.set(this.track, n); this.show(this.track); } }
    this.recoil *= Math.exp(-dt * 7); this.kick *= Math.exp(-dt * 6); this.flash = Math.max(0, this.flash - dt * 5);
    // the body rocks on its suspension: back when firing or pulling away, nose down when braking
    const v = this.motion || this.flying ? 0 : (dx * this.dir) / Math.max(dt, 0.001), acc = Phaser.Math.Clamp((v - this.speed) / 60, -1.5, 1.5);
    this.speed += (v - this.speed) * (1 - Math.exp(-dt * 9)); this.rockV += (-this.rock * 190 - this.rockV * 11 - acc * 3.2) * dt; this.rock = Phaser.Math.Clamp(this.rock + this.rockV * dt, -0.1, 0.1);
    this.susV += (-this.sus * 420 - this.susV * 17) * dt; this.sus = Phaser.Math.Clamp(this.sus + this.susV * dt, -3, 4.5);
    const idle = this.alive ? Math.sin(time * (18 + TANKS[this.s.type].engine.freq / 8)) * (this.moving > 0 ? 0.42 : 0.16) : 0;
    const body = this.sus + idle + this.charge * (1.2 + Math.sin(time * 70) * 0.5);
    const back = Math.max(this.recoil * 9, this.charge * 6 + this.charge * Math.sin(time * 90) * 0.7);
    this.shiver = Math.max(0, this.shiver - dt * 0.8); this.root.setPosition(this.x + (this.shiver > 0 ? Math.sin(time * 75) * 1.5 * Math.min(1, this.shiver * 3) : 0), this.y + 1.5).setRotation(this.tilt - this.kick * this.dir).setScale(this.dir * g, g);
    if (this.alive) { this.hull.setRotation(this.rock).y = body; this.turret.setRotation(this.rock).y = body; this.scars(this.hp > this.maxHp * 0.6 ? 0 : this.hp > this.maxHp * 0.3 ? 1 : 2); }
    const px0 = Math.sin(this.rock) * 24, py0 = -Math.cos(this.rock) * 24;
    const th = -rad(this.angle) - this.dir * this.tilt + this.rock * 0.4;
    this.barrel.setPosition(px0 - Math.cos(th) * back, py0 + body - Math.sin(th) * back).setRotation(th);
    const want = this.hidden || this.sunk ? 0 : 1;
    this.vis += (want - this.vis) * (1 - Math.exp(-dt * 5));
    this.root.setAlpha(this.vis).setVisible(this.vis > 0.02);
    if (this.alive) { const c = this.flash > 0.5 ? 0xffffff : this.frozen || this.iced ? 0xa9e4ff : 0xffffff; for (const i of [this.hull, this.turret, this.track, this.barrel]) { if (this.flash > 0.5) i.setTintFill(0xffffff); else if (this.frozen || this.iced) i.setTint(c); else i.clearTint(); } }
    for (const { of, im, dx, dy } of this.rim) { if (im.texture !== of.texture) im.setTexture(of.texture.key); im.setPosition(of.x + dx, of.y + dy).setRotation(of.rotation).setScale(of.scaleX, of.scaleY).setVisible(this.alive); }
    this.shadow.setPosition(this.x, this.y + 3).setScale(0.74 * g, 0.17).setRotation(this.tilt).setAlpha(0.95 * this.vis);
    if (this.lost?.still && !this.solid(this.lost.img.x, this.lost.img.y + 9)) this.lost.still = false; // the ground it lay on is gone
    if (this.lost && this.lost.img.y > this.land.hazardY + 34) { this.lost.img.destroy(); this.lost = null; }
    if (this.lost && !this.lost.still) { const l = this.lost; l.vy += 620 * dt; l.img.x += l.vx * dt; l.img.y += l.vy * dt; l.img.rotation += l.vr * dt; if (l.vr) this.fx.trail('wreck', l.img.x, l.img.y, l.vx, l.vy, dt); if (l.vy > 0 && this.solid(l.img.x, l.img.y + 6)) { if (l.vy < 90) l.still = true; l.vy *= -0.28; l.vx *= 0.5; l.vr *= 0.35; l.img.y -= 2; } if (l.img.y > 2000) l.still = true; }
    if (this.hold > 0) this.hold -= dt; else this.shownHp += (this.hp - this.shownHp) * (1 - Math.exp(-dt * 6));

    this.frost(dt, g, zoom);
    const shield = this.alive && this.shield > 0 && !this.hidden;
    this.bubble.setVisible(shield); if (shield) this.bubble.setPosition(this.x, this.y - 15 * g).setScale(0.31 * g + Math.sin(time * 4) * 0.008).setAlpha(0.55 + Math.sin(time * 7) * 0.12);
    const show = this.alive && this.vis > 0.15;
    this.flag.clear(); this.label.setVisible(show); this.plate.setVisible(show);
    if (!show) { this.sign = null; return; }
    const u = this.signU(zoom, dpr), up = this.signY(0, u), by = this.signY(this.under, u);
    const foe = icons.ally !== true; this.crown = up - (this.s.boss ? 40 : 19) * u; this.label.setPosition(this.x, by - 3 * u).setScale(0.26 * u).setAlpha(this.aiming ? 0 : this.vis);
    // a rival is known by more than its paint: a flag on the hull and the name on a plate, both in the colour of its side
    const c = foe ? Phaser.Display.Color.HexStringToColor(teamColor(this.s.team)).color : 0; if (foe) drawFlag(this.flag, this.x - this.dir * 31 * g, this.y - 20 * g, u, c, -this.dir, time);
    // the dial says it all while aiming; the name and the bar would only stand in its way. They are drawn around 0, 0 in screen pixels, and again only when they show something else
    this.plate.setPosition(this.x, by).setScale(u);
    const o = { hp: this.hp / this.maxHp, shown: this.shownHp / this.maxHp, step: HP_NOTCH / this.maxHp, shield: this.shield / 350, team: this.s.team, bob: current && !this.s.boss ? Math.sin(time * 6) : null }, bounce = this.s.boss && current ? Math.sin(time * 6) * 2.5 : 0, w = this.label.displayWidth / u, half = Math.max(w / 2 + 11, 45) * u, now = this.aiming ? '' : `${c},${w.toFixed(3)},${o.hp},${Math.abs(o.shown - o.hp) < 1e-4 ? '' : o.shown},${o.step},${o.shield},${o.bob},${teamColor(o.team)},${bounce}`;
    this.sign = this.aiming ? null : { l: this.x - Math.max(half, 59 * u), r: this.x + half, t: by - 23 * u, b: by + 11 * u };
    if (now === this.drawn) return;
    this.drawn = now; this.plate.clear(); if (!now) return;
    if (foe) drawPlateName(this.plate, 0, -12, w + 9, 1, c);
    if (this.s.boss) drawCrown(this.plate, 0, -26 - bounce, 1);
    drawPlate(this.plate, -1.8 /* the slant leans right */, 0, 1, o);
  }
  /** The ice springs up out of the ground, a little too far, and settles; it breaks off at once (Fx.shatter). */
  private frost(dt: number, g: number, zoom: number) {
    const spring = (s: number, v: number, on: boolean): [number, number] => { if (!on) return [0, 0]; for (let i = 0; i < 4; i++) { v += ((1 - s) * 420 - v * 22) * (dt / 4); s += v * (dt / 4); } return [s, v]; };
    [this.cold, this.coldV] = spring(this.cold, this.coldV, this.alive && (this.frozen || this.iced) && !this.sunk); [this.clad, this.cladV] = spring(this.clad, this.cladV, this.alive && this.iced && !this.sunk);
    const lod = Phaser.Math.Clamp(Math.floor(2 * Math.log2(TANK_SCALE / (0.74 * g * zoom))), 0, LODS);
    for (const [im, key, s] of [[this.block, 'iceblock', this.clad], [this.row, 'icerow', this.cold]] as const) {
      im.setVisible(s > 0.02 && !this.hidden); if (!im.visible) continue;
      const n = level(this.scene, key, lod); if (im.texture.key !== n) im.setTexture(n); const k = (800 / im.frame.width / TANK_SCALE) * g * 0.74;
      im.setPosition(this.x, this.y + 3).setRotation(this.tilt).setScale(k * Math.min(1.1, 0.55 + 0.45 * s), k * s);
    }
  }
  /** size of the name and the bar: smaller when the view is wide, or a row of tanks hides behind its own bars */
  signU(zoom: number, dpr: number) { return (dpr / zoom) * Phaser.Math.Clamp((zoom / dpr) * 1.3, 0.72, 1); }
  /** where the bar stands: above the tank, or in the given row below the tracks */
  signY(row: number, u: number) { return row ? this.y + (4 + 32 * row) * u : this.y - 6 - 58 * this.grow - 10 * u; }
  private fallV = 0;
  /** 0..1 while the shot is being charged: the barrel draws back and the tank trembles */
  charge = 0;
  /** seconds the lost part of the health bar stays white before it drains */
  private hold = 0;
}
