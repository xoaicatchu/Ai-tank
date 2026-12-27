import Phaser from 'phaser';

export interface PDef {
  frame: string; x: number; y: number; vx?: number; vy?: number; g?: number; drag?: number; wind?: number;
  life: number; delay?: number; s0: number; s1: number; a0?: number; a1?: number; fadeIn?: number;
  rot?: number; vr?: number; face?: boolean; c0?: number; c1?: number; add?: boolean; bounce?: boolean; sy?: number;
}
interface P extends Required<Omit<PDef, 'frame' | 'c0' | 'c1'>> { img: Phaser.GameObjects.Image; age: number; c0: number; c1: number; on: boolean }

const lerpColor = (a: number, b: number, t: number) => {
  const r = (a >> 16) + ((b >> 16) - (a >> 16)) * t, g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t, l = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (r << 16) | (g << 8) | l;
};

/** Fixed-size pool. Sprites are created once and recycled; when full, the oldest particle is reused. */
export class Particles {
  private pool: P[] = []; private cursor = 0;
  wind = 0; active = 0;
  constructor(private scene: Phaser.Scene, public max: number, private solid: (x: number, y: number) => boolean) {}

  emit(d: PDef) {
    let p = this.pool[this.cursor];
    if (this.pool.length < this.max) {
      p = { img: this.scene.add.image(0, 0, 'fx').setVisible(false) } as P;
      this.pool.push(p);
    } else {
      for (let i = 0; i < 24 && this.pool[this.cursor].on; i++) this.cursor = (this.cursor + 1) % this.pool.length;
      p = this.pool[this.cursor];
      this.cursor = (this.cursor + 1) % this.pool.length;
    }
    Object.assign(p, { x: d.x, y: d.y, vx: d.vx ?? 0, vy: d.vy ?? 0, g: d.g ?? 0, drag: d.drag ?? 0, wind: d.wind ?? 0, life: d.life, delay: d.delay ?? 0, s0: d.s0, s1: d.s1, a0: d.a0 ?? 1, a1: d.a1 ?? 0, fadeIn: d.fadeIn ?? 0, rot: d.rot ?? 0, vr: d.vr ?? 0, face: !!d.face, c0: d.c0 ?? 0xffffff, c1: d.c1 ?? d.c0 ?? 0xffffff, add: !!d.add, bounce: !!d.bounce, sy: d.sy ?? 1, age: 0, on: true });
    p.img.setFrame(d.frame).setBlendMode(d.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setDepth(d.add ? 12 : 11).setVisible(false);
  }

  update(dt: number) {
    let n = 0;
    for (const p of this.pool) {
      if (!p.on) continue;
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) { p.on = false; p.img.setVisible(false); continue; }
      n++;
      p.vy += p.g * dt;
      p.vx += p.wind * this.wind * dt;
      if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.bounce && p.vy > 0 && this.solid(p.x, p.y)) { p.vy *= -0.32; p.vx *= 0.5; p.y -= 2; p.vr *= 0.4; if (Math.abs(p.vy) < 22) { p.vy = 0; p.g = 0; p.vx = 0; p.vr = 0; } }
      p.rot += p.vr * dt;
      const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t));
      const a = (p.a0 + (p.a1 - p.a0) * t) * (p.fadeIn ? Math.min(1, p.age / p.fadeIn) : 1);
      p.img.setPosition(p.x, p.y).setScale(s, s * p.sy).setAlpha(a).setRotation(p.face ? Math.atan2(p.vy, p.vx) : p.rot).setTint(lerpColor(p.c0, p.c1, t)).setVisible(true);
    }
    this.active = n;
  }
  clear() { for (const p of this.pool) { p.on = false; p.img.setVisible(false); } }
}
