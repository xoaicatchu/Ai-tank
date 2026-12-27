import Phaser from 'phaser';
import { hexNum, PROPS, THEMES } from '@tl/assets';
import type { MapId } from '@tl/shared';
import { Rng, type Terrain } from '@tl/physics';
import { buildProp, buildScene, PROP_SCALE } from './textures';

interface Prop { img: Phaser.GameObjects.Image; x: number; y: number; name: string; vy: number; falling: boolean; sway: number }

/** Sky, clouds, three parallax ranges, props standing on the terrain and the liquid at the bottom. */
export class Backdrop {
  private layers: Phaser.GameObjects.Image[][] = [];
  private clouds: { img: Phaser.GameObjects.Image; x: number; y: number; s: number; k: number }[] = [];
  private props: Prop[] = [];
  private liquid: Phaser.GameObjects.Graphics; private flags: Phaser.GameObjects.Graphics;
  private t = 0;
  constructor(private scene: Phaser.Scene, private map: MapId, private terrain: Terrain, private hazardY: number, seed: number, low: boolean, private onPropLost: (x: number, y: number) => void) {
    buildScene(scene, map, low);
    for (let i = 0; i < 4; i++) this.layers.push([0, 1, 2].slice(0, i ? 3 : 1).map(() => scene.add.image(0, 0, `bg-${map}-${i}`).setDepth(-40 + i * 5)));
    const th = THEMES[map], r = new Rng(seed ^ 0x77);
    for (let i = 0; i < th.cloud.count; i++) this.clouds.push({ img: scene.add.image(0, 0, 'fx', 'fx-cloud').setDepth(-39 + (i % 2) * 6).setTint(hexNum(th.cloud.tint)).setAlpha(th.cloud.alpha * r.range(0.6, 1)), x: r.next(), y: r.range(0.04, 0.38), s: r.range(0.55, 1.35), k: r.range(0.5, 1.3) });
    const n = Math.round(terrain.width / 62);
    for (let i = 0; i < n; i++) {
      const name = r.pick(th.props), x = r.int(40, terrain.width - 40), y = terrain.scanDown(x, 0);
      if (name === 'flag' ? this.props.filter((p) => p.name === 'flag').length >= 4 : false) continue;
      if (y > hazardY - 14 || terrain.get(x, y) === 3) continue;
      const w = name === 'flag' ? 6 : PROPS[name].w * 0.3;
      const l = terrain.scanDown(x - w, y - 40), q = terrain.scanDown(x + w, y - 40);
      if (Math.abs(l - q) > w * 0.9 || this.props.some((p) => Math.abs(p.x - x) < 24)) continue;
      const img = name === 'flag' ? scene.add.image(x, y, 'fx', 'fx-core').setVisible(false) : scene.add.image(x, Math.max(y, l, q) + 2, buildProp(scene, name, i)).setOrigin(0.5, 1).setScale(r.range(0.75, 1.15) / PROP_SCALE).setFlipX(r.chance(0.5)).setDepth(i % 4 ? -1 : 6);
      this.props.push({ img, x, y, name, vy: 0, falling: false, sway: r.range(0, 6) });
    }
    this.liquid = scene.add.graphics().setDepth(7);
    this.flags = scene.add.graphics().setDepth(1);
  }

  /** Props standing on ground that has just been removed fall and break. */
  carved() { for (const p of this.props) if (!p.falling && !this.terrain.solid(p.x, p.y + 3) && !this.terrain.solid(p.x, p.y + 7)) p.falling = true; }

  update(dt: number, cam: Phaser.Cameras.Scene2D.Camera, wind: number) {
    this.t += dt;
    const z = cam.zoom, W = cam.width, H = cam.height, mx = cam.scrollX + W / 2, my = cam.scrollY + H / 2, world = this.terrain.width;
    const place = (img: Phaser.GameObjects.Image, sx: number, sy: number, sc: number) => img.setPosition(mx + (sx - W / 2) / z, my + (sy - H / 2) / z).setScale(sc / z);
    const alt = (my - 780) * z, zr = Phaser.Math.Clamp(z / (W / 1500), 0.4, 1.6);
    const sky = this.layers[0][0];
    place(sky, W / 2, H / 2, Math.max(W / sky.width, H / sky.height) * 1.02);
    [[0.06, 0.84, 0.72, 0.1], [0.16, 0.92, 0.62, 0.2], [0.34, 1.0, 0.5, 0.36]].forEach(([par, base, hgt, zi], i) => {
      const L = this.layers[i + 1], s = ((H * hgt) / L[0].height) * (1 + (zr - 1) * zi), w = L[0].width * s;
      const y = H * base - alt * par * 0.9 - (L[0].height * s) / 2 + H * 0.06;
      let x = W / 2 - (mx - world / 2) * par * z;
      x = ((((x % w) + w) % w) + w) % w;
      L.forEach((img, k) => place(img, x + (k - 1) * w, y, s + 0.002));
    });
    for (const c of this.clouds) {
      c.x += (dt * (wind * 0.0024 + 0.002)) * c.k; c.x = ((c.x % 1.4) + 1.4) % 1.4;
      place(c.img, (c.x - 0.2) * W * 1.05 - (mx - world / 2) * 0.05 * c.k * z, c.y * H - alt * 0.05, c.s * (H / 760));
    }
    const push = Phaser.Math.Clamp(wind / 15, -1, 1);
    this.flags.clear();
    for (const p of this.props) {
      if (p.falling) {
        p.vy += 500 * dt; p.y += p.vy * dt; p.img.y += p.vy * dt; p.img.rotation += dt * 1.6;
        if (this.terrain.solid(p.x, p.y) || p.y > this.hazardY) { this.onPropLost(p.x, p.y); p.img.destroy(); p.name = ''; }
        continue;
      }
      if (['tree', 'pine', 'grass', 'bush', 'deadtree'].includes(p.name)) p.img.rotation = (Math.sin(this.t * 1.7 + p.sway) * (0.012 + Math.abs(push) * 0.03) + push * 0.06) * (p.name === 'grass' ? 3 : 1);
      if (p.name === 'flag') this.flag(p.x, p.y, wind);
    }
    this.props = this.props.filter((p) => p.name);
    this.drawLiquid(mx - W / 2 / z - 20, mx + W / 2 / z + 20, my + H / 2 / z + 20);
  }
  private flag(x: number, y: number, wind: number) {
    const g = this.flags, s = Math.min(1, Math.abs(wind) / 9), dir = wind < 0 ? -1 : 1, top = y - 64;
    g.lineStyle(2.4, 0x20252f).lineBetween(x, y + 3, x, top).fillStyle(0xf0b429).fillCircle(x, top - 1, 2.4);
    const n = 8, L = 34; const up: number[][] = [], dn: number[][] = [];
    for (let i = 0; i <= n; i++) { const k = i / n, w = Math.sin(this.t * (4 + s * 9) - k * 5) * (1.4 + s * 2.6) * k; up.push([x + dir * k * L * (0.32 + 0.68 * s), top + 3 + w + (1 - s) * k * 22]); dn.push([up[i][0], up[i][1] + 19 - k * 2]); }
    for (let i = 0; i < n; i++) { g.fillStyle(i % 2 ? 0xe2622b : 0xc94f1c); g.fillPoints([up[i], up[i + 1], dn[i + 1], dn[i]].map(([a, b]) => new Phaser.Math.Vector2(a, b)), true); }
  }
  private drawLiquid(x0: number, x1: number, bottom: number) {
    const h = THEMES[this.map].hazard, g = this.liquid, y = this.hazardY + 16, lava = h.alpha === 1; g.clear();
    if (bottom < y - 14) return;
    const wave = (x: number, k: number) => Math.sin(x / 46 + this.t * 1.5 + k) * 3.4 + Math.sin(x / 19 - this.t * 2.1 + k * 2) * 1.5;
    const band = (off: number, k: number, c: number, a: number, end: number) => { g.fillStyle(c, a); g.beginPath(); g.moveTo(x0, end); for (let x = x0; x <= x1 + 14; x += 14) g.lineTo(x, y + off + wave(x, k)); g.lineTo(x1 + 14, end); g.closePath(); g.fillPath(); };
    const end = Math.max(bottom, y + 60);
    band(-7, 1.7, hexNum(h.top), h.alpha * 0.55, end); band(0, 0, hexNum(h.top), h.alpha, end); band(16, 3, hexNum(h.deep), h.alpha * 0.55, end); band(38, 5, hexNum(h.deep), 0.85, end);
    g.lineStyle(lava ? 3 : 1.8, hexNum(h.glow), 0.85); g.beginPath(); for (let x = x0; x <= x1 + 14; x += 14) (x === x0 ? g.moveTo(x, y + wave(x, 0)) : g.lineTo(x, y + wave(x, 0))); g.strokePath();
  }
}
