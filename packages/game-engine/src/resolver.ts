import {
  BODY_DT, EDGE, GRAVITY, MAPS, MAX_PROJECTILE_LIFE, OUT_OF_BOUNDS, PROJECTILE_DT, SKILL, TANK_CENTER_Y, TANK_HIT_RADIUS, TANKS, WEAPONS,
  type BehaviorSpec, type ImpactSpec, type ItemId, type ProjectileSpec, type StatusKind, type WeaponDefinition, type WeaponId,
} from '@tl/shared';
import { clamp, dsin, rad, stepProjectile, supportY, tiltAt, traceCircle, traceTerrain, type CarveOp, type Env, type Rng, type Terrain } from '@tl/physics';
import type { CrateState, EventBody, HitTag, TankState, ZoneState } from '@tl/protocol';
import { BEHAVIORS } from './behaviors';
import { finalDamage, flatDamage, radialDamage, type DamageStrategy } from './damage';
import { IMPACTS } from './impacts';

/** from the shell that hits to the work of its skill, in seconds: the hit is seen first, and all shells of a salvo have arrived */
const SKILL_WAIT = 0.3;

export interface Projectile {
  id: number; x: number; y: number; vx: number; vy: number; age: number;
  spec: ProjectileSpec; behavior: BehaviorSpec; impact: ImpactSpec[];
  /** Own hull is ignored until the shell has cleared it */
  cleared: boolean; bounces: number; split: boolean; ascending: boolean;
  path: number[]; ticks: number; dead: boolean; event: Extract<EventBody, { type: 'projectile:spawn' }>;
}
export interface Hit { x: number; y: number; vx: number; vy: number; direct: TankState | null; critical: boolean; projectile: number }
interface BodySim { tank: TankState; vx: number; vy: number; grounded: boolean; rest: number; path: number[]; start: number; ticks: number }
interface Force { x: number; y: number; radius: number; force: number; until: number }

/** The mutable world a resolver works on. Match implements it. */
export interface World {
  terrain: Terrain; rng: Rng; tanks: TankState[]; zones: ZoneState[]; crates: CrateState[]; carves: CarveOp[];
  env: Env; hazardY: number; mapId: keyof typeof MAPS; friendlyFire: boolean;
  nextId(): number;
  /** the strength of what only this tank has */
  trait(t: TankState): number;
  /** the boss of a stage climbs out of the hazard; everybody else, and every tank online, is lost there */
  rescue?(t: TankState): { x: number; y: number; tilt: number } | null;
}
export type TimedEvent = { t: number; body: EventBody };

const PATH_EVERY = 4;
/** what a bath in the hazard costs a boss, as a share of its full health */
const BATH = 0.2;

/**
 * Runs one action to rest at a fixed timestep and records what happened as a
 * timeline. The server owns this; clients only play the result.
 */
export class Resolver {
  time = 0;
  events: TimedEvent[] = [];
  projectiles: Projectile[] = [];
  private tasks: { at: number; fn: () => void }[] = [];
  private forces: Force[] = [];
  private bodies = new Map<string, BodySim>();
  private tick = 0;
  kills = 0;
  enemyHit = false;
  /** Where the first shell landed. The AI learns from this. */
  firstImpact: { x: number; y: number } | null = null;
  multiplier = 1;
  /** how much wider the blasts of this shot are */
  blast = 1;
  private kindled = false; private shocked = new Set<string>(); private drained = new Map<TankState, number>();
  /** frozen by this very shot: only the next one hits them harder */
  private readonly iced = new Set<string>();

  constructor(readonly w: World, readonly shooter: TankState | null = null, public weapon: WeaponDefinition | null = null) {}

  /** the skill in this shot, how strong it is, and which enemies the shell has hurt so far */
  private skill: { id: ItemId; power: number; hurt: Map<TankState, number>; last: { x: number; y: number } | null } | null = null;
  load(id: ItemId, power: number) { this.skill = { id, power, hurt: new Map(), last: null }; }
  /** The shell hurt an enemy. The skill picks the one it hit hardest, once per shot. */
  private struck(t: TankState, amount: number) {
    const s = this.skill; if (!s) return;
    if (!s.hurt.size) this.after(SKILL_WAIT, () => { this.skill = null; const by = [...s.hurt].sort((a, b) => Number(b[0].alive) - Number(a[0].alive) || b[1] - a[1])[0][0]; this.unleash(s.id, s.power, by); });
    s.hurt.set(t, (s.hurt.get(t) ?? 0) + amount);
  }
  /** What a skill does counts as its own, not as the shell: neither the kind nor the level of the shell, nor what the tank adds to its shells, change it. */
  private apart(power: number, fn: () => void) { const { weapon, multiplier, blast } = this; this.weapon = null; this.multiplier = power; this.blast = 1; fn(); Object.assign(this, { weapon, multiplier, blast }); }
  private unleash(id: ItemId, power: number, foe: TankState) {
    const t = this.shooter!, later = (delay: number, fn: () => void) => this.after(delay, () => this.apart(power, fn));
    this.emit({ type: 'item:hit', tankId: t.id, itemId: id, target: foe.id });
    // the shell alone was enough: only what comes back to the own tank is left to do
    if (!foe.alive) { if (id === 'DRAIN') { this.emit({ type: 'fx:drain', from: foe.id, to: t.id, duration: 1.1 }); this.after(1, () => this.heal(t, Math.round(SKILL.drain * power))); } return; }
    switch (id) {
      case 'MISSILE': for (let n = 0; n < SKILL.missiles; n++) this.after(0.35 + n * 0.14, () => this.homing(foe, n, () => this.apart(power, () => this.damage(foe, SKILL.missile, flatDamage)))); break;
      case 'LASER': {
        const at = () => ({ x: Math.round(foe.x), y: Math.round(foe.y - TANK_CENTER_Y) }), p = at();
        this.emit({ type: 'fx:laser', ...p, wait: 0.55, duration: 0.5 });
        later(0.6, () => this.explode(p.x, p.y, { damage: SKILL.laser, radius: SKILL.laserRadius, crater: SKILL.laserCrater, knockback: 0 }, { ...p, vx: 0, vy: 1, direct: foe, critical: false, projectile: 0 }, undefined, 'skill'));
        break;
      }
      case 'BURN':
        this.emit({ type: 'fx:ignite', x: Math.round(foe.x), y: Math.round(foe.y) });
        this.apart(power, () => this.damage(foe, SKILL.burn, flatDamage, { tag: 'burn' }));
        IMPACTS.zone({ type: 'zone', zone: 'fire', rounds: SKILL.fireRounds, damage: (SKILL.fire * power) / this.multiplier, size: SKILL.fireSize }, { x: foe.x, y: foe.y, vx: 0, vy: 0, direct: foe, critical: false, projectile: 0 }, this);
        break;
      case 'DRAIN':
        this.emit({ type: 'fx:drain', from: foe.id, to: t.id, duration: 1.1 });
        later(0.25, () => { const had = foe.hp; this.damage(foe, SKILL.drain, flatDamage); const got = had - foe.hp; this.after(0.75, () => this.heal(t, got)); });
        break;
      case 'FREEZE': this.apart(power, () => this.damage(foe, SKILL.frost, flatDamage)); if (foe.alive) this.applyStatus(foe, 'iced', 1); break;
    }
  }

  emit(body: EventBody, t = this.time) { this.events.push({ t: Math.round(t * 1000), body }); }
  after(delay: number, fn: () => void) { this.tasks.push({ at: this.time + delay, fn }); }
  addForce(f: Omit<Force, 'until'>, duration: number) { this.forces.push({ ...f, until: this.time + duration }); }

  launch(x: number, y: number, vx: number, vy: number, spec: ProjectileSpec, behavior: BehaviorSpec, impact: ImpactSpec[], cleared = false): Projectile {
    const id = this.w.nextId();
    const event: Projectile['event'] = {
      type: 'projectile:spawn', id, owner: this.shooter?.id ?? '', weaponId: this.weapon?.id ?? 'STANDARD',
      visual: spec.visual, path: [], dt: PROJECTILE_DT * PATH_EVERY, end: 'lost',
    };
    const p: Projectile = { id, x, y, vx, vy, age: 0, spec, behavior, impact, cleared, bounces: 0, split: false, ascending: vy < 0, path: event.path, ticks: 0, dead: false, event };
    p.path.push(Math.round(x), Math.round(y));
    if (this.skill) event.skill = this.skill.id;
    this.projectiles.push(p);
    this.emit(event);
    return p;
  }

  kill(p: Projectile, end: Projectile['event']['end'], x = p.x, y = p.y) {
    p.dead = true;
    p.event.end = end;
    p.path.push(Math.round(x), Math.round(y));
  }

  run(maxTime = 26): number {
    while (this.time < maxTime) {
      if (this.tasks.length) {
        const due = this.tasks.filter((k) => k.at <= this.time + 1e-9);
        if (due.length) {
          this.tasks = this.tasks.filter((k) => k.at > this.time + 1e-9);
          for (const k of due.sort((a, b) => a.at - b.at)) k.fn();
        }
      }
      this.forces = this.forces.filter((f) => f.until > this.time);
      for (const p of [...this.projectiles]) if (!p.dead) this.stepProjectile(p);
      this.projectiles = this.projectiles.filter((p) => !p.dead);
      if (this.tick % 2 === 0) {
        for (const f of this.forces) for (const t of this.w.tanks) if (t.alive && Math.hypot(t.x - f.x, t.y - TANK_CENTER_Y - f.y) < f.radius) this.wake(t);
        for (const b of [...this.bodies.values()]) this.stepBody(b);
      }
      this.tick++;
      this.time = this.tick * PROJECTILE_DT;
      if (!this.projectiles.length && !this.tasks.length && !this.forces.length && !this.bodies.size) break;
    }
    for (const b of [...this.bodies.values()]) this.sleep(b);
    for (const [t, n] of this.drained) this.heal(t, n);
    if (this.skill) this.emit({ type: 'item:miss', tankId: this.shooter!.id, itemId: this.skill.id, ...(this.skill.last ?? { x: Math.round(this.shooter!.x), y: Math.round(this.shooter!.y) }) });
    this.events.sort((a, b) => a.t - b.t); // stable: same-time events keep their order
    return Math.round(this.time * 1000);
  }

  // ---------------------------------------------------------------- projectiles
  private stepProjectile(p: Projectile) {
    const x0 = p.x, y0 = p.y;
    stepProjectile(p, p.spec, this.w.env);
    p.age += PROJECTILE_DT;
    let k = traceTerrain(this.w.terrain, x0, y0, p.x, p.y);
    let direct: TankState | null = null;
    for (const t of this.w.tanks) {
      if (!t.alive) continue;
      const cy = t.y - TANK_CENTER_Y;
      if (!p.cleared && t === this.shooter) {
        if (Math.hypot(p.x - t.x, p.y - cy) > TANK_HIT_RADIUS + p.spec.radius + 6) p.cleared = true;
        else continue;
      }
      const kc = traceCircle(x0, y0, p.x, p.y, t.x, cy, TANK_HIT_RADIUS + p.spec.radius);
      if (kc >= 0 && (k < 0 || kc <= k)) { k = kc; direct = t; }
    }
    if (k >= 0) {
      const x = x0 + (p.x - x0) * k, y = y0 + (p.y - y0) * k;
      let critical = false;
      if (direct) {
        // distance from hull centre to the line of flight: a dead-centre hit is critical
        const v = Math.hypot(p.vx, p.vy) || 1;
        critical = Math.abs((direct.x - x) * p.vy - (direct.y - TANK_CENTER_Y - y) * p.vx) / v < 5;
      }
      const hit: Hit = { x, y, vx: p.vx, vy: p.vy, direct, critical, projectile: p.id };
      if (!direct && BEHAVIORS[p.behavior.type].onTerrain?.(p, hit, this)) return;
      this.kill(p, 'impact', x, y);
      this.impact(p.impact, hit);
      return;
    }
    BEHAVIORS[p.behavior.type].onTick?.(p, this);
    if (p.dead) return;
    if (++p.ticks % PATH_EVERY === 0) p.path.push(Math.round(p.x), Math.round(p.y));
    if (p.age > MAX_PROJECTILE_LIFE || p.y > this.w.terrain.height + 40 || p.x < -OUT_OF_BOUNDS || p.x > this.w.terrain.width + OUT_OF_BOUNDS) {
      this.firstImpact ??= { x: p.x, y: p.y };
      this.kill(p, 'lost');
    }
  }

  impact(specs: ImpactSpec[], hit: Hit) {
    this.firstImpact ??= { x: hit.x, y: hit.y }; if (this.skill) this.skill.last = { x: Math.round(hit.x), y: Math.round(hit.y) };
    for (const s of specs) IMPACTS[s.type](s as never, hit, this);
  }

  // ---------------------------------------------------------------- terrain
  carve(op: Omit<CarveOp, 'seed'>) {
    const round = (v: number) => Math.round(v);
    const full: CarveOp = { ...op, x: round(op.x), y: round(op.y), seed: this.w.rng.int(1, 1e6), tidy: 1 };
    if (op.x2 !== undefined) { full.x2 = round(op.x2); full.y2 = round(op.y2!); }
    const { rect, removed } = this.w.terrain.carve(full);
    this.w.carves.push(full);
    this.emit({ type: 'terrain:destroy', op: full });
    if (!removed) return;
    for (const t of this.w.tanks) if (t.alive && t.x > rect.x - 30 && t.x < rect.x + rect.w + 30) this.wake(t);
    for (const c of this.w.crates) if (c.x >= rect.x && c.x <= rect.x + rect.w) this.dropCrate(c);
  }
  private dropCrate(c: CrateState) {
    const y = this.w.terrain.scanDown(c.x, c.y - 6);
    if (y - c.y < 2) return;
    if (y > this.w.hazardY) this.destroyCrate(c);
    else { c.y = y; this.emit({ type: 'crate:fall', id: c.id, y }); }
  }
  private destroyCrate(c: CrateState) {
    this.w.crates.splice(this.w.crates.indexOf(c), 1);
    this.emit({ type: 'crate:destroy', id: c.id, x: c.x, y: c.y });
  }

  /** The shooter arrives with the glider: step back out of the rock, then let gravity settle the tank. */
  land(hit: Hit) {
    const t = this.shooter!, l = Math.hypot(hit.vx, hit.vy) || 1, free = (x: number, y: number) => ![-12, 0, 12].some((d) => this.w.terrain.solid(x + d, y - 24) || this.w.terrain.solid(x + d, y - 12));
    let x = hit.x, y = hit.y;
    for (let i = 0; i < 60 && !free(x, y); i++) { x -= (hit.vx / l) * 2; y -= (hit.vy / l) * 2 + 1; }
    if (!free(x, y)) return;
    const from = t.x, side = this.beside(t, x, y, free);
    t.x = side ? side.x : clamp(Math.round(x), 20, this.w.terrain.width - 20); t.y = side ? side.y : Math.round(y); t.tilt = tiltAt(this.w.terrain, t.x, t.y);
    this.emit({ type: 'tank:land', tankId: t.id, x: t.x, y: t.y, tilt: t.tilt });
    const b = this.wake(t);
    b.vx = side ? 0 : Math.sign(t.x - from) * 40;
  }
  /** Nobody lands inside another tank: the nearest dry, not too steep place a hull width away from everyone, first on the side the glider came from. Null: the place is free, or there is no better one. */
  private beside(t: TankState, x: number, y: number, free: (x: number, y: number) => boolean): { x: number; y: number } | null {
    const { terrain, tanks, hazardY, mapId } = this.w, others = tanks.filter((k) => k !== t && k.alive), hits = (px: number, py: number) => others.find((k) => Math.abs(k.x - px) < TANK_HIT_RADIUS * 2 && Math.abs(k.y - py) < 60);
    const foe = hits(x, y); if (!foe) return null;
    const back = Math.sign(t.x - foe.x) || 1, steep = Math.min(0.6, rad(MAPS[mapId].slideAngle));
    for (let d = TANK_HIT_RADIUS * 2 + 2; d <= 170; d += 6) for (const s of [back, -back]) {
      const px = Math.round(foe.x + s * d); if (px < 20 || px > terrain.width - 20) continue;
      // from a little above the other tank down to the ground beside it
      for (let up = 60; up >= -40; up -= 10) {
        if (!free(px, foe.y - up)) continue;
        const sy = supportY(terrain, px, terrain.scanDown(px, foe.y - up));
        if (sy - foe.y < 90 && sy < hazardY - 12 && free(px, sy) && Math.abs(tiltAt(terrain, px, sy)) <= steep && !hits(px, sy)) return { x: px, y: Math.round(sy) };
        break;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- damage
  explode(x: number, y: number, s: { damage: number; radius: number; crater: number; knockback: number }, hit: Hit | null, carveKind?: CarveOp['k'], tag?: HitTag) {
    if (this.blast !== 1) s = { ...s, radius: Math.round(s.radius * this.blast), crater: Math.round(s.crater * this.blast) };
    this.emit({ type: 'projectile:impact', id: hit?.projectile ?? 0, weaponId: this.weapon?.id ?? 'STANDARD', x: Math.round(x), y: Math.round(y), radius: s.radius, damage: s.damage, kind: 'explode' });
    for (const t of [...this.w.tanks]) {
      if (!t.alive) continue;
      const dx = t.x - x, dy = t.y - TANK_CENTER_Y - y;
      const d = Math.hypot(dx, dy), distance = Math.max(0, d - TANK_HIT_RADIUS);
      const direct = hit?.direct === t;
      if (!direct && distance >= s.radius) continue;
      this.damage(t, s.damage, radialDamage, { distance, radius: s.radius, direct, critical: direct && !!hit?.critical, tag: tag ?? (direct ? (hit!.critical ? 'critical' : 'direct') : undefined) });
      if (t.alive && s.knockback) {
        const f = s.knockback * (1 - 0.7 * Math.min(1, distance / s.radius)) * (1 - TANKS[t.type].knockbackResist);
        const nx = d > 1 ? dx / d : 0, ny = d > 1 ? dy / d : -1;
        this.push(t, nx * f, Math.min(ny * f, 0) - f * 0.45);
      }
    }
    for (const c of [...this.w.crates]) if (Math.hypot(c.x - x, c.y - 12 - y) < s.radius * 0.8) this.destroyCrate(c);
    if (s.crater) this.carve({ x, y, r: s.crater, k: carveKind ?? 'burn' });
  }

  damage(t: TankState, base: number, strategy: DamageStrategy, o: { distance?: number; radius?: number; direct?: boolean; critical?: boolean; tag?: HitTag; by?: TankState | null } = {}) {
    if (!t.alive) return;
    const by = o.by === undefined ? this.shooter : o.by;
    if (by && by !== t && by.team === t.team && !this.w.friendlyFire) return;
    let amount = finalDamage(strategy, {
      base, distance: o.distance ?? 0, radius: o.radius ?? 1, direct: !!o.direct, critical: !!o.critical,
      attacker: by, target: t, weapon: this.weapon, multiplier: o.tag === 'fall' ? 1 : this.multiplier, tag: o.tag,
    });
    if (!amount) return;
    const foe = by && by !== t && by.team !== t.team ? by : null, shot = foe === this.shooter && !!this.weapon && o.tag !== 'shock' && o.tag !== 'fall';
    if (foe?.type === 'RANGER' && o.direct) amount = Math.round(amount * (1 + this.w.trait(foe) / 100));
    if (foe?.type === 'SABER' && t.hp < t.maxHp / 2) amount = Math.round(amount * (1 + this.w.trait(foe) / 100));
    if (foe?.type === 'GLACIER' && !this.iced.has(t.id) && t.statuses.some((s) => s.kind === 'frozen')) amount = Math.round(amount * (1 + this.w.trait(foe) / 100));
    if (t.type === 'MAMMOTH' && o.tag !== 'fall') amount = Math.max(1, amount - this.w.trait(t));
    if (t.type === 'TITAN' && t.hp < t.maxHp / 2 && o.tag !== 'fall') amount = Math.round(amount * (1 - this.w.trait(t) / 100));
    const absorbed = Math.min(t.shield, amount);
    t.shield -= absorbed;
    const lost = Math.min(t.hp, amount - absorbed);
    t.hp -= lost;
    t.stats.taken += lost;
    if (by && by !== t && by.team !== t.team) { by.stats.damage += lost; this.enemyHit = true; }
    this.emit({ type: 'tank:damage', tankId: t.id, by: by?.id ?? null, amount, absorbed, hp: t.hp, shield: t.shield, tag: o.tag, x: Math.round(t.x), y: Math.round(t.y - 30) });
    if (foe?.type === 'PHANTOM') this.drained.set(foe, (this.drained.get(foe) ?? 0) + Math.round((lost * this.w.trait(foe)) / 100));
    if (t.hp <= 0 && t.type === 'PHOENIX' && !t.reborn) { t.reborn = true; t.hp = Math.round((t.maxHp * this.w.trait(t)) / 100); this.emit({ type: 'tank:heal', tankId: t.id, amount: t.hp, hp: t.hp, reborn: true }); }
    if (t.hp <= 0) this.destroy(t, by);
    if (shot) this.struck(t, amount);
    if (!shot || !t.alive) return;
    if (foe!.type === 'THUNDER' && !this.shocked.has(t.id)) { this.shocked.add(t.id); this.after(0.25, () => this.damage(t, this.w.trait(foe!), flatDamage, { tag: 'shock' })); }
    if (foe!.type === 'GLACIER' && o.direct) { this.iced.add(t.id); this.applyStatus(t, 'frozen', 1); }
    if (foe!.type === 'VIPER' && o.direct && !this.kindled) { this.kindled = true; IMPACTS.zone({ type: 'zone', zone: 'gas', rounds: 2, damage: this.w.trait(foe!), size: 70 }, { x: t.x, y: t.y - 20, vx: 0, vy: 0, direct: t, critical: false, projectile: 0 }, this); }
    if (foe!.type === 'INFERNO' && o.direct && !this.kindled) { this.kindled = true; IMPACTS.zone({ type: 'zone', zone: 'fire', rounds: 2, damage: this.w.trait(foe!), size: 40 }, { x: t.x, y: t.y, vx: 0, vy: 0, direct: t, critical: false, projectile: 0 }, this); }
  }
  heal(t: TankState, n: number) { const amount = Math.min(n, t.maxHp - t.hp); if (!t.alive || amount <= 0) return; t.hp += amount; this.emit({ type: 'tank:heal', tankId: t.id, amount, hp: t.hp }); }
  destroy(t: TankState, by: TankState | null = this.shooter) {
    if (!t.alive) return;
    t.alive = false; t.hp = 0; t.shield = 0; t.statuses = [];
    if (by && by.team !== t.team) { by.stats.kills++; this.kills++; }
    this.emit({ type: 'tank:destroyed', tankId: t.id, by: by?.id ?? null, x: Math.round(t.x), y: Math.round(t.y), multi: this.kills });
    const b = this.bodies.get(t.id);
    if (b) this.sleep(b);
  }

  /** A missile that finds its own way: up from the tank in a curve, then down on the target. It cannot miss, so nothing is simulated; `n` spreads a salvo. */
  homing(target: TankState, n: number, hit: () => void) {
    const s = this.shooter!, dir = target.x >= s.x ? 1 : -1, x0 = s.x - dir * 6, y0 = s.y - 34, x3 = target.x + (n - 1) * 9, y3 = target.y - TANK_CENTER_Y - 4, far = Math.abs(x3 - x0), rise = 190 + far * 0.16 + n * 46;
    const x1 = x0 - dir * (50 - n * 40), y1 = y0 - rise, x2 = x3 - dir * (60 - n * 50), y2 = y3 - rise * 1.15, time = 0.95 + far / 2400, dt = 0.03, steps = Math.round(time / dt), path: number[] = [];
    for (let i = 0; i <= steps; i++) { const k = (i / steps) ** 1.35, q = 1 - k; path.push(Math.round(q * q * q * x0 + 3 * q * q * k * x1 + 3 * q * k * k * x2 + k * k * k * x3), Math.round(q * q * q * y0 + 3 * q * q * k * y1 + 3 * q * k * k * y2 + k * k * k * y3)); }
    this.emit({ type: 'projectile:spawn', id: this.w.nextId(), owner: s.id, weaponId: 'STANDARD', visual: 'rocket', path, dt, end: 'impact' });
    this.after(steps * dt, () => { this.emit({ type: 'projectile:impact', id: 0, weaponId: 'STANDARD', x: x3, y: y3, radius: 46, damage: 0, kind: 'explode' }); hit(); });
  }

  // ---------------------------------------------------------------- statuses and zones
  applyStatus(t: TankState, kind: StatusKind, turns: number) {
    // a status landing on the acting tank must survive the end of this very turn
    const n = t === this.shooter && (kind === 'frozen' || kind === 'emp') ? turns + 1 : turns;
    const cur = t.statuses.find((s) => s.kind === kind);
    if (cur) cur.turns = Math.max(cur.turns, n); else t.statuses.push({ kind, turns: n });
    this.emit({ type: 'status:apply', tankId: t.id, status: kind, turns });
  }
  clearStatus(t: TankState, kind: StatusKind) {
    if (!t.statuses.some((s) => s.kind === kind)) return;
    t.statuses = t.statuses.filter((s) => s.kind !== kind);
    this.emit({ type: 'status:clear', tankId: t.id, status: kind, x: Math.round(t.x), y: Math.round(t.y), tilt: t.tilt });
  }
  addZone(z: Omit<ZoneState, 'id'>) {
    if (!z.points.length) return;
    const zone = { ...z, id: this.w.nextId() };
    this.w.zones.push(zone);
    this.emit({ type: 'zone:add', zone: structuredClone(zone) });
  }

  // ---------------------------------------------------------------- tank bodies
  wake(t: TankState): BodySim {
    let b = this.bodies.get(t.id);
    if (!b) {
      b = { tank: t, vx: 0, vy: 0, grounded: true, rest: 0, path: [], start: this.time, ticks: 0 };
      this.sample(b);
      this.bodies.set(t.id, b);
    }
    b.rest = 0;
    return b;
  }
  push(t: TankState, vx: number, vy: number) {
    const b = this.wake(t);
    b.vx = clamp(b.vx + vx, -620, 620);
    b.vy = clamp(b.vy + vy, -560, 700);
    if (b.vy < -40) b.grounded = false;
  }
  private sample(b: BodySim) { b.path.push(Math.round(b.tank.x * 10) / 10, Math.round(b.tank.y * 10) / 10, Math.round(b.tank.tilt * 100) / 100); }
  private sleep(b: BodySim, splash = false) {
    this.bodies.delete(b.tank.id);
    const t = b.tank;
    t.x = Math.round(t.x); t.y = Math.round(t.y);
    this.sample(b);
    const n = b.path.length;
    const moved = Math.abs(b.path[0] - b.path[n - 3]) + Math.abs(b.path[1] - b.path[n - 2]) + Math.abs(b.path[2] - b.path[n - 1]) > 0.5 || n > 60;
    if (moved || splash) this.emit({ type: 'tank:motion', tankId: t.id, path: b.path, dt: BODY_DT * 2, splash: splash || undefined }, b.start);
  }

  private stepBody(b: BodySim) {
    const t = b.tank, terrain = this.w.terrain, dt = BODY_DT;
    if (!t.alive) { this.sleep(b); return; }
    const map = MAPS[this.w.mapId];
    const g = GRAVITY * this.w.env.gravity;
    let ax = 0, ay = 0;
    for (const f of this.forces) {
      const dx = f.x - t.x, dy = f.y - (t.y - TANK_CENTER_Y), d = Math.hypot(dx, dy);
      if (d > f.radius || d < 4) continue;
      const a = f.force * (1 - 0.5 * (d / f.radius)) * (1 - TANKS[t.type].knockbackResist * 0.6);
      ax += (dx / d) * a; ay += (dy / d) * a;
      b.rest = 0;
    }
    if (b.grounded) {
      const sy = supportY(terrain, t.x, t.y);
      if (sy - t.y > 4 || g + ay < 0) { b.grounded = false; if (sy - t.y > 4) b.vy = Math.max(b.vy, 0); }
      else {
        t.y = sy; b.vy = 0;
        t.tilt = tiltAt(terrain, t.x, t.y);
        const icy = map.id === 'FROZEN_MOUNTAIN';
        const sliding = Math.abs(t.tilt) > rad(map.slideAngle);
        if (sliding) ax += Math.sign(t.tilt) * g * Math.abs(dsin(t.tilt)) * 0.8;
        b.vx += ax * dt;
        const friction = (sliding || this.forces.length ? 60 : icy ? 170 : 480) * dt;
        b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), friction);
        const n = Math.ceil(Math.abs(b.vx * dt)) || 0, step = n ? (b.vx * dt) / n : 0;
        for (let i = 0; i < n; i++) {
          const nx = t.x + step;
          if (nx < -EDGE || nx > terrain.width + EDGE || terrain.solid(nx + Math.sign(step) * 14, t.y - 26)) { b.vx *= -0.2; break; }
          const ny = supportY(terrain, nx, t.y);
          if (t.y - ny > 10) { b.vx = 0; break; }
          t.x = nx;
          if (ny - t.y > 8) { b.grounded = false; b.vy = 0; break; }
          t.y = ny;
        }
        if (b.grounded && Math.abs(b.vx) < 5 && !ax) b.rest++; else b.rest = 0;
        if (b.rest > 6) { this.sleep(b); return; }
      }
    }
    if (!b.grounded) {
      b.vy += (g + ay) * dt;
      b.vx += ax * dt;
      if (this.forces.length) { b.vx = clamp(b.vx, -280, 280); b.vy = clamp(b.vy, -280, 700); }
      t.tilt = clamp(t.tilt + (b.vx / 900) * dt * 3, -1.05, 1.05);
      const dx = b.vx * dt, dy = b.vy * dt;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
      for (let i = 0; i < n; i++) {
        const nx = t.x + dx / n;
        if (nx < -EDGE || nx > terrain.width + EDGE || terrain.solid(nx + Math.sign(dx) * 13, t.y - 24)) b.vx *= -0.25;
        else if (Math.sign(b.vx) === Math.sign(dx)) t.x = nx;
        t.y += dy / n;
        if (b.vy < 0) { if (terrain.solid(t.x, t.y - 34)) { b.vy = 0; break; } }
        else {
          const sy = supportY(terrain, t.x, t.y, 2);
          if (sy <= t.y) {
            t.y = sy; b.grounded = true;
            t.tilt = tiltAt(terrain, t.x, t.y);
            const v = b.vy;
            b.vy = 0; b.vx *= 0.55; b.rest = 0;
            if (v > 350) this.damage(t, (v - 350) * 0.6, flatDamage, { tag: 'fall' });
            break;
          }
        }
        if (t.y > this.w.hazardY) {
          this.bodies.delete(t.id);
          this.sleep(b, true);
          const spot = t.hp > 1 ? this.w.rescue?.(t) : null, cost = Math.min(t.hp - 1, Math.round(t.maxHp * BATH)); // guns finish a boss, never a hole
          if (spot) {
            const x = Math.round(t.x), y = Math.round(t.y - 30);
            t.hp -= cost; t.stats.taken += cost; if (this.shooter && this.shooter.team !== t.team) { this.shooter.stats.damage += cost; this.enemyHit = true; }
            this.emit({ type: 'tank:damage', tankId: t.id, by: this.shooter?.id ?? null, amount: cost, absorbed: 0, hp: t.hp, shield: t.shield, tag: 'drown', x, y });
            t.statuses = [];
            Object.assign(t, spot); this.emit({ type: 'tank:respawn', tankId: t.id, ...spot, hp: t.hp });
            return;
          }
          this.emit({ type: 'tank:damage', tankId: t.id, by: this.shooter?.id ?? null, amount: t.hp, absorbed: 0, hp: 0, shield: 0, tag: 'drown', x: Math.round(t.x), y: Math.round(t.y - 30) });
          this.destroy(t);
          return;
        }
      }
    }
    if (++b.ticks % 2 === 0) this.sample(b);
  }
}

export const weaponOf = (id: WeaponId) => WEAPONS[id];
