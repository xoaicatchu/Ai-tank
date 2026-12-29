import Phaser from 'phaser';
import { hexNum, THEMES } from '@tl/assets';
import type { MapId } from '@tl/shared';
import { Rng, type Terrain } from '@tl/physics';
import { usePrefs } from '../store';
import { Air, Atmosphere, buildAir } from './air';
import { art, hasArt, RANGES, SKY_FIT } from './art';
import { buildProp, buildScene, LIQUID_W, propScale, propWidth } from './textures';

type Img = Phaser.GameObjects.Image;
interface Prop { img: Img; cloth: Phaser.GameObjects.Rope | null; x: number; y: number; name: string; vy: number; falling: boolean; sway: number; lean: number }
/** Props that grow and give way to the wind, and how much. */
const SOFT: Record<string, number> = { tree: 1, pine: 0.8, bush: 1.5, deadtree: 0.5, jungletree: 0.6, palm: 1.2, sakura: 0.9, bamboo: 1.3, fern: 1.4, bloom: 1.8, azalea: 1.2 };
/** Tall props stay upright, the others lie on the slope. */
const UPRIGHT = new Set(['tree', 'pine', 'cactus', 'deadtree', 'lamp', 'dome', 'dish', 'banner', 'jungletree', 'palm', 'sakura', 'bamboo', 'idol', 'lantern', 'torii', 'neonsign', 'vending', 'aerial', 'tank']);
/** Things on one trunk or pole: only that has to stand on the ground. */
const POLE = new Set(['tree', 'pine', 'deadtree', 'banner', 'jungletree', 'palm', 'sakura', 'neonsign', 'aerial', 'bloom', 'fern']);
/** Stacked by hand, so only on nearly level ground. */
const BUILT = new Set(['crates', 'sandbag', 'pod', 'dome', 'dish', 'trap', 'idol', 'lantern', 'torii', 'boat', 'casks', 'vending', 'cooler', 'tank']);
/** The scenery is composed around the line on which the battle stands, this share of a landscape picture from its top. */
const LINE = 0.58;
/** An upright phone sees a narrow, high picture: there the ranges stand higher behind one another (shares of the picture height). */
const RAISE = [0.3, 0.2, 0.15];
const FLAG = { pole: 74, w: 42, h: 25, n: 9 };

/** Everything behind, below and in front of the battlefield: sky, clouds, ranges, props, liquid. Nothing lies over the play layer: no haze, no shafts, no blur. */
export class Backdrop {
  private layers: Img[][] = []; 
  private clouds: { img: Img; x: number; y: number; s: number; k: number }[] = [];
  private props: Prop[] = [];
  private sea: { img: Img; back: boolean }[] = []; private glints: Img[] = []; private deep!: Phaser.GameObjects.Rectangle; private bed: Phaser.GameObjects.TileSprite | null = null; private bands: Phaser.GameObjects.Graphics | null = null;
  private air: Air; private sky: Atmosphere; private floor: Phaser.GameObjects.Rectangle;
  private t = 0;
  constructor(private scene: Phaser.Scene, private map: MapId, private terrain: Terrain, private hazardY: number, seed: number, low: boolean, private spawns: { x: number }[], private onPropLost: (x: number, y: number) => void) {
    buildScene(scene, map, low); buildAir(scene, map);
    for (let i = 0; i < 4; i++) this.layers.push([0, 1, 2].slice(0, i ? 3 : 1).map(() => scene.add.image(0, 0, `bg-${map}-${i}`).setDepth(-40 + i * 5)));
    const th = THEMES[map], r = new Rng(seed ^ 0x77);
    // big clouds high up, long flat banks low over the horizon
    for (let i = 0; i < th.cloud.count; i++) { const bank = i % 3 === 2; this.clouds.push({ img: scene.add.image(0, 0, `cloud-${map}-${i % 3}`).setDepth(i % 2 ? -39 : -34.5).setAlpha(th.cloud.alpha * r.range(0.7, 1) * (bank ? 0.8 : 1)), x: (i + r.range(0, 0.7)) / th.cloud.count, y: bank ? r.range(0.3, 0.42) : r.range(0.05, 0.26), s: r.range(0.55, 1) * (bank ? 1.15 : i % 3 ? 0.7 : 1), k: r.range(0.6, 1.3) }); }
    this.sky = new Atmosphere(scene, map, usePrefs.getState().reduceFlash ? 0.3 : 1);
    this.floor = scene.add.rectangle(0, 0, 10, 10, footColour(scene, `bg-${map}-3`) ?? hexNum(th.haze[2][0])).setOrigin(0).setDepth(-24.9);
    this.plant(r);
    this.fill(low);
    this.air = new Air(scene, map, low ? 0.4 : 1);
  }

  /** For a device that cannot keep up: everything that covers much of the screen and only adds atmosphere goes. */
  lite() { for (const i of this.glints) i.destroy(); this.glints = []; this.air.lite(); }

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
        // nothing stands inside the aiming dial of a tank at its start
        if (this.spawns.some((q) => Math.abs(q.x - x) < 112 + w * 0.35)) return;
        const y = terrain.scanDown(x, 0), half = Math.min(26, w * 0.32); if (y > this.hazardY - 14 || terrain.get(x, y) === 3) return;
        const a = terrain.scanDown(x - half, y - 40), b = terrain.scanDown(x + half, y - 40), up = UPRIGHT.has(name), slope = Math.atan2(b - a, half * 2);
        if (Math.abs(slope) > (up ? 0.75 : BUILT.has(name) ? 0.3 : 0.6) || this.props.some((p) => Math.abs(p.x - x) < 13)) return;
        const back = i > 0 && !up ? 0 : i, s = name === 'banner' ? 1 : r.range(0.84, 1.1) * (up && i ? 0.86 : 1), lean = up ? 0 : slope * 0.85, base = w * (POLE.has(name) ? 0.1 : 0.42);
        // it sinks in until no part of its flat base hangs over a slope; where that would bury it, nothing stands
        let gap = 0; for (let k = -1; k <= 1; k += 0.25) gap = Math.max(gap, terrain.scanDown(Phaser.Math.Clamp(x + k * base, 0, terrain.width - 1), y - 40) - y - Math.tan(lean) * k * base);
        if (gap > (up ? 14 : 8)) return;
        const foot = y + 3 + gap;
        const img = scene.add.image(x, foot, buildProp(scene, name, r.int(0, 5))).setOrigin(0.5, 1).setScale(s / dense).setRotation(lean).setDepth(-1 - (up ? 0.2 : 0) - back * 0.01);
        // the second row is a shade darker, so the first one stands out
        if (up && i) img.setTint(0xc9cfdb);
        this.props.push({ img, cloth: name === 'banner' ? this.flag() : null, x, y, name, vy: 0, falling: false, sway: r.range(0, 6), lean }); if (name === 'banner') flags++;
      });
    }
  }

  /** The liquid: a rendered strip that repeats, a second one behind the land, glints that slide the other way. */
  private fill(low: boolean) {
    const { scene, map } = this, h = THEMES[map].hazard, key = `sea-${map}`;
    if (!scene.textures.exists(key)) { this.bands = scene.add.graphics().setDepth(7); return; }
    for (let i = 0; i < 10; i++) { const back = i >= 5; this.sea.push({ img: scene.add.image(0, 0, key).setOrigin(0).setDepth(back ? -0.6 : 7).setTint(back ? 0xb9c4d0 : 0xffffff), back }); }
    this.deep = scene.add.rectangle(0, 0, 10, 10, hexNum(h.deep)).setOrigin(0).setDepth(7);
    // the moon has no liquid to go on with: its rock does, down to the edge of the screen
    if (map === 'MOON_BASE') { const k = 'moon-bed'; if (!scene.textures.exists(k)) scene.textures.addImage(k, art('tile-MOON_rock')); this.bed = scene.add.tileSprite(0, 0, 10, 10, k).setOrigin(0).setDepth(7.05).setTint(0x7683b4); }
    if (!scene.textures.exists(`${key}-glint`)) return;
    for (let i = 0; i < 5; i++) this.glints.push(scene.add.image(0, 0, `${key}-glint`).setOrigin(0).setDepth(7.1).setBlendMode(Phaser.BlendModes.ADD));
  }

  /** Props standing on ground that has just been removed fall and break. */
  carved() { for (const p of this.props) if (!p.falling && !this.terrain.solid(p.x, p.y + 3) && !this.terrain.solid(p.x, p.y + 7)) p.falling = true; }

  /** stage: the height of a landscape picture whose ground line (LINE) falls where this screen has its own; an upright phone has its controls below that. */
  update(dt: number, cam: Phaser.Cameras.Scene2D.Camera, wind: number, stage = cam.height) {
    this.t += dt;
    const z = cam.zoom, W = cam.width, F = cam.height, tall = F > W, line = Math.min(stage * LINE, F * 0.8), mx = cam.scrollX + W / 2, my = cam.scrollY + F / 2, world = this.terrain.width;
    // U is the height of the composed picture. Upright it follows the width, so a landmark fits on the screen instead of filling it, and no picture is drawn enlarged
    const U = tall ? Math.min(stage, W * 1.4) : F, H = tall ? line * 0.98 : F, th = THEMES[this.map];
    const place = (img: Img, sx: number, sy: number, sc: number, sy2 = sc) => { img.setPosition(mx + (sx - W / 2) / z, my + (sy - F / 2) / z).setScale(sc / z, sy2 / z); };
    const alt = (my + (line - F / 2) / z - 840) * z, zr = Phaser.Math.Clamp((z * (tall ? 700 : 1500)) / W, 0.4, 1.6), dx = mx - world / 2;
    // the sky picture is a little larger than its place (the whole view, or down to the hills) and gives way slightly
    const sky = this.layers[0][0], ks = Math.max(W / sky.width, H / sky.height) * (tall ? 1.02 : SKY_FIT), sw = sky.width * ks, sh = sky.height * ks, freeX = (sw - W) / 2, freeY = (sh - H) / 2;
    // a narrow view shows only a part of the sky, so it is hung with the light in the picture
    const sun = tall ? (0.5 - th.sun.x) * sw + W * 0.2 : 0;
    const skyX = W / 2 + Phaser.Math.Clamp(sun - Phaser.Math.Clamp((dx / world) * 2, -1, 1) * (tall ? W * 0.25 : freeX), 3 - freeX, freeX - 3), skyY = H / 2 - Phaser.Math.Clamp(alt / (H * 1.2), -1, 1) * freeY; place(sky, skyX, skyY, ks);
    const spot = [{ x: skyX - sw / 2, y: skyY - sh / 2, w: sw, h: sh }]; let end = 0;
    // sizes are shares of the picture height; how many pixels a layer has does not matter
    RANGES.forEach(({ par, base, hgt, zi }, i) => {
      const L = this.layers[i + 1], s = ((U * hgt) / L[0].height) * (1 + (zr - 1) * zi), w = L[0].width * s, h = L[0].height * s;
      const y = line + U * (base + 0.06 - LINE - (tall ? RAISE[i] : 0)) - alt * par * 0.9 - h / 2;
      let x = W / 2 - dx * par * z;
      x = ((((x % w) + w) % w) + w) % w;
      L.forEach((img, k) => place(img, x + (k - 1) * w, y, s + 0.5 / L[0].width));
      spot.push({ x: x - w / 2, y: y - h / 2, w, h }); end = y + h / 2;
    });
    // below the feet of the near range its own lowest colour goes on
    if (this.floor.setVisible(end < F + 2).visible) this.floor.setPosition(mx - W / 2 / z - 2, my + (end - 2 - F / 2) / z).setSize(W / z + 4, (F - end) / z + 6);
    for (const c of this.clouds) {
      c.x += dt * (wind * 0.0016 + 0.0022) * c.k; c.x = ((c.x % 1.5) + 1.5) % 1.5;
      place(c.img, (c.x - 0.25) * Math.max(W, U * 1.6) - dx * 0.05 * c.k * z, c.y * H - alt * 0.06, (c.s * U * 0.3) / c.img.height);
    }
    this.sky.update({ W, H, z, mx, my, wind, dt, t: this.t }, place, (l, x, y) => { const p = spot[l]; let px = p.x + x * p.w; if (l) while (px > W + p.w / 2) px -= p.w; return { x: px, y: p.y + y * p.h }; });
    this.air.update({ W, H: F, z, mx, my, wind, dt, t: this.t });
    const x0 = mx - W / 2 / z - 20, x1 = mx + W / 2 / z + 20, y1 = my + F / 2 / z + 20;
    this.sway(dt, wind, x0, x1);
    if (this.bands) this.drawBands(this.bands, x0, x1, y1); else this.liquid(x0, x1, y1);
  }

  private sway(dt: number, wind: number, x0: number, x1: number) {
    const push = Phaser.Math.Clamp(wind / 15, -1, 1);
    for (const p of this.props) {
      const seen = p.x > x0 - 90 && p.x < x1 + 90; p.img.visible = seen; p.cloth?.setVisible(seen); if (!seen && !p.falling) continue;
      if (p.falling) {
        p.vy += 500 * dt; p.y += p.vy * dt; p.img.y += p.vy * dt; p.img.rotation += dt * 1.6; p.cloth?.setVisible(false);
        if (this.terrain.solid(p.x, p.y) || p.y > this.hazardY) { this.onPropLost(p.x, p.y); p.img.destroy(); p.cloth?.destroy(); p.name = ''; }
        continue;
      }
      const soft = SOFT[p.name]; if (soft) p.img.rotation = p.lean + soft * (Math.sin(this.t * 1.5 + p.sway) * (0.007 + Math.abs(push) * 0.02) + push * 0.045);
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

  private liquid(x0: number, x1: number, bottom: number) {
    const y = this.hazardY + 2 + Math.sin(this.t * 0.7) * 1.6, on = bottom > y - 30, tex = this.sea[0].img, w = LIQUID_W, k = w / tex.width, h = tex.height * k, hz = THEMES[this.map].hazard, slow = hz.alpha === 1 || this.map === 'DESERT_WAR' ? 0.35 : 1;
    const run = (imgs: Img[], off: number, yy: number) => { const s = Math.floor((x0 - off) / w) * w + off; imgs.forEach((m, i) => { const x = s + i * w; m.setVisible(on && x < x1).setPosition(x, yy).setScale(k); }); };
    run(this.sea.filter((s) => !s.back).map((s) => s.img), this.t * 9 * slow, y);
    run(this.sea.filter((s) => s.back).map((s) => s.img), -this.t * 5 * slow + 310, y - 9 + Math.sin(this.t * 0.9 + 2) * 1.2);
    run(this.glints, -this.t * 14 * slow + 120, y + 0.5); for (const g of this.glints) g.setAlpha(0.42 + 0.16 * Math.sin(this.t * 1.3));
    if (this.bed) { const top = this.hazardY + 34, W = x1 - x0; this.bed.setVisible(bottom > top).setPosition(x0, top).setSize(W, Math.max(1, bottom - top)).setTileScale(512 / this.bed.texture.getSourceImage().width); this.bed.setTilePosition((x0 / 512) * this.bed.texture.getSourceImage().width, 0); }
    this.deep.setVisible(on).setPosition(x0, y + h - 8).setSize(x1 - x0, Math.max(1, bottom - y - h + 10));
  }
  /** Used only while the rendered strip of this map is missing. */
  private drawBands(g: Phaser.GameObjects.Graphics, x0: number, x1: number, bottom: number) {
    const h = THEMES[this.map].hazard, y = this.hazardY + 16; g.clear(); if (bottom < y - 14) return;
    const wave = (x: number, k: number) => Math.sin(x / 46 + this.t * 1.5 + k) * 3.4 + Math.sin(x / 19 - this.t * 2.1 + k * 2) * 1.5, end = Math.max(bottom, y + 60);
    for (const [off, k, c, a] of [[-7, 1.7, h.top, h.alpha * 0.55], [0, 0, h.top, h.alpha], [16, 3, h.deep, h.alpha * 0.55], [38, 5, h.deep, 0.85]] as [number, number, string, number][]) { g.fillStyle(hexNum(c), a); g.beginPath(); g.moveTo(x0, end); for (let x = x0; x <= x1 + 14; x += 14) g.lineTo(x, y + off + wave(x, k)); g.lineTo(x1 + 14, end); g.closePath(); g.fillPath(); }
  }
}
/** Mean colour of the lowest solid row of a picture, to carry it on downwards. */
function footColour(scene: Phaser.Scene, key: string) {
  const im = scene.textures.get(key).getSourceImage() as HTMLImageElement, o = document.createElement('canvas'); o.width = 32; o.height = 1;
  const c = o.getContext('2d')!; c.drawImage(im, 0, im.height * 0.985, im.width, im.height * 0.01, 0, 0, 32, 1);
  const d = c.getImageData(0, 0, 32, 1).data, m = [0, 0, 0, 0]; for (let i = 0; i < d.length; i++) m[i & 3] += d[i] * (i % 4 === 3 ? 1 : d[i | 3] / 255);
  const n = m[3] / 255; return n < 16 ? null : Phaser.Display.Color.GetColor(m[0] / n, m[1] / n, m[2] / n);
}
