import Phaser from 'phaser';
import { hexNum, THEMES } from '@tl/assets';
import { DISTANCE_UNIT, showdown, FLY_SPEC, ITEMS, MAPS, MASTER_LV, MAX_WIND, RUN_UP, TANK_HIT_RADIUS, TANKS, WEAPONS, type ItemId, type WeaponId, vanPay } from '@tl/shared';
import { clamp, generateMap, moveStep, previewShot, rad, tankCircle, Terrain } from '@tl/physics';
import type { EventOf, GameEvent, IntentReply, MatchSnapshot, TankState, ZoneState } from '@tl/protocol';
import { EFFECT, errText, FALL, lt, tr } from '../i18n';
import { emptyHud, useApp, useHud, usePrefs } from '../store';
import { complain, type Place } from '../ui/deck/Note';
import { Backdrop } from './backdrop';
import { Fx } from './fx';
import { drawArc, drawBack, drawBeads, drawCorners, drawGhost, drawPegs, drawSight, drawSpot, drawTag, FONT, INKS, inkText, setOwn, type Clear, type Mouth, type Pop, type TAGS, type Way } from './hudInk';
import type { IntentInput, LocalSession, ReplaySession, Session } from './session';
import { music, sound } from './sound';
import { codeOf } from './keys';
import { GROW, GROW_TALL, TankView } from './tankView';
import { TerrainView } from './terrainView';
import { buildAtlas, SHELL_SCALE } from './textures';

/** where the aimed shell comes down; `hit`: which of the others it meets, `own`: its blast reaches the tank that fires */
interface Landing { x: number; y: number; hit: number; own: boolean }
const OWN = { vi: 'Trúng mình', en: 'Hits you' };
const MATE = { vi: 'Trúng đồng đội', en: 'Hits a teammate' };
/** smallest zoom, in CSS px per world px, for a picture with both duellists; a tank is still about 26 px wide or more */
const READABLE = 0.26;
/** how long the force takes from 0 to 100 while the fire button is held */
export const CHARGE_SECONDS = 3.6;
/** a press shorter than this is a tap */
const HOLD_MS = 260;
/** a shorter touch of Space is a slip and not a shot */
const TAP_MS = 240;
/** Pixels per CSS pixel. Always everything the screen can show, never less, however slow the device: a slow one loses sparks and smoke, not sharpness.
 *  An ordinary monitor (1 to 1.5) gets four rendered pixels for each of its own, which smooths every edge. `tl-dpr` is for automatic tests on machines without a graphics card. */
const sharpness = () => { const own = window.devicePixelRatio || 1; let test = 0; try { test = +(localStorage.getItem('tl-dpr') ?? 0); } catch { /* storage can be blocked */ } return test || (own < 2 ? own * 2 : Math.min(own, 4)); };
interface Shell { id: number; owner: string; visual: string; path: number[]; dt: number; t: number; img: Phaser.GameObjects.Image; end: string; /** it went under */ wet?: boolean; drill?: { x: number; y: number; dx: number; dy: number; dur: number; t: number }; main: boolean; skill?: ItemId }
/** a part of the interface in CSS px that a tank must not stand behind; `up` = it hangs at the top */
interface Solid { l: number; t: number; r: number; b: number; up: boolean }
/** height of the console on a computer with the gap under it, in px of a 1366 x 768 screen (ui/deck/Deck.css), and how it grows (ui/deck/Deck.tsx) */
const DECK = 160, deckScale = () => clamp(Math.min(window.innerWidth / 1366, window.innerHeight / 768), 0.72, 1.38);
export const coarse = matchMedia('(pointer: coarse)'), noMotion = matchMedia('(prefers-reduced-motion: reduce)');
const NO_WIN: { t: number; b: number; solid: Solid[]; side: number } = { t: 110, b: 500, solid: [], side: 0 };
interface Box { l: number; t: number; r: number; b: number }
type CamMode = 'tank' | 'shell' | 'point' | 'free';

const NUKE_ROUND = WEAPONS.NUKE.unlockRound ?? 0;

let active: BattleScene | null = null;
export const battle = () => active;
/** Parts of the interface that are drawn along with the battlefield, after it, so they never fall between two pictures. */
export const along = new Set<() => void>();

export class BattleScene extends Phaser.Scene {
  private session!: Session;
  private terrain!: Terrain; private view!: TerrainView; private back!: Backdrop; fx!: Fx;
  private tanks = new Map<string, TankView>(); private state = new Map<string, TankState>();
  /** the skill in the barrel of a tank, seen by everybody */
  private loaded: { id: string; item: ItemId } | null = null;
  private shells: Shell[] = []; private zones: ZoneState[] = [];
  private crates = new Map<number, { img: Phaser.GameObjects.Image; chute: Phaser.GameObjects.Image | null; path: number[]; dt: number; t: number; y: number }>();
  private planes: { img: Phaser.GameObjects.Image; x0: number; x1: number; dur: number; t: number; kind: string }[] = [];
  private queue: GameEvent[] = []; private seq = 0;
  private clock = 0; private slow = 0; private hazardY = 0; private carves = 0;
  private gauge!: Phaser.GameObjects.Graphics; private popups: Phaser.GameObjects.Text[] = [];
  // camera
  private cx = 0; private cy = 0; private zoom = 1; private mode: CamMode = 'tank'; private point = { x: 0, y: 0, until: 0 }; private userZoom = 1; private shakeP = 0; private lastImpact: { x: number; y: number } | null = null;
  // control
  private moveDir: 0 | 1 | -1 = 0; private pred = { x: 0, y: 0, tilt: 0, fuel: 100 }; private auth = { x: 0, y: 0, tilt: 0, fuel: 100 }; private pend: { dir: 1 | -1; n: number }[] = []; private acc = 0; private unsent = 0; private sendAt = 0; private fired = false; private aimDirty = false; private aimAt = 0; private angleHold = 0; private angleHeld = 0; private keys = new Set<string>();
  private pinch = 0; private drag: { x: number; y: number; aim: boolean; moved: number } | null = null; private tickSec = -1; private fpsT = 0; private fpsN = 0; private gravity = 1; private hudAt = 0;
  /** the left mouse button is down on the battlefield */ private aiming = false;
  onEnd: () => void = () => {};
  stats = { events: 0, fps: 60 };

  constructor() { super('battle'); }
  /** Phaser reuses this instance on restart (used for a full resync), so every field is reset here. */
  init(d: { session: Session; forces?: Map<string, number> }) {
    this.session = d.session;
    this.tanks.clear(); this.state.clear(); this.crates.clear(); this.keys.clear(); this.engines.clear();
    this.shells = []; this.zones = []; this.planes = []; this.queue = []; this.popups = []; this.pend = []; this.gaugeText = []; this.words.clear(); this.ghosts.clear(); this.turned.clear(); this.sums.clear(); this.cheer = null; this.halt = this.punch = this.haltAt = 0; this.shot = null; this.word = null;
    this.aiming = false; this.pull = null; this.shift = false; this.powerHold = 0; this.gaugeKey = ''; this.shotKey = ''; this.forces = d.forces ?? new Map(); this.calm = 0; this.drag = null; this.moveDir = 0; this.unsent = 0; this.acc = 0; this.slow = 0; this.shakeP = 0; this.fired = false; this.mode = 'tank'; this.point = { x: 0, y: 0, until: 0 };
  }

  create() {
    active = this;
    const p = usePrefs.getState();
    buildAtlas(this);
    this.fx = new Fx(this, this.session.snapshot().config.map, { density: 1, max: 900, flash: p.reduceFlash ? 0.3 : 1 }, (x, y) => this.terrain.solid(x, y));
    this.fx.shake = (k) => this.shake(k);
    this.gauge = this.add.graphics().setDepth(22);
    this.load_(this.session.snapshot());
    if (this.session.kind === 'local' && (this.session as LocalSession).resumed) useApp.getState().say(tr('resumed'));
    this.hurtEdge = document.createElement('div'); this.hurtEdge.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(closest-corner,#f000 62%,#e8101c8c 88%,#ff1220e0)'; this.game.canvas.parentElement?.append(this.hurtEdge);
    for (const [s, k] of [['-0123456789', 'hit'], [tr('direct'), 'word'], [tr('critical'), 'gold']] as const) inkText(this.blank(), s, k).setVisible(false); // the first letters of this size cost some pictures: here, not in the middle of the first hit
    this.bindInput();
    music('battle');
    sound()?.loop('wind', 'wind');
    this.scale.on('resize', this.fit, this);
    this.fit();
    this.events.once('destroy', () => this.cleanup());
    // without a line nothing can be played: a shot would be lost on the way
    this.offNet = useApp.subscribe((a, was) => { if (a.online === was.online || this.session.kind !== 'online') return; if (!a.online) this.stopCharge(); this.syncHud(); });
    // behind the menu or the list of keys nothing stays held down, least of all a shot
    this.offMenu = useHud.subscribe((h, was) => { if ((h.menu && !was.menu) || (h.guide && !was.guide)) this.blur(); });
    window.addEventListener('pagehide', this.bye);
    this.events.once('shutdown', () => { this.scale.off('resize', this.fit, this); this.view.destroy(); });
  }
  private offNet = () => {}; private offMenu = () => {};
  private bye = () => this.session.save?.();
  private hurtEdge: HTMLElement | null = null;
  private cleanup() { this.hurtEdge?.remove(); this.offNet(); this.watch?.disconnect(); this.watch = null; this.offMenu(); window.removeEventListener('pagehide', this.bye); if (active === this) active = null; sound()?.stopLoops(); window.removeEventListener('keydown', this.kd); window.removeEventListener('keyup', this.ku); window.removeEventListener('blur', this.blur); }

  // ================================================================ state
  private load_(s: MatchSnapshot) {
    const gen = generateMap(s.config.map, s.config.seed, s.width, s.players, s.height);
    const pristine = gen.terrain.clone();
    this.terrain = gen.terrain; this.hazardY = gen.hazardY;
    for (const op of s.carves) this.terrain.carve(op);
    this.carves = s.carves.length;
    this.view = new TerrainView(this, this.terrain, s.config.map, pristine);
    for (const op of s.carves) this.view.scorch(op);
    this.back = new Backdrop(this, s.config.map, this.terrain, this.hazardY, s.config.seed, false, gen.spawns, (x, y) => this.fx.debris(x, y, 16, 6));
    this.back.carved();
    this.gravity = s.config.practice?.gravity ?? MAPS[s.config.map].gravity;
    for (const t of s.tanks) { this.state.set(t.id, t); const v = new TankView(this, t, this.fx, (x, y) => this.terrain.solid(x, y), { terrain: this.terrain, hazardY: this.hazardY }); this.tanks.set(t.id, v); this.syncStatus(t); }
    this.zones = s.zones;
    for (const c of s.crates) this.addCrate(c.id, [c.x, c.y], 0.05, c.y);
    this.seq = s.seq; this.clock = this.session.now() - this.session.delay;
    const mine = this.session.mine; setOwn(this.session.team);
    useHud.setState({ ...emptyHud, ready: true, config: s.config, mine, team: this.session.team, kind: this.session.kind, round: s.round, turnId: s.turnId, wind: s.wind, phase: s.phase, endsAt: s.turnEndsAt, current: s.current, itemUsed: s.itemUsed, armed: s.armed ?? null, self: mine.includes(s.current ?? '') ? s.current : mine[0] ?? null, gravity: this.gravity, result: s.result });
    this.fired = s.phase !== 'aiming'; this.loaded = s.armed && s.current ? { id: s.current, item: s.armed } : null;
    this.adopt();
    const f = this.tanks.get(s.current ?? mine[0] ?? s.tanks[0].id)!;
    this.cx = f.hidden ? s.width / 2 : f.x; this.cy = f.hidden ? 700 : f.y - 60; this.zoom = this.baseZoom() * 0.8; this.mode = 'tank';
    this.syncHud();
  }
  private syncStatus(t: TankState) {
    const v = this.tanks.get(t.id)!, has = (k: string) => t.statuses.some((s) => s.kind === k), iced = has('iced'), frozen = has('frozen');
    if (v.alive && ((v.iced && !iced) || (v.frozen && !frozen))) { this.fx.shatter(v.x, v.y, v.iced && !iced); sound()?.sfx('break', this.place(v.x)); } v.iced = iced; v.frozen = frozen; v.shield = t.shield;
  }
  /** Load the acting player's aim into the panel. */
  private adopt() {
    const h = useHud.getState(), id = h.current && h.mine.includes(h.current) ? h.current : h.self, t = id ? this.state.get(id) : null;
    if (!t) return;
    if (t.ammo[t.weapon] === 0) t.weapon = 'STANDARD';
    this.auth = { x: t.x, y: t.y, tilt: t.tilt, fuel: t.fuel }; this.pred = { ...this.auth }; this.pend = []; this.unsent = 0;
    useHud.setState({ self: t.id, angle: t.angle, dir: t.dir, power: this.forces.get(t.id) ?? t.last?.power ?? 60, last: t.last ? { angle: t.last.angle, power: t.last.power } : null, weapon: t.weapon, ammo: { ...t.ammo }, items: { ...t.items }, fuel: t.fuel });
  }
  private syncHud() {
    // what did not change stays the same object, so only the parts that show a changed tank are drawn again
    const old = useHud.getState(), same = <T,>(a: T | undefined, b: T): T => (a && JSON.stringify(a) === JSON.stringify(b) ? a : b), tanks = [...this.state.values()].map(({ id, name, team, type, paint, hp, maxHp, shield, statuses, alive, connected, bot, flyCd, level, boss }) => ({ id, name, team, type, paint, hp, maxHp, shield, statuses: [...statuses], alive, connected, bot, flyCd, level, boss })).map((t) => same(old.tanks.find((k) => k.id === t.id), t));
    useHud.setState({ tanks: tanks.length === old.tanks.length && tanks.every((t, i) => t === old.tanks[i]) ? old.tanks : tanks });
    const h = useHud.getState(), s = h.self ? this.state.get(h.self) : null;
    useHud.setState({ myTurn: !this.fired && (this.session.kind !== 'online' || useApp.getState().online) && h.phase === 'aiming' && !!h.current && h.mine.includes(h.current) && !h.result, canAim: this.session.kind !== 'replay' && !!s?.alive && h.mine.includes(s.id) && !h.result, ...(s ? { ammo: same(h.ammo, { ...s.ammo }), items: same(h.items, { ...s.items }), fuel: s.fuel, ...(s.ammo[h.weapon] === 0 ? { weapon: 'STANDARD' as const } : {}) /* the last round is gone: nothing empty stays in the barrel */ } : {}) });
  }
  /** Space is held to hurry a bot. It also fires, so right after such a turn a press still meant for the bot is not taken for a shot. */
  private get hurries() { const h = useHud.getState(); return this.session.kind === 'local' && !!h.current && !h.result && !h.mine.includes(h.current) && this.keys.has('Space'); }
  private hurriedAt = -Infinity; private deafTo = 0;
  get me() { const h = useHud.getState(); return h.myTurn && h.self ? this.tanks.get(h.self)! : null; }
  /** Own tank, also while the others play: then it cannot drive or fire, but the gun can be laid for the next turn. */
  private get gunner() { const h = useHud.getState(); return h.canAim && h.self ? this.tanks.get(h.self)! : null; }
  /** What was set during the turns of the others, by tank. The match hears of it when the own turn begins. */
  private plans = new Map<string, { angle: number; dir: 1 | -1; weapon: WeaponId }>(); private planned = -Infinity; private preload: WeaponId | null = null;
  private plan() { const h = useHud.getState(); if (h.myTurn || !h.self) return; this.planned = performance.now(); this.plans.set(h.self, { angle: h.angle, dir: h.dir, weapon: h.weapon }); }

  // ================================================================ loop
  update(_t: number, ms: number) {
    // Phaser smooths its delta, which would let playback drift behind the server on a slow device
    const wall = performance.now(), real = Math.min(1500, this.wallAt ? wall - this.wallAt : ms) / 1000; this.wallAt = wall;
    const dt = Math.min(real, 0.1), s = this.session;
    // without a server the battle waits: clock, bots and whatever flies
    const open = useHud.getState(), still = s.kind === 'local' && (open.menu || open.guide || document.hidden);
    // bots may be hurried while it is their turn: the button, or Space held down
    const quick = s.kind === 'local' && open.current && !open.result && !open.mine.includes(open.current) && (open.fast || this.keys.has('Space')) ? 2 : 1; if (this.hurries) this.hurriedAt = wall;
    if (!still) s.update(real * 1000 * quick);
    const fresh = s.takeResync();
    if (fresh) { s.snapshot = () => fresh; this.cleanup(); this.scene.restart({ session: s, forces: this.forces }); return; }
    const inc = s.drain();
    if (inc.length) { this.queue.push(...inc.filter((e) => e.seq > this.seq)); this.queue.sort((a, b) => a.at - b.at || a.seq - b.seq); }
    // playback clock: slows briefly on a kill, then catches up without touching the simulation
    const goal = s.now() - s.delay, lag = goal - this.clock;
    this.slow = Math.max(0, this.slow - dt);
    // a direct hit: everything on the field stands still for a few pictures, then the playback catches up
    const held = this.halt > 0; if (held && !still) this.halt -= real;
    const rate = held ? 0 : this.slow > 0 ? 0.28 : lag > 1500 ? lag / (real * 1000 || 1) : lag > 30 ? 1.3 : lag < -50 ? 0 : 1;
    const step = Math.min(real * rate * quick, Math.max(0, lag / 1000));
    this.clock += step * 1000;
    while (this.queue.length && this.queue[0].at <= this.clock) { const e = this.queue.shift()!; this.seq = Math.max(this.seq, e.seq); this.stats.events++; try { this.apply(e, (this.clock - e.at) / 1000); } catch (err) { console.error('event failed', e.type, err); } }
    this.announce();

    if (!still) this.control(dt);
    const time = this.clock / 1000, h = useHud.getState(), dpr = this.dpr(), desk = this.desk();
    this.updateShells(step);
    this.updateCrates(step);
    this.spread(h.current);
    for (const [id, v] of this.tanks) {
      const st = this.state.get(id)!; v.glide = desk;
      v.update(held ? 0 : v.motion ? step : dt, this.cameras.main.zoom, h.current === id && !h.result, desk ? dpr * Math.max(1, deckScale()) : dpr, time, { ally: this.session.team === null ? null : st.team === this.session.team });
      const near = Math.abs(v.x - this.cx) < this.scale.width / this.zoom;
      if (!v.alive) { if (near && v.y < this.hazardY + 5) this.fx.wreck(v.x, v.y, step, id); }
      else if (!v.hidden && near) { const bad = 1 - v.hp / v.maxHp / 0.4; if (bad > 0) this.fx.damaged(v.x, v.y, Math.min(1, bad + 0.2), step, id, v.dir); this.fx.exhaust(v.x, v.y, v.dir, v.moving > 0, step); if (v.moving > 0.5 && !v.motion) this.fx.tracks(v.x, v.y, v.dir, step); }
      const eng = `eng-${id}`;
      if (h.current === id && v.alive && v.moving > 0.3 && !v.hidden) sound()?.loop(eng, 'engine', TANKS[st.type].engine).set(1, 0.3); else if (sound() && this.engines.has(eng)) sound()!.loop(eng, 'engine').stop();
      if (v.moving > 0.3) this.engines.add(eng); else this.engines.delete(eng);
    }
    for (const z of this.zones) this.fx.zone(z, step);
    this.fx.p.wind = h.wind * 16;
    this.fx.update(held ? 0 : step || dt * 0.2);
    this.camera(held ? 0 : dt); this.push(dt, held);
    this.view.show(this.cameras.main);
    this.fx.tall = this.tall() ? GROW_TALL / GROW : 1; // fire and ice grow with the tanks
    this.back.update(held ? 0 : dt, this.cameras.main, h.wind * 2.5, this.tall() ? this.stage() : undefined);
    const c = this.cameras.main, W = c.width / c.zoom, H = c.height / c.zoom;
    this.view.cull(this.cx - W / 2 - 40, this.cy - H / 2 - 40, this.cx + W / 2 + 40, this.cy + H / 2 + 40);
    this.fx.weather(THEMES[h.config!.map].weather, new Phaser.Geom.Rectangle(this.cx - W / 2, this.cy - H / 2, W, H), held ? 0 : dt, h.wind * 2.5);
    this.drawGauge();
    if ((this.hudAt += dt) > 0.15) { this.hudAt = 0; if (sized !== `${window.innerWidth}x${window.innerHeight}`) resizeBattle(); /* some phones report the new size only after the turn */ this.clockHud(); this.seeThrough(); }
    for (const f of along) f();
    this.autoTune(dt);
  }
  private wallAt = 0;
  private engines = new Set<string>();
  private clockHud() {
    const h = useHud.getState();
    if (!h.endsAt || h.phase !== 'aiming') { if (h.left) useHud.setState({ left: 0 }); return; }
    const left = Math.max(0, (h.endsAt - this.session.now()) / 1000); useHud.setState({ left });
    const s = Math.ceil(left); if (s <= 5 && s > 0 && s !== this.tickSec && h.myTurn) sound()?.sfx('tick'); this.tickSec = s;
  }
  private calm = 0;
  /** A slow device gets fewer particles. The picture itself is never made coarser. */
  private autoTune(dt: number) {
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT < 1.5) return;
    const fps = this.fpsN / this.fpsT; this.stats.fps = Math.round(fps); this.fpsT = this.fpsN = 0;
    if (fps >= 42) { this.calm = 0; return; }
    if (++this.calm < 3) return; // the first seconds of a battle, or one big blast, are not a slow device
    this.fx.tune(Math.max(0.2, this.fx.o.density * 0.7), 320);
  }
  // ================================================================ events
  private place(x: number, y = 700) { const d = Math.hypot(x - this.cx, (y - this.cy) * 0.7) * 1, r = this.scale.width / this.zoom; return { gain: clamp(1.15 - d / (r * 1.5), 0.12, 1), pan: clamp((x - this.cx) / (r * 0.6), -0.9, 0.9) }; }
  private apply(e: GameEvent, late: number) {
    const S = sound(), T = 'tankId' in e ? this.tanks.get(e.tankId) : undefined, st = 'tankId' in e ? this.state.get(e.tankId) : undefined, h = useHud.getState();
    const mine = 'tankId' in e && h.mine.includes(e.tankId);
    switch (e.type) {
      case 'match:start': break;
      case 'turn:start': { this.ran = 0; const iced = e.tanks.find((k) => k.id === e.tankId)!.statuses.some((x) => x.kind === 'iced');
        for (const k of e.tanks) { const q = this.state.get(k.id)!; q.statuses = k.statuses; q.flyCd = k.flyCd; this.syncStatus(q); }
        this.cheer = null; this.zones = e.zones; this.fired = iced; st!.fuel = e.fuel;
        const own = h.mine.includes(e.tankId), me = own && !iced; if (me) { const now = performance.now(); if (this.hurries) this.hurriedAt = now; this.deafTo = now - this.hurriedAt < 1500 ? now + 700 : 0; }
        useHud.setState({ current: e.tankId, round: e.round, turnId: e.turnId, wind: e.wind, endsAt: e.endsAt, phase: 'aiming', itemUsed: false, teleporting: null, armed: null, placing: false, flying: false, power: h.power }); this.loaded = null;
        if (me) { const plan = this.plans.get(e.tankId); this.plans.delete(e.tankId); useHud.setState({ self: e.tankId }); if (plan) { T!.dir = st!.dir = plan.dir; st!.angle = plan.angle; this.aimDirty = true; this.preload = plan.weapon; } else if (this.session.kind !== 'replay') this.face(T!, st!); this.adopt(); S?.sfx('turn'); S?.sfx('load', { gain: 0.6 }); }
        const chief = e.turnId === 1 && this.session.kind !== 'replay' ? [...this.state.values()].find((k) => k.boss) : undefined;
        if (chief) useHud.setState({ banner: { text: tr('boss'), sub: chief.name.replace(/^\S+ /, ''), key: Date.now(), boss: true } });
        else if (h.config?.hunt) this.banner(e.turnId === 1 ? tr('hunt') : `${tr('shotN')} ${e.round}/${h.config.hunt.shots}`, e.turnId === 1 ? tr('huntGo') : undefined);
        else if (h.config?.mode !== 'practice' || e.turnId === 1) if (iced) { this.banner(own && h.mine.length === 1 ? tr('icedYou') : `${st!.name} ${tr('icedFoe')}`, tr('icedSub')); T!.shiver = 1; S?.sfx('freeze', this.place(T!.x)); } else this.banner(me && h.mine.length === 1 ? tr('yourTurn') : `${tr('turnOf')} ${st!.name}`, e.round >= NUKE_ROUND && h.round < NUKE_ROUND && h.mine.some((id) => { const q = this.state.get(id)!; return q.alive && q.ammo.NUKE !== 0; }) ? tr('nukeOpen') : showdown(h.config?.stage, e.round) > 1 && showdown(h.config?.stage, h.round) === 1 ? tr('showdown') : me && !this.told && this.blind() ? (this.told = true, tr('blind')) : undefined);
        this.mode = 'tank'; this.strike = null; this.landed = !me; this.turnAt = performance.now();
        // upright, a rival outside the picture is shown for a moment before the first aiming; later the arrow and the mini map do that; any control ends the look
        if (this.tall() && me && (h.config?.mode === 'practice' ? e.turnId === 1 : e.round === 1)) { const foe = this.rival(T!); if (foe && !this.both(T!, foe)) { this.mode = 'point'; this.point = { x: foe.x, y: foe.y, until: this.clock + 1400 }; } }
        const w = Math.abs(e.wind) / MAX_WIND; S?.loop('wind', 'wind').set(w, MAPS[h.config!.map].maxWind ? 0.08 + w * 0.5 : 0.02);
        break;
      }
      case 'turn:end': this.verdict(); useHud.setState({ endsAt: 0, left: 0 }); this.stopCharge(); this.fired = true; break;
      case 'tank:move':
        st!.x = e.x; st!.y = e.y; st!.tilt = e.tilt; st!.fuel = e.fuel; st!.dir = e.dir;
        if (mine && this.session.kind !== 'replay') this.reconcile(e);
        else { T!.target(e.x, e.y, e.tilt); T!.dir = e.dir; T!.moving = 1; }
        break;
      case 'tank:aim': if (!mine || h.self !== e.tankId || !h.canAim) { T!.dir = e.dir; this.tweens.add({ targets: T!, angle: e.angle, duration: 110 }); if (!T!.hidden) S?.sfx('servo', this.place(T!.x)); } st!.angle = e.angle; st!.dir = e.dir; break;
      case 'tank:motion': {
        const p = e.path, n = p.length; T!.motion = { path: p, dt: e.dt, t: late, splash: e.splash }; st!.x = p[n - 3]; st!.y = p[n - 2]; st!.tilt = p[n - 1];
        if (h.self === e.tankId) { this.auth = { x: st!.x, y: st!.y, tilt: st!.tilt, fuel: st!.fuel }; this.pred = { ...this.auth }; this.pend = []; this.unsent = 0; }
        break;
      }
      case 'weapon:select': st!.weapon = e.weaponId; break;
      case 'weapon:fire': {
        this.cheer = null; const w = WEAPONS[e.weaponId]; T!.dir = e.dir; T!.angle = e.angle; st!.angle = e.angle; st!.dir = e.dir; st!.ammo[e.weaponId] = e.ammoLeft; st!.last = { angle: e.angle, power: e.power, dir: e.dir };
        this.fired = true; useHud.setState({ phase: 'resolving', endsAt: 0, left: 0 }); this.stopCharge(); if (mine) this.shot = { id: e.tankId, hit: false, path: false };
        if (mine) useHud.setState({ last: { angle: e.angle, power: e.power } });
        if (!T!.hidden) { const m = T!.muzzle(); this.fx.muzzle(m.x, m.y, m.rot, e.weaponId); this.fx.land(T!.x, T!.y, 0.2); T!.fired(e.power); }
        S?.fire(e.weaponId, this.place(T!.hidden ? this.cx : T!.x)); this.shake(2 + w.projectile.radius * 0.7); this.mode = 'shell';
        break;
      }
      case 'tank:fly': {
        T!.dir = e.dir; T!.angle = e.angle; st!.angle = e.angle; st!.dir = e.dir; st!.flyCd = e.cd; T!.hidden = false;
        this.fired = true; useHud.setState({ phase: 'resolving', endsAt: 0, left: 0, flying: false }); this.stopCharge();
        if (mine) useHud.setState({ last: { angle: e.angle, power: e.power } });
        this.fx.land(T!.x, T!.y, 0.8); S?.sfx('teleport', this.place(T!.x)); this.shake(5); this.mode = 'shell'; break;
      }
      case 'tank:land': st!.x = e.x; st!.y = e.y; st!.tilt = e.tilt; T!.flying = false; T!.jump(e.x, e.y, e.tilt); this.fx.land(e.x, e.y, 0.8); this.shake(4); S?.sfx('crate', this.place(e.x)); if (h.self === e.tankId) this.adopt2(); if (mine) { this.turned.delete(e.tankId); this.face(T!); } this.focus(e.x, e.y - 60, 1.2); break;
      case 'projectile:spawn': {
        const main = !this.shells.some((s) => s.main);
        if (this.shot?.id === e.owner && !this.shot.path) { this.shot.path = true; this.ghosts.set(e.owner, e.path); }
        this.shells.push({ id: e.id, owner: e.owner, visual: e.visual, path: e.path, dt: e.dt, t: late, img: this.add.image(e.path[0], e.path[1], 'fx', `shell-${e.visual}`).setScale(((e.visual === 'fly' ? 2.7 * 0.625 : 1.6) / SHELL_SCALE) * this.heavier(e.owner)).setDepth(e.visual === 'fly' ? 4 : 8), end: e.end, main, skill: e.skill });
        if (e.visual === 'fly') this.tanks.get(e.owner)!.flying = true;
        if (main) S?.loop('whistle', 'whistle').set(0.3, 0.02);
        this.mode = this.mode === 'free' ? 'free' : 'shell'; break;
      }
      case 'projectile:bounce': this.fx.bounce(e.x, e.y, e.nx, e.ny); S?.sfx('bounce', this.place(e.x)); this.shake(1.5); break;
      case 'projectile:drill': {
        const s = this.shells.find((q) => q.id === e.id); const l = Math.hypot(e.x2 - e.x, e.y2 - e.y) || 1;
        if (s) { s.drill = { x: e.x, y: e.y, dx: (e.x2 - e.x) / l, dy: (e.y2 - e.y) / l, dur: e.duration, t: 0 }; s.path = [e.x, e.y]; }
        S?.loop('drill', 'drill').set(1, this.place(e.x).gain * 0.7); this.time.delayedCall(e.duration * 1000, () => S?.loop('drill', 'drill').stop()); break;
      }
      case 'projectile:impact':
        this.lastImpact = { x: e.x, y: e.y };
        if (e.kind === 'split') { this.fx.split(e.x, e.y); S?.sfx('split', this.place(e.x)); }
        else if (e.kind === 'mark') { this.fx.mark(e.x, e.y, hexNum(WEAPONS[e.weaponId].colors[0])); if (WEAPONS[e.weaponId].impact.some((i) => i.type === 'airstrike')) this.strike = { x: e.x, y: e.y - 90 }; this.focus(e.x, e.y - 90, 1.6); }
        else { this.fx.explode(e.weaponId, e.x, e.y, e.radius); S?.impact(e.weaponId, this.place(e.x, e.y), e.radius); /* a shell that meets only earth has a dull sound of its own */ if (e.y < this.hazardY && !this.queue.some((q) => q.type === 'tank:damage' && q.at <= e.at + 60)) S?.sfx('thud', this.place(e.x, e.y)); this.shake(e.weaponId === 'NUKE' ? 30 : (e.radius / 62) * 6 * this.place(e.x).gain); this.focus(e.x, e.y - (e.weaponId === 'NUKE' ? 230 : 40), e.weaponId === 'NUKE' ? 4 : 1.1, e.weaponId === 'NUKE' ? 230 : 40); }
        break;
      case 'terrain:destroy': this.view.settle(); { const { gone } = this.terrain.carve(e.op); this.carves++; this.view.scorch(e.op, gone); for (const g of gone.filter((g) => g.w * g.h > 60).slice(0, 6)) this.fx.land(g.x + g.w / 2, g.y + g.h, clamp(Math.sqrt(g.w * g.h) / 60, 0.15, 0.8)); } this.back.carved(); break;
      case 'terrain:checksum': if (this.session.kind === 'online' && this.terrain.checksum() !== e.value) { console.warn('terrain mismatch, resyncing'); this.session.requestTerrain?.(); } break;
      case 'tank:damage': {
        if (this.shot && e.tag !== 'burn' && e.tag !== 'gas' && st!.team !== this.state.get(this.shot.id)!.team) this.shot.hit = true;
        st!.hp = e.hp; st!.shield = e.shield; T!.hp = e.hp; T!.shield = e.shield; T!.hurt();
        const slow = e.tag === 'burn' || e.tag === 'gas', own = mine && this.session.team !== null, by = e.by ? this.state.get(e.by) : undefined, foe = !!by && by.team !== st!.team && (this.session.team === null || by.team === this.session.team), full = e.tag === 'direct' || e.tag === 'critical';
        if (slow) S?.sfx('burn', this.place(T!.x)); else { this.fx.hit(T!.x, T!.y - 16); S?.sfx(own ? 'hurt' : foe ? 'strike' : 'hit', own ? undefined : this.place(T!.x)); }
        if (full && late < 0.25) this.jolt(e.tag === 'critical');
        this.tally(e, own); if (own && !slow) this.redEdge();
        if (e.tag === 'shock') { this.fx.shock(T!.x, T!.y - 18); S?.sfx('pulse', this.place(T!.x)); }
        if (e.tag === 'drown') { if (!e.hp) useHud.setState({ fallen: [...h.fallen, e.tankId] }); this.banner(st!.name, lt(FALL[MAPS[h.config!.map].hazard])); }
        if (full && foe) this.praise(e.x, e.y, e.tag === 'critical');
        break;
      }
      case 'tank:destroyed': {
        st!.alive = false; st!.hp = 0; st!.statuses = []; T!.hidden = false; T!.shield = 0;
        const drowned = e.y > this.hazardY - 8;
        T!.wreck(!drowned); if (drowned) { this.fx.splash(e.x, this.hazardY + 12); S?.sfx('splash', this.place(e.x)); T!.drown(); } else { this.fx.destroyed(e.x, e.y, hexNum(st!.paint)); S?.sfx('destroyed', this.place(e.x)); }
        this.shake(13); this.focus(e.x, e.y - 40, 1.8);
        this.slow = 0.75;
        if (h.config?.hunt && st!.team !== h.team) this.popup(T!.x, T!.y - 34, `+${vanPay(h.config.hunt.level)} ${tr('coins')}`, 'gold', 1.15);
        if (e.multi >= 2) this.banner(e.multi === 2 ? tr('dbl') : tr('multi'));
        break;
      }
      case 'tank:heal': st!.hp = e.hp; T!.hp = e.hp; this.fx.sparkle(T!.x, T!.y, 0x4ade80); this.popup(T!.x, T!.y - 30, `+${e.amount}`, 'heal', 1); if (e.reborn) { this.banner(tr('reborn'), st!.name); this.fx.teleport(T!.x, T!.y); } S?.sfx('heal', this.place(T!.x)); break;
      case 'tank:respawn': Object.assign(st!, { x: e.x, y: e.y, tilt: e.tilt, hp: e.hp, alive: true, statuses: [] }); T!.motion = null; T!.jump(e.x, e.y, e.tilt); T!.revive(e.hp); T!.root.setVisible(true); T!.frozen = T!.iced = false; this.fx.teleport(e.x, e.y); break;
      case 'tank:shield': st!.shield = e.shield; T!.shield = e.shield; this.fx.sparkle(T!.x, T!.y, 0x38d4ff); S?.sfx('shield', this.place(T!.x)); break;
      case 'status:apply':
        st!.statuses = [...st!.statuses.filter((q) => q.kind !== e.status), { kind: e.status, turns: e.turns }];
        if (e.status === 'frozen' || e.status === 'iced') { T![e.status] = true; this.fx.freeze(T!.x, T!.y, e.status === 'iced'); S?.sfx('freeze', this.place(T!.x)); }
        break;
      case 'status:clear': st!.statuses = st!.statuses.filter((q) => q.kind !== e.status); this.syncStatus(st!); break;
      case 'zone:add': this.zones.push(e.zone); S?.sfx('burn', this.place(e.zone.points[0].x)); break;
      case 'fx:arcs': this.fx.arcs(e.x, e.y, e.targets); break;
      case 'fx:blackhole': this.fx.hole(e.x, e.y - 30, e.radius, e.duration); this.focus(e.x, e.y - 60, e.duration + 0.5); S?.loop('hole', 'hole').set(1, 0.8); this.time.delayedCall(e.duration * 1000, () => S?.loop('hole', 'hole').stop()); break;
      case 'fx:plane': this.planes.push({ img: this.add.image(e.x0, e.y, 'fx', 'plane').setScale(e.kind === 'cargo' ? 0.28 : 0.333).setFlipX(e.x1 < e.x0).setDepth(9), x0: e.x0, x1: e.x1, dur: e.duration, t: late, kind: e.kind }); S?.sfx('plane', { gain: 0.8 }); if (e.kind === 'cargo') this.time.delayedCall(1750, () => this.banner(lt({ vi: 'Tiếp tế', en: 'Supplies' }), tr('supply'))); /* after the banner of the turn */ break;
      case 'fx:storm': this.fx.storm(e.x, e.y, e.duration); this.focus(e.x, e.y + 190, e.duration); break;
      case 'fx:strike': this.fx.strike(e.x, e.y0, e.y); S?.sfx('thunder', this.place(e.x)); break;
      case 'fx:portal': this.fx.portal(e.x, e.y, e.duration); S?.sfx('teleport', this.place(e.x)); break;
      case 'fx:laser': this.fx.laser(e.x, e.y, e.wait, e.duration); S?.sfx('lock', this.place(e.x)); this.time.delayedCall(e.wait * 1000, () => S?.sfx('laser', this.place(e.x))); this.focus(e.x, e.y - 90, e.wait + e.duration + 0.5); break;
      case 'fx:drain': { const a = this.tanks.get(e.from)!, b = this.tanks.get(e.to)!, at = (v: TankView) => () => ({ x: v.x, y: v.y - 18 * v.grow }); this.fx.drain(at(a), at(b), e.duration); S?.sfx('drain', this.place(a.x)); this.focus(a.x, a.y - 60, 0.7); break; }
      case 'fx:ignite': this.fx.ignite(e.x, e.y); S?.sfx('burn', this.place(e.x)); this.shake(5); this.focus(e.x, e.y - 60, 1.3); break;
      case 'item:use': {
        const it = ITEMS[e.itemId]; if (!it) break; // from an old replay
        st!.items[e.itemId] = e.left; this.loaded = null; if (mine) useHud.setState({ itemUsed: h.config?.mode !== 'practice', armed: null });
        if (it.rides) { if (!mine) this.banner(`${st!.name}: ${lt(it.name)}`, lt(EFFECT[e.itemId])); break; } // the own one was seen in the barrel, and the shell shows it now
        if (e.itemId === 'TELEPORT') { this.fx.teleport(T!.x, T!.y); Object.assign(st!, { x: e.x, y: e.y, tilt: e.tilt }); T!.jump(e.x!, e.y!, e.tilt!); this.fx.teleport(e.x!, e.y!); if (mine) this.adopt2(); S?.sfx('teleport'); this.mode = 'tank'; }
        else S?.sfx('item');
        if (mine && h.myTurn && this.desk()) this.whisper(T!, `${lt(it.name)}: ${lt(EFFECT[e.itemId])}`); else this.banner(`${mine ? '' : `${st!.name}: `}${lt(it.name)}`, lt(EFFECT[e.itemId]));
        break;
      }
      case 'item:arm': this.loaded = e.itemId ? { id: e.tankId, item: e.itemId } : null; if (mine) useHud.setState({ armed: e.itemId }); S?.sfx(e.itemId ? 'item' : 'load', this.place(T!.x)); if (e.itemId) { const m = T!.muzzle(); this.fx.flash(m.x, m.y, 90, hexNum(ITEMS[e.itemId].color), 0.35, 1); } break;
      case 'item:hit': {
        const q = this.tanks.get(e.target)!; this.popup(q.x, q.y - 34, `${lt(ITEMS[e.itemId].name)}!`, 'gold', 0.95); S?.sfx('item'); this.focus(q.x, q.y - 60, 1.5);
        if (e.itemId === 'MISSILE') { S?.fire('TRIPLE', this.place(T!.x)); this.fx.land(T!.x, T!.y, 0.4); } break;
      }
      case 'item:miss': this.popup(e.x, Math.min(e.y, this.hazardY) - 34, `${tr('missed')} ${lt(ITEMS[e.itemId].name)}`, 'word', 0.8); if (mine) S?.sfx('error'); break;
      case 'crate:drop': this.addCrate(e.crate.id, e.path, e.dt, e.crate.y); break;
      case 'crate:fall': { const c = this.crates.get(e.id); if (c) this.tweens.add({ targets: c.img, y: e.y - 11, duration: 350, ease: 'Bounce.Out' }); break; }
      case 'crate:destroy': case 'crate:pickup': {
        const c = this.crates.get(e.id);
        if (c) { if (e.type === 'crate:destroy') { this.fx.debris(e.x, e.y - 8, 26, 16, 0xb07b3d); } else { this.fx.sparkle(c.img.x, c.img.y, 0xffd23f, 30); S?.sfx('crate'); } c.img.destroy(); c.chute?.destroy(); this.crates.delete(e.id); }
        if (e.type === 'crate:pickup' && e.weapons) { for (const w of e.weapons) if (st!.ammo[w] >= 0) st!.ammo[w]++; if (mine) useApp.getState().say(e.weapons.map((w) => `+1 ${lt(WEAPONS[w].name)}`).join(', ')); }
        break;
      }
      case 'practice:env': this.gravity = e.gravity; useHud.setState({ wind: e.wind, gravity: e.gravity }); break;
      case 'player:connection': st!.connected = e.connected; if (e.connected || this.session.kind !== 'online') useApp.getState().say(`${st!.name} ${tr(e.connected ? 'came' : 'left')}`); /* online the countdown says it */ break;
      case 'match:end': {
        useHud.setState({ phase: 'ended', endsAt: 0 }); this.stopCharge(); const won = this.session.team === null ? true : e.result.winner === this.session.team;
        S?.loop('wind', 'wind').set(0, 0.05); this.time.delayedCall(this.session.kind === 'replay' ? 300 : 1500, () => { S?.sfx(won ? 'win' : 'lose'); useHud.setState({ result: e.result }); this.onEnd(); }); break;
      }
    }
    this.syncHud();
  }
  /** After a miss: how far short or long, on the scale of the ruler. */
  private verdict() {
    const s = this.shot, path = s && this.ghosts.get(s.id); this.shot = null; if (!s || s.hit || !s.path || !path) return;
    const t = this.tanks.get(s.id)!, foe = this.rival(t), x = path[path.length - 2], y = path[path.length - 1]; if (!foe) return;
    const gap = (Math.abs(x - t.x) * (Math.sign(x - t.x) === Math.sign(foe.x - t.x) ? 1 : -1) - Math.abs(foe.x - t.x)) / DISTANCE_UNIT; if (Math.abs(gap) < 0.1) return;
    const half = this.scale.width / this.zoom / 2 - (70 * this.dpr()) / this.zoom; // a shell that left the picture is judged at its edge
    this.popup(clamp(x, this.cx - half, this.cx + half), Math.min(y, this.hazardY) - 30, `${tr(gap < 0 ? 'short' : 'long')} ${Math.abs(gap).toFixed(1)}`, 'gold', 0.85);
  }
  /** who turned the tank by hand, and has not flown since */
  private turned = new Set<string>();
  /** The gun looks at the nearest rival, so nobody has to turn around after flying past one. A direction chosen by hand stays as long as a rival stands there. `st`: the turn begins, tell the match too. */
  private face(v: TankView, st?: TankState) {
    const foe = this.rival(v), dir = st?.dir ?? v.dir, team = this.state.get(v.s.id)!.team; if (!foe || Math.abs(foe.x - v.x) < 4) return;
    const chosen = this.turned.has(v.s.id) && [...this.state.values()].some((s) => { const q = this.tanks.get(s.id)!; return s.team !== team && q.alive && !q.hidden && (q.x - v.x) * dir > 0; }), to = chosen ? dir : foe.x > v.x ? 1 : -1;
    v.dir = to; if (st && st.dir !== to) { st.dir = to; this.aimDirty = true; } else if (!st && useHud.getState().self === v.s.id) useHud.setState({ dir: to });
  }
  /** Ends a replay early, on the result of its battle. */
  closeReplay() { const end = this.session.kind === 'replay' ? (this.session as ReplaySession).finish() : null; if (end) { this.queue = []; useHud.setState(end); } return !!end; }
  private adopt2() { const t = this.state.get(useHud.getState().self!)!; this.auth = { x: t.x, y: t.y, tilt: t.tilt, fuel: t.fuel }; this.pred = { ...this.auth }; this.pend = []; this.unsent = 0; }
  private friendly(id: string) { const t = this.state.get(id)!; return this.session.kind === 'replay' || (this.session.team === null ? this.session.mine.includes(id) && useHud.getState().current === id : t.team === this.session.team); }
  toggleFast = () => useHud.setState((h) => ({ fast: !h.fast }));
  private banner(text: string, sub?: string) { useHud.setState({ banner: { text, sub, key: Date.now() + Math.random() } }); }
  private word: { g: Phaser.GameObjects.Graphics; t: Phaser.GameObjects.Text } | null = null;
  /** What the player just used and what it does, said small in the ground under the own tank: the wide banner would cover the flight while it is being aimed. */
  private whisper(v: TankView, text: string) {
    const d = this.dpr() * Math.max(1, deckScale()), u = d / this.zoom, w = (this.word ??= { g: this.add.graphics().setDepth(22), t: this.add.text(0, 0, '', { fontFamily: FONT, fontStyle: '700', color: '#f4f7ff' }).setOrigin(0.5).setDepth(23) });
    w.t.setFontSize(Math.round(17 * d)).setText(text).setScale(1 / this.zoom); const W = w.t.width / this.zoom + 24 * u, edge = this.scale.width / this.zoom / 2 - W / 2 - 14 * u;
    const x = clamp(v.x, this.cx - edge, this.cx + edge), y = Math.min(v.y + 64 * u, this.toWorld(0, this.scale.height - (DECK * deckScale() + 30) * this.dpr()).y); w.t.setPosition(x, y); w.g.clear(); drawTag(w.g, x, y, W, 27 * u, u, 'dark', null);
    this.tweens.killTweensOf([w.g, w.t]); for (const o of [w.g, w.t]) { o.setAlpha(0); this.tweens.add({ targets: o, alpha: 1, duration: 110 }); this.tweens.add({ targets: o, alpha: 0, delay: 2300, duration: 260 }); }
  }

  private halt = 0; private haltAt = 0; private punch = 0;
  /** The weight of a direct hit: field, camera and sparks stop, the camera pushes in and the ground shakes once they go on. Several hits of one salvo count as one. */
  private jolt(critical: boolean) {
    const now = performance.now(); if (now - this.haltAt < 350) return; this.haltAt = now;
    this.halt = critical ? 0.1 : 0.075; this.shake(critical ? 11 : 8);
  }
  /** On top of whatever the camera does: 6 % closer while the picture stands, then back. */
  private push(dt: number, held: boolean) {
    this.punch = held ? this.punch + ((this.quiet() ? 0 : 0.06) - this.punch) * (1 - Math.exp(-dt * 45)) : this.punch * Math.exp(-dt * 9); if (this.punch < 0.0005) this.punch = 0;
    else this.cameras.main.setZoom(this.zoom * (1 + this.punch));
  }
  private quiet() { return usePrefs.getState().reduceShake || noMotion.matches; }
  /** The own tank was hit: the edge of the screen lights up red for a moment. */
  private redEdge() { const k = usePrefs.getState().reduceFlash || noMotion.matches ? 0.35 : 1; this.hurtEdge?.getAnimations().forEach((a) => a.cancel()); this.hurtEdge?.animate([{ opacity: 0 }, { opacity: k, offset: 0.15 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }); }
  private sums = new Map<string, { t?: Phaser.GameObjects.Text; x: number; y: number; n: number; until: number; kind: Pop; k: number; due: boolean }>();
  /** Hits on one tank that follow each other within 600 ms are one number that counts up. */
  private tally(e: EventOf<'tank:damage'>, own: boolean) {
    const now = this.time.now, was = this.sums.get(e.tankId), go = was && now < was.until ? was : null, rank: Pop[] = ['shield', 'gas', 'burn', 'hit', 'critical', 'own'];
    let kind: Pop = e.absorbed >= e.amount ? 'shield' : own ? 'own' : e.tag === 'critical' || e.tag === 'gas' || e.tag === 'burn' ? e.tag : 'hit', k = e.tag === 'critical' ? 1.4 : e.tag === 'gas' || e.tag === 'burn' ? 0.85 : 1.1;
    if (go) { if (rank.indexOf(go.kind) > rank.indexOf(kind)) kind = go.kind; k = Math.max(k, go.k); }
    const n = (go?.n ?? 0) + e.amount; this.sums.set(e.tankId, { t: go?.t, x: e.x, y: e.y, n, until: now + 600, kind, k, due: true });
  }
  /** Three shells may land in one picture: their number is drawn once, and the word above it. */
  private announce() {
    for (const s of this.sums.values()) if (s.due) { s.due = false; s.t = this.popup(s.x, s.y, `-${s.n}`, s.kind, s.k, s.t); }
    const c = this.cheer; if (!c?.due) return; c.due = false;
    c.t = this.popup(c.x, c.critical ? c.y - (12 * this.dpr()) / this.zoom : c.y, tr(c.critical ? 'critical' : 'direct'), c.critical ? 'gold' : 'word', c.critical ? 0.8 : 0.62, c.t?.visible ? c.t : undefined);
  }
  private cheer: { t?: Phaser.GameObjects.Text; x: number; y: number; critical: boolean; due: boolean } | null = null;
  /** One word of praise for a shot, however many shells of it hit; a critical one among them takes the word over. */
  private praise(x: number, y: number, critical: boolean) {
    const c = this.cheer; if (c && (c.critical || !critical)) return;
    this.cheer = { t: c?.t, x: c?.x ?? x, y: c?.y ?? y, critical, due: true };
  }

  private blank() { const t = this.add.text(0, 0, '', { fontFamily: FONT, fontSize: '116px', fontStyle: 'italic 800', padding: { x: 18, y: 8 } }).setOrigin(0.5).setDepth(30).setShadow(0, 8, '#000000b0', 6, true, false); this.popups.push(t); return t; }
  /** `keep`: a text that is still in the air says something new, in its place */
  private popup(x: number, y: number, text: string, kind: Pop, k: number, keep?: Phaser.GameObjects.Text) {
    const t = keep ?? this.popups.find((q) => !q.visible) ?? this.blank();
    // numbers that arrive together stand in a column instead of covering each other
    const u = this.dpr() / this.zoom, n = this.popups.filter((q) => q !== t && q.visible && q.alpha > 0.5 && Math.abs(q.getData('x') - x) < 60 * u).length, y0 = keep ? t.getData('y0') as number : y - 48 - (40 + n * 34) * u, x0 = keep ? t.x : x + (n ? 0 : (Math.random() - 0.5) * 14 * u);
    this.tweens.killTweensOf(t); inkText(t, text, kind); const half = Math.max(0, this.scale.width / this.zoom / 2 - t.width * 0.165 * k * u); // whole, also beside the edge of a narrow screen
    t.setData('x', x).setData('y0', y0).setPosition(Math.abs(x0 - this.cx) < half + 60 * u ? clamp(x0, this.cx - half, this.cx + half) : x0, y0).setVisible(true).setAlpha(1).setScale((keep ? 0.46 : 0.61) * k * u);
    this.tweens.add({ targets: t, scale: 0.33 * k * u, duration: 190, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: y0 - 46 * u, delay: 260, duration: 1100, ease: 'Cubic.In' });
    this.tweens.add({ targets: t, alpha: 0, delay: 1000, duration: 360, onComplete: () => t.setVisible(false) });
    return t;
  }

  // ================================================================ moving things
  private updateShells(dt: number) {
    const own = this.loaded && this.tanks.get(this.loaded.id); if (own && own.alive && !own.hidden && dt > 0) { const m = own.muzzle(); this.fx.carry(this.loaded!.item, m.x, m.y, 0, 0, dt); }
    this.shells = this.shells.filter((s) => {
      s.t += dt;
      if (s.drill) {
        const d = s.drill; d.t += dt; const k = Math.min(1, d.t / d.dur), L = d.dur * 300, x = d.x + d.dx * L * k, y = d.y + d.dy * L * k;
        s.img.setPosition(x, y).setRotation(Math.atan2(d.dy, d.dx)); this.fx.drill(x, y, d.dx, d.dy, dt); if (k >= 1) { s.img.destroy(); return false; } return true;
      }
      const n = s.path.length / 2, f = s.t / s.dt, i = Math.floor(f);
      if (i >= n - 1) { s.img.destroy(); if (s.visual === 'fly') { const o = this.tanks.get(s.owner)!, q = this.state.get(s.owner)!; if (o.flying) { o.flying = false; o.jump(q.x, q.y, q.tilt); } } if (!this.shells.some((q) => q !== s && q.t / q.dt < q.path.length / 2 - 1)) sound()?.loop('whistle', 'whistle').stop(); if (s.main) { const o = this.shells.find((q) => q !== s && q.t / q.dt < q.path.length / 2 - 1); if (o) o.main = true; } return false; }
      const k = f - i, P = s.path, x0 = P[i * 2], y0 = P[i * 2 + 1], x1 = P[i * 2 + 2], y1 = P[i * 2 + 3], x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k, vx = (x1 - x0) / s.dt, vy = (y1 - y0) / s.dt;
      const spin = ['bounce', 'meteor', 'emp', 'void'].includes(s.visual);
      s.img.setPosition(x, y).setRotation(spin ? s.t * 9 : Math.atan2(vy, vx));
      if (y >= this.hazardY && !s.wet) { s.wet = true; const k = MAPS[useHud.getState().config!.map].hazard; if (k !== 'void' && s.visual !== 'fly' && !this.terrain.solid(x, y)) { this.fx.splash(x, this.hazardY + 12, 0.5); sound()?.sfx(k === 'lava' ? 'burn' : 'splash', this.place(x)); } }
      if (s.visual === 'fly') { const o = this.tanks.get(s.owner)!, a = Math.atan2(vy, Math.abs(vx)) * Math.sign(vx || 1); if (o.flying) o.jump(x, y - 2, clamp(a * 0.55, -0.7, 0.7)); s.img.setFlipY(vx < 0).setRotation(vx < 0 ? Math.PI + a * 0.55 : a * 0.55).setPosition(x, y + 3); }
      if (dt > 0) { this.fx.trail(s.visual, x, y, vx, vy, dt); if (s.skill) this.fx.carry(s.skill, x, y, vx, vy, dt); }
      if (s.main) sound()?.loop('whistle', 'whistle').set(clamp(0.5 + vy / 1400, 0, 1), 0.05 + 0.16 * clamp(Math.hypot(vx, vy) / 900, 0, 1));
      return true;
    });
    this.planes = this.planes.filter((p) => { p.t += dt; const k = p.t / p.dur; p.img.x = p.x0 + (p.x1 - p.x0) * k; if (Math.random() < dt * 30) this.fx.p.emit({ frame: 'fx-smoke1', x: p.img.x - Math.sign(p.x1 - p.x0) * 60, y: p.img.y + 4, life: 1.2, s0: 0.1, s1: 0.4, a0: 0.3, c0: 0xdde3ea }); if (k >= 1) { p.img.destroy(); return false; } return true; });
  }
  private addCrate(id: number, path: number[], dt: number, y: number) {
    const falling = path.length > 2;
    this.crates.set(id, { img: this.add.image(path[0], path[1] - 11, 'fx', 'crate').setScale(0.27).setDepth(4), chute: falling ? this.add.image(path[0], path[1] - 50, 'fx', 'chute').setScale(0.28).setDepth(4) : null, path, dt, t: 0, y });
  }
  private updateCrates(dt: number) {
    const wind = useHud.getState().wind;
    for (const c of this.crates.values()) if (c.chute) {
      c.t += dt; const n = c.path.length / 2, f = c.t / c.dt, i = Math.floor(f);
      if (i >= n - 1) { c.img.setPosition(c.path[n * 2 - 2], c.path[n * 2 - 1] - 11).setRotation(0); const ch = c.chute; c.chute = null; this.tweens.add({ targets: ch, scaleY: 0.05, alpha: 0, y: ch.y + 34, duration: 600, onComplete: () => ch.destroy() }); sound()?.sfx('crate', this.place(c.img.x)); this.fx.land(c.img.x, c.y, 0.2); continue; }
      const k = f - i, x = c.path[i * 2] + (c.path[i * 2 + 2] - c.path[i * 2]) * k, y = c.path[i * 2 + 1] + (c.path[i * 2 + 3] - c.path[i * 2 + 1]) * k, sw = Math.sin(c.t * 3) * 0.1 + wind * 0.012;
      c.img.setPosition(x, y - 11).setRotation(sw); c.chute.setPosition(x + Math.sin(sw) * 40, y - 46).setRotation(sw);
    }
  }

  // ================================================================ camera
  /** The size of the page, kept between checks: asking the browser for it makes it lay the page out, which costs time in every frame. */
  private pageW = window.innerWidth; private pageH = window.innerHeight;
  dpr() { return this.scale.width / Math.max(1, this.pageW); }
  private tall() { return this.pageH >= this.pageW; }
  private fitDpr = 0;
  private fit() {
    this.pageW = window.innerWidth; this.pageH = window.innerHeight; this.winAt = 0; this.stale = 2; const d = this.dpr(); if (this.fitDpr) this.zoom *= d / this.fitDpr; this.fitDpr = d; // zoom counts canvas pixels, which change size when the quality steps down
    this.cameras.main.setSize(this.scale.width, this.scale.height); }
  /** Mouse and keyboard with the wide console; the same test as in ui/Hud.tsx. */
  /** Where there is a mouse the force only runs under a held key or button, however small the window is; a tap with a force set beforehand belongs to the finger. */
  private holds() { return !coarse.matches; }
  private desk() { return !coarse.matches && this.pageH > 520 && this.pageW > this.pageH; }
  private small() { return !this.tall() && this.pageH <= 520; }
  /** how often the page still has to be measured: twice after it has changed, because a change can take a moment to settle */
  private stale = 2; private watch: MutationObserver | null = null;
  private winAt = 0; private winCss = NO_WIN; private winKey = '';
  /** An upright screen: the battlefield is the window between the plates at the top and the controls at the bottom. In CSS px, read from the page now and then. */
  private win() {
    const now = performance.now();
    if (this.desk()) return NO_WIN; // there the picture does not depend on the page
    if (!this.watch) { this.watch = new MutationObserver(() => { this.stale = 2; }); this.watch.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); this.stale = 2; }
    if (this.stale && now > this.winAt) {
      this.stale--; this.winAt = now + 500; const q = (s: string) => document.querySelector<HTMLElement>(s), a = q('.hud-tc'), b = q('.hud-bc'), H = window.innerHeight, solid: Solid[] = [];
      if (b?.classList.contains('thumbs')) {
        const c = document.querySelectorAll('.side,.minimap,.cap.back,.clock,.whose,.mate,.caps .cap,.lab,.stick,.thumbs .fire,.loaded,.sup,.thumbs .sup-skill > b,.thumbs .sup-fly > b,.thumbs .force');
        for (const e of c) { const r = e.getBoundingClientRect(); if (r.width) solid.push({ l: r.left, t: r.top, r: r.right, b: r.bottom, up: (r.top + r.bottom) / 2 < H * 0.4 }); }
      }
      const low = solid.filter((s) => !s.up).map((s) => s.t);
      this.winCss = { t: a ? a.offsetTop + a.offsetHeight : 110, b: low.length ? Math.min(...low) - 4 : b ? b.offsetTop + 6 : H * 0.62, solid, side: b ? Math.max(0, (b.querySelector<HTMLElement>('.stick')?.offsetLeft ?? 12) - 12) : 0 };
      this.winKey = solid.map((s) => [s.l, s.t, s.r, s.b].map(Math.round).join()).join(';');
    }
    return this.winCss;
  }
  /** Where the ground line should run in that window, in canvas px. */
  private line() { const { t, b, solid } = this.win(); return (t + (b - t) * (solid.length ? 0.8 : 0.72)) * this.dpr(); }
  /** The scenery is composed for a landscape picture with its ground line at 58 %. */
  private stage() { return this.line() / 0.58; }
  private baseZoom() { const w = this.pageW, view = this.tall() ? clamp(w * 1.65, 600, 1150) : this.small() ? 1160 : clamp(w * 0.92, 1180, 1720); return (w / view) * this.dpr(); }
  /** what an air strike is coming down on: the picture stays there until the next turn */
  private strike: { x: number; y: number } | null = null;
  /** how far the ground lies below the point that is looked at */ private foot = 40; private rise = 0;
  private focus(x: number, y: number, sec: number, foot = 40) { if (this.mode === 'free') return; this.foot = foot; this.point = { x, y, until: this.clock + sec * 1000 }; if (!this.shells.length || this.mode !== 'shell') this.mode = 'point'; }
  shake(p: number) { this.shakeP = Math.min(26, Math.max(this.shakeP, p * (this.quiet() ? 0.2 : 1))); }
  recenter = () => { this.mode = 'tank'; this.userZoom = 1; useHud.setState({ free: false }); };
  /** Back to the acting tank because the player does something with it. With a mouse the zoom that was chosen stays: it must not jump at every key. */
  private follow() { if (!this.desk()) { this.recenter(); return; } if (this.mode !== 'shell') this.mode = 'tank'; if (useHud.getState().free) useHud.setState({ free: false }); }
  showLast = () => { const l = this.lastImpact, h = useHud.getState(); if (l) { this.mode = 'free'; this.point = { x: l.x, y: l.y - 40, until: Infinity }; this.fx.mark(l.x, l.y, 0xffc53d); useHud.setState({ free: true }); } if (h.last) useApp.getState().say(`${tr('lastShot')}: ${h.last.angle.toFixed(1)}°, ${h.last.power.toFixed(1)}%`); };
  /** The aids wait until the picture has come to rest after the start of a turn, but never long: a figure that slides in with it is read twice. */
  private landed = true; private turnAt = 0; private was = { x: 0, y: 0 };
  private camera(dt: number) {
    const cam = this.cameras.main, h = useHud.getState(), base = this.baseZoom(), H = this.scale.height, tall = this.tall();
    let x = this.cx, y = this.cy, z = base * this.userZoom, speed = 3.6; this.loose = 120;
    const flying = this.shells.filter((s) => !s.drill);
    if (this.strike && this.mode !== 'free') { this.mode = 'point'; this.point = { ...this.strike, until: Infinity }; }
    // until the next turn starts the picture stays where the shell came down, instead of dashing home and out again
    if (this.mode === 'point' && this.point.until <= this.clock) this.mode = h.phase === 'resolving' ? 'shell' : 'tank';
    if (this.mode === 'shell' && !this.shells.length && this.point.until > this.clock) this.mode = 'point';
    const hold = this.mode === 'shell' && !this.shells.length;
    const by = tall ? this.tanks.get(h.current ?? '') : undefined, wide = this.mode === 'shell' && this.shells.length && by && this.both(by, this.rival(by)) ? this.frameTall(by, this.rival(by), base) : null;
    if (wide) {
      // upright, the whole duel fits: the picture holds still and the shell draws its curve across it; it only gives way when the shell would leave
      const m = this.shells.find((s) => s.main) ?? this.shells[0]; [x, y, z] = wide; const room = this.scale.width / z / 2 - 50; x = clamp(x, m.img.x - room, m.img.x + room);
    } else if (this.mode === 'shell' && this.shells.length) {
      const m = this.shells.find((s) => s.main) ?? this.shells[0]; x = m.img.x; y = m.img.y;
      const n = flying.length; if (n > 1) { x = flying.reduce((a, s) => a + s.img.x, 0) / n; y = flying.reduce((a, s) => a + s.img.y, 0) / n; }
      const ground = Math.min(this.terrain.scanDown(clamp(x, 1, this.terrain.width - 2), Math.max(0, y)), 1200), alt = Math.max(0, ground - y), remain = (m.path.length / 2) * m.dt - m.t;
      // wide while high, tighter as it comes down on the target
      z = base * clamp(1.02 - alt / 1500, 0.5, 1.02) * (remain < 0.7 && !m.drill ? 1 + (0.7 - remain) * 0.3 : 1); y += Math.min(alt * 0.35, 230); speed = 6.5;
    } else if (this.mode === 'point' && this.point.until > this.clock) { x = this.point.x; y = this.point.y; z = base * 0.98; speed = 4; }
    else if (hold) z = this.zoom;
    else if (this.mode === 'free') { if (this.point.until === Infinity) { x = this.point.x; y = this.point.y; } speed = 8; }
    else { const t = this.tanks.get(h.current ?? h.self ?? ''); if (t && !t.hidden) { [x, y, z] = this.frame(t, base); if (!this.tall() && !this.desk()) z *= this.userZoom; if (h.phase === 'aiming') [x, y, z] = this.clear(t, x, y, z, h.myTurn); } else if (t) { x = this.terrain.width / 2; y = 700; z = base * 0.7; if (this.tall()) y -= (this.line() - H / 2) / z; } speed = 3.4; }
    // the controls have stepped aside while something flies, so keep the ground low there too
    const desk = this.desk(), panel = (this.small() ? 0.29 : 0.08) * H, aimed = this.mode === 'shell' || this.mode === 'point' || (tall && this.mode === 'free' && this.point.until === Infinity), lift = !aimed || wide ? 0 : tall ? this.line() - H / 2 : !desk ? 0.09 * H : /* no console now: the ground sinks to where it hides the least sky, a deep crater still fits */ this.mode === 'shell' ? 0.2 * H : clamp(0.27 * H - this.foot * this.zoom, 0.09 * H, 0.2 * H);
    this.rise = desk ? this.rise + (lift - this.rise) * (1 - Math.exp(-dt * 3)) : lift; // on a computer it comes up gently
    const minZ = Math.max(this.scale.width / (this.terrain.width + 260), base * 0.42); z = clamp(z, minZ, base * 2.4);
    const e = 1 - Math.exp(-dt * speed);
    this.zoom += (z - this.zoom) * (1 - Math.exp(-dt * 3));
    if (!hold) this.cx += (x - this.cx) * e; if (!hold) this.cy += (y - this.rise / this.zoom - this.cy) * e;
    const hh = H / this.zoom / 2;
    this.past = Math.max(this.loose, this.past + (this.loose - this.past) * e); this.cx = this.clampX(this.cx, this.zoom, this.past);
    this.cy = Math.min(this.cy, this.terrain.height + (tall ? H - this.win().b * this.dpr() + 60 : desk ? DECK * deckScale() * this.dpr() : panel * 1.5) / this.zoom - hh);
    if (!this.landed && this.mode === 'tank' && (Math.hypot(this.cx - this.was.x, this.cy - this.was.y) * this.zoom < dt * 60 * this.dpr() || performance.now() - this.turnAt > 3200)) this.landed = true;
    this.was = { x: this.cx, y: this.cy };
    this.shakeP *= Math.exp(-dt * 5.5);
    const s = (this.shakeP * this.dpr()) / this.zoom, w = this.fx.sway();
    cam.setZoom(this.zoom); cam.setScroll(this.cx + w.x * s - cam.width / 2, this.cy + w.y * s - cam.height / 2);
  }
  /** Keep the acting tank and its nearest opponent in one picture, as long as both stay big enough to aim at, with more sky than ground. */
  private frame(t: TankView, base: number): [number, number, number] {
    const small = this.small(), d = this.dpr(), foe = this.rival(t); if (this.tall()) return this.frameTall(t, foe, base); if (this.desk()) return this.frameDesk(t, foe, base);
    const W = this.scale.width, H = this.scale.height, dx = foe ? foe.x - t.x : t.dir * 260, dy = foe ? foe.y - t.y : 0;
    // the band between the plates at the top and the controls at the bottom, where a tank is in plain sight; on the right it ends above the support buttons
    const top = (small ? 122 : 190) * d, low = H - (small ? 146 : 196) * d, right = W - (small ? 0 : 510 * d), lab = useHud.getState().config?.mode === 'practice', lowR = small ? low : H - (lab ? 350 : 268) * d;
    // on a phone those buttons stand in two columns, so the picture is framed to the left of them
    const pad = (!small ? 0 : this.win().solid.length ? 60 : lab ? 246 : 124) * d, z = foe ? clamp(Math.min((W - pad) / (Math.abs(dx) + (small ? 300 : 360)), (lowR - top) / (Math.abs(dy) + 1)), base * 0.6, base) : base;
    // too far apart: stay with the shooter and lean towards the target
    const room = Math.max(0, (W - pad) / z / 2 - 170), x = t.x + clamp(dx / 2, -room, room) + pad / z / 2, at = (px: number) => (px - H / 2) / z;
    let ground = 0; const n = 8; for (let i = 0; i < n; i++) ground += Math.min(this.hazardY, this.terrain.scanDown(clamp(Math.round(x + ((i + 0.5) / n - 0.5) * (W / z)), 1, this.terrain.width - 2), 0)) / n;
    let y = Math.min(ground, t.y + dy / 2) - at(H * (small ? 0.56 : 0.58));
    for (const v of foe && Math.abs(dy) * z < lowR - top + 2 ? [foe, t] : [t]) y = clamp(y, v.y - at((v.x - x) * z + W / 2 > right ? lowR : low), v.y - at(top));
    return [x, y, z];
  }
  /** Computer: both tanks with the ground under their tracks stand between the plates and the console. Depends only on where the two tanks are,
   *  not on the shape of the ground or the aim, so the picture lies still while the gun is set and glides while the tank drives. */
  private frameDesk(t: TankView, foe: TankView | null, base: number): [number, number, number] {
    const d = this.dpr(), W = this.scale.width, H = this.scale.height, dx = foe ? foe.x - t.x : 0, dy = foe ? foe.y - t.y : 0;
    // the feet may stand between these lines: below the plates (lower beside the mini map), and above the console with the tape and its figures
    const top = 200 * d, mini = 330 * d, low = H - (DECK * deckScale() + 48) * d, side = 250 * d;
    const z = (foe ? clamp(Math.min(W / (Math.abs(dx) + 340), (low - top) / (Math.abs(dy) + 1)), base * 0.6, base) : base) * this.userZoom;
    const room = Math.max(0, W / z / 2 - 170), x = t.x + clamp(dx / 2, -room, room), x0 = this.clampX(x, clamp(z, 0.01, base * 2.4)), at = (px: number) => (px - H / 2) / z;
    let y = t.y + dy / 2 - at(H * 0.6);
    for (const v of foe && Math.abs(dy) * z < low - top + 2 ? [foe, t] : [t]) y = clamp(y, v.y - at(low), v.y - at((v.x - x0) * z + W / 2 < side && low > mini ? mini : top));
    return [x, y, z];
  }
  /** Thumb controls: the last word on the height of the picture. The tank with its tracks, however it leans, stays above every button in its
   *  own column, and the dial below the plates; lying down the same holds for the rival. The bottom wins: a tank behind a button cannot be aimed with. */
  private clear(t: TankView, x: number, y: number, z: number, dial: boolean): [number, number, number] {
    const { solid, side } = this.win(), d = this.dpr(), W = this.scale.width, H = this.scale.height; if (!solid.length) return [x, y, z];
    const rival = this.tall() ? null : this.rival(t), foe = rival && Math.abs(rival.x - this.clampX(x, z)) * z < W / 2 ? rival : null; let best: ReturnType<BattleScene['sit']> | null = null;
    // sideways first; when that does not free both tanks from the buttons, a step back
    for (const k of foe ? [1, 0.94, 0.88, 0.82, 0.76, 0.7] : [1]) { const q = this.sit(t, foe, x, z * k, dial, solid, side); if (!best || q.bad < best.bad - 0.5) best = q; if (best.bad <= 0.5) break; }
    this.loose = best!.loose; return [best!.x, Math.max(best!.lo, Math.min(best!.hi, y)), best!.z];
  }
  private sit(t: TankView, foe: TankView | null, x: number, z: number, dial: boolean, solid: Solid[], side: number) {
    const d = this.dpr(), W = this.scale.width, H = this.scale.height, u = d / z, R = dial ? this.dialR(u) + 48 * u : 0, lean = Math.abs(Math.sin(t.tilt)) * 32, m = t.muzzle(), x0 = this.clampX(x, z), first = Math.sign(t.x - x0) || 1, l = side;
    const seen = foe && Math.abs(foe.x - x0) * z < W / 2 ? foe : null, hit = (s: Solid, a: number, b: number) => s.l < Math.max(a, b) && s.r > Math.min(a, b);
    const look = (x: number) => {
      const cx = (wx: number) => ((wx - x) * z + W / 2) / d, body = [cx(t.x - 36) - 6, cx(t.x + 36) + 6], arc = dial ? [cx(m.px) - 14, cx(m.px + t.dir * R)] : body; let lo = -Infinity, hi = Infinity;
      for (const s of solid) {
        if (s.up) { if (hit(s, arc[0], arc[1])) hi = Math.min(hi, (dial ? m.py - R : t.y - 78) - ((s.b + 4) * d - H / 2) / z); }
        else { const at = ((s.t - 8) * d - H / 2) / z; if (hit(s, body[0], body[1])) lo = Math.max(lo, t.y + 5 + lean - at); if (dial && hit(s, arc[0], arc[1])) lo = Math.max(lo, m.py + 14 * u - at); }
      }
      const it = seen ? [cx(seen.x - 40) - 8, cx(seen.x + 40) + 8] : arc;
      if (seen) for (const s of solid) if (hit(s, it[0], it[1])) { if (s.up) hi = Math.min(hi, seen.crown - 36 * u - ((s.b + 4) * d - H / 2) / z); else lo = Math.max(lo, seen.y + 5 + Math.abs(Math.sin(seen.tilt)) * 32 - ((s.t - 8) * d - H / 2) / z); }
      const out = Math.max(0, l + 4 - Math.min(...body, ...arc, ...it), Math.max(...body, ...arc, ...it) - (W / d - l - 4));
      return { x, lo, hi, bad: Math.max(0, lo - hi) * (z / d) + out };
    };
    // no room between the buttons and the plates, or the dial runs off the screen: step the picture sideways, as little as will do, even past the end of the world
    let best = look(x0); for (let k = 12; k <= 264 && best.bad > 0.5; k += 12) for (const way of [first, -first]) { const q = look(x0 + way * k * u); if (q.bad < best.bad - 0.5) best = q; if (best.bad <= 0.5) break; }
    return { ...best, z, loose: Math.max(120, Math.abs(best.x - x0) + 120) };
  }
  /** the dial in world px; smaller where the picture is low */
  private dialR(u: number) { return this.small() ? Math.max(48, 42 * u) : 66 * Math.max(1, u * 0.8); }
  /** how far the picture may look past the end of the world */
  private loose = 120; private past = 120;
  private clampX(x: number, z: number, past = 120) { const hw = this.scale.width / z / 2; return hw * 2 > this.terrain.width + past * 2 ? this.terrain.width / 2 : clamp(x, hw - past, this.terrain.width - hw + past); }
  /** Two tanks in one place (one has flown onto the other): the name of the one whose turn it is stays above, the others go below the tracks, one under the other. */
  private spread(first: string | null) {
    const on = [...this.tanks.values()].filter((v) => v.alive && !v.hidden).sort((a, b) => +(b.s.id === first) - +(a.s.id === first)), w = Math.max(70, (92 * this.dpr()) / this.zoom);
    if (!this.desk()) {
      // a small screen: the first row in which the name and the bar touch no other
      const u = on[0]?.signU(this.zoom, this.dpr()) ?? 1, at = (v: TankView, row: number) => ({ x: v.x, y: v.signY(row, u) }), put: { x: number; y: number }[] = [];
      for (const v of on) { let row = 0; while (row < 4 && put.some((q) => Math.abs(q.x - v.x) < 106 * u && Math.abs(q.y - at(v, row).y) < 35 * u)) row++; v.under = row % 4; put.push(at(v, v.under)); }
      return;
    }
    on.forEach((v, i) => { v.under = on.slice(0, i).filter((q) => Math.abs(q.x - v.x) < w && Math.abs(q.y - v.y) < 64).length; });
  }
  /** so close that no distance needs to be told */
  private touching(a: TankView, b: TankView) { return Math.abs(a.x - b.x) < 80 && Math.abs(a.y - b.y) < 64; }
  /** the nearest opponent in sight */
  private rival(t: TankView) {
    const team = this.state.get(t.s.id)!.team; let foe: TankView | null = null;
    for (const s of this.state.values()) { const v = this.tanks.get(s.id)!; if (v !== t && s.team !== team && v.alive && !v.hidden && (!foe || Math.abs(v.x - t.x) < Math.abs(foe.x - t.x))) foe = v; }
    return foe;
  }
  /** Zoom that shows both tanks on an upright screen, or 0 when they would be too small to aim with. */
  private both(t: TankView, foe: TankView | null) { const { t: a, b } = this.win(), d = this.dpr(), /* half a tank with its flag on each side, besides a margin of the screen; the margin gives way before the rival is left out */ fit = (m: number) => Math.min((this.scale.width - m * d) / (Math.abs(foe!.x - t.x) + 122), ((b - a - 150) * d) / (Math.abs(foe!.y - t.y) + 1)), least = READABLE * d; return foe && fit(30) >= least ? Math.max(fit(60), least) : 0; }
  /** Upright: both tanks if they fit, otherwise the shooter on one side of the picture with the way to the rival open. */
  private frameTall(t: TankView, foe: TankView | null, base: number): [number, number, number] {
    const d = this.dpr(), W = this.scale.width, H = this.scale.height, two = this.both(t, foe), z = Math.max(READABLE * d, (two ? Math.min(two, base) : base) * this.userZoom), side = foe ? Math.sign(foe.x - t.x) || t.dir : t.dir;
    const x = two && foe ? (t.x + foe.x) / 2 : t.x + (side * W * 0.2) / z, line = this.line(), { t: top, b: end } = this.win(), at = (px: number) => (px - H / 2) / z;
    let ground = 0; const n = 6; for (let i = 0; i < n; i++) ground += Math.min(this.hazardY, this.terrain.scanDown(clamp(Math.round(x + ((i + 0.5) / n - 0.5) * (W / z)), 1, this.terrain.width - 2), 0)) / n;
    let y = (ground + 2 * t.y) / 3 - at(line); const low = line + (line - top * d) * 0.18;
    // the tracks above the controls; the shooter with its dial below the mini map, a rival at least below the clock
    for (const v of two && foe ? [foe, t] : [t]) y = clamp(y, v.y - at(low), v.y - at(Math.min(low, (v === t ? Math.min(top + 160, end - 40) : top + 70) * d)));
    return [x, y, z];
  }
  /** Upright: the nearest rival that is outside the picture, for the arrow at the edge. */
  edge() {
    const h = useHud.getState(), t = this.tanks.get(h.self ?? ''); if (!this.tall() || !t || h.result || this.shells.length || !this.landed) return null;
    const foe = this.rival(t), d = this.dpr(), W = this.scale.width; if (!foe) return null;
    const px = (foe.x - this.cx) * this.zoom + W / 2, { t: top, b } = this.win(); if (px > 0 && px < W) return null;
    return { right: px > 0, far: Math.abs(foe.x - t.x) / DISTANCE_UNIT, team: this.state.get(foe.s.id)!.team, at: { x: foe.x, y: foe.y }, y: clamp(((foe.y - this.cy) * this.zoom + this.scale.height / 2) / d, Math.min(top + 74, b - 90), top + (b - top) * (this.win().solid.length ? 0.42 : 0.7)) };
  }
  /** what the mini map needs, without telling where cloaked enemies are */
  overview() {
    const h = useHud.getState(), w = this.scale.width / this.zoom, v = this.scale.height / this.zoom;
    return { width: this.terrain.width, height: this.terrain.height, carves: this.carves, solid: (x: number, y: number) => this.terrain.solid(x, y), impact: this.lastImpact, hazard: this.hazardY, view: this.tall() ? { x: this.cx - w / 2, y: this.cy - v / 2 + (this.win().t * this.dpr()) / this.zoom, w, h: ((this.win().b - this.win().t) * this.dpr()) / this.zoom } : { x: this.cx - w / 2, y: this.cy - v / 2, w, h: v },
      tanks: [...this.state.values()].filter((s) => { const q = this.tanks.get(s.id)!; return q.alive && !q.hidden; }).map((s) => { const q = this.tanks.get(s.id)!; return { x: q.x, y: q.y, dir: q.dir, team: s.team, self: s.id === h.self, current: s.id === h.current }; }) };
  }
  lookAt = (x: number, y: number) => { this.mode = 'free'; this.point = { x, y, until: Infinity }; if (!useHud.getState().free) useHud.setState({ free: true }); };
  private cycle(d: 1 | -1) {
    const h = useHud.getState(); if (!h.canAim || !h.self) return; const own = TANKS[this.state.get(h.self!)!.type].shells, n = own.length; let i = own.indexOf(h.weapon);
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; const w = own[i], left = h.ammo[w] ?? WEAPONS[w].ammo; if (left !== 0 && ((WEAPONS[w].unlockRound ?? 0) <= h.round || h.config?.mode === 'practice')) { this.select(w); return; } }
  }
  private toWorld(px: number, py: number) { return { x: this.cx + (px - this.scale.width / 2) / this.zoom, y: this.cy + (py - this.scale.height / 2) / this.zoom }; }

  private toScreen(q: { x: number; y: number }) { return { x: (q.x - this.cx) * this.zoom + this.scale.width / 2, y: (q.y - this.cy) * this.zoom + this.scale.height / 2 }; }

  // ================================================================ aiming aids
  private drawGauge() {
    const g = this.gauge, t = this.me ?? (useHud.getState().phase === 'aiming' && performance.now() - this.planned < 2600 ? this.gunner : null); for (const v of this.tanks.values()) v.aiming = v === t && !t.motion;
    this.aids(g, t && !t.motion && this.landed ? t : null);
  }
  private gaugeKey = ''; private shotKey = ''; private seen = { angle: -1, at: 0 }; private aimed_: ReturnType<typeof previewShot> | null = null;
  /** The aids. The controls show the angle themselves, so the field keeps what belongs to a place in it: a thin arc at the gun with the figure while it
   *  changes, the flight, where it lands and how far that is. Nothing is worked out or drawn again while nothing moves. */
  private aids(g: Phaser.GameObjects.Graphics, t: TankView | null) {
    const h = useHud.getState(), now = performance.now(), zoom = this.zoom, desk = this.desk(), d = this.dpr() * (desk ? Math.max(1, deckScale()) : 1), u = d / zoom /* as large as the console on a large screen */, power = this.power, p = this.input.activePointer, place = h.teleporting || h.placing;
    if (!t) { if (this.gaugeKey !== 'off') { this.gaugeKey = 'off'; g.clear(); this.mute(); } return; }
    if (h.angle !== this.seen.angle) this.seen = { angle: h.angle, at: now };
    const fade = Math.round(clamp((1500 - (now - this.seen.at)) / 250, 0, 1) * 10) / 10, foe = this.rival(t), ghost = h.charging ? undefined : this.ghosts.get(t.s.id), st = this.state.get(h.self!)!, eye = false;
    const shot = [h.charging, h.angle, power, t.dir, this.pred.x, this.pred.y, this.pred.tilt, h.flying, h.weapon, h.wind, this.gravity, this.carves, foe?.x, foe?.y].join();
    const key = [shot, Math.round(this.cx * zoom), Math.round(this.cy * zoom), t.x.toFixed(2), t.y.toFixed(2), t.tilt.toFixed(3), foe?.x.toFixed(2), foe?.y.toFixed(2), zoom.toFixed(4), d, fade, h.last?.angle, ghost?.length, eye, !desk && [this.winKey, ...[...this.tanks.values()].flatMap((v) => [v.x.toFixed(1), v.y.toFixed(1), v.alive, v.hidden, v.under])].join(), place && `${p.x},${p.y},${this.cx.toFixed(1)}`].join('|');
    if (key === this.gaugeKey) return;
    this.gaugeKey = key; g.clear();
    const px = Math.round(d * 10) / 10; if (px !== this.gaugePx) this.newInk(px); this.spoken.clear();
    const m = t.muzzle(), len0 = Math.hypot(m.x - m.px, m.y - m.py), mouth = { x: m.x, y: m.y, dx: (m.x - m.px) / len0, dy: (m.y - m.py) / len0 }, r0 = desk ? len0 + 26 * u : Math.max(this.dialR(u), len0 + 16 * u), pt = (a: number, r: number) => ({ x: m.px + t.dir * Math.cos(rad(a)) * r, y: m.py - Math.sin(rad(a)) * r }), hue = h.flying ? INKS.blue : INKS.gold;
    const w = h.flying ? { projectile: FLY_SPEC } : WEAPONS[h.weapon], idle = this.holds() && !h.charging /* no force yet: only the way the gun points */, blind = this.blind(), full = !idle && !blind && (h.flying || this.easy() || eye);
    if (shot !== this.shotKey || !this.aimed_) {
      this.shotKey = shot; const foes = [...this.tanks.values()].filter((v) => v !== t && v.alive && !v.hidden).map((v) => tankCircle(v.x, v.y, TANK_HIT_RADIUS + w.projectile.radius));
      this.aimed_ = previewShot(this.terrain, { x: this.pred.x, y: this.pred.y, tilt: this.pred.tilt, angle: h.angle, power, dir: t.dir, spec: w.projectile }, { gravity: this.gravity, wind: h.wind }, foes, 12, 6);
    }
    const q = this.aimed_, land = full && q.landed ? { ...q, own: this.hurts(q, t) } : null, side = foe ? Math.sign(foe.x - t.x) || 1 : t.dir, far = (x: number) => ((x - t.x) * side) / DISTANCE_UNIT;
    const write = (s: string, size: number, color: string) => this.figure(s, Math.round(size * px), color);
    if (!desk) { this.pocket(g, t, foe, { u, d, r0, pt, hue, mouth, fade, ghost, full, idle, blind, land, path: q.points, side, far, write }); this.goal(g, u); this.hush(); return; }
    // a tag above its spot; when the spot is out of sight, or behind the console, the tag waits at the edge and points the way
    const W = this.scale.width, H = this.scale.height, taken: number[] = [], clear = this.roof(), tag = (s: string, at: { x: number; y: number }, up: number, face: keyof typeof TAGS, way: Way = 'down') => {
      const l = write(s, 17, face === 'foe' || face === 'low' ? '#f4f7ff' : '#0b1018'), w = l.width / zoom + 17 * u, h = 23 * u, p = this.toScreen(at), m = 9 * d, hold = (w * zoom) / 2 + 9 * d; let x = this.toWorld(clamp(p.x, hold, W - hold), 0).x, y = at.y - up;
      const out = p.x < m ? -1 : p.x > W - m ? 1 : 0, top = 150 * d, low = H - (DECK + 30) * d;
      if (out || p.y < top - 40 * d || p.y > low + 14 * d) {
        way = out < 0 ? 'left' : out ? 'right' : p.y > H / 2 ? 'down' : 'up'; const hw = (w * zoom) / 2 + 14 * d + (out ? 11 * d : 0), sx = clamp(p.x, hw, W - hw); let sy = clamp(p.y, sx < 250 * d ? 280 * d : top, low);
        for (const o of taken) if (Math.abs(sy - o) < 30 * d) sy = o - 34 * d; taken.push(sy); ({ x, y } = this.toWorld(sx, sy));
      }
      drawTag(g, x, y, w, h, u, face, way, at.x - x); l.setPosition(x, y);
    };
    if (foe && !this.touching(t, foe)) {
      const edge = (W / 2 - 24 * d) / zoom, len = far(foe.x), y = this.bed(t, foe, u, H - (DECK + 30) * d), end = Math.min(Math.max(len, land ? far(land.x) : 0), len + 6);
      for (const [n, x] of drawPegs(g, t.x, side * DISTANCE_UNIT, end, y, u, land && Math.abs(land.y - y) < 24 * u ? land.x : null, this.cx - edge, this.cx + edge)) { const l = write(`${n}`, 13, '#f4f7ff').setPosition(x, y); drawTag(g, x, y, l.width / zoom + 12 * u, 18 * u, u * 0.8, 'dark', null); }
    }
    if (ghost && !blind) drawGhost(g, ghost, u, mouth, 90 * u, clear);
    drawArc(g, pt, u, r0, h.angle, h.last?.angle ?? null, hue);
    if (!blind) drawBeads(g, full ? q.points : q.points.slice(0, idle ? 16 : Math.max(8, (q.points.length >> 2) * 2)), u, h.flying ? 0x8fd8ff : INKS.text, mouth, 52 * u, !full, land ? 17 : 8, clear);
    if (ghost) drawSpot(g, ghost[ghost.length - 2], ghost[ghost.length - 1], u);
    if (foe && !this.touching(t, foe)) tag(far(foe.x).toFixed(1), foe, foe.y - foe.crown + 24 * u, 'foe');
    if (land) {
      this.sight(g, t, land, u, hue);
      const wrong = this.wrong(t, land); // the own side would be hit
      if (wrong) tag(lt(wrong === t ? OWN : MATE), { x: wrong.x - t.dir * (wrong === t ? 104 : 128) * u, y: wrong.y }, 16 * u, 'low', t.dir > 0 ? 'right' : 'left');
      // on the rival, or right beside, one number is enough
      if (!wrong && far(land.x) > 0 && Math.abs(land.x - t.x) > 60 * u && !(foe && Math.abs(land.x - foe.x) < 64 * u)) { const hit = q.hit < 0 ? null : [...this.tanks.values()].filter((v) => v !== t && v.alive && !v.hidden)[q.hit]; // beside a tank, never over its name and health
        const by = hit ?? [...this.tanks.values()].find((v) => v !== t && v.alive && !v.hidden && Math.abs(v.x - land.x) < 100 * u && Math.abs(v.y - land.y) < 110 * u); tag(far(land.x).toFixed(1), by ? { x: by.x + (Math.sign(land.x - by.x) || -side) * 92 * u, y: land.y } : land, by ? 14 * u : 40 * u, h.flying ? 'blue' : 'gold'); }
    }
    this.goal(g, u);
    // the figure stands beside the opening, on the side of the sky, clear of the flight
    const a = pt(h.angle + 20, r0 + 40 * u); this.degrees(fade).setPosition(a.x, a.y);
    this.hush();
  }
  /** the figure of the angle, shown while it changes */
  private degrees(fade: number) {
    const px = this.gaugePx, n = (this.gaugeText[0] ??= this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${Math.round(20 * px)}px`, fontStyle: '800', color: '#f4f7ff', stroke: '#0b1018', strokeThickness: Math.round(5 * px) }).setOrigin(0.5).setDepth(23)), s = `${useHud.getState().angle.toFixed(1)}\u00b0`;
    if (n.text !== s) n.setText(s); return n.setVisible(fade > 0).setAlpha(fade).setScale(1 / this.zoom);
  }
  /** where a jump or an air strike would go */
  private goal(g: Phaser.GameObjects.Graphics, u: number) {
    const h = useHud.getState(), p = this.input.activePointer; if (!h.teleporting && !h.placing) return;
    const a = this.toWorld(p.x, p.y), gy = this.terrain.scanDown(clamp(a.x, 0, this.terrain.width - 1), 0); if (gy < Infinity) { drawSight(g, a.x, gy - 14, u, INKS.gold, 16); drawBeads(g, [a.x, gy - 140 * u, a.x, gy - 34 * u], u, INKS.gold, { x: a.x, y: gy - 140 * u, dx: 0, dy: 1 }, 0); }
  }
  /** The height of the marks of distance: in the ground under the lower tank. When both stand on pillars that would be in the air, so the line goes down to where rock carries it. `low`: the lowest line in canvas px. */
  private bed(t: TankView, foe: TankView, u: number, low: number) {
    const y0 = Math.max(t.y, foe.y) + 24 * u, n = 24, end = Math.min(this.toWorld(0, low).y, this.hazardY - 12 * u), held = (y: number) => { let k = 0; for (let i = 1; i < n; i++) if (this.terrain.solid(Math.round(t.x + ((foe.x - t.x) * i) / n), Math.round(y))) k++; return k / (n - 1); };
    let y = y0, best = held(y0); if (best >= 0.4) return y0;
    for (let q = y0 + 8 * u; q <= end && best < 0.8; q += 8 * u) { const k = held(q); if (k > best + 0.04) { best = k; y = q; } }
    return best > 0.4 ? y : y0;
  }
  /** the labels of the last picture on a small screen, in CSS px */
  private laid: Box[] = [];
  /** The same aids on a phone. There is little room, so one place decides for every label: the parts of the interface, the tanks, their names and the sight are taken first, then each label
   *  in the order of its worth goes to the first of its places that is free, or stays away. What lies outside the picture waits at the edge with an arrow. */
  private pocket(g: Phaser.GameObjects.Graphics, t: TankView, foe: TankView | null, o: { u: number; d: number; r0: number; pt: (a: number, r: number) => { x: number; y: number }; hue: number; mouth: Mouth; fade: number; ghost?: number[]; full: boolean; idle: boolean; blind: boolean; land: Landing | null; path: number[]; side: number; far: (x: number) => number; write: (s: string, size: number, color: string) => Phaser.GameObjects.Text }) {
    const { u, d, r0, pt, land, side, far, write } = o, h = useHud.getState(), W = this.scale.width / d, H = this.scale.height / d, { solid } = this.win(), scr = (q: { x: number; y: number }) => { const p = this.toScreen(q); return { x: p.x / d, y: p.y / d }; }, wld = (x: number, y: number) => this.toWorld(x * d, y * d);
    const around = (x: number, y: number, w: number, v = w): Box => ({ l: x - w, t: y - v, r: x + w, b: y + v }), hits = (a: Box, b: Box, m = 0) => a.l < b.r + m && a.r > b.l - m && a.t < b.b + m && a.b > b.t - m, foes = [...this.tanks.values()].filter((v) => v !== t && v.alive && !v.hidden), sight = land && scr(land), taken: Box[] = [], laid: Box[] = (this.laid = []), talk = h.flying || h.charging;
    const area = (b: Box): Box => { const p = scr({ x: b.l, y: b.t }), q = scr({ x: b.r, y: b.b }); return { l: p.x, t: p.y, r: q.x, b: q.y }; }, signs = foes.flatMap((v) => (v.sign ? [area(v.sign)] : []));
    for (const v of [t, ...foes]) { const k = v.grow; taken.push(area({ l: v.x - 34 * k, r: v.x + 34 * k, t: v.y - 38 * k, b: v.y + 4 })); }
    for (const v of foes) if (v.s.boss && v.sign) { const b = area(v.sign); taken.push({ ...b, t: b.t - 24 }); } // its crown
    taken.push(...signs); if (sight) taken.push(around(sight.x, sight.y, 15)); for (let a = 0; a <= 90; a += 15) { const p = scr(pt(a, r0)); taken.push(around(p.x, p.y, 6)); }
    // the line of words over the controls takes the place of the marks in the ground
    if (talk) for (const e of document.querySelectorAll('.tk-line p,.tk-tag')) { const r = e.getBoundingClientRect(); if (r.width) taken.push({ l: r.left, t: r.top, r: r.right, b: r.bottom }); }
    const low = solid.filter((q) => !q.up), free = (b: Box) => b.l >= 5 && b.r <= W - 5 && b.t >= 5 && b.b <= H - 5 && ![...solid, ...taken, ...laid].some((q) => hits(b, q, 3)), inside = (p: { x: number; y: number }) => p.x > 4 && p.x < W - 4 && p.y > 4 && p.y < H - 4 && !solid.some((s) => hits(around(p.x, p.y, 0), s));
    /** a tag about `at`; `spots`: middle of the tag and where its pointer goes, best first */
    const tag = (s: string, at: { x: number; y: number }, face: keyof typeof TAGS, spots: (w: number) => [number, number, Way][], back = false) => {
      const l = write(s, 17, face === 'gold' || face === 'blue' ? '#0b1018' : '#f4f7ff'), w = l.width / d + 17 + (back ? 15 : 0), p = scr(at), box = (x: number, y: number, way: Way): Box => ({ l: x - w / 2 - (way === 'left' ? 10 : 0), r: x + w / 2 + (way === 'right' ? 10 : 0), t: y - 11.5 - (way === 'up' ? 10 : 0), b: y + 11.5 + (way === 'down' ? 10 : 0) });
      let all: [number, number, Way][];
      if (inside(p)) all = spots(w).map(([x, y, way]) => (way === 'up' || way === 'down' ? [clamp(x, w / 2 + 6, W - w / 2 - 6), y, way] : [x, y, way]));
      else {
        const way: Way = p.x <= 4 ? 'left' : p.x >= W - 4 ? 'right' : p.y < H / 2 ? 'up' : 'down', flat = way === 'left' || way === 'right', x = way === 'left' ? w / 2 + 16 : way === 'right' ? W - w / 2 - 16 : clamp(p.x, w / 2 + 6, W - w / 2 - 6), y = way === 'up' ? 27 : way === 'down' ? H - 27 : clamp(p.y, 27, H - 27); all = [];
        for (let k = 0; k < H; k += 5) if (flat) all.push([x, y - k, way], [x, y + k, way]); else for (const e of [0, -30, 30]) all.push([x + e, way === 'up' ? y + k : y - k, way]);
      }
      const spot = all.find(([x, y, way]) => { const b = box(x, y, way); return free(b) && !low.some((q) => hits(b, q, 12)); }); if (!spot) { l.setVisible(false); this.spoken.delete(l); return; }
      const [x, y, way] = spot, q = wld(x, y); laid.push(box(x, y, way)); l.setPosition(q.x + (back ? 7.5 * u : 0), q.y); return () => { drawTag(g, q.x, q.y, w * u, 23 * u, u, face, way, (p.x - x) * u); if (back) drawBack(g, q.x - (w / 2 - 15) * u, q.y, u, INKS.ink); };
    };
    const tags: ((() => void) | undefined)[] = [], apart = foe && !this.touching(t, foe) ? foe : null, edge = this.edge();
    // the arrow of the page that leads to a rival outside an upright picture (ui/Hud.tsx)
    if (edge) taken.push({ l: edge.right ? W - 66 : 0, r: edge.right ? W : 66, t: edge.y - 15, b: edge.y + 15 });
    if (o.fade > 0) { const n = this.degrees(o.fade), w = n.width / d / 2 - 2, at = [20, -20, 32, -32, 44, 56, -44].map((a) => pt(clamp(h.angle + a, -12, 125), r0 + 38 * u)), c = at.find((q) => { const p = scr(q); return free(around(p.x, p.y, w, 11)); }); if (c) { const p = scr(c); n.setPosition(c.x, c.y); laid.push(around(p.x, p.y, w, 11)); } else n.setVisible(false); } else this.gaugeText[0]?.setVisible(false);
    const wrong = land && this.wrong(t, land);
    if (wrong && sight) {
      const { x, y } = scr({ x: wrong.x, y: wrong.y - 16 * wrong.grow }), k = wrong.grow / u; tags.push(tag(lt(wrong === t ? OWN : MATE), wrong, 'low', (w) => [-t.dir, t.dir].flatMap((s): [number, number, Way][] => [[x + s * (w / 2 + 48 * k + 10), y, s > 0 ? 'left' : 'right'], [x + s * (w / 2 + 48 * k + 10), y + 26, s > 0 ? 'left' : 'right']]).concat([[x, y + 58 * k, 'up'], [x, y - 74 * k, 'down'], [x, y - 110 * k, 'down']])));
    } else if (land && sight) {
      const face = h.flying ? 'blue' : 'gold', mark = apart && !edge && scr({ x: apart.x, y: apart.y - 16 * apart.grow }), beside = mark && Math.abs(mark.x - sight.x) < 60 && Math.abs(mark.y - sight.y) < 46, { x, y } = sight;
      // on the rival whose distance is shown, or right beside, that one number is enough
      if (!inside(sight) || (!beside && far(land.x) > 0 && Math.abs(land.x - t.x) > 60 * u)) tags.push(tag(Math.abs(far(land.x)).toFixed(1), land, face, (w) => [[x, y - 40, 'down'], [x + side * (w / 2 + 28), y, side > 0 ? 'left' : 'right'], [x - side * (w / 2 + 28), y, side > 0 ? 'right' : 'left'], [x, y + 40, 'up']], far(land.x) < 0));
    } else if (o.full && o.path.length > 3) { let i = o.path.length - 2; const wide = (k: number) => { const p = scr({ x: o.path[k], y: 0 }); return p.x < 0 || p.x > W; }; if (wide(i)) while (i > 1 && wide(i - 2)) i -= 2; /* where it leaves the picture */ const end = { x: o.path[i], y: o.path[i + 1] }; if (!inside(scr(end))) tags.push(tag(lt({ vi: 'Ra ngoài', en: 'Out' }), end, 'dark', () => [])); }
    if (apart && !edge) {
      const p = scr(apart), s = apart.sign && area(apart.sign), top = s ? Math.min(s.t, scr({ x: 0, y: apart.y - 40 * apart.grow }).y) - (apart.s.boss ? 24 : 0) : p.y - 60, mid = s ? (s.t + s.b) / 2 : p.y;
      tags.push(tag(far(apart.x).toFixed(1), { x: apart.x, y: apart.y - 10 }, 'foe', (w) => [[p.x, top - 26, 'down'], [(s?.l ?? p.x) - w / 2 - 14, mid, 'right'], [(s?.r ?? p.x) + w / 2 + 14, mid, 'left'], [p.x, Math.max(p.y, s?.b ?? 0) + 28, 'up'], [p.x - 40, top - 26, 'down'], [p.x + 40, top - 26, 'down']]));
    }
    // the flight ends before a label and fades out before the plates at the top
    const clear: Clear = (x, y) => { const p = scr({ x, y }), b = around(p.x, p.y, 0); if (p.x < 6 || p.x > W - 6 || [...signs, ...laid].some((q) => hits(b, q, 6))) return 0; let f = 1; for (const s of solid) f = Math.min(f, Math.hypot(Math.max(s.l - p.x, 0, p.x - s.r), Math.max(s.t - p.y, 0, p.y - s.b)) / 20 - 0.2); return clamp(f, 0, 1); };
    if (apart && !talk) {
      const len = far(apart.x), end = Math.min(Math.max(len, land ? far(land.x) : 0), len + 6), y = this.bed(t, apart, u, this.scale.height * 0.75), half = (W / 2 - 6) * u;
      for (const [n, x] of drawPegs(g, t.x, side * DISTANCE_UNIT, end, y, u, land && Math.abs(land.y - y) < 24 * u ? land.x : null, this.cx - half, this.cx + half, clear)) {
        const l = write(`${n}`, 13, '#f4f7ff'), w = l.width / d + 12, p = scr({ x, y }), b = around(p.x, p.y, w / 2, 9); if (!free(b)) { l.setVisible(false); this.spoken.delete(l); continue; }
        laid.push(b); l.setPosition(x, y); drawTag(g, x, y, w * u, 18 * u, u * 0.8, 'dark', null);
      }
    }
    if (o.ghost && !o.blind) drawGhost(g, o.ghost, u, o.mouth, 90 * u, clear);
    drawArc(g, pt, u, r0, h.angle, h.last?.angle ?? null, o.hue);
    if (!o.blind) drawBeads(g, o.full ? o.path : o.path.slice(0, o.idle ? 16 : Math.max(8, (o.path.length >> 2) * 2)), u, h.flying ? 0x8fd8ff : INKS.text, o.mouth, r0 + 34 * u - Math.hypot(o.mouth.x - pt(0, 0).x, o.mouth.y - pt(0, 0).y), !o.full, land ? 17 : 8, clear);
    if (o.ghost) { const [x, y] = o.ghost.slice(-2); if (clear(x, y)) drawSpot(g, x, y, u); }
    for (const f of tags) f?.();
    if (land && sight && inside(sight)) this.sight(g, t, land, u, o.hue);
  }
  /** Whether the shell would hurt a tank that stands at `p`: the same distance the match goes by. */
  private reaches(at: { x: number; y: number }, p: { x: number; y: number }) { const h = useHud.getState(), w = WEAPONS[h.weapon], boom = w.behavior.type === 'ballistic' ? w.impact.find((i) => i.type === 'explode') : undefined, c = tankCircle(p.x, p.y, TANK_HIT_RADIUS); return !h.flying && !!boom && Math.hypot(c.x - at.x, c.y - at.y) - TANK_HIT_RADIUS < boom.radius; }
  private hurts(at: { x: number; y: number }, t: TankView) { return t.alive && this.reaches(at, this.pred); }
  /** The tank this shot would harm: the one it meets, else the nearest its blast reaches. Nothing is marked that would not be hurt. */
  private struck(t: TankView, land: Landing) {
    const all = [...this.tanks.values()].filter((v) => v !== t && v.alive && !v.hidden); if (land.hit >= 0) return all[land.hit];
    const d = (v: TankView) => Math.hypot(v.x - land.x, v.y - land.y); return all.filter((v) => this.reaches(land, v)).sort((a, b) => d(a) - d(b))[0] ?? (land.own ? t : undefined);
  }
  /** The firing tank or a teammate, when this shot would harm one of them. */
  private wrong(t: TankView, land: Landing) { if (land.own) return t; const v = useHud.getState().flying ? undefined : this.struck(t, land); return this.mate(t, v) ? v! : null; }
  private mate(t: TankView, v: TankView | undefined) { return !!v && v !== t && v.s.team === t.s.team; }
  /** The sight; on a tank four corners stand around it instead, so the tank is still seen: red on a rival, pale on one of the own side. */
  private sight(g: Phaser.GameObjects.Graphics, t: TankView, land: Landing, u: number, hue: number) {
    const on = useHud.getState().flying ? undefined : this.struck(t, land), color = this.mate(t, on) ? INKS.text : on || land.own ? INKS.low : hue;
    if (on) drawCorners(g, on.x, on.y - 17 * on.grow, 38 * on.grow + 3 * u, 24 * on.grow + 3 * u, u, color, land); else drawSight(g, land.x, land.y, u, color);
  }
  /** Computer: the small map lets a tank show through that stands behind it. */
  private mapAt = 0; private mapEl: HTMLElement | null = null; private mapBox: DOMRect | null = null;
  private seeThrough() {
    if (!this.desk()) return; const now = performance.now(); if (now > this.mapAt || !this.mapEl?.isConnected) { this.mapAt = now + 1000; this.mapEl = document.querySelector<HTMLElement>('.minimap'); this.mapBox = this.mapEl?.getBoundingClientRect() ?? null; }
    const b = this.mapBox, k = this.dpr(); if (!b || !this.mapEl) return;
    this.mapEl.classList.toggle('through', [...this.tanks.values()].some((v) => { if (!v.alive || v.hidden) return false; const p = this.toScreen({ x: v.x, y: v.y - 16 * v.grow }), m = 40 * v.grow * this.zoom / k; return p.x / k > b.left - m && p.x / k < b.right + m && p.y / k > b.top - m && p.y / k < b.bottom + m; }));
  }
  private roofs: Box[] = []; private roofAt = 0;
  /** Computer: how much of the flight may be seen at a place. It fades out over the last 16 px before a plate at the top. */
  private roof(): Clear {
    const now = performance.now(); if (now > this.roofAt) { this.roofAt = now + 500; this.roofs = [...document.querySelectorAll('.side,.minimap,.cap.back,.clock,.whose,.mate,.caps .cap,.lab')].map((e) => e.getBoundingClientRect()).filter((r) => r.width).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })); }
    const k = this.dpr(); return (x, y) => { const p = this.toScreen({ x, y }), a = p.x / k, b = p.y / k; let f = 1; for (const s of this.roofs) f = Math.min(f, Math.hypot(Math.max(s.l - a, 0, a - s.r), Math.max(s.t - b, 0, b - s.b)) / 16); return f; };
  }
  private gaugeText: Phaser.GameObjects.Text[] = []; private gaugePx = 0;
  /** the flight of each player's last shot, to correct the next one from */
  private ghosts = new Map<string, number[]>();
  private shot: { id: string; hit: boolean; path: boolean } | null = null;
  /** The whole flight is shown in practice, to two friends on one phone, and against easy and normal bots. */
  /** Against bots only the first stage draws the flight. After it neither the flight nor the sight is shown, flying included: what is left to go by is the distance, the wind, and the force and the landing place of the last shot. */
  private blind() { return this.session.kind === 'local' && (useHud.getState().config?.stage ?? 1) > 1; }
  private told = false;
  private easy() { return this.session.kind === 'local' && ![...this.state.values()].some((s) => s.bot === 'hard' || s.bot === 'expert'); }
  /** Figures that have been shown, by what they say and how they look: a figure that comes back needs no new picture. The ones not used for the longest time go first. */
  private words = new Map<string, Phaser.GameObjects.Text>(); private spoken = new Set<Phaser.GameObjects.Text>();
  private figure(s: string, size: number, color: string, stroke = 0) {
    const k = `${s}|${size}|${color}|${stroke}`; let l = this.words.get(k); if (l) this.words.delete(k);
    else { if (this.words.size >= 90) for (const [o, q] of this.words) if (!this.spoken.has(q)) { q.destroy(); this.words.delete(o); break; } l = this.add.text(0, 0, s, { fontFamily: FONT, fontStyle: '800', fontSize: `${size}px`, color, ...(stroke ? { stroke: '#05080d', strokeThickness: stroke } : {}) }).setOrigin(0.5).setDepth(23); }
    this.words.set(k, l); this.spoken.add(l); return l.setVisible(true).setScale(1 / this.zoom);
  }
  /** hides the figures that were not said again since `spoken` was emptied */
  private hush() { for (const l of this.words.values()) if (!this.spoken.has(l)) l.setVisible(false); }
  private mute() { for (const l of this.gaugeText) l.setVisible(false); this.spoken.clear(); this.hush(); }
  private newInk(px: number) { this.gaugePx = px; for (const l of [...this.gaugeText, ...this.words.values()]) l.destroy(); this.gaugeText = []; this.words.clear(); this.spoken.clear(); }

  // ================================================================ control, shared by keyboard, touch and HUD buttons
  private async send(i: IntentInput): Promise<IntentReply> { const r = await this.session.send(i, useHud.getState().turnId); if (!r.ok && !['DUPLICATE', 'TURN_OVER', 'NOT_YOUR_TURN', 'WRONG_TURN'].includes(r.error)) { this.refuse(r.error === 'BAD_TARGET' && i.type === 'ITEM' && i.itemId === 'REPAIR' ? 'FULL_HP' : (r.error as string) === 'OFFLINE' && (i.type === 'FIRE' || i.type === 'FLY') ? 'SHOT_LOST' : r.error, i.type === 'ITEM' || i.type === 'FLY' ? 'perks' : i.type === 'SELECT' ? 'shells' : 'middle'); sound()?.sfx('error'); } return r; }
  /** Why something did not work: said beside the controls. */
  private refuse(code: string, place: Place) { if (code !== 'SHOT_LOST') complain(place, errText(code)); else useApp.getState().say(errText(code)); }
  setMove = (d: 0 | 1 | -1) => { this.moveDir = d; if (d && !this.me) this.setDir(d); else if (d && this.mode !== 'shell') this.follow(); };
  setAngle = (a: number) => { if (!this.gunner || this.locked) return; if (this.mode === 'point' && this.me) this.follow(); const v = Math.round(clamp(a, 0, 90) * 10) / 10; if (v !== useHud.getState().angle) { useHud.setState({ angle: v }); this.aimDirty = true; this.plan(); sound()?.sfx('servo'); } };
  nudge = (d: number) => this.setAngle(useHud.getState().angle + d);
  /** Shift is held: every step of angle and force is a tenth. */
  private shift = false;
  private fine(d: number) { return this.shift && Math.abs(d) === 1 ? d / 10 : d; }
  holdAngle = (d: number) => { d = this.fine(d); this.angleHold = d; this.angleHeld = 0; if (d && !this.locked) this.nudge(d); };
  /** On a computer the gun stands still while the fire button is down: what was aimed is what is fired. */
  private get locked() { return !!this.pressAt && this.holds(); }
  setDir = (d: 1 | -1) => { const t = this.gunner; if (!t || t.dir === d) return; t.dir = d; this.turned.add(t.s.id); useHud.setState({ dir: d }); this.aimDirty = true; this.plan(); };
  flip = () => { const t = this.gunner; if (t) this.setDir(t.dir === 1 ? -1 : 1); };
  setPower = (p: number) => { const t = this.gunner; if (!t || this.holds() || useHud.getState().charging) return; const power = Math.round(clamp(p, 0, 100) * 10) / 10; this.forces.set(t.s.id, power); useHud.setState({ power }); if (!this.me) this.planned = performance.now(); };
  /** where each player left the force: the next turn starts from there */
  private forces = new Map<string, number>();
  /** The minus and plus keys: a step for each press, and on while held. */
  holdPower = (d: number) => { clearTimeout(this.powerTimer); this.powerHold = d; if (!d) return; if (this.holds()) { this.powerHold = 0; if (this.me) this.refuse('TOO_SHORT', 'middle'); return; } let first = true; const go = () => { if (!this.gunner) return; this.setPower(useHud.getState().power + this.fine(this.powerHold)); this.powerTimer = window.setTimeout(go, first ? 380 : 45); first = false; }; go(); };
  private powerTimer = 0; private powerHold = 0;
  select = (w: WeaponId) => { const h = useHud.getState(); if (h.weapon === w || !h.canAim) return; if (h.ammo[w] === 0) { this.refuse('NO_AMMO', 'shells'); return; } if ((WEAPONS[w].unlockRound ?? 0) > h.round && h.config?.mode !== 'practice') { this.refuse('LOCKED', 'shells'); return; } useHud.setState({ weapon: w }); sound()?.sfx('load'); if (h.myTurn) void this.send({ type: 'SELECT', weaponId: w }); else this.plan(); };
  /** The fire button or Space goes down. On a computer the force runs from 0 while either is held and letting go fires with exactly what it shows; a short press only says so, there is no force to set beforehand.
   *  On a phone a tap fires with the set force and a held button runs on from there. */
  press = (key = this.holds()) => {
    let h = useHud.getState(); if (!this.me || this.fired || this.pressAt || h.menu || h.guide) return;
    // FIRE is lit, so it fires: a spot that was still to be picked is given up
    if (h.teleporting || h.placing) { useHud.setState({ teleporting: null, placing: false }); h = useHud.getState(); }
    // `chargeAt` lies in the past by the time the force needs to run from 0 to where it stands, so one formula and one animation serve both
    this.keyed = key; this.pressAt = performance.now(); this.chargeAt = key ? this.pressAt : this.pressAt + HOLD_MS - (h.power / 100) * CHARGE_SECONDS * 1000;
    const run = () => { if (this.me && !this.fired) { this.follow(); useHud.setState({ charging: true }); } };
    if (key) run(); else this.pressTimer = window.setTimeout(run, HOLD_MS);
  };
  /** `at`: when the finger really left the glass. A busy frame may deliver the event later, which must not add power. */
  release = (at?: number) => {
    if (!this.pressAt) return; const tap = this.keyed && (at ?? performance.now()) - this.pressAt < TAP_MS;
    if (tap) { this.stopCharge(); this.refuse('TOO_SHORT', 'middle'); return; } // a mere touch must not waste the turn on a shot of force 2
    const now = performance.now(), end = at !== undefined && at <= now && now - at < 400 ? at : now, power = !this.keyed && end - this.pressAt < HOLD_MS ? useHud.getState().power : this.powerAt(end);
    this.stopCharge(); this.fire(power);
  };
  /** Takes the shot back: the force stands where it was before. */
  stopCharge = () => { clearTimeout(this.pressTimer); this.pressAt = 0; for (const v of this.tanks.values()) v.charge = 0; if (this.humming) sound()?.loop('charge', 'charge').stop(); this.humming = false; if (useHud.getState().charging) useHud.setState({ charging: false }); };
  private keyed = false; private pressAt = 0; private pressTimer = 0; private humming = false;
  /** On the page's clock. The bar in the HUD runs on the same clock, so what is seen is what is fired, however slowly the battlefield is drawn. */
  chargeAt = 0;
  get power() { const h = useHud.getState(); return h.charging ? this.powerAt(performance.now()) : h.power; }
  /** one steady speed, so the hand learns the timing; at the top it runs back down */
  private powerAt(now: number) { const c = (Math.max(0, now - this.chargeAt) / 1000 / CHARGE_SECONDS) % 2; return Math.round(1000 * (c > 1 ? 2 - c : c)) / 10; }
  private fire(power: number) {
    const h = useHud.getState(), t = this.me; if (!t || this.fired) return;
    this.flushMove(); this.fired = true; this.forces.set(t.s.id, power); useHud.setState({ myTurn: false, power }); const seen = usePrefs.getState(); if (seen.deskShots < 2) seen.set({ deskShots: seen.deskShots + 1 });
    if (h.flying) { void this.send({ type: 'FLY', angle: h.angle, power, direction: t.dir }).then((r) => { useHud.setState({ flying: false }); if (!r.ok && r.error !== 'ALREADY_FIRED') { this.fired = false; this.syncHud(); } }); return; }
    void this.send({ type: 'FIRE', angle: h.angle, power, direction: t.dir, weaponId: h.weapon }).then((r) => { if (!r.ok && r.error !== 'ALREADY_FIRED') { this.fired = false; this.syncHud(); } });
  };
  item = (id: ItemId) => { const h = useHud.getState(); if (!h.myTurn) return; if (ITEMS[id].aim) {
      const on = h.teleporting !== id; useHud.setState({ teleporting: on ? id : null }); if (!on) this.recenter(); return;
    }
    // a skill in the barrel needs a shell to carry it, not the glider
    if (ITEMS[id].rides) useHud.setState({ flying: false, teleporting: null });
    void this.send({ type: 'ITEM', itemId: id }); };
  /** Arms or disarms the glider: the next shot carries the tank. */
  fly = () => { const h = useHud.getState(), s = h.self ? this.state.get(h.self) : null; if (!this.me) return; if (s!.flyCd > 0) { this.refuse('FLY_COOLDOWN', 'perks'); return; } if (!h.flying && h.armed) this.item(h.armed); useHud.setState({ flying: !h.flying, teleporting: null }); sound()?.sfx('item'); };
  /** The keys 1, 2, ...: what was brought along, in the order of the buttons. */
  /** An improved shell looks it: up to half as big again. Only the picture grows, never what the simulation counts with. */
  /** steps driven in this turn */ private ran = 0;
  private heavier(owner: string) { const st = this.state.get(owner); return st?.level && this.session.kind === 'local' && this.session.mine.includes(owner) ? 1 + 0.05 * (usePrefs.getState().shells[st.weapon] ?? 0) : 1; }
  perk = (n: number) => { const h = useHud.getState(), id = (Object.keys(h.items) as ItemId[])[n]; if (id && h.items[id]) this.item(id); };
  skip = () => { if (this.me) void this.send({ type: 'SKIP' }); };
  practice = (o: { wind?: number; gravity?: number; targetX?: number }) => void this.send({ type: 'PRACTICE', ...o });
  now() { return this.session.now(); }
  leave() { this.session.leave(); }

  private control(dt: number) {
    if (this.me && this.preload) { const w = this.preload; this.preload = null; this.select(w); }
    let h = useHud.getState(); const t = this.gunner;
    if (h.charging) { this.humming = true; const p = this.power; if (t) t.charge = p / 100; sound()?.loop('charge', 'charge').set(p / 100, 0.35 + p / 260); }
    if (!t || t.motion) return;
    if (this.angleHold && !this.locked) { this.angleHeld += dt; if (this.angleHeld > 0.32) { this.angleAcc += dt * Math.abs(this.angleHold) * (this.angleHeld > 1.1 ? 42 : 17); const s = Math.abs(this.angleHold); if (this.angleAcc >= s) { const n = Math.floor(this.angleAcc / s); this.angleAcc -= n * s; this.nudge(Math.sign(this.angleHold) * n * s); } } }
    if (this.pull && h.charging) { this.pull = null; this.aiming = false; } if (this.angleHold || h.charging) this.settle = null;
    const aim = this.pull ? (this.pull.on && !this.pull.low ? this.input.activePointer : null) : this.settle && this.toScreen(this.settle);
    if (aim) { const was = h.angle, dir = t.dir; this.pullTo(aim, t, 1 - Math.exp(-dt * 22)); if (this.settle && useHud.getState().angle === was && t.dir === dir) this.settle = null; h = useHud.getState(); }
    const now = performance.now();
    if (this.moveDir && this.me && !h.charging && !this.fired) {
      const st = this.state.get(h.self!)!, def = TANKS[st.type];
      if (st.statuses.some((s) => s.kind === 'frozen')) { this.refuse('FROZEN', 'middle'); this.moveDir = 0; return; }
      if (t.dir !== this.moveDir) { this.flushMove(); t.dir = this.moveDir; this.turned.add(t.s.id); useHud.setState({ dir: this.moveDir }); }
      this.acc += dt * def.speed;
      let moved = false;
      while (this.acc >= 1) { this.acc--; const r = moveStep(this.terrain, this.pred, this.moveDir, def.fuelPerPx); if (r === 'nofuel' || r === 'blocked') { this.acc = 0; if (r === 'nofuel') this.moveDir = 0; break; } this.unsent++; this.ran++; moved = true; if (r === 'falling') { this.flushMove(); this.acc = 0; break; } }
      if (st.type === 'FALCON' && this.ran >= RUN_UP && this.ran < 1e4) { this.ran = 1e4; const { name, v } = TANKS.FALCON.trait; this.whisper(t, `${lt(name)}: +${v[(st.level ?? 1) >= MASTER_LV && this.session.kind === 'local' ? 1 : 0]}%`); }
      if (moved) { t.target(this.pred.x, this.pred.y, this.pred.tilt); t.moving = 1; useHud.setState({ fuel: this.pred.fuel }); }
      if (now - this.sendAt > 95) this.flushMove();
    } else if (this.unsent) this.flushMove();
    // the barrel follows the dial
    t.angle = Math.abs(h.angle - t.angle) < 0.02 ? h.angle : t.angle + (h.angle - t.angle) * (1 - Math.exp(-dt * 26));
    if (this.aimDirty && this.me && now - this.aimAt > 110) { this.aimDirty = false; this.aimAt = now; const st = this.state.get(h.self!)!; st.angle = h.angle; st.dir = t.dir; void this.session.send({ type: 'AIM', angle: h.angle, direction: t.dir }, h.turnId); }
  }
  private angleAcc = 0;
  private flushMove() {
    if (!this.unsent) return;
    const n = Math.min(60, this.unsent), dir = this.me?.dir ?? 1; this.unsent = 0; this.sendAt = performance.now();
    const entry = { dir, n }; this.pend.push(entry);
    void this.session.send({ type: 'MOVE', direction: dir, steps: n }, useHud.getState().turnId).then((r) => { if (r.ok) return; const i = this.pend.indexOf(entry); if (i >= 0) { this.pend.splice(i, 1); this.replayMoves(); } if (r.error === 'BLOCKED' || r.error === 'FROZEN') this.refuse(r.error, 'middle'); });
  }
  /** The server confirmed one batch: start from its answer and re-apply what it has not seen yet. */
  private reconcile(e: { x: number; y: number; tilt: number; fuel: number }) { this.auth = { x: e.x, y: e.y, tilt: e.tilt, fuel: e.fuel }; this.pend.shift(); this.replayMoves(); }
  private replayMoves() {
    const h = useHud.getState(), st = h.self ? this.state.get(h.self) : null; if (!st) return;
    const f = TANKS[st.type].fuelPerPx, p = { ...this.auth }, t = this.tanks.get(st.id)!;
    for (const m of [...this.pend, ...(this.unsent ? [{ dir: t.dir, n: this.unsent }] : [])]) for (let i = 0; i < m.n; i++) if (moveStep(this.terrain, p, m.dir, f) !== 'ok') break;
    this.pred = p; if (!t.motion) t.target(p.x, p.y, p.tilt); st.fuel = p.fuel; useHud.setState({ fuel: p.fuel });
  }

  // ================================================================ input devices
  /** Shift pressed or let go in the middle of a held key counts at once. */
  private setShift(on: boolean) { if (this.shift === on) return; this.shift = on; if (this.angleHold) { this.angleHold = Math.sign(this.angleHold) * (on ? 0.1 : 1); this.angleAcc = 0; } }
  private kd = (e: KeyboardEvent) => {
    const code = codeOf(e);
    this.setShift(e.shiftKey);
    if ((e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
    const h = useHud.getState(); if (h.result) return;
    if (code === 'Escape') { if (this.pressAt) this.stopCharge(); else if (h.guide) this.guide(false); else if (h.teleporting || h.placing) useHud.setState({ teleporting: null, placing: false }); else if (h.flying) useHud.setState({ flying: false }); else useHud.setState({ menu: !h.menu }); return; }
    if (code === 'Enter') { e.preventDefault(); useHud.setState({ chatOpen: true }); return; }
    if (h.menu || (h.guide && code !== 'KeyH')) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    if (e.repeat || this.keys.has(code)) return; this.keys.add(code);
    switch (code) {
      case 'KeyA': case 'ArrowLeft': this.setMove(-1); break; case 'KeyD': case 'ArrowRight': this.setMove(1); break;
      case 'KeyW': case 'ArrowUp': this.holdAngle(1); break; case 'KeyS': case 'ArrowDown': this.holdAngle(-1); break;
      case 'KeyQ': this.cycle(-1); break; case 'KeyE': this.cycle(1); break; case 'KeyX': this.flip(); break;
      case 'Minus': case 'NumpadSubtract': case 'PageDown': this.holdPower(-1); break; case 'Equal': case 'NumpadAdd': case 'PageUp': this.holdPower(1); break;
      case 'Space': if (this.hurries) this.hurriedAt = performance.now(); if (performance.now() >= this.deafTo) this.press(true); break; case 'KeyR': this.showLast(); break; case 'KeyF': this.fly(); break; case 'KeyC': this.recenter(); break; case 'KeyH': this.guide(!h.guide); break;
      default: { const n = /^Digit([1-9])$/.exec(code); if (n) this.perk(+n[1] - 1); }
    }
  };
  private ku = (e: KeyboardEvent) => {
    const code = codeOf(e);
    this.setShift(e.shiftKey); this.keys.delete(code);
    if (code === 'Space') this.release(e.timeStamp);
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(code)) this.setMove(this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? -1 : this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    if (['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(code)) this.holdAngle(0);
    if (['Minus', 'Equal', 'NumpadSubtract', 'NumpadAdd', 'PageUp', 'PageDown'].includes(code)) this.holdPower(0);
  };
  guide = (on: boolean) => useHud.setState({ guide: on });
  private aimAt_(p: Phaser.Input.Pointer, t: TankView) { const m = t.muzzle(), q = this.toWorld(p.x, p.y), vx = q.x - m.px, vy = m.py - q.y; if (Math.hypot(vx, vy) < 16) return; this.setDir(vx >= 0 ? 1 : -1); this.setAngle(clamp((Math.atan2(vy, Math.abs(vx)) * 180) / Math.PI, 0, 90)); }
  /** The mouse points the gun: `x`, `y` where the button went down, `on` once it has moved, `low` while it has not yet been above the tracks. */
  private pull: { x: number; y: number; on: boolean; low: boolean } | null = null;
  /** Turns the gun towards the mouse, quickly but without a jump. `k` = how much of the way; 1 goes all the way. */
  private pullTo(p: { x: number; y: number }, t: TankView, k: number) {
    const m = t.muzzle(), q = this.toWorld(p.x, p.y), u = this.dpr() / this.zoom, vx = q.x - m.px, vy = m.py - q.y; if (Math.hypot(vx, vy) < 40 * u) return; // too near the turret to mean a direction
    if (vx * t.dir < 0 && Math.abs(vx) > Math.max(6 * u, Math.abs(vy) * 0.07)) this.setDir(t.dir === 1 ? -1 : 1); // a little past upright does not turn the tank yet
    const goal = vx * t.dir < 0 ? 90 : clamp((Math.atan2(vy, Math.abs(vx)) * 180) / Math.PI, 0, 90), a = useHud.getState().angle, gap = goal - a;
    this.setAngle(k >= 1 || Math.abs(gap) < 0.4 ? goal : a + Math.sign(gap) * Math.max(0.1, Math.abs(gap) * k));
  }
  private settle: { x: number; y: number } | null = null;
  private blur = () => { this.keys.clear(); this.moveDir = 0; this.angleHold = 0; this.aiming = false; this.pull = null; this.shift = false; this.stopCharge(); this.holdPower(0); };
  private bindInput() {
    window.addEventListener('keydown', this.kd); window.addEventListener('keyup', this.ku); window.addEventListener('blur', this.blur);
    this.input.addPointer(2);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      const h = useHud.getState(), q = this.toWorld(p.x, p.y);
      if (!p.wasTouch && p.button && this.pressAt) { this.stopCharge(); this.drag = null; return; } // the right button takes the shot back
      // the left button points the gun, by a click or a drag; the right one moves the view
      if (!p.wasTouch && p.button === 0 && !h.teleporting && !h.placing) { this.drag = null; this.aiming = !!this.gunner && !this.gunner.motion && !h.menu; this.settle = null; if (this.aiming && this.desk()) this.pull = { x: p.x, y: p.y, on: false, low: q.y > this.gunner!.y }; else if (this.aiming) this.aimAt_(p, this.gunner!); return; }
      const t = h.teleporting || h.placing ? null : this.gunner, r = (this.tall() ? 84 : 120) * (this.dpr() / this.zoom);
      this.drag = { x: p.x, y: p.y, moved: 0, aim: !!t && p.button === 0 && Math.hypot(q.x - t.x, q.y - (t.y - 24)) < r };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const a = this.input.pointer1, b = this.input.pointer2;
      if (a.isDown && b.isDown) { const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y); if (this.pinch) this.userZoom = clamp(this.userZoom * (d / this.pinch), 0.45, 2.2); this.pinch = d; this.drag = null; return; }
      this.pinch = 0;
      if (this.pull) { const s = this.pull; if (!s.on && Math.hypot(p.x - s.x, p.y - s.y) > 4 * this.dpr()) s.on = true; if (s.low && this.gunner && this.toWorld(p.x, p.y).y < this.gunner.y) s.low = false; return; }
      if (this.aiming) { if (p.isDown && this.gunner && !this.gunner.motion) this.aimAt_(p, this.gunner); return; }
      if (!p.isDown || !this.drag) return;
      const dx = p.x - this.drag.x, dy = p.y - this.drag.y; this.drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this.drag.aim) { if (this.gunner && this.drag.moved >= 8 * this.dpr()) this.aimAt_(p, this.gunner); return; }
      if (this.drag.moved > 6 * this.dpr()) { this.mode = 'free'; this.point.until = 0; if (!useHud.getState().free) useHud.setState({ free: true }); this.cx -= dx / this.zoom; this.cy -= dy / this.zoom; }
      this.drag.x = p.x; this.drag.y = p.y;
    });
    const up = (p: Phaser.Input.Pointer) => {
      // a click points the gun there; below the tracks it was meant for the console and does nothing
      if (this.pull) { const s = this.pull; this.pull = null; this.aiming = false; if (!s.low) this.settle = this.toWorld(p.x, p.y); return; }
      if (this.aiming) { this.aiming = false; return; }
      // a tap picks the spot, a drag only moves the view: upright, the place is often outside the picture
      const h = useHud.getState(), x = this.toWorld(p.x, p.y).x;
      if (this.drag && this.drag.moved < 10 * this.dpr()) { if (h.teleporting) { useHud.setState({ teleporting: null }); this.recenter(); void this.send({ type: 'ITEM', itemId: h.teleporting, x }); } else if (h.placing) { useHud.setState({ placing: false }); this.practice({ targetX: x }); } }
      this.drag = null; this.pinch = 0; };
    this.input.on('pointerup', up); this.input.on('pointerupoutside', up);
    this.input.on('wheel', (_p: unknown, _o: unknown, _x: number, dy: number) => { this.userZoom = clamp(this.userZoom * Math.exp(-dy * 0.0011), 0.45, 2.2); });
  }
  /** numbers used by the end-to-end tests */
  probe() { return { impact: this.lastImpact, checksum: this.terrain.checksum(), carves: this.carves, tanks: [...this.state.values()].map((t) => ({ id: t.id, x: t.x, y: t.y, hp: t.hp, alive: t.alive })), queue: this.queue.length, next: this.queue[0] ? `${this.queue[0].type} in ${Math.round(this.queue[0].at - this.clock)}ms` : '', lag: Math.round(this.session.now() - this.session.delay - this.clock), hud: { turn: useHud.getState().turnId, my: useHud.getState().myTurn, phase: useHud.getState().phase, cur: useHud.getState().current, mine: useHud.getState().mine, fired: this.fired }, wind: useHud.getState().wind, cam: { zoom: this.zoom, cx: this.cx, cy: this.cy, win: this.win(), mode: this.mode }, shells: this.shells.length, particles: this.fx.p.active, fps: this.stats.fps, objects: this.children.length }; }
}

let game: Phaser.Game | null = null;
let sized = '';
function resizeBattle() {
  if (!game) return;
  const k = sharpness(), w = window.innerWidth, h = window.innerHeight; sized = `${w}x${h}`;
  game.scale.setZoom(1 / k); game.scale.resize(Math.round(w * k), Math.round(h * k));
  // at a zoom of 1 Phaser leaves the old CSS size on the canvas
  game.canvas.style.width = `${w}px`; game.canvas.style.height = `${h}px`; game.scale.refresh();
}
export function startBattle(parent: HTMLElement, session: Session, onEnd: () => void) {
  stopBattle();
  const k = sharpness();
  game = new Phaser.Game({
    type: Phaser.AUTO, parent, backgroundColor: '#0b1020', banner: false, disableContextMenu: true, audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, width: Math.round(window.innerWidth * k), height: Math.round(window.innerHeight * k), zoom: 1 / k },
    render: { antialias: true, powerPreference: 'high-performance', roundPixels: false }, input: { activePointers: 3, touch: { capture: true } }, fps: { smoothStep: false },
    disablePreFX: true, disablePostFX: true, // unused, and they cost a dozen shaders and forty frame buffers at the start
  });
  const scene = new BattleScene(); scene.onEnd = onEnd;
  game.scene.add('battle', scene, true, { session });
  window.addEventListener('resize', onResize);
}
const onResize = () => resizeBattle();
export function stopBattle() { window.removeEventListener('resize', onResize); if (!game) return; battle()?.leave(); game.destroy(true); game = null; useHud.setState({ ...emptyHud }); music('menu'); }
