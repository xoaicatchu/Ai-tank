import {
  EDGE, ENGINE_VERSION, FLY_COOLDOWN, FLY_SPEC, FUEL_PER_TURN, ITEM_IDS, ITEMS, SKILL, TALENT, MAPS, MAX_ROUNDS, RECONNECT_SECONDS, RUN_UP, SUPPLY_EVERY, TANK_CENTER_Y, TANK_HIT_RADIUS, TANKS, TURN_GAP_MS, WEAPON_IDS, WEAPONS, WIND_DRIFT, blastMul, showdown, shellExtra, shellMul, worldWidthFor,
  type ItemId, type TalentId, type WeaponId,
} from '@tl/shared';
import { generateMap, launchVelocity, moveStep, muzzleOf, pivotOf, Rng, supportY, Terrain, tiltAt, traceTerrain, rad, type CarveOp, type Env } from '@tl/physics';
import type {
  CrateState, EventBody, GameEvent, Intent, IntentError, IntentReply, MatchConfig, MatchResult, MatchSnapshot, Phase, PlayerResult, PlayerSetup, TankState, ZoneState,
} from '@tl/protocol';
import { AiBrain, type BotStep } from './ai';
import { flatDamage } from './damage';
import { IMPACTS } from './impacts';
import { Resolver, type World } from './resolver';

const LATE_GRACE = 300; // ms accepted after the clock hits zero, to cover the network
const SEEN_LIMIT = 400;
/** ground that a stage battle wants on both sides of a tank at the start, px */
const SAFE = 270;
/** pieces of a bot's plan that are worked out in one tick of a stage battle (ai.ts, planning) */
const PIECES = 4;
/** how long the turn of a tank in ice lasts: long enough to see why nothing happens */
const ICED_MS = 1700;

const fail = (error: IntentError): IntentReply => ({ ok: false, error });

/**
 * The complete, authoritative match. NestJS runs one per online game and the
 * browser runs the very same class for local, practice and AI games.
 */
export class Match implements World {
  readonly terrain: Terrain;
  readonly rng: Rng;
  tanks: TankState[] = [];
  zones: ZoneState[] = [];
  crates: CrateState[] = [];
  carves: CarveOp[] = [];
  env: Env;
  hazardY: number;
  round = 1;
  turnId = 0;
  phase: Phase = 'aiming';
  turnEndsAt = 0;
  resolveEndsAt = 0;
  itemUsed = false;
  /** a skill is still at work until then: what follows in the same turn happens after it */
  private busyUntil = 0;
  result: MatchResult | null = null;
  seq = 0;
  private order: string[] = [];
  private cursor = -1;
  private ids = 1;
  private fired = false;
  /** the tank whose turn it is sits in a block of ice: the turn passes by itself */
  private iced = false;
  private turnStartedAt = 0;
  private steps = 0;
  private seen = new Set<string>();
  private grace = new Map<string, number>();
  private brains = new Map<string, AiBrain>();
  private botSteps: BotStep[] | null = null;
  private botPlan: Generator<void, BotStep[]> | null = null;
  /** stage battles with four tanks or more, never online: bots waste no time between their turns */
  private readonly brisk: boolean;
  private botNextAt = 0;
  private checksum: number;
  readonly width: number;

  /** Wind of this round.  */
  private breeze: number | null = null;

  constructor(
    readonly matchId: string, readonly config: MatchConfig, readonly setups: PlayerSetup[],
    private readonly out: (events: GameEvent[]) => void,
    /** Seed for wind, crates and bots. Online it stays on the server, so nobody can predict them. */
    secret: number = config.seed ^ 0x5bd1e995,
  ) {
    this.rng = new Rng(secret);
    this.brisk = !!config.stage && setups.length >= 4;
    this.width = worldWidthFor(setups.length);
    const gen = generateMap(config.map, config.seed, this.width, setups.length);
    this.terrain = gen.terrain;
    this.hazardY = gen.hazardY;
    this.env = { gravity: config.practice?.gravity ?? MAPS[config.map].gravity, wind: 0 };

    // teams keep to their own side; free-for-all seats are shuffled
    const seats = config.mode === 'ffa' ? this.rng.shuffle([...setups]) : [...setups].sort((a, b) => a.team - b.team);
    seats.forEach((p, i) => this.tanks.push(this.createTank(p, gen.spawns[i])));
    if (config.stage) for (const t of this.tanks) this.stepBack(t);
    this.tanks.sort((a, b) => setups.findIndex((s) => s.id === a.id) - setups.findIndex((s) => s.id === b.id));

    const teams = [...new Set(this.tanks.map((t) => t.team))];
    this.rng.shuffle(teams);
    if (config.mode === 'practice') teams.sort((a, b) => a - b);
    // the first stages teach: the player always opens, also against the first boss
    if (config.stage && (config.stage <= 3 || config.stage === 5)) { const own = setups.find((p) => !p.bot)?.team; teams.sort((a, b) => +(b === own) - +(a === own)); }
    const byTeam = teams.map((k) => this.tanks.filter((t) => t.team === k && t.bot !== 'dummy'));
    for (let i = 0; i < Math.max(...byTeam.map((g) => g.length)); i++) for (const g of byTeam) if (g[i]) this.order.push(g[i].id);
    for (const p of setups) if (p.bot && p.bot !== 'dummy') this.brains.set(p.id, new AiBrain(p.bot, this.rng.int(1, 1e9), p.stage));
    this.checksum = this.terrain.checksum();
  }

  get mapId() { return this.config.map; }
  get friendlyFire() { return this.config.friendlyFire; }
  get current(): TankState | null { return this.result ? null : this.tank(this.order[this.cursor]) ?? null; }
  nextId() { return this.ids++; }
  tank(id: string) { return this.tanks.find((t) => t.id === id); }

  /** Battles against stage bots, never online: nobody starts where one blast ends in the hazard. Moves a tank outwards until there is ground around it. */
  private stepBack(t: TankState) {
    const room = (x: number) => { for (let k = 0; k < SAFE; k += 6) if ([x - k, x + k].some((q) => q > EDGE && q < this.width - EDGE && this.terrain.scanDown(Math.round(q), 0) > this.hazardY)) return k; return SAFE; };
    let best = room(t.x), at: { x: number; y: number; tilt: number } | null = null;
    for (let d = 12; best < SAFE && d <= 240; d += 12) {
      const s = this.findSpot(t.x - t.dir * d, t), k = s && Math.abs(s.x - t.x) <= 260 ? room(s.x) : 0;
      if (k > best && Math.abs(s!.tilt) < 0.35) { best = k; at = s; }
    }
    if (at) Object.assign(t, at);
  }

  /** A boss is not beaten by one hole under its tracks. */
  rescue(t: TankState) { if (!t.boss) return null; const away = t.x < this.width / 2 ? -1 : 1; let spot: ReturnType<Match['findSpot']> = null; for (const d of [200, -200, 420, -420, 700]) { spot = this.findSpot(Math.max(60, Math.min(this.width - 60, t.x + away * d)), t); if (spot && Math.abs(spot.tilt) < 0.35) break; } if (!spot) return null; const at = { ...t, ...spot }; this.stepBack(at); return { x: at.x, y: at.y, tilt: at.tilt }; }

  /** the strength of what only this tank has */
  trait(t: TankState) { return TANKS[t.type].trait.v[this.setups.find((p) => p.id === t.id)?.talents?.includes('MASTER') ? 1 : 0]; }
  private tankful(id: string) { return FUEL_PER_TURN + (this.setups.find((p) => p.id === id)?.talents?.includes('FUEL') ? TALENT.fuel : 0); }

  private createTank(p: PlayerSetup, at: { x: number; y: number }): TankState {
    const def = TANKS[p.type], hp = Math.round((def.hp * (p.tough ?? 1)) / 10) * 10, has = (k: TalentId) => !!p.talents?.includes(k), lv = (w: WeaponId) => shellExtra(p.shells?.[w] ?? 0) + (has('STOCK') ? 1 : 0);
    const practice = this.config.mode === 'practice';
    const items: TankState['items'] = {};
    if (this.config.items) for (const i of practice ? ITEM_IDS : p.loadout) items[i] = practice ? 99 : ITEMS[i].uses + (has('KIT') ? 1 : 0);
    return {
      id: p.id, name: p.name, team: p.team, type: p.type, paint: p.paint, level: p.level, x: at.x, y: at.y, tilt: tiltAt(this.terrain, at.x, at.y),
      hp, maxHp: hp, shield: has('GUARD') ? Math.round(hp * TALENT.guard) : 0, fuel: this.tankful(p.id), angle: 45, dir: at.x < this.width / 2 ? 1 : -1, weapon: 'STANDARD',
      ammo: Object.fromEntries(WEAPON_IDS.map((w) => [w, !def.shells.includes(w) ? 0 : practice ? -1 : WEAPONS[w].ammo + (WEAPONS[w].ammo > 0 && w !== 'NUKE' ? lv(w) : 0)])) as TankState['ammo'],
      items, flyCd: 0, statuses: [], alive: true, connected: true, bot: p.bot ?? null, last: null,
      stats: { damage: 0, shots: 0, hits: 0, kills: 0, taken: 0, weapons: {} }, ...(p.boss && this.config.stage ? { boss: true } : {}),
    };
  }

  // ---------------------------------------------------------------- output
  private send(now: number, ...bodies: EventBody[]) {
    this.out(bodies.map((b) => ({ ...b, seq: ++this.seq, at: now })));
  }
  private flush(r: Resolver, now: number) {
    if (r.events.length) this.out(r.events.map((e) => ({ ...e.body, seq: ++this.seq, at: now + e.t })));
  }
  snapshot(now: number): MatchSnapshot {
    return structuredClone({
      matchId: this.matchId, engine: ENGINE_VERSION, seq: this.seq, serverTime: now, config: this.config, width: this.width, height: this.terrain.height, players: this.setups.length,
      round: this.round, turnId: this.turnId, current: this.current?.id ?? null, phase: this.phase, turnEndsAt: this.turnEndsAt, resolveEndsAt: this.resolveEndsAt,
      wind: this.env.wind, itemUsed: this.itemUsed, tanks: this.tanks, zones: this.zones, crates: this.crates, carves: this.carves, checksum: this.checksum, result: this.result,
    });
  }

  // ---------------------------------------------------------------- turn flow
  start(now: number) {
    this.send(now, { type: 'match:start' });
    this.nextTurn(now);
  }

  tick(now: number) {
    if (this.phase === 'ended') return;
    for (const [id, until] of this.grace) if (now >= until) { this.grace.delete(id); this.forfeit(id, now); }
    if (this.ended()) return;
    if (this.phase === 'resolving') {
      if (now >= this.resolveEndsAt) this.afterAction(now);
      return;
    }
    const t = this.current;
    if (!t) return;
    if (this.iced) { if (now >= this.turnStartedAt + ICED_MS && now >= this.busyUntil) { t.statuses = t.statuses.filter((s) => s.kind !== 'iced'); this.send(now, { type: 'status:clear', tankId: t.id, status: 'iced' }); this.endTurn(now, 'iced'); } return; }
    if (t.bot) this.runBot(t, now);
    if (this.phase === 'aiming' && this.turnEndsAt && now > Math.max(this.busyUntil, this.turnEndsAt + LATE_GRACE)) this.endTurn(now, 'timeout');
  }
  private get gap() { return this.brisk ? 400 : TURN_GAP_MS; }
  private ended() { return (this.phase as Phase) === 'ended'; }

  private endTurn(now: number, reason: 'fired' | 'timeout' | 'skip' | 'iced') {
    const t = this.current;
    if (t) {
      for (const s of t.statuses) if (s.kind === 'frozen' || s.kind === 'emp') s.turns--;
      t.statuses = t.statuses.filter((s) => s.turns > 0);
      this.send(now, { type: 'turn:end', turnId: this.turnId, tankId: t.id, reason });
    }
    if (!this.checkWinner(now)) this.nextTurn(now);
  }

  private afterAction(now: number) {
    if (this.config.mode === 'practice') for (const t of this.tanks) if (!t.alive) this.respawn(t, now);
    if (this.current?.alive) this.pickup(this.current, now);
    this.endTurn(now, 'fired');
  }

  private respawn(t: TankState, now: number, x = this.rng.range(this.width * 0.35, this.width * 0.9)) {
    const spot = this.findSpot(x, t) ?? this.findSpot(this.width / 2, t);
    if (!spot) return;
    Object.assign(t, spot, { alive: true, hp: t.maxHp, statuses: [], shield: 0 });
    this.send(now, { type: 'tank:respawn', tankId: t.id, x: t.x, y: t.y, tilt: t.tilt, hp: t.hp });
  }

  private nextTurn(now: number) {
    const n = this.order.length;
    let wrapped = this.cursor < 0 ? false : undefined;
    for (let i = 0; i < n; i++) {
      this.cursor++;
      if (this.cursor >= n) { this.cursor = 0; wrapped = true; }
      if (this.tank(this.order[this.cursor])!.alive) break;
    }
    if (wrapped) {
      this.round++;
      if (this.round > (this.config.hunt?.shots ?? MAX_ROUNDS) && this.config.mode !== 'practice') { this.finish(now, this.config.hunt ? null : this.leader(), 'rounds'); return; }
      for (const z of this.zones) z.rounds--;
      this.zones = this.zones.filter((z) => z.rounds > 0);
    }
    const t = this.current!;
    this.turnId++;
    this.fired = false;
    this.itemUsed = false;
    this.steps = 0;
    this.botSteps = this.botPlan = null;
    this.phase = 'aiming';
    this.seen.clear();
    t.fuel = this.tankful(t.id);
    if (t.flyCd > 0) t.flyCd--;
    this.busyUntil = 0; this.iced = t.statuses.some((s) => s.kind === 'iced');
    // targets have no turn to lose: their ice melts after one of the player's
    for (const k of this.tanks) if (k.bot === 'dummy') k.statuses = k.statuses.filter((s) => s.kind !== 'iced' || s.turns-- > 0);

    // One wind per round, the same for everybody, drifting slowly so a miss can be corrected next round.
    const max = MAPS[this.config.map].maxWind;
    if (this.breeze === null) this.breeze = this.rng.range(-0.7, 0.7) * max;
    else if (wrapped) this.breeze = Math.max(-max, Math.min(max, this.breeze + this.rng.range(-WIND_DRIFT, WIND_DRIFT)));
    this.env.wind = this.config.practice ? this.config.practice.wind : Math.round(this.breeze * 10) / 10 || 0;
    this.updateZones();

    this.turnStartedAt = now;
    this.turnEndsAt = this.iced ? now + ICED_MS : this.config.turnSeconds ? now + this.config.turnSeconds * 1000 : 0;
    this.botNextAt = now + (this.brisk ? 450 : 1100);
    this.send(now, {
      type: 'turn:start', turnId: this.turnId, round: this.round, tankId: t.id, wind: this.env.wind, endsAt: this.turnEndsAt, fuel: t.fuel,
      tanks: this.tanks.map((k) => ({ id: k.id, statuses: structuredClone(k.statuses), flyCd: k.flyCd })), zones: structuredClone(this.zones),
    });
    if (wrapped && this.config.crates && (this.round % SUPPLY_EVERY === 0 || showdown(this.config.stage, this.round) > 1)) this.supply(now);

    if (this.config.mode === 'practice' || this.config.hunt) this.burnTargets(now);
    const burning = this.zones.filter((z) => this.inZone(z, t));
    if (burning.length) {
      const r = new Resolver(this);
      for (const z of burning) r.damage(t, z.damage, flatDamage, { tag: z.kind === 'fire' ? 'burn' : 'gas', by: this.tank(z.owner) ?? null });
      const ms = r.run();
      this.flush(r, now + 350);
      if (!t.alive) { this.phase = 'resolving'; this.resolveEndsAt = now + 350 + ms + 1500; }
    }
  }

  /** Practice targets never have a turn of their own: they burn when the player's turn starts. */
  private burnTargets(now: number) {
    const r = new Resolver(this);
    for (const t of this.tanks) if (t.bot === 'dummy' && t.alive) for (const z of this.zones) if (t.alive && this.inZone(z, t)) r.damage(t, z.damage, flatDamage, { tag: z.kind === 'fire' ? 'burn' : 'gas', by: this.tank(z.owner) ?? null });
    const ms = r.run(); this.flush(r, now + 350);
    // a hunt can end while the last target burns
    if (this.config.hunt && !this.tanks.some((t) => t.bot === 'dummy' && t.alive)) { this.phase = 'resolving'; this.resolveEndsAt = now + 350 + ms + 900; }
  }
  private inZone(z: ZoneState, t: TankState) {
    return z.points.some((p) => Math.abs(p.x - t.x) < z.r && Math.abs(p.y - t.y) < (z.kind === 'fire' ? 34 : z.r));
  }
  private updateZones() {
    for (const z of this.zones) {
      for (const p of z.points) {
        if (z.kind === 'gas') p.x = Math.round(p.x + this.env.wind * 7);
        else p.y = this.terrain.scanDown(p.x, p.y - 4);
      }
      z.points = z.points.filter((p) => p.y < this.hazardY);
    }
    this.zones = this.zones.filter((z) => z.points.length);
  }

  /** The supply plane crosses the map and lets go of ammunition near tanks of different teams. */
  private supply(now: number) {
    const alive = this.rng.shuffle(this.tanks.filter((t) => t.alive)), seen = new Map<number, number>();
    const turn = new Map(alive.map((t) => { const n = seen.get(t.team) ?? 0; seen.set(t.team, n + 1); return [t, n]; }));
    alive.sort((a, b) => turn.get(a)! - turn.get(b)!);
    // low enough to be seen from the ground
    const y = Math.max(50, Math.min(...alive.map((t) => t.y)) - 215), want = Math.max(2, Math.ceil(alive.length / 2)), drops: { x0: number; crate: CrateState; path: number[] }[] = [];
    for (const t of alive.slice(0, want)) {
      if (this.crates.length >= want + 1) break;
      for (let i = 0; i < 6; i++) {
        const d = this.descend(t.x + (this.rng.chance(0.5) ? 1 : -1) * this.rng.range(60, 170), y);
        if (!d) continue;
        this.crates.push(d.crate); drops.push(d); break;
      }
    }
    if (!drops.length) return;
    const xs = drops.map((d) => d.x0), x0 = Math.min(...xs) - 900, x1 = Math.max(...xs) + 900, duration = (x1 - x0) / 800;
    this.send(now, { type: 'fx:plane', kind: 'cargo', x0, x1, y: y - 10, duration });
    drops.sort((a, b) => a.x0 - b.x0);
    this.out(drops.map((d) => ({ type: 'crate:drop' as const, crate: { ...d.crate }, path: d.path, dt: 0.06, seq: ++this.seq, at: now + ((d.x0 - x0) / 800) * 1000 })));
  }

  /** A slow parachute descent that ends near `target`: the pilot allows for the wind. */
  private descend(target: number, top: number) {
    const goal = Math.max(60, Math.min(this.width - 60, target)), wind = this.env.wind;
    if (this.terrain.solid(goal, top)) top = 50; // a peak is in the way
    const ground = this.terrain.scanDown(goal, top);
    if (!(ground < this.hazardY)) return null;
    const x0 = Math.round(goal - (wind * 0.6 * (ground - top)) / 6), path: number[] = [];
    let x = x0, y = top;
    for (let i = 0; i < 400; i++) {
      path.push(Math.round(x), Math.round(y));
      x += wind * 0.6; y += 6;
      if (y > this.hazardY) return null;
      if (x < 0 || x >= this.width) continue;
      const g = this.terrain.scanDown(x, y - 6);
      if (g <= y) { y = g; break; }
    }
    if (x < 40 || x > this.width - 40) return null;
    path.push(Math.round(x), y);
    return { x0, path, crate: { id: this.nextId(), x: Math.round(x), y } };
  }

  /** One crate holds a round for two of the tank's own shells, the emptiest first. */
  private pickup(t: TankState, now: number) {
    for (const c of [...this.crates]) {
      if (Math.abs(c.x - t.x) > 28 || Math.abs(c.y - t.y) > 34) continue;
      this.crates.splice(this.crates.indexOf(c), 1);
      const left = (w: WeaponId) => t.ammo[w] / WEAPONS[w].ammo;
      const weapons = this.rng.shuffle(TANKS[t.type].shells.filter((w) => t.ammo[w] >= 0 && w !== 'NUKE')).sort((a, b) => left(a) - left(b)).slice(0, 2);
      for (const w of weapons) t.ammo[w]++;
      this.send(now, { type: 'crate:pickup', id: c.id, tankId: t.id, weapons });
    }
  }

  // ---------------------------------------------------------------- intents
  /** Validate and apply one client intention. Nothing here trusts the client. */
  handle(playerId: string, i: Intent, now: number): IntentReply {
    if (this.phase === 'ended') return fail('MATCH_OVER');
    const t = this.tank(playerId);
    if (!t) return fail('NOT_IN_MATCH');
    if (this.current !== t || !t.alive) return fail('NOT_YOUR_TURN');
    if (i.turnId !== this.turnId) return fail('WRONG_TURN');
    const key = `${playerId}:${i.actionId}`;
    if (this.seen.has(key)) return fail('DUPLICATE');
    if (this.fired || this.phase === 'resolving') return fail('ALREADY_FIRED');
    if (this.iced) return fail('FROZEN');
    if (this.turnEndsAt && now > this.turnEndsAt + LATE_GRACE) return fail('TURN_OVER');
    if (this.seen.size > SEEN_LIMIT) return fail('RATE_LIMITED');
    this.seen.add(key);
    now = Math.max(now, this.busyUntil);
    switch (i.type) {
      case 'FIRE': return this.fire(t, i, now);
      case 'FLY': return this.fly(t, i, now);
      case 'MOVE': return this.move(t, i.direction, i.steps, now);
      case 'AIM':
        t.angle = Math.round(i.angle * 10) / 10; t.dir = i.direction;
        this.send(now, { type: 'tank:aim', tankId: t.id, angle: t.angle, dir: t.dir });
        return { ok: true };
      case 'SELECT': {
        const e = this.weaponError(t, i.weaponId);
        if (e) return fail(e);
        t.weapon = i.weaponId;
        this.send(now, { type: 'weapon:select', tankId: t.id, weaponId: i.weaponId });
        return { ok: true };
      }
      case 'ITEM': return this.useItem(t, i.itemId, i.x, now);
      case 'SKIP': this.endTurn(now, 'skip'); return { ok: true };
      case 'PRACTICE': return this.practice(i, now);
    }
  }

  weaponError(t: TankState, id: WeaponId): IntentError | null {
    if (t.ammo[id] === 0) return 'NO_AMMO';
    if (this.config.mode !== 'practice' && (WEAPONS[id].unlockRound ?? 0) > this.round) return 'LOCKED';
    return null;
  }

  private fire(t: TankState, i: Extract<Intent, { type: 'FIRE' }>, now: number): IntentReply {
    const e = this.weaponError(t, i.weaponId);
    if (e) return fail(e);
    const w = WEAPONS[i.weaponId];
    this.fired = true;
    this.phase = 'resolving';
    t.angle = Math.round(i.angle * 10) / 10;
    const power = Math.round(i.power * 10) / 10;
    t.dir = i.direction;
    t.weapon = i.weaponId;
    if (t.ammo[w.id] > 0) t.ammo[w.id]--;
    t.last = { angle: t.angle, power, dir: t.dir };
    t.stats.shots++;
    t.stats.weapons[w.id] = (t.stats.weapons[w.id] ?? 0) + 1;

    const r = new Resolver(this, t, w);
    const own = this.setups.find((p) => p.id === t.id)!, level = own.shells?.[w.id] ?? 0;
    r.multiplier = (own.power ?? 1) * shellMul(level) * showdown(this.config.stage, this.round); r.blast = blastMul(level);
    if (t.type === 'FALCON' && this.steps >= RUN_UP) r.multiplier *= 1 + this.trait(t) / 100;
    const twice = t.type === 'OVERLORD' && w.id !== 'NUKE' && t.stats.shots % this.trait(t) === 0;
    const fireEvent: EventBody = { type: 'weapon:fire', tankId: t.id, weaponId: w.id, angle: t.angle, power, dir: t.dir, ammoLeft: t.ammo[w.id], duration: 0 };
    r.emit(fireEvent);
    // Every shell of the shot leaves from the same spot and flies the same way, one after the other; "twice" sends the whole shot again.
    const n = (w.count ?? 1) * (twice ? 2 : 1), pivot = pivotOf(t.x, t.y, t.tilt), m = muzzleOf(t.x, t.y, t.tilt, t.angle, t.dir);
    // a barrel buried in the ground fires from the turret instead of teleporting the shell through rock
    const from = traceTerrain(this.terrain, pivot.x, pivot.y, m.x, m.y) >= 0 ? pivot : m, v = launchVelocity(t.angle, power, t.dir, w.projectile.speed);
    for (let k = 0; k < n; k++) {
      const go = () => r.launch(from.x, from.y, v.vx, v.vy, w.projectile, w.behavior, w.impact);
      if (k) r.after(w.count ? k * 0.16 : k * 0.4, go); else go();
    }
    // recoil nudges light tanks backwards
    const duration = r.run();
    fireEvent.duration = duration;
    if (r.enemyHit) t.stats.hits++;
    this.checksum = this.terrain.checksum();
    r.events.push({ t: duration, body: { type: 'terrain:checksum', value: this.checksum, carves: this.carves.length } });
    this.brains.get(t.id)?.observe(r.firstImpact, this, r.enemyHit);
    this.flush(r, now);
    this.resolveEndsAt = now + duration + this.gap + (r.kills ? 900 : 0);
    return { ok: true };
  }

  private fly(t: TankState, i: Extract<Intent, { type: 'FLY' }>, now: number): IntentReply {
    if (t.flyCd > 0) return fail('FLY_COOLDOWN');
    if (t.statuses.some((s) => s.kind === 'frozen')) return fail('FROZEN');
    this.fired = true;
    this.phase = 'resolving';
    t.angle = Math.round(i.angle * 10) / 10; t.dir = i.direction;
    // the turn that follows takes one off again, so the button comes back after FLY_COOLDOWN full turns
    t.flyCd = this.config.mode === 'practice' ? 0 : FLY_COOLDOWN + 1;
    const power = Math.round(i.power * 10) / 10, r = new Resolver(this, t);
    r.emit({ type: 'tank:fly', tankId: t.id, angle: t.angle, power, dir: t.dir, cd: t.flyCd });
    const m = muzzleOf(t.x, t.y, t.tilt, t.angle, t.dir), p = pivotOf(t.x, t.y, t.tilt), blocked = traceTerrain(this.terrain, p.x, p.y, m.x, m.y) >= 0;
    const v = launchVelocity(t.angle, power, t.dir, FLY_SPEC.speed);
    // no landing place (water, over the edge): the glider is lost and the tank stays where it was
    r.launch(blocked ? p.x : m.x, blocked ? p.y : m.y, v.vx, v.vy, FLY_SPEC, { type: 'ballistic' }, [{ type: 'land' }]);
    const ms = r.run();
    this.flush(r, now);
    this.resolveEndsAt = now + ms + this.gap;
    return { ok: true };
  }

  private move(t: TankState, dir: 1 | -1, steps: number, now: number): IntentReply {
    if (t.statuses.some((s) => s.kind === 'frozen')) return fail('FROZEN');
    if (t.fuel <= 0) return fail('NO_FUEL');
    const def = TANKS[t.type];
    // speed limit: the client may batch, but not outrun its engine
    const speed = def.speed;
    const allowed = Math.floor(((now - this.turnStartedAt) / 1000) * speed * 1.25 + 40) - this.steps;
    if (allowed <= 0) return fail('RATE_LIMITED');
    steps = Math.min(steps, allowed);
    t.dir = dir;
    let res = 'ok';
    let done = 0;
    for (; done < steps && res === 'ok'; done++) res = moveStep(this.terrain, t, dir, def.fuelPerPx);
    this.steps += done;
    this.send(now, { type: 'tank:move', tankId: t.id, x: t.x, y: t.y, tilt: t.tilt, fuel: t.fuel, dir });
    if (res === 'falling' || Math.abs(t.tilt) > rad(MAPS[this.config.map].slideAngle)) {
      const r = new Resolver(this);
      r.wake(t);
      const ms = r.run();
      this.flush(r, now);
      if (!t.alive) { this.phase = 'resolving'; this.resolveEndsAt = now + ms + 1500; return { ok: true }; }
    }
    this.pickup(t, now);
    return done || res !== 'blocked' ? { ok: true } : fail('BLOCKED');
  }

  /** Nearest valid standing position to x: on dry, not too steep ground, clear of other tanks. */
  findSpot(x: number, self: TankState): { x: number; y: number; tilt: number } | null {
    for (let d = 0; d < 260; d += 6) for (const s of d ? [-1, 1] : [1]) {
      const px = Math.round(x + d * s);
      if (px < 40 || px > this.width - 40) continue;
      const y = this.terrain.scanDown(px, 0);
      if (y > this.hazardY - 12) continue;
      const sy = supportY(this.terrain, px, y);
      const tilt = tiltAt(this.terrain, px, sy);
      if (Math.abs(tilt) > 0.6 || this.tanks.some((k) => k !== self && k.alive && Math.abs(k.x - px) < 50 && Math.abs(k.y - sy) < 60)) continue;
      return { x: px, y: sy, tilt };
    }
    return null;
  }

  private useItem(t: TankState, id: ItemId, x: number | undefined, now: number): IntentReply {
    if (!this.config.items) return fail('ITEMS_OFF');
    if (this.itemUsed && this.config.mode !== 'practice') return fail('ITEM_USED');
    if (!t.items[id]) return fail('NO_ITEM');
    if (t.statuses.some((s) => s.kind === 'emp')) return fail('SKILL_JAMMED');
    const ev: Extract<EventBody, { type: 'item:use' }> = { type: 'item:use', tankId: t.id, itemId: id, left: 0 }, own = this.setups.find((p) => p.id === t.id)!, r = new Resolver(this, t);
    // against bots an upgraded gun makes skills stronger too; those of the bots never miss, so they gain less
    r.multiplier = (t.bot ? Math.sqrt(own.power ?? 1) : own.power ?? 1) * showdown(this.config.stage, this.round);
    const foe = this.tanks.filter((k) => k.alive && k.team !== t.team).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0];
    if (['MISSILE', 'BURN', 'DRAIN', 'FREEZE'].includes(id)) { if (!foe) return fail('BAD_TARGET'); ev.target = foe.id; }
    r.emit(ev);
    switch (id) {
      case 'MISSILE': for (let n = 0; n < SKILL.missiles; n++) r.after(n * 0.14, () => r.homing(foe, n, () => r.damage(foe, SKILL.missile, flatDamage))); break;
      case 'LASER': {
        if (x === undefined) return fail('BAD_TARGET');
        const at = Math.round(Math.max(20, Math.min(this.width - 20, x))), ground = this.terrain.scanDown(at, 0), struck = this.tanks.filter((k) => k.alive && Math.abs(k.x - at) < TANK_HIT_RADIUS && k.y <= ground + 30).sort((a, b) => a.y - b.y)[0] ?? null, y = Math.round(struck ? struck.y - TANK_CENTER_Y : Math.min(ground, this.hazardY));
        ev.x = at; ev.y = y;
        r.emit({ type: 'fx:laser', x: at, y, wait: 0.55, duration: 0.5 });
        r.after(0.6, () => r.explode(at, y, { damage: SKILL.laser, radius: SKILL.laserRadius, crater: SKILL.laserCrater, knockback: 0 }, { x: at, y, vx: 0, vy: 1, direct: struck, critical: false, projectile: 0 }));
        break;
      }
      case 'BURN':
        r.after(0.35, () => {
          r.emit({ type: 'fx:ignite', x: Math.round(foe.x), y: Math.round(foe.y) });
          r.damage(foe, SKILL.burn, flatDamage, { tag: 'burn' });
          IMPACTS.zone({ type: 'zone', zone: 'fire', rounds: SKILL.fireRounds, damage: SKILL.fire, size: SKILL.fireSize }, { x: foe.x, y: foe.y, vx: 0, vy: 0, direct: foe, critical: false, projectile: 0 }, r);
        });
        break;
      case 'DRAIN':
        r.emit({ type: 'fx:drain', from: foe.id, to: t.id, duration: 1.1 });
        r.after(0.25, () => { const had = foe.hp; r.damage(foe, SKILL.drain, flatDamage); const got = had - foe.hp; r.after(0.75, () => r.heal(t, got)); });
        break;
      case 'FREEZE': r.after(0.3, () => { r.damage(foe, SKILL.frost, flatDamage); if (foe.alive) r.applyStatus(foe, 'iced', 1); }); break;
      case 'REPAIR':
        if (t.hp >= t.maxHp) return fail('BAD_TARGET');
        r.heal(t, Math.max(SKILL.least, Math.round(t.maxHp * SKILL.heal))); break;
      case 'SHIELD': t.shield = Math.max(t.shield, SKILL.guardLeast, Math.round(t.maxHp * SKILL.guard)); r.emit({ type: 'tank:shield', tankId: t.id, shield: t.shield }); break;
      case 'TELEPORT': {
        const spot = x === undefined ? null : this.findSpot(x, t);
        if (!spot) return fail('BAD_TARGET');
        Object.assign(t, spot); Object.assign(ev, spot);
      }
    }
    this.itemUsed = true;
    ev.left = t.items[id] = t.items[id]! - 1;
    const ms = r.run(), carved = r.events.some((e) => e.body.type === 'terrain:destroy');
    if (ms > 100) ev.busy = ms;
    if (carved) { this.checksum = this.terrain.checksum(); r.events.push({ t: ms, body: { type: 'terrain:checksum', value: this.checksum, carves: this.carves.length } }); }
    this.flush(r, now);
    this.busyUntil = now + ms;
    // the last enemy, or the tank itself, may be gone now: judged once everybody has seen it
    if (!t.alive || (this.config.mode !== 'practice' && this.teamsAlive().length < 2)) { this.phase = 'resolving'; this.resolveEndsAt = now + ms + 1500; } else this.pickup(t, now);
    return { ok: true };
  }

  private practice(i: Extract<Intent, { type: 'PRACTICE' }>, now: number): IntentReply {
    if (!this.config.practice) return fail('INVALID');
    if (i.wind !== undefined) this.config.practice.wind = this.env.wind = i.wind;
    if (i.gravity !== undefined) this.config.practice.gravity = this.env.gravity = i.gravity;
    if (i.targetX !== undefined) {
      const d = this.tanks.filter((t) => t.bot === 'dummy').sort((a, b) => Math.abs(a.x - i.targetX!) - Math.abs(b.x - i.targetX!)).at(-1);
      if (d) this.respawn(d, now, i.targetX);
    }
    this.send(now, { type: 'practice:env', wind: this.env.wind, gravity: this.env.gravity });
    return { ok: true };
  }

  // ---------------------------------------------------------------- a battle in one browser survives a reload
  /** Everything that changes during a battle, as plain data. */
  save() {
    return structuredClone({
      tanks: this.tanks, zones: this.zones, crates: this.crates, carves: this.carves, env: this.env, round: this.round, turnId: this.turnId, phase: this.phase, turnEndsAt: this.turnEndsAt, resolveEndsAt: this.resolveEndsAt, itemUsed: this.itemUsed, seq: this.seq,
      order: this.order, cursor: this.cursor, ids: this.ids, fired: this.fired, iced: this.iced, busyUntil: this.busyUntil, turnStartedAt: this.turnStartedAt, steps: this.steps, breeze: this.breeze, rng: this.rng.state, brains: [...this.brains].map(([id, b]) => [id, b.save()] as const),
    });
  }
  /** Goes on from `save()`; this match must be new and have the same config and players. A bot in the middle of its turn plans it again. */
  load(s: ReturnType<Match['save']>) {
    const { rng, brains, carves, ...rest } = structuredClone(s);
    Object.assign(this, rest); this.rng.state = rng;
    for (const op of carves) this.terrain.carve(op);
    this.carves = carves; this.checksum = this.terrain.checksum();
    for (const [id, b] of brains) this.brains.get(id)?.load(b);
  }

  // ---------------------------------------------------------------- bots
  private runBot(t: TankState, now: number) {
    if (this.config.stage && !this.botSteps) {
      this.botPlan ??= this.brains.get(t.id)!.planning(this, t);
      for (let i = 0; i < PIECES && !this.botSteps; i++) { const r = this.botPlan.next(); if (r.done) this.botSteps = r.value; }
      if (!this.botSteps) return;
    }
    if (now < this.botNextAt) return;
    this.botSteps ??= this.brains.get(t.id)!.plan(this, t);
    const step = this.botSteps.shift();
    if (!step) { this.endTurn(now, 'skip'); return; }
    // driving keeps its pace, the engine allows no more
    this.botNextAt = now + step.delay * (this.brisk && step.intent.type !== 'MOVE' ? 0.5 : 1);
    const intent = { ...step.intent, turnId: this.turnId, actionId: `b${this.botSteps.length}` } as Intent;
    this.handle(t.id, intent, now);
  }

  // ---------------------------------------------------------------- connection and results
  setConnected(id: string, connected: boolean, now: number) {
    const t = this.tank(id);
    if (!t || t.connected === connected || this.phase === 'ended') return;
    t.connected = connected;
    const until = now + RECONNECT_SECONDS * 1000;
    if (connected) this.grace.delete(id); else if (t.alive) this.grace.set(id, until);
    this.send(now, { type: 'player:connection', tankId: id, connected, graceUntil: connected ? undefined : until });
  }

  forfeit(id: string, now: number) {
    const t = this.tank(id);
    if (!t?.alive || this.phase === 'ended') return;
    const r = new Resolver(this);
    r.destroy(t, null);
    this.flush(r, now);
    this.grace.delete(id);
    if (this.phase === 'resolving') return; // judged when the action settles
    if (this.checkWinner(now, 'forfeit')) return;
    if (this.current === t) this.endTurn(now, 'skip');
  }

  teamsAlive() { return [...new Set(this.tanks.filter((t) => t.alive).map((t) => t.team))]; }
  private leader(): number | null {
    const hp = new Map<number, number>();
    for (const t of this.tanks) hp.set(t.team, (hp.get(t.team) ?? 0) + t.hp / t.maxHp);
    const s = [...hp].sort((a, b) => b[1] - a[1]);
    return s[1] && s[0][1] === s[1][1] ? null : s[0][0];
  }
  private checkWinner(now: number, reason: MatchResult['reason'] = 'elimination'): boolean {
    if (this.config.mode === 'practice') return false;
    const alive = this.teamsAlive();
    if (alive.length > 1) return false;
    this.finish(now, alive[0] ?? null, reason);
    return true;
  }
  private finish(now: number, winner: number | null, reason: MatchResult['reason']) {
    this.phase = 'ended';
    const score = (t: TankState) => t.stats.damage + t.stats.kills * 150;
    // against bots the best of the winners, not a beaten tank that did more damage
    const best = this.tanks.filter((t) => winner === null || !this.setups.some((p) => p.bot) || t.team === winner), mvp = best.sort((a, b) => score(b) - score(a))[0];
    const players: PlayerResult[] = this.tanks.map((t) => {
      const fav = (Object.entries(t.stats.weapons) as [WeaponId, number][]).sort((a, b) => b[1] - a[1])[0];
      const won = t.team === winner;
      return {
        id: t.id, name: t.name, team: t.team, type: t.type, bot: !!t.bot, won, damage: t.stats.damage, shots: t.stats.shots, hits: t.stats.hits,
        accuracy: t.stats.shots ? Math.round((t.stats.hits / t.stats.shots) * 100) : 0, kills: t.stats.kills, favorite: fav?.[0] ?? null,
        mvp: t === mvp && score(t) > 0, xp: 40 + Math.round(t.stats.damage / 10) + t.stats.kills * 40 + (won ? 100 : 0),
      };
    });
    this.result = { winner, reason, players, rounds: this.round };
    this.send(now, { type: 'match:end', result: this.result });
  }
}
