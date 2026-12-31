import type { TankTypeId, WeaponId } from '@tl/shared';
/**
 * Every sound and every note is synthesised at runtime with the Web Audio API.
 * No samples are shipped, so there is nothing to license.
 */
interface Boom { len: number; low: number; cut: number; crack?: number; tail?: number; ring?: number; type?: OscillatorType }
const FIRE: Record<WeaponId, Boom> = {
  STANDARD: { len: 0.35, low: 130, cut: 1800, crack: 0.6 }, HEAVY: { len: 0.6, low: 78, cut: 900, crack: 0.8, tail: 0.4 }, TRIPLE: { len: 0.22, low: 190, cut: 2800, crack: 0.7 },
  CLUSTER_BOMB: { len: 0.4, low: 120, cut: 1300, ring: 420 }, NAPALM: { len: 0.55, low: 95, cut: 1200, tail: 0.6 }, ICE: { len: 0.35, low: 210, cut: 4200, ring: 1760 },
  EMP: { len: 0.4, low: 260, cut: 3000, ring: 880, type: 'square' }, DRILL: { len: 0.4, low: 100, cut: 1500, ring: 300, type: 'sawtooth' }, BOUNCE: { len: 0.3, low: 170, cut: 1500, ring: 520 },
  BLACK_HOLE: { len: 0.8, low: 60, cut: 700, ring: 140 }, NUKE: { len: 0.9, low: 48, cut: 700, crack: 1, tail: 0.8 }, AIR_STRIKE: { len: 0.3, low: 240, cut: 3500, ring: 990 },
  LIGHTNING: { len: 0.3, low: 320, cut: 5000, crack: 1, ring: 1320 }, POISON: { len: 0.4, low: 140, cut: 900, tail: 0.5 }, METEOR: { len: 0.5, low: 90, cut: 1400, ring: 660 },
};
const IMPACT: Record<WeaponId, Boom> = {
  STANDARD: { len: 0.9, low: 85, cut: 1500, crack: 0.7 }, HEAVY: { len: 1.5, low: 50, cut: 1000, crack: 1, tail: 0.7 }, TRIPLE: { len: 0.6, low: 115, cut: 2100, crack: 0.6 },
  CLUSTER_BOMB: { len: 0.55, low: 125, cut: 1900, crack: 0.5 }, NAPALM: { len: 1.6, low: 70, cut: 1300, tail: 1 }, ICE: { len: 1.1, low: 160, cut: 6500, ring: 2350, crack: 0.8 },
  EMP: { len: 1, low: 60, cut: 3400, ring: 220, type: 'sawtooth' }, DRILL: { len: 1.2, low: 62, cut: 800, crack: 0.6, tail: 0.5 }, BOUNCE: { len: 0.9, low: 95, cut: 1700, crack: 0.8 },
  BLACK_HOLE: { len: 2, low: 36, cut: 600, tail: 0.9, ring: 70 }, NUKE: { len: 4, low: 28, cut: 850, crack: 1, tail: 1.6 }, AIR_STRIKE: { len: 0.8, low: 80, cut: 1500, crack: 0.8 },
  LIGHTNING: { len: 1.1, low: 90, cut: 5200, crack: 1.3 }, POISON: { len: 1.4, low: 150, cut: 1000, tail: 0.9 }, METEOR: { len: 1.2, low: 55, cut: 1200, crack: 0.9, tail: 0.4 },
};
export type SfxName = 'click' | 'load' | 'turn' | 'tick' | 'bounce' | 'hit' | 'destroyed' | 'debris' | 'win' | 'lose' | 'heal' | 'shield' | 'teleport' | 'item' | 'crate' | 'freeze' | 'plane' | 'split' | 'error' | 'splash' | 'pulse' | 'thunder' | 'servo' | 'burn' | 'hurt' | 'strike' | 'thud' | 'break' | 'lock' | 'laser' | 'drain';
export interface Place { gain?: number; pan?: number }
/** a little higher or lower every time, so that the same shell never sounds twice alike */
const vary = (k: number) => 2 ** ((Math.random() * 2 - 1) * k / 12);

export class SoundKit {
  readonly ctx: AudioContext;
  private master: GainNode; private bus: Record<'music' | 'sfx' | 'ambient', GainNode>;
  private noise: AudioBuffer;
  private loops = new Map<string, { stop: () => void; set: (v: number, p?: number) => void }>();
  private song: { timer: number; name: string } | null = null;
  /** what is sent here comes back from the hills, twice and duller each time */ private echo: GainNode; private duck: GainNode;
  /** `ctx`: tests render into memory */
  constructor(ctx?: BaseAudioContext) {
    this.ctx = (ctx as AudioContext | undefined) ?? new (window.AudioContext ?? (window as never as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.002;
    // the compressor lets the first milliseconds of a blast through and turns the rest up: a soft ceiling behind it keeps every peak below 1
    const trim = this.ctx.createGain(), top = this.ctx.createWaveShaper(), n0 = 2049, curve = new Float32Array(n0); trim.gain.value = 0.4;
    for (let i = 0; i < n0; i++) { const v = (i / (n0 - 1)) * 5 - 2.5, a = Math.abs(v); curve[i] = Math.sign(v) * (a < 0.6 ? a : 0.6 + 0.35 * Math.tanh((a - 0.6) / 0.35)); } top.curve = curve;
    comp.connect(trim); trim.connect(top); top.connect(this.ctx.destination);
    this.master = this.ctx.createGain(); this.master.connect(comp);
    const mk = () => { const g = this.ctx.createGain(); g.connect(this.master); return g; };
    this.bus = { music: this.ctx.createGain(), sfx: mk(), ambient: mk() };
    this.duck = mk(); this.bus.music.connect(this.duck);
    this.echo = this.ctx.createGain(); for (const [time, back, pan] of [[0.21, 0.34, -0.5], [0.34, 0.3, 0.5]]) {
      const d = this.ctx.createDelay(1), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); d.delayTime.value = time; f.type = 'lowpass'; f.frequency.value = 1100; g.gain.value = back;
      this.echo.connect(d); d.connect(f); f.connect(g); g.connect(d); if (this.ctx.createStereoPanner) { const s = this.ctx.createStereoPanner(); s.pan.value = pan; f.connect(s); s.connect(this.bus.sfx); } else f.connect(this.bus.sfx);
    }
    const n = this.ctx.sampleRate * 3; this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }
  resume() { if (this.ctx.state !== 'running') void this.ctx.resume(); }
  volumes(v: { music: number; sfx: number; ambient: number; muted: boolean }) {
    const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(v.muted ? 0 : 1, t, 0.03);
    this.bus.music.gain.setTargetAtTime(v.music * 0.55, t, 0.05); this.bus.sfx.gain.setTargetAtTime(v.sfx, t, 0.05); this.bus.ambient.gain.setTargetAtTime(v.ambient, t, 0.05);
  }
  private out(p: Place = {}, bus: 'music' | 'sfx' | 'ambient' = 'sfx') {
    const g = this.ctx.createGain(); g.gain.value = p.gain ?? 1;
    if (p.pan && this.ctx.createStereoPanner) { const s = this.ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p.pan)); g.connect(s); s.connect(this.bus[bus]); } else g.connect(this.bus[bus]);
    return g;
  }
  private tone(o: AudioNode, f0: number, f1: number, len: number, vol: number, type: OscillatorType = 'sine', at = 0, attack = 0.004) {
    const t = this.ctx.currentTime + at, s = this.ctx.createOscillator(), g = this.ctx.createGain(); s.type = type;
    s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(g); g.connect(o); s.start(t); s.stop(t + len + 0.02);
  }
  private hiss(o: AudioNode, len: number, vol: number, c0: number, c1: number, type: BiquadFilterType = 'lowpass', at = 0, q = 0.7, attack = 0.003) {
    const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(c0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, c1), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f); f.connect(g); g.connect(o); s.start(t, Math.random() * 2); s.stop(t + len + 0.02);
  }
  /** The music steps back for a blast and returns after 0.4 s. */
  private dip(depth: number) { const g = this.duck.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - depth, t, 0.02); g.setTargetAtTime(1, t + 0.4, 0.14); }
  /** `size`: 1 for a common shell, 2 and more for the heavy ones. 0: a shot, not a blast */
  private boom(b: Boom, p: Place, vol: number, size = 0) {
    const o = this.out(p), v = vary(1.2); b = { ...b, low: b.low * v, cut: b.cut * vary(2), ring: b.ring && b.ring * v };
    if (size) {
      // the punch in the belly, and what comes back from far away
      this.tone(o, 105 / Math.sqrt(size), 30, 0.28 + 0.3 * size, Math.min(1, 0.45 + 0.25 * size), 'sine', 0, 0.006);
      const e = this.ctx.createGain(); e.gain.value = Math.min(0.5, 0.16 + 0.13 * size); o.connect(e); e.connect(this.echo); if ((p.gain ?? 1) > 0.3) this.dip(Math.min(0.75, 0.4 + 0.15 * size));
    }
    this.tone(o, b.low * 2.6, b.low * 0.45, b.len, vol);
    this.hiss(o, b.len, vol * 0.85, b.cut, b.cut * 0.08);
    if (b.crack) this.hiss(o, 0.07, vol * b.crack, 5200, 1400, 'highpass');
    if (b.tail) this.hiss(o, b.len + b.tail, vol * 0.4, b.cut * 0.5, 60, 'lowpass', 0.08, 0.5, 0.12);
    if (b.ring) { this.tone(o, b.ring, b.ring * 0.4, b.len * 0.9, vol * 0.22, b.type ?? 'triangle'); this.tone(o, b.ring * 1.503, b.ring * 0.7, b.len * 0.6, vol * 0.12, b.type ?? 'triangle', 0.02); }
  }
  fire(w: WeaponId, p?: Place) { this.boom(FIRE[w], p ?? {}, 0.75); }
  /** `radius` of the blast in world px */
  impact(w: WeaponId, p?: Place, radius = 62) { this.boom(IMPACT[w], p ?? {}, 0.95, Math.max(0.6, Math.min(2.6, radius / 62))); if (w !== 'EMP' && w !== 'POISON') this.sfx('debris', { ...p, gain: (p?.gain ?? 1) * 0.5 }); }

  sfx(n: SfxName, p?: Place) {
    const o = this.out(p), v = vary(1.5);
    switch (n) {
      case 'click': this.hiss(o, 0.04, 0.35, 2600, 900, 'bandpass'); this.tone(o, 340, 180, 0.05, 0.22, 'square'); break;
      case 'load': this.hiss(o, 0.07, 0.4, 1500, 500, 'bandpass', 0, 3); this.tone(o, 190, 120, 0.08, 0.3, 'square', 0.02); this.hiss(o, 0.06, 0.5, 2800, 900, 'bandpass', 0.12, 3); this.tone(o, 120, 70, 0.12, 0.4, 'triangle', 0.13); break;
      case 'turn': this.tone(o, 392, 392, 0.16, 0.22, 'triangle'); this.tone(o, 587, 587, 0.3, 0.25, 'triangle', 0.12); break;
      case 'tick': this.tone(o, 1100, 900, 0.05, 0.3, 'square'); break;
      case 'bounce': this.tone(o, 640 * v, 210 * v, 0.16, 0.5, 'triangle'); this.hiss(o, 0.05, 0.4, 4200, 2000, 'highpass'); break;
      case 'hit': this.hiss(o, 0.14, 0.6, 3200, 500, 'bandpass', 0, 2); this.tone(o, 720 * v, 260 * v, 0.3, 0.2, 'square'); this.tone(o, 1130 * v, 510 * v, 0.22, 0.14, 'square'); break;
      // a rival is hit: steel gives way, and two short bright notes say that it counted
      case 'strike': o.gain.value *= 1.7; this.hiss(o, 0.1, 0.8, 4200 * v, 900, 'bandpass', 0, 1.4); this.tone(o, 310 * v, 120 * v, 0.2, 0.4, 'square'); for (const [k, a] of [[1, 0.16], [1.51, 0.12], [2.34, 0.08]]) this.tone(o, 890 * k * v, 840 * k * v, 0.42 / k, a, 'triangle'); this.tone(o, 988, 988, 0.1, 0.16, 'triangle', 0.07); this.tone(o, 1480, 1480, 0.24, 0.18, 'triangle', 0.14); break;
      // the own hull is hit: heard from inside, dull and close, with a tone that sinks
      case 'hurt': o.gain.value *= 1.3; this.tone(o, 170 * v, 44, 0.45, 0.9, 'sine'); this.hiss(o, 0.3, 0.8, 900 * v, 140); this.tone(o, 233 * v, 196 * v, 0.7, 0.2, 'sawtooth', 0.02); this.tone(o, 247 * v, 185 * v, 0.7, 0.16, 'square', 0.02); this.hiss(o, 0.08, 0.5, 2400, 700, 'bandpass', 0, 2); break;
      // only earth: a thump and falling clods
      case 'thud': o.gain.value *= 1.9; this.tone(o, 120 * v, 38, 0.3, 0.55, 'sine'); this.hiss(o, 0.45, 0.5, 480 * v, 90, 'lowpass', 0.02); for (let i = 0; i < 4; i++) this.hiss(o, 0.09, 0.22, 380 + Math.random() * 300, 160, 'lowpass', 0.22 + i * 0.09 + Math.random() * 0.05); break;
      case 'destroyed': this.boom({ len: 2, low: 45, cut: 1400, crack: 1, tail: 1 }, p ?? {}, 1, 2); for (let i = 0; i < 5; i++) { this.tone(o, 500 + i * 170, 160, 0.3, 0.13, 'square', 0.25 + i * 0.13); this.hiss(o, 0.1, 0.3, 3000, 800, 'bandpass', 0.3 + i * 0.14, 3); } break;
      case 'debris': for (let i = 0; i < 7; i++) this.hiss(o, 0.05 + Math.random() * 0.06, 0.18, 900 + Math.random() * 1600, 300, 'bandpass', 0.25 + Math.random() * 0.8, 2); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach((f, i) => { this.tone(o, f, f, 0.55, 0.2, 'sawtooth', i * 0.13, 0.02); this.tone(o, f / 2, f / 2, 0.6, 0.2, 'triangle', i * 0.13, 0.02); }); break;
      case 'lose': [392, 349, 311, 233].forEach((f, i) => { this.tone(o, f, f * 0.97, 0.7, 0.2, 'sawtooth', i * 0.24, 0.03); this.tone(o, f / 2, f / 2, 0.8, 0.22, 'triangle', i * 0.24, 0.03); }); break;
      case 'heal': [440, 554, 659, 880].forEach((f, i) => this.tone(o, f, f, 0.22, 0.17, 'sine', i * 0.07)); break;
      case 'shield': this.tone(o, 180, 720, 0.45, 0.28, 'sine'); this.tone(o, 271, 1085, 0.45, 0.14, 'triangle'); break;
      case 'teleport': this.tone(o, 220, 1900, 0.32, 0.25, 'sawtooth'); this.tone(o, 1900, 240, 0.4, 0.2, 'sine', 0.3); break;
      case 'item': this.tone(o, 660, 660, 0.09, 0.2, 'square'); this.tone(o, 990, 990, 0.16, 0.2, 'square', 0.08); break;
      case 'crate': this.hiss(o, 0.16, 0.5, 1200, 300, 'bandpass', 0, 1.5); this.tone(o, 740, 1110, 0.2, 0.2, 'triangle', 0.1); break;
      case 'freeze': for (let i = 0; i < 8; i++) this.tone(o, 1700 + Math.random() * 2600, 1500, 0.2, 0.09, 'sine', i * 0.035); this.hiss(o, 0.4, 0.2, 7000, 3000, 'highpass'); break;
      // ice breaks off: a crack, then splinters
      case 'break': this.hiss(o, 0.08, 0.8, 6500, 1800, 'highpass'); for (let i = 0; i < 9; i++) this.tone(o, 2100 + Math.random() * 3200, 1700, 0.14, 0.1, 'triangle', 0.03 + Math.random() * 0.35); break;
      case 'lock': [0, 0.14, 0.26, 0.35, 0.42, 0.48].forEach((t) => this.tone(o, 1480, 1480, 0.05, 0.16, 'square', t)); break;
      case 'laser': this.tone(o, 1900, 130, 0.6, 0.4, 'sawtooth'); this.tone(o, 960, 62, 0.65, 0.4, 'square', 0.01); this.hiss(o, 0.6, 0.6, 5200, 500, 'bandpass', 0, 0.8); break;
      case 'drain': this.tone(o, 520, 90, 0.5, 0.35, 'sine'); for (let i = 0; i < 9; i++) this.tone(o, 180 + i * 46, 300 + i * 60, 0.12, 0.16, 'sine', 0.2 + i * 0.09); break;
      case 'plane': this.hiss(o, 3.1, 0.5, 260, 420, 'lowpass', 0, 2, 1.4); this.tone(o, 92, 70, 3.1, 0.3, 'sawtooth', 0, 1.4); break;
      case 'split': this.hiss(o, 0.12, 0.5, 3600, 800, 'bandpass'); this.tone(o, 900, 300, 0.12, 0.25, 'square'); break;
      case 'error': this.tone(o, 190, 150, 0.16, 0.25, 'square'); break;
      case 'splash': this.tone(o, 190 * v, 60, 0.22, 0.5, 'sine'); this.hiss(o, 0.8, 0.7, 2400 * v, 200, 'lowpass'); this.hiss(o, 0.5, 0.3, 5000, 1200, 'highpass', 0.1); for (let i = 0; i < 4; i++) { const f = 280 + Math.random() * 360; this.tone(o, f, f * 2.1, 0.08, 0.16, 'sine', 0.32 + i * 0.1 + Math.random() * 0.06); } break;
      case 'pulse': this.tone(o, 900, 60, 0.7, 0.5, 'sawtooth'); this.hiss(o, 0.5, 0.4, 6000, 700, 'bandpass'); break;
      case 'thunder': this.hiss(o, 0.09, 1, 7000, 2500, 'highpass'); this.hiss(o, 1.4, 0.8, 1600, 70, 'lowpass', 0.04); break;
      case 'servo': this.tone(o, 210, 235, 0.06, 0.05, 'sawtooth'); break;
      case 'burn': this.hiss(o, 0.9, 0.35, 900, 300, 'bandpass', 0, 0.8, 0.15); break;
    }
  }

  /** Continuous sounds: engine, charging, shell whistle, drilling, wind. */
  loop(key: string, kind: 'engine' | 'charge' | 'whistle' | 'drill' | 'wind' | 'hole', tank?: { freq: number; rough: number }) {
    if (this.loops.has(key)) return this.loops.get(key)!;
    const t = this.ctx.currentTime, o = this.out({ gain: 0.0001 }, kind === 'wind' ? 'ambient' : 'sfx'), nodes: (OscillatorNode | AudioBufferSourceNode)[] = [];
    let param: AudioParam | null = null, base = 1, span = 1;
    const osc = (type: OscillatorType, f: number, v: number) => { const s = this.ctx.createOscillator(), g = this.ctx.createGain(); s.type = type; s.frequency.value = f; g.gain.value = v; s.connect(g); g.connect(o); s.start(); nodes.push(s); return s; };
    const nz = (type: BiquadFilterType, f: number, q: number, v: number) => { const s = this.ctx.createBufferSource(), k = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = v; s.connect(k); k.connect(g); g.connect(o); s.start(); nodes.push(s); return k; };
    if (kind === 'engine') { const e = tank ?? { freq: 60, rough: 0.4 }; const s = osc('sawtooth', e.freq, 0.2); osc('square', e.freq * 0.502, 0.12); nz('bandpass', e.freq * 9, 1.4, 0.18 + e.rough * 0.45); const l = this.ctx.createOscillator(), lg = this.ctx.createGain(); l.frequency.value = e.freq / 5; lg.gain.value = e.freq * 0.1; l.connect(lg); lg.connect(s.frequency); l.start(); nodes.push(l); }
    if (kind === 'charge') { param = osc('sawtooth', 110, 0.13).frequency; osc('sine', 55, 0.2); base = 110; span = 520; }
    if (kind === 'whistle') { param = nz('bandpass', 1500, 14, 1.3).frequency; base = 500; span = 1900; }
    if (kind === 'drill') { osc('sawtooth', 82, 0.3); osc('square', 123, 0.15); nz('bandpass', 1900, 2, 0.6); }
    if (kind === 'wind') { param = nz('bandpass', 380, 0.9, 0.5).frequency; base = 260; span = 520; }
    if (kind === 'hole') { osc('sine', 46, 0.6); osc('sawtooth', 31, 0.2); nz('lowpass', 240, 3, 0.7); }
    o.gain.setTargetAtTime(kind === 'wind' ? 0.25 : 0.5, t, 0.08);
    const h = {
      set: (v: number, gain?: number) => { const n = this.ctx.currentTime; param?.setTargetAtTime(base + span * v, n, 0.05); if (gain !== undefined) o.gain.setTargetAtTime(gain, n, 0.08); },
      stop: () => { this.loops.delete(key); const n = this.ctx.currentTime; o.gain.setTargetAtTime(0.0001, n, 0.07); for (const s of nodes) s.stop(n + 0.5); },
    };
    this.loops.set(key, h);
    return h;
  }
  stopLoops() { for (const l of [...this.loops.values()]) l.stop(); }

  /** Two original pieces driven by a 16-step sequencer. */
  music(name: 'menu' | 'battle' | null) {
    if (this.song?.name === name) return;
    if (this.song) { clearInterval(this.song.timer); this.song = null; }
    if (!name) return;
    const battle = name === 'battle', bpm = battle ? 126 : 88, step = 60 / bpm / 4;
    // battle: E minor drive. menu: slower D dorian hangar groove
    const roots = battle ? [40, 40, 36, 38, 40, 43, 36, 35] : [38, 38, 41, 36], hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
    const riff = battle ? [0, -1, 12, 0, -1, 7, -1, 10, 0, -1, 12, -1, 15, -1, 14, 10] : [0, -1, -1, 7, -1, -1, 12, -1, 10, -1, -1, 7, -1, 5, -1, -1];
    const lead = battle ? [[0, 19], [6, 22], [8, 24], [14, 22], [16, 19], [24, 17], [28, 15]] : [[0, 24], [10, 22], [16, 19], [28, 17]];
    let n = 0, next = this.ctx.currentTime + 0.1;
    const play = () => {
      while (next < this.ctx.currentTime + 0.25) {
        const at = Math.max(0, next - this.ctx.currentTime), bar = Math.floor(n / 16), s = n % 16, root = roots[bar % roots.length], o = this.out({}, 'music');
        if (riff[s] >= 0) this.tone(o, hz(root + riff[s]), hz(root + riff[s]), step * 1.7, battle ? 0.15 : 0.13, 'sawtooth', at, 0.008);
        if (s % 8 === 0) this.tone(o, hz(root - 12), hz(root - 12), step * 7, 0.26, 'triangle', at, 0.02);
        if (battle ? s % 4 === 0 : s === 0 || s === 10) this.tone(o, 150, 42, 0.2, 0.5, 'sine', at);
        if (s === 4 || s === 12) { this.hiss(o, 0.15, battle ? 0.26 : 0.15, 2600, 900, 'bandpass', at); }
        if (battle || s % 4 === 2) this.hiss(o, 0.03, s % 4 === 2 ? 0.12 : 0.06, 9000, 7000, 'highpass', at);
        if (s === 0) for (const k of [12, 15, 19]) this.tone(o, hz(root + k), hz(root + k), step * 15, 0.045, 'sawtooth', at, 0.35);
        if (bar % 8 >= 4) for (const [q, m] of lead) if (n % 32 === q) this.tone(o, hz(root + m + 12), hz(root + m + 12), step * 5, 0.09, 'square', at, 0.03);
        next += step; n++;
      }
      if (this.ctx.currentTime - next > 1) next = this.ctx.currentTime + 0.05;
    };
    play();
    this.song = { name, timer: window.setInterval(play, 90) };
  }
}
export type EngineSound = Record<TankTypeId, { freq: number; rough: number }>;
