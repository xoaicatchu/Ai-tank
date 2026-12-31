import Phaser from 'phaser';

export interface PDef {
  frame: string; x: number; y: number; vx?: number; vy?: number; g?: number; drag?: number; wind?: number;
  life: number; delay?: number; s0: number; s1: number; a0?: number; a1?: number; fadeIn?: number;
  rot?: number; vr?: number; face?: boolean; c0?: number; c1?: number; add?: boolean; bounce?: boolean; sy?: number;
  /** how fast c0 turns into c1: 4 = done after a quarter of the life */
  cp?: number;
  /** jumps to full size, stays, and only fades at the very end */
  pop?: boolean;
  /** drawing order, default 11 (12 for light) */
  z?: number;
  /** origin inside the picture */
  ox?: number; oy?: number;
}
interface Strip { frames: string[]; unit: number; loop: number; hold: boolean }
interface P extends Required<Omit<PDef, 'frame' | 'delay'>> { img: Phaser.GameObjects.Image; age: number; delay: number; on: boolean; strip: Strip | null; at: number; from: number }

const strip = (key: string, a: number, b: number, unit: number, loop = 0, hold = false): Strip => ({ frames: Array.from({ length: b - a + 1 }, (_, i) => `${key}-${a + i}`), unit, loop, hold });
/** Moving pictures. They play once over the life of the particle, or loop at so many frames a second. unit: size against the still puffs they replaced. */
const SM = 0.8 * 128 / 192;
const STRIPS: Record<string, Strip> = {
  'fx-smoke1': strip('smoke', 0, 11, SM, 0, true), 'fx-smoke2': strip('smoke', 12, 23, SM, 0, true), 'fx-fire': strip('smoke', 2, 11, SM, 0, true), 'fx-flame': strip('flame', 0, 11, 0.6, 15), 'fx-muzzle': strip('muz', 0, 5, 0.5),
};

/** pictures with more pixels than the ones the numbers were made for */
const unitOf = (f: string) => (f === 'fx-core' ? 64 / 24 : /^(earth|metal|ice)-/.test(f) ? 0.5 : /^crystal-/.test(f) ? 1 : /^smoke-/.test(f) ? 128 / 192 : 1);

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
    const st = STRIPS[d.frame] ?? null, u = st?.unit ?? unitOf(d.frame), puff = !!st?.hold, add = !!d.add && (d.frame === 'fx-glow' || d.frame === 'fx-ring');
    // painted puffs carry their light from the upper left, so they only sway; and they are solid, not a veil
    Object.assign(p, { x: d.x, y: d.y, vx: d.vx ?? 0, vy: d.vy ?? 0, g: d.g ?? 0, drag: d.drag ?? 0, wind: d.wind ?? 0, life: d.life, delay: d.delay ?? 0, s0: d.s0 * u, s1: d.s1 * u, a0: puff ? Math.min(1, (d.a0 ?? 1) * 1.45) : d.a0 ?? 1, a1: d.a1 ?? 0, fadeIn: d.fadeIn ?? 0, rot: puff ? Math.sin((d.rot ?? 0) * 7) * 0.4 : d.rot ?? 0, vr: (d.vr ?? 0) * (puff ? 0.3 : 1), face: !!d.face, c0: d.c0 ?? 0xffffff, c1: d.c1 ?? d.c0 ?? 0xffffff, cp: d.cp ?? 1, add, bounce: !!d.bounce, sy: d.sy ?? 1, pop: !!d.pop, age: 0, on: true, strip: st, at: 0, from: st?.loop ? Math.floor(Math.random() * st.frames.length) : 0 });
    p.img.setFrame(st ? st.frames[p.from] : d.frame).setOrigin(d.ox ?? 0.5, d.oy ?? 0.5).setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL).setVisible(false);
    // Phaser sorts every object of the scene again when a depth is written, even the same one
    const z = d.z ?? (d.add ? 12 : 11); if (p.img.depth !== z) p.img.setDepth(z);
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
      const q = p.strip;
      if (q) { const m = q.frames.length, f = q.loop ? (p.from + Math.floor(p.age * q.loop)) % m : Math.min(m - 1, Math.floor(t * m)); if (f !== p.at) { p.at = f; p.img.setFrame(q.frames[f], false, false); } }
      let s: number, a: number;
      if (p.pop) { const k = Math.min(1, p.age / 0.2), e = k - 1; s = p.s0 + (p.s1 - p.s0) * (1 + 2.7 * e * e * e + 1.7 * e * e); a = p.a0 + (p.a1 - p.a0) * Math.max(0, (t - 0.72) / 0.28); }
      // puffs fall apart in their own pictures, everything else stays solid for half its life: no grey veil over the field
      else { s = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) * (1 - t)); a = p.a0 + (p.a1 - p.a0) * (q?.hold ? Math.max(0, t * 5 - 4) : Math.max(0, t * 2 - 1)); }
      // flames grow and shrink, they never turn to glass
      if (q?.loop) { s *= Math.min(1, 0.25 + p.age * 5, 0.15 + (1 - t) * 3.4); a = p.a0; }
      else if (p.fadeIn) a *= Math.min(1, p.age / p.fadeIn);
      p.img.setPosition(p.x, p.y).setScale(s, s * p.sy).setAlpha(a).setRotation(p.face ? Math.atan2(p.vy, p.vx) : p.rot).setTint(lerpColor(p.c0, p.c1, Math.min(1, t * p.cp))).setVisible(true);
    }
    this.active = n;
  }
  limit(max: number) { this.max = max; for (const p of this.pool.splice(max)) p.img.destroy(); this.cursor = 0; }
  clear() { for (const p of this.pool) { p.on = false; p.img.setVisible(false); } }
}
