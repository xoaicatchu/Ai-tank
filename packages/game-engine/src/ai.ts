import { TANK_HIT_RADIUS, TANKS, WEAPONS, type BotLevel, type WeaponDefinition, type WeaponId } from '@tl/shared';
import { clamp, moveStep, previewShot, Rng, tankCircle, type Mover } from '@tl/physics';
import type { Intent, TankState } from '@tl/protocol';
import type { Match } from './match';

export type BotStep = { delay: number; intent: Omit<Intent, 'turnId' | 'actionId'> & { type: Intent['type'] } };

interface Level {
  /** starting systematic error, in degrees and % power */
  biasA: number; biasP: number;
  /** random error on every shot */
  noiseA: number; noiseP: number;
  /** share of the last miss corrected for the next shot */
  learn: number;
  /** how much of the wind it accounts for */
  wind: number;
  weapons: number; moves: boolean; items: number;
  /** stage bots: the share of their shots that hurt somebody. Each shot is decided first and aimed after that, so luck makes no long runs */
  acc?: number;
  /** stage bots: how far from the edge of the tank a hit may come down, as a share of the blast radius */
  graze?: number;
}
/** How far from its centre a shell still hurts, px. */
const reachOf = (w: WeaponDefinition) => Math.max(0, ...w.impact.map((i) => (i.type === 'explode' ? i.radius : i.type === 'scatter' ? i.spread + 46 : i.type === 'arcs' ? i.radius : i.type === 'airstrike' ? (i.bombs * i.spacing) / 2 + 60 : i.type === 'storm' ? i.width + i.radius : i.type === 'blackhole' ? i.radius : i.type === 'meteor' ? i.spread + 76 : 0)));
const LEVELS: Record<Exclude<BotLevel, 'dummy'>, Level> = {
  easy: { biasA: 5, biasP: 9, noiseA: 2.6, noiseP: 3.4, learn: 0.35, wind: 0.2, weapons: 1, moves: false, items: 0.15 },
  normal: { biasA: 3.6, biasP: 6.5, noiseA: 1.6, noiseP: 2.4, learn: 0.5, wind: 0.65, weapons: 2, moves: true, items: 0.4 },
  hard: { biasA: 1.4, biasP: 2.4, noiseA: 0.6, noiseP: 0.7, learn: 0.75, wind: 0.92, weapons: 4, moves: true, items: 0.75 },
  expert: { biasA: 0.4, biasP: 0.6, noiseA: 0.2, noiseP: 0.24, learn: 0.9, wind: 1, weapons: 6, moves: true, items: 1 },
};
/** Stage at which a bot is exactly as good as each level; in between it improves a little every stage. */
const ANCHORS = [[1, 'easy'], [9, 'normal'], [22, 'hard'], [34, 'expert']] as const;
const levelAt = (stage: number): Level => {
  const s = clamp(stage, 1, 34), i = Math.max(1, ANCHORS.findIndex(([n]) => n >= s)), [n0, a] = ANCHORS[i - 1], [n1, b] = ANCHORS[i], k = (s - n0) / (n1 - n0), A = LEVELS[a], B = LEVELS[b];
  const mix = (f: (l: Level) => number) => f(A) + (f(B) - f(A)) * k;
  return { biasA: mix((l) => l.biasA), biasP: mix((l) => l.biasP), noiseA: mix((l) => l.noiseA), noiseP: mix((l) => l.noiseP), learn: mix((l) => l.learn), wind: 1, items: mix((l) => l.items), weapons: stage < 3 ? 0 : Math.round(mix((l) => l.weapons)), moves: stage >= 3, acc: 0.35 + 0.0145 * (s - 1), graze: 0.8 - 0.015 * s };
};
interface Solution { angle: number; power: number; dir: 1 | -1; miss: number; score: number; target: TankState; weapon: WeaponId; x: number }
interface Shooter { x: number; y: number; tilt: number }

/** Ballistic solver with human-like error that shrinks as it watches its own shots land. */
export class AiBrain {
  private rng: Rng;
  private lv: Level;
  private bias: { a: number; p: number };
  private shot: { aimX: number; power: number; dir: number; range: number } | null = null;
  private seen = new Map<string, { x: number; y: number }>();
  /** hits in a row, or misses in a row below zero */
  private run = 0;

  constructor(readonly level: Exclude<BotLevel, 'dummy'>, seed: number, stage?: number) {
    this.rng = new Rng(seed);
    this.lv = stage ? levelAt(stage) : LEVELS[level];
    const s = () => (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(0.5, 1);
    this.bias = { a: s() * this.lv.biasA, p: s() * this.lv.biasP };
  }

  save() { return { rng: this.rng.state, bias: this.bias, shot: this.shot, run: this.run, seen: [...this.seen] }; }
  load(s: ReturnType<AiBrain['save']>) { this.rng.state = s.rng; this.bias = s.bias; this.shot = s.shot; this.run = s.run; this.seen = new Map(s.seen); }

  /** Compare where the shell landed with where it was meant to land and adjust. */
  observe(at: { x: number; y: number } | null, _m: Match, hit = false) {
    this.run = hit ? Math.max(1, this.run + 1) : Math.min(-1, this.run - 1);
    if (!at || !this.shot) return;
    const over = (at.x - this.shot.aimX) * this.shot.dir;
    // range grows with power squared, so dP = miss * P / 2R
    const dp = clamp((over * this.shot.power) / (2 * Math.max(150, this.shot.range)), -12, 12);
    this.bias.p -= dp * this.lv.learn;
    this.bias.a *= 1 - this.lv.learn * 0.4;
    this.shot = null;
  }

  /** Stage bots: does the next shot hit? A hit makes the next one less likely, a miss more so. */
  private lucky(p: number) { return this.rng.chance(this.run > 0 ? p * 0.72 ** this.run : p + (1 - p) * Math.min(1, 0.16 * -this.run)); }
  /** The error of a stage bot's shot: a hit that is not always perfect, or a miss that comes down just beside the target. */
  private *slip(m: Match, at: Shooter, s: Solution, hit: boolean): Generator<void, { da: number; dp: number }> {
    const w = WEAPONS[s.weapon], rng = this.rng, reach = reachOf(w), boom = w.impact.find((i) => i.type === 'explode'), ok = (boom?.type === 'explode' ? boom.radius : 60) * this.lv.graze!;
    let best = { da: 0, dp: 0 }, off = Infinity;
    for (let i = 0; i < 48; i++) {
      if (i % 12 === 11) yield;
      const da = rng.range(-1, 1) * (1.5 + i * 0.12), dp = rng.range(-1, 1) * (2 + i * 0.2);
      const r = previewShot(m.terrain, { ...at, angle: clamp(s.angle + da, 0, 90), power: clamp(s.power + dp, 5, 100), dir: s.dir, spec: w.projectile }, m.env, [tankCircle(s.target.x, s.target.y, TANK_HIT_RADIUS)], 9, 4, 1 / 60);
      if (!r.landed) continue;
      const far = r.hit >= 0 ? 0 : Math.max(0, Math.hypot(s.target.x - r.x, s.target.y - 15 - r.y) - TANK_HIT_RADIUS);
      if (hit) { if (far <= ok) return { da, dp }; continue; }
      if (far > reach + 6 && far < off) { best = { da, dp }; off = far; if (far < reach + 70) break; }
    }
    return best;
  }

  private enemies(m: Match, me: TankState) {
    return m.tanks.filter((t) => t.alive && t.team !== me.team).map((t) => {
      const hidden = t.statuses.some((s) => s.kind === 'cloak');
      if (!hidden) this.seen.set(t.id, { x: t.x, y: t.y });
      // a cloaked tank is only known by its last seen position
      const p = this.seen.get(t.id) ?? { x: t.x + this.rng.range(-250, 250), y: t.y };
      return hidden ? { ...t, x: clamp(p.x + this.rng.range(-90, 90), 60, m.width - 60), y: p.y } : t;
    });
  }

  private *solve(m: Match, me: TankState, at: Shooter, w: WeaponDefinition, foes: TankState[], coarse = false): Generator<void, Solution | null> {
    let best: Solution | null = null;
    const env = { gravity: m.env.gravity, wind: m.env.wind * this.lv.wind };
    const circles = foes.map((f) => tankCircle(f.x, f.y, TANK_HIT_RADIUS));
    const boom = w.impact.find((i) => i.type === 'explode');
    const radius = boom?.type === 'explode' ? boom.radius : 110;
    const shots = (w.count ?? 1) * (w.impact.some((i) => i.type === 'scatter') ? 2.5 : 1);
    const reach = w.behavior.type === 'drill' ? w.behavior.depth : 0;
    const allies = m.tanks.filter((t) => t.alive && t !== me && t.team === me.team);

    const evaluate = (angle: number, power: number, dir: 1 | -1) => {
      const r = previewShot(m.terrain, { ...at, angle, power, dir, spec: w.projectile }, env, circles, 9, 4, 1 / 60);
      if (!r.landed) return;
      foes.forEach((f, k) => {
        let ex = r.x, ey = r.y;
        if (reach && r.hit < 0) {
          const n = r.points.length;
          const ux = r.x - r.points[n - 4], uy = r.y - r.points[n - 3], l = Math.hypot(ux, uy) || 1;
          const along = clamp(((f.x - ex) * ux + (f.y - 15 - ey) * uy) / l, 0, reach);
          ex += (ux / l) * along; ey += (uy / l) * along;
        }
        const miss = r.hit === k ? 0 : Math.max(0, Math.hypot(f.x - ex, f.y - 15 - ey) - TANK_HIT_RADIUS);
        const dmg = (d: number) => (d >= radius ? 0 : w.damage * (1 - 0.8 * (d / radius)));
        let score = Math.min(dmg(miss) * shots, f.hp) + (dmg(miss) * shots >= f.hp ? 120 : 0);
        score -= dmg(Math.max(0, Math.hypot(at.x - ex, at.y - 15 - ey) - TANK_HIT_RADIUS)) * 1.4;
        if (m.friendlyFire) for (const a of allies) score -= dmg(Math.max(0, Math.hypot(a.x - ex, a.y - 15 - ey) - TANK_HIT_RADIUS));
        score -= miss * 0.06 + r.time * 0.6;
        if (!best || score > best.score) best = { angle, power, dir, miss, score, target: f, weapon: w.id, x: f.x };
      });
    };
    const dirs = [...new Set(foes.map((f) => (f.x >= at.x ? 1 : -1)))] as (1 | -1)[];
    const da = coarse ? 10 : 6, dp = coarse ? 6 : 4;
    for (const dir of dirs) for (let a = 18; a <= 86; a += da) { for (let p = 22; p <= 100; p += dp) evaluate(a, p, dir); yield; }
    if (best && !coarse) {
      const c: Solution = best;
      for (let a = c.angle - 3; a <= c.angle + 3; a += 1.5) { for (let p = c.power - 3.5; p <= c.power + 3.5; p += 0.7) evaluate(clamp(a, 0, 90), clamp(p, 5, 100), c.dir); yield; }
    }
    return best;
  }

  plan(m: Match, me: TankState): BotStep[] { const g = this.planning(m, me); for (;;) { const r = g.next(); if (r.done) return r.value; } }
  /** The same plan in small pieces, so that a battle in the browser can spread it over many pictures. Nothing in it looks at a clock: however it is cut up, the result is the same. */
  *planning(m: Match, me: TankState): Generator<void, BotStep[]> {
    const lv = this.lv, rng = this.rng, steps: BotStep[] = [];
    const foes = this.enemies(m, me);
    if (!foes.length) return steps;

    // --- support items: at most one per turn, enforced again by the match
    if (rng.chance(lv.items)) {
      const has = (k: keyof TankState['items']) => (me.items[k] ?? 0) > 0;
      if (has('REPAIR') && me.hp < me.maxHp - 300) steps.push({ delay: 700, intent: { type: 'ITEM', itemId: 'REPAIR' } as never });
      else if (has('SHIELD') && me.hp < me.maxHp * 0.6 && !me.shield) steps.push({ delay: 700, intent: { type: 'ITEM', itemId: 'SHIELD' } as never });
      else if (has('DOUBLE') && lv.weapons > 2 && rng.chance(0.35)) steps.push({ delay: 700, intent: { type: 'ITEM', itemId: 'DOUBLE' } as never });
    }
    // --- skill
    const nearFoe = Math.min(...foes.map((f) => Math.hypot(f.x - me.x, f.y - me.y)));
    if (me.hasSkill && me.skillCd === 0 && !me.statuses.some((s) => s.kind === 'emp') && rng.chance(lv.items)) {
      const s = TANKS[me.type].skill.id;
      const want = s === 'SHIELD_WALL' ? me.hp < me.maxHp * 0.85 : s === 'CLOAK' || s === 'BALLISTIC_EYE' ? m.round > 1 : s === 'OVERDRIVE' ? me.hp < me.maxHp * 0.85 : s === 'PULSE' ? nearFoe < 250 : s === 'FLAME_LINE' ? foes.some((f) => (f.x - me.x) * me.dir > 40 && Math.abs(f.x - me.x) < 230) : false;
      if (want) steps.push({ delay: 800, intent: { type: 'SKILL' } as never });
    }

    // --- candidate weapons
    const usable = TANKS[me.type].shells.filter((w) => !m.weaponError(me, w));
    const special = rng.shuffle(usable.filter((w) => w !== 'STANDARD' && !(w === 'BLACK_HOLE' && m.config.stage && m.round < 3 /* it can drag a healthy tank into the hazard */))).slice(0, this.level === 'easy' && lv.weapons ? (rng.chance(0.3) ? 1 : 0) : lv.weapons);
    let at: Shooter = me;
    let best = yield* this.solve(m, me, at, WEAPONS.STANDARD, foes);
    const hit = lv.acc !== undefined && this.lucky(lv.acc);

    // --- reposition when standing in a hazard or without a line of fire
    const frozen = me.statuses.some((s) => s.kind === 'frozen');
    const inFire = m.zones.some((z) => z.points.some((p) => Math.abs(p.x - me.x) < z.r + 10 && Math.abs(p.y - me.y) < 90));
    if (lv.moves && !frozen && (inFire || !best || best.miss > 60)) {
      let pick: { dir: 1 | -1; n: number; at: Shooter; sol: Solution | null; val: number } | null = null;
      for (const dir of [1, -1] as const) for (const n of [50, 110]) {
        const mv: Mover = { x: me.x, y: me.y, tilt: me.tilt, fuel: me.fuel };
        let res = 'ok', c = 0;
        for (; c < n && res === 'ok'; c++) res = moveStep(m.terrain, mv, dir, TANKS[me.type].fuelPerPx);
        if (res === 'falling' || c < 15) continue;
        const sol = yield* this.solve(m, me, mv, WEAPONS.STANDARD, foes, true);
        const safe = m.zones.some((z) => z.points.some((p) => Math.abs(p.x - mv.x) < z.r + 10)) ? -60 : 0;
        const val = (sol?.score ?? -150) + safe;
        if (!pick || val > pick.val) pick = { dir, n: c, at: mv, sol, val };
      }
      if (pick && (inFire || pick.val > (best?.score ?? -150) + 12)) {
        for (let left = pick.n; left > 0; left -= 12) steps.push({ delay: (12 / TANKS[me.type].speed) * 1000, intent: { type: 'MOVE', direction: pick.dir, steps: Math.min(12, left) } as never });
        at = pick.at;
        best = yield* this.solve(m, me, at, WEAPONS.STANDARD, foes);
      }
    }
    // --- fetch a supply crate that lies within reach, unless the walk ruins the shot
    if (lv.moves && !frozen && at === me) for (const c of [...m.crates].sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))) {
      const mv: Mover = { x: me.x, y: me.y, tilt: me.tilt, fuel: me.fuel }, dir = c.x > me.x ? 1 : -1;
      let n = 0, res = 'ok';
      while (res === 'ok' && n < 200 && Math.abs(mv.x - c.x) > 18) { res = moveStep(m.terrain, mv, dir, TANKS[me.type].fuelPerPx); n++; }
      if (!n || Math.abs(mv.x - c.x) > 18 || Math.abs(mv.y - c.y) > 30) continue;
      const sol = yield* this.solve(m, me, mv, WEAPONS.STANDARD, foes);
      if (!sol || sol.miss > 60 || sol.score < (best?.score ?? 0) - 40) continue;
      for (let left = n; left > 0; left -= 12) steps.push({ delay: (12 / TANKS[me.type].speed) * 1000, intent: { type: 'MOVE', direction: dir, steps: Math.min(12, left) } as never });
      at = mv; best = sol; break;
    }
    // a stage bot that is going to miss does it with a shell that a near miss can be seen with
    for (const id of lv.acc !== undefined && !hit ? special.filter((w) => reachOf(WEAPONS[w]) < 130) : special) {
      const s = yield* this.solve(m, me, at, WEAPONS[id], foes);
      // do not waste limited rounds on shots that cannot connect
      if (s && s.score > 15 && (!best || s.score > best.score)) best = s;
    }
    // --- boxed in: jump out if possible
    if ((!best || best.miss > 200) && this.level !== 'easy' && !steps.length && (me.items.TELEPORT ?? 0) > 0) {
      const f = foes[0];
      const spot = m.findSpot(clamp(f.x + (f.x > m.width / 2 ? -1 : 1) * rng.range(450, 800), 80, m.width - 80), me);
      if (spot) {
        steps.push({ delay: 1000, intent: { type: 'ITEM', itemId: 'TELEPORT', x: spot.x } as never });
        at = spot;
        best = (yield* this.solve(m, me, at, WEAPONS.STANDARD, foes)) ?? best;
      }
    }
    if ((!best || best.miss > 200) && this.level !== 'easy' && !steps.length && !frozen && me.flyCd === 0) {
      const dir = foes[0].x >= me.x ? 1 : -1;
      steps.push({ delay: 900, intent: { type: 'AIM', angle: 68, direction: dir } as never });
      steps.push({ delay: 500, intent: { type: 'FLY', angle: 68, power: rng.range(48, 62), direction: dir } as never });
      return steps;
    }
    if (!best) {
      const f = foes[0], dir = f.x >= me.x ? 1 : -1;
      best = { angle: 60, power: clamp(Math.sqrt(Math.abs(f.x - me.x)) * 2.3, 30, 100), dir, miss: 999, score: 0, target: f, weapon: usable.includes('DRILL') ? 'DRILL' : 'STANDARD', x: f.x };
    }

    let da = this.bias.a + rng.range(-lv.noiseA, lv.noiseA), dp = this.bias.p + rng.range(-lv.noiseP, lv.noiseP);
    if (lv.acc !== undefined && best.miss < 200) ({ da, dp } = yield* this.slip(m, at, best, hit));
    const angle = clamp(best.angle + da, 0, 90), power = clamp(best.power + dp, 5, 100);
    this.shot = { aimX: best.x, power: best.power, dir: best.dir, range: Math.abs(best.x - at.x) };

    if (best.weapon !== me.weapon) steps.push({ delay: 450, intent: { type: 'SELECT', weaponId: best.weapon } as never });
    const from = me.dir === best.dir ? me.angle : 45;
    for (let i = 1; i <= 6; i++) steps.push({ delay: i === 6 ? 650 : 130, intent: { type: 'AIM', angle: from + ((angle - from) * i) / 6, direction: best.dir } as never });
    steps.push({ delay: 0, intent: { type: 'FIRE', angle, power, direction: best.dir, weaponId: best.weapon } as never });
    return steps;
  }
}
