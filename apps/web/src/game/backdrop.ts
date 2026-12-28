import Phaser from 'phaser';
import { hexNum, THEMES } from '@tl/assets';
import type { MapId } from '@tl/shared';
import { Rng, type Terrain } from '@tl/physics';
import { usePrefs } from '../store';
import { Air, Atmosphere, buildAir } from './air';
import { hasArt, RANGES, SKY_FIT } from './art';
import { buildProp, buildScene, FORE_H, LIQUID_PX, propScale, propWidth } from './textures';

type Img = Phaser.GameObjects.Image;
interface Prop { img: Img; cloth: Phaser.GameObjects.Rope | null; x: number; y: number; name: string; vy: number; falling: boolean; sway: number; lean: number }
/** Props that grow and give way to the wind, and how much. */
const SOFT: Record<string, number> = { tree: 1, pine: 0.8, bush: 1.5, deadtree: 0.5 };
/** Tall props stay upright, the others lie on the slope. */
const UPRIGHT = new Set(['tree', 'pine', 'cactus', 'deadtree', 'lamp', 'dome', 'dish', 'banner']);
/** Stacked by hand, so only on nearly level ground. */
const BUILT = new Set(['crates', 'sandbag', 'pod', 'dome', 'dish', 'trap']);
const GLOW: Partial<Record<MapId, number>> = { VOLCANO_ISLAND: 0.32, DESTROYED_CITY: 0.12, MOON_BASE: 0.1 };
const FLAG = { pole: 74, w: 42, h: 25, n: 9 };

/** Everything behind, below and in front of the battlefield: sky, light, clouds, ranges, props, liquid, foreground. */
export class Backdrop {
  private layers: Img[][] = []; private fore: Img[] = []; private foreA = 1;
  private clouds: { img: Img; x: number; y: number; s: number; k: number }[] = [];
  private props: Prop[] = [];
  private sea: { img: Img; back: boolean }[] = []; private glints: Img[] = []; private shine: Img | null = null; private lume: Img | null = null; private deep!: Phaser.GameObjects.Rectangle; private bands: Phaser.GameObjects.Graphics | null = null;
  private air: Air; private sky: Atmosphere; private floor: Phaser.GameObjects.Rectangle;
  private t = 0;
  constructor(private scene: Phaser.Scene, private map: MapId, private terrain: Terrain, private hazardY: number, seed: number, low: boolean, private onPropLost: (x: number, y: number) => void) {
    buildScene(scene, map, low); buildAir(scene, map);
    for (let i = 0; i < 4; i++) this.layers.push([0, 1, 2].slice(0, i ? 3 : 1).map(() => scene.add.image(0, 0, `bg-${map}-${i}`).setDepth(-40 + i * 5)));
    if (!low && scene.textures.exists(`fore-${map}`)) this.fore = [0, 1, 2].map(() => scene.add.image(0, 0, `fore-${map}`).setDepth(10.5));
    const th = THEMES[map], r = new Rng(seed ^ 0x77);
    // big clouds high up, long flat banks low over the horizon
    for (let i = 0; i < th.cloud.count; i++) { const bank = i % 3 === 2; this.clouds.push({ img: scene.add.image(0, 0, `cloud-${map}-${i % 3}`).setDepth(i % 2 ? -39 : -34.5).setAlpha(th.cloud.alpha * r.range(0.7, 1) * (bank ? 0.8 : 1)), x: (i + r.range(0, 0.7)) / th.cloud.count, y: bank ? r.range(0.3, 0.42) : r.range(0.05, 0.26), s: r.range(0.55, 1) * (bank ? 1.15 : i % 3 ? 0.7 : 1), k: r.range(0.6, 1.3) }); }
    this.sky = new Atmosphere(scene, map, low, usePrefs.getState().reduceFlash ? 0.3 : 1);
    this.floor = scene.add.rectangle(0, 0, 10, 10, hexNum(th.haze[0][0])).setOrigin(0).setDepth(-39.9).setVisible(false);
    this.plant(r);
    this.fill(low);
    this.air = new Air(scene, map, low ? 0.4 : 1);
  }

  /** For a device that cannot keep up: everything that covers much of the screen and only adds atmosphere goes. */
  lite() { for (const i of [...this.fore, ...this.glints]) i.destroy(); this.fore = []; this.glints = []; this.shine?.destroy(); this.shine = null; this.sky.lite(); this.air.lite(); }

  /** Scenery stands in small groups with open ground between them, tall things in the middle and at the back. */
  private plant(r: Rng) {
    const { terrain, map, scene } = this, th = THEMES[map], dense = propScale(scene); let flags = 0, last = -1;
    for (let cx = r.int(50, 150); cx < terrain.width - 40; cx += r.int(150, 270)) {
      let g = r.int(0, th.groups.length - 1); if (g === last) g = (g + 1) % th.groups.length; last = g;
      const names = th.groups[g]; let left = 0, right = 0;
      names.forEach((name, i) => {
        if (!hasArt(`prop-${name}-0`) || (name === 'banner' && flags >= 4)) return;
        const w = propWidth(name), side = i % 2 ? 1 : -1, near = name === 'banner' ? 0.5 : 0.36, x = Math.round(i ? cx + side * ((side > 0 ? right : left) + w * near) : cx);
        if (!i) left = right = w * 0.36; else if (side > 0) right += w * 0.62; else left += w * 0.62;
        if (x < 30 || x > terrain.width - 30) return;
        const y = terrain.scanDown(x, 0), half = Math.min(26, w * 0.32); if (y > this.hazardY - 14 || terrain.get(x, y) === 3) return;
        const a = terrain.scanDown(x - half, y - 40), b = terrain.scanDown(x + half, y - 40), up = UPRIGHT.has(name), slope = Math.atan2(b - a, half * 2);
        if (Math.abs(slope) > (up ? 0.75 : BUILT.has(name) ? 0.3 : 0.6) || this.props.some((p) => Math.abs(p.x - x) < 13)) return;
        const back = i > 0 && !up ? 0 : i, s = name === 'banner' ? 1 : r.range(0.84, 1.1) * (up && i ? 0.86 : 1), lean = up ? 0 : slope * 0.85, foot = up ? Math.max(y, Math.min(Math.max(a, b), y + 9)) + 2 : y + 3;
        const img = scene.add.image(x, foot, buildProp(scene, name, r.int(0, 5))).setOrigin(0.5, 1).setScale(s / dense).setRotation(lean).setDepth(-1 - (up ? 0.2 : 0) - back * 0.01);
        // a little air between the viewer and the second row
        if (up && i) img.setTint(0xd4dae4);
        this.props.push({ img, cloth: name === 'banner' ? this.flag() : null, x, y, name, vy: 0, falling: false, sway: r.range(0, 6), lean }); if (name === 'banner') flags++;
      });
    }
  }

  /** The liquid: a rendered strip that repeats, a second one behind the land, glints that slide the other way. */
  private fill(low: boolean) {
    const { scene, map } = this, h = THEMES[map].hazard, key = `sea-${map}`;
    if (!scene.textures.exists(key)) { this.bands = scene.add.graphics().setDepth(7); return; }
    for (let i = 0; i < 10; i++) { const back = i >= 5; this.sea.push({ img: scene.add.image(0, 0, key).setOrigin(0).setScale(1 / LIQUID_PX).setDepth(back ? -0.6 : 7).setTint(back ? 0xb9c4d0 : 0xffffff), back }); }
    this.deep = scene.add.rectangle(0, 0, 10, 10, hexNum(h.deep)).setOrigin(0).setDepth(7);
    // lava, slime and the void light up the ground above them
    if (GLOW[map]) this.lume = scene.add.image(0, 0, 'air-haze').setDepth(6.9).setBlendMode(Phaser.BlendModes.ADD).setTint(hexNum(h.glow === '#ffe28a' ? '#ff6a1c' : h.glow));
    if (low) return;
    for (let i = 0; i < 5; i++) this.glints.push(scene.add.image(0, 0, `${key}-glint`).setOrigin(0).setScale(1 / LIQUID_PX).setDepth(7.1).setBlendMode(Phaser.BlendModes.ADD));
    this.shine = scene.add.image(0, 0, 'air-glow').setDepth(7.2).setBlendMode(Phaser.BlendModes.ADD).setTint(hexNum(THEMES[map].sun.color));
  }

  /** Props standing on ground that has just been removed fall and break. */
  carved() { for (const p of this.props) if (!p.falling && !this.terrain.solid(p.x, p.y + 3) && !this.terrain.solid(p.x, p.y + 7)) p.falling = true; }

  /** tanks: the foreground fades away before it could cover one of them. stage: how much of the screen, from the top, the scenery is laid out for; an upright phone has its controls below that. */
  update(dt: number, cam: Phaser.Cameras.Scene2D.Camera, wind: number, tanks: Iterable<{ x: number; y: number }> = [], stage = cam.height) {
    this.t += dt; const near = [...tanks];
    const z = cam.zoom, W = cam.width, F = cam.height, H = Math.min(F, stage), tall = H < F, mx = cam.scrollX + W / 2, my = cam.scrollY + F / 2, world = this.terrain.width;
    const place = (img: Img, sx: number, sy: number, sc: number, sy2 = sc) => { img.setPosition(mx + (sx - W / 2) / z, my + (sy - F / 2) / z).setScale(sc / z, sy2 / z); };
    const alt = (my - (F - H) / 2 / z - 780) * z, zr = Phaser.Math.Clamp(z / ((tall ? H * 1.78 : W) / 1500), 0.4, 1.6), dx = mx - world / 2;
    // the sky picture is a little larger than the view and gives way slightly
    const sky = this.layers[0][0], ks = Math.max(W / sky.width, H / sky.height) * SKY_FIT, freeX = (sky.width * ks - W) / 2, freeY = (sky.height * ks - H) / 2;
    // a narrow view shows only a part of the sky, so it is hung with the light in the picture
    const sun = tall ? Phaser.Math.Clamp((0.5 - THEMES[this.map].sun.x) * sky.width * ks + W * (THEMES[this.map].sun.rays ? 0.44 : 0.12), -freeX, freeX) : 0;
    const skyX = W / 2 + Phaser.Math.Clamp(sun - Phaser.Math.Clamp((dx / world) * 2, -1, 1) * (tall ? Math.min(freeX, W * 0.3) : freeX), -freeX, freeX), skyY = H / 2 - Phaser.Math.Clamp(alt / (H * 1.2), -1, 1) * freeY; place(sky, skyX, skyY, ks);
    const spot = [{ x: skyX - (sky.width * ks) / 2, y: skyY - (sky.height * ks) / 2, w: sky.width * ks, h: sky.height * ks }], foot: number[] = [];
    RANGES.forEach(({ par, base, hgt, zi }, i) => {
      const L = this.layers[i + 1], s = ((H * hgt) / L[0].height) * (1 + (zr - 1) * zi), w = L[0].width * s, h = L[0].height * s;
      const y = H * base - alt * par * 0.9 - h / 2 + H * 0.06;
      let x = W / 2 - dx * par * z;
      x = ((((x % w) + w) % w) + w) % w;
      L.forEach((img, k) => place(img, x + (k - 1) * w, y, s + 0.002));
      spot.push({ x: x - w / 2, y: y - h / 2, w, h }); foot.push(y - h * [0.02, 0.06, 0.08][i]);
    });
    // below the feet of the ranges a tall screen goes on: the haze of the valley
    if (this.floor.setVisible(tall).visible) { const y0 = Math.min(...foot) - H * 0.04; this.floor.setPosition(mx - W / 2 / z - 2, my + (y0 - F / 2) / z).setSize(W / z + 4, (F - y0) / z + 4); }
    for (const c of this.clouds) {
      c.x += dt * (wind * 0.0016 + 0.0022) * c.k; c.x = ((c.x % 1.5) + 1.5) % 1.5;
      place(c.img, (c.x - 0.25) * Math.max(W, H * 1.6) - dx * 0.05 * c.k * z, c.y * H - alt * 0.06, (c.s * H * 0.36) / c.img.height);
    }
    this.sky.update({ W, H, full: F, z, mx, my, wind, dt, t: this.t }, place, (l, x, y) => { const p = spot[l]; let px = p.x + x * p.w; if (l) while (px > W + p.w / 2) px -= p.w; return { x: px, y: p.y + y * p.h }; }, foot);
    this.air.update({ W, H: F, z, mx, my, wind, dt, t: this.t });
    const x0 = mx - W / 2 / z - 20, x1 = mx + W / 2 / z + 20, y1 = my + F / 2 / z + 20;
    this.sway(dt, wind, near, x0, x1);
    if (this.bands) this.drawBands(this.bands, x0, x1, y1); else this.liquid(x0, x1, y1, W, z);
    if (this.fore.length) this.foreground(place, W, F, z, dx, alt, mx, my, dt, near);
  }

  private sway(dt: number, wind: number, tanks: { x: number; y: number }[], x0: number, x1: number) {
    const push = Phaser.Math.Clamp(wind / 15, -1, 1);
    for (const p of this.props) {
      const seen = p.x > x0 - 90 && p.x < x1 + 90; p.img.visible = seen; p.cloth?.setVisible(seen); if (!seen && !p.falling) continue;
      if (p.falling) {
        p.vy += 500 * dt; p.y += p.vy * dt; p.img.y += p.vy * dt; p.img.rotation += dt * 1.6; p.cloth?.setVisible(false);
        if (this.terrain.solid(p.x, p.y) || p.y > this.hazardY) { this.onPropLost(p.x, p.y); p.img.destroy(); p.cloth?.destroy(); p.name = ''; }
        continue;
      }
      const soft = SOFT[p.name]; if (soft) p.img.rotation = p.lean + soft * (Math.sin(this.t * 1.5 + p.sway) * (0.007 + Math.abs(push) * 0.02) + push * 0.045);
      // a crown right behind a tank turns pale, so the tank stays readable
      if (soft) { const a = tanks.some((t) => Math.abs(t.x - p.x) < 48 && Math.abs(t.y - p.y) < 70) ? 0.42 : 1; p.img.alpha += (a - p.img.alpha) * Math.min(1, dt * 6); }
      if (p.cloth) this.wave(p.cloth, p.x + 1, p.img.y - FLAG.pole + 4, wind);
    }
    this.props = this.props.filter((p) => p.name);
  }

  /** The banner shows the wind: it hangs in still air, and streams and snaps in a strong one. Only its vertices move. */
  private flag() {
    const pts = Array.from({ length: FLAG.n + 1 }, (_, i) => new Phaser.Math.Vector2(i * 5, 0)), f = this.scene.add.rope(0, 0, 'prop-cloth-0', undefined, pts, true).setDepth(-0.9); f.dirty = false; return f;
  }
  private wave(f: Phaser.GameObjects.Rope, x: number, y: number, wind: number) {
    const s = Math.min(1, Math.abs(wind) / 9), dir = wind < 0 ? -1 : 1, v = f.vertices, n = FLAG.n, rise = Math.sqrt(s), col = f.colors; let px = 0, py = 0;
    for (let i = 0; i <= n; i++) {
      const k = i / n, ph = this.t * (2.2 + s * 9) - k * (4 + s * 3), w = Math.sin(ph) * (0.8 + s * 2.8) * k, shade = 0.8 + 0.2 * Math.cos(ph) * Math.min(1, k * 3) * (0.35 + s);
      // the top edge stays tied to the pole while the free end sinks when the wind drops
      if (i) { const a = (1 - rise) * (0.45 + 0.85 * k); px += (Math.cos(a) * FLAG.w) / n; py += (Math.sin(a) * FLAG.w) / n; }
      const X = x + dir * px, h = FLAG.h * (1 - 0.1 * (1 - rise) * k);
      v[i * 4] = X + dir * w * 0.25; v[i * 4 + 1] = y + py + w; v[i * 4 + 2] = X - dir * (1 - rise) * k * 7 + dir * w * 0.1; v[i * 4 + 3] = y + py + h + w * 0.8;
      const c = Math.min(255, 255 * shade) | 0; col[i * 2] = col[i * 2 + 1] = (c << 16) | (c << 8) | c;
    }
    f.dirty = false;
  }

  private liquid(x0: number, x1: number, bottom: number, W: number, z: number) {
    const y = this.hazardY + 2 + Math.sin(this.t * 0.7) * 1.6, on = bottom > y - 30, tex = this.sea[0].img, w = tex.width / LIQUID_PX, h = tex.height / LIQUID_PX, hz = THEMES[this.map].hazard, slow = hz.alpha === 1 || this.map === 'DESERT_WAR' ? 0.35 : 1;
    const run = (imgs: Img[], off: number, yy: number) => { const s = Math.floor((x0 - off) / w) * w + off; imgs.forEach((m, i) => { const x = s + i * w; m.setVisible(on && x < x1).setPosition(x, yy); }); };
    run(this.sea.filter((s) => !s.back).map((s) => s.img), this.t * 9 * slow, y);
    run(this.sea.filter((s) => s.back).map((s) => s.img), -this.t * 5 * slow + 310, y - 9 + Math.sin(this.t * 0.9 + 2) * 1.2);
    run(this.glints, -this.t * 14 * slow + 120, y + 0.5); for (const g of this.glints) g.setAlpha(0.42 + 0.16 * Math.sin(this.t * 1.3));
    this.deep.setVisible(on).setPosition(x0, y + h - 0.5).setSize(x1 - x0, Math.max(1, bottom - y - h + 2));
    this.lume?.setVisible(on || bottom > y - 150).setPosition((x0 + x1) / 2, y - 42).setScale((x1 - x0) / 4, 210 / 128).setAlpha(GLOW[this.map]! * (0.85 + 0.15 * Math.sin(this.t * 1.1) + 0.06 * Math.sin(this.t * 7.3)));
    if (this.shine) { const s = THEMES[this.map].sun; this.shine.setVisible(on).setPosition(x0 + 20 + ((s.x * W) / z), y + 34).setScale(420 / 128, 46 / 128).setAlpha(s.bloom * 0.7); }
  }
  /** Used only while the rendered strip of this map is missing. */
  private drawBands(g: Phaser.GameObjects.Graphics, x0: number, x1: number, bottom: number) {
    const h = THEMES[this.map].hazard, y = this.hazardY + 16; g.clear(); if (bottom < y - 14) return;
    const wave = (x: number, k: number) => Math.sin(x / 46 + this.t * 1.5 + k) * 3.4 + Math.sin(x / 19 - this.t * 2.1 + k * 2) * 1.5, end = Math.max(bottom, y + 60);
    for (const [off, k, c, a] of [[-7, 1.7, h.top, h.alpha * 0.55], [0, 0, h.top, h.alpha], [16, 3, h.deep, h.alpha * 0.55], [38, 5, h.deep, 0.85]] as [number, number, string, number][]) { g.fillStyle(hexNum(c), a); g.beginPath(); g.moveTo(x0, end); for (let x = x0; x <= x1 + 14; x += 14) g.lineTo(x, y + off + wave(x, k)); g.lineTo(x1 + 14, end); g.closePath(); g.fillPath(); }
  }

  /** Dark, blurred things right in front of the lens. They stay in the lowest strip and sink away when the camera rises. */
  private foreground(place: (i: Img, x: number, y: number, s: number) => void, W: number, H: number, z: number, dx: number, alt: number, mx: number, my: number, dt: number, tanks: Iterable<{ x: number; y: number }>) {
    const im = this.fore[0], s = (H * FORE_H) / im.height, w = im.width * s, top = H * (1 - FORE_H * 0.74) - Math.min(0, alt * 0.35); let free = 1;
    for (const t of tanks) { const x = W / 2 + (t.x - mx) * z, y = H / 2 + (t.y - my) * z; if (x > -60 && x < W + 60 && y > top - H * 0.02 && y < H * 1.05) free = 0; }
    this.foreA += (free - this.foreA) * Math.min(1, dt * 5);
    const x = ((((W / 2 - dx * 1.35 * z) % w) + w) % w) - w / 2;
    this.fore.forEach((f, i) => { place(f, x + i * w, top + (im.height * s) / 2, s + 0.001); f.setAlpha(this.foreA).setVisible(this.foreA > 0.02 && top < H); });
  }
}
