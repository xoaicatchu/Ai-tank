import { describe, expect, it } from 'vitest';
import { ITEMS, SKILL, TALENT, TANK_HIT_RADIUS, LOADOUT_SIZE, MAP_IDS, MAX_SHELLS, stageLevel, stageTough, TANK_IDS, TANKS, WEAPON_IDS, WEAPONS, type ItemId, type TalentId, type TankTypeId, type WeaponId } from '@tl/shared';
import type { EventOf, EventType, GameEvent, Intent, MatchConfig, PlayerSetup } from '@tl/protocol';
import { previewShot, tankCircle } from '@tl/physics';
import { Match, redactEvent, redactSnapshot, Resolver } from '../src';
import { AiBrain } from '../src/ai';
import { flatDamage, radialDamage } from '../src/damage';

const setup = (id: string, team: number, o: Partial<PlayerSetup> = {}): PlayerSetup => ({ id, name: id, team, type: 'RANGER', paint: '#6b8f47', loadout: ['SHIELD', 'REPAIR'], ...o });
const cfg = (o: Partial<MatchConfig> = {}): MatchConfig => ({ mode: '1v1', map: 'GREEN_VALLEY', seed: 42, turnSeconds: 25, items: true, friendlyFire: true, crates: false, ranked: false, ...o });

function game(players = [setup('a', 0), setup('b', 1)], c: Partial<MatchConfig> = {}) {
  const events: GameEvent[] = [];
  const m = new Match('m', cfg(c), players, (e) => events.push(...e));
  let now = 1000, n = 0;
  m.start(now);
  const g = {
    m, events,
    get now() { return now; },
    act(id: string, i: Record<string, unknown>) { return m.handle(id, { turnId: m.turnId, actionId: `x${n++}`, ...i } as Intent, now); },
    fire(id: string, o: Record<string, unknown> = {}) { return g.act(id, { type: 'FIRE', angle: 60, power: 50, direction: 1, weaponId: 'STANDARD', ...o }); },
    wait(ms: number) { for (const end = now + ms; now < end;) { now += 50; m.tick(now); } },
    settle() { while (m.phase === 'resolving') g.wait(50); },
    until(id: string) { for (let i = 0; i < 20 && m.current?.id !== id; i++) { g.act(m.current!.id, { type: 'SKIP' }); } },
    of<T extends EventType>(t: T) { return events.filter((e) => e.type === t) as (EventOf<T> & { seq: number; at: number })[]; },
    /** put the target right where the shooter's next shot lands */
    dropOn(target: string, x: number) { const t = m.tank(target)!; Object.assign(t, m.findSpot(x, t)); },
  };
  return g;
}

describe('damage', () => {
  it('falls off with distance, is full on direct hits', () => {
    const c = { base: 100, radius: 100, direct: false, critical: false } as never as Parameters<typeof radialDamage>[0];
    expect(radialDamage({ ...c, distance: 0 })).toBe(100);
    expect(radialDamage({ ...c, distance: 60 })).toBeLessThan(radialDamage({ ...c, distance: 30 }));
    expect(radialDamage({ ...c, distance: 100 })).toBe(0);
    expect(radialDamage({ ...c, distance: 90, direct: true })).toBe(100);
    expect(radialDamage({ ...c, distance: 0, direct: true, critical: true })).toBe(125);
  });
  it('applies armour, shield, burn resistance and electric bonus', () => {
    const g = game([setup('a', 0, { type: 'THUNDER' }), setup('b', 1, { type: 'TITAN' })]);
    const [a, b] = g.m.tanks;
    new Resolver(g.m, a, WEAPONS.EMP).damage(b, 100, flatDamage);
    const thick = 1 - TANKS.TITAN.armor; expect(b.hp).toBe(TANKS.TITAN.hp - Math.round(100 * 1.25 * thick));
    b.shield = 50; const hp = b.hp;
    new Resolver(g.m, a, WEAPONS.STANDARD).damage(b, 100, flatDamage);
    expect(b.shield).toBe(0);
    expect(b.hp).toBe(hp - (Math.round(100 * thick) - 50));
    const i = game([setup('a', 0), setup('b', 1, { type: 'INFERNO' })]).m;
    new Resolver(i, null).damage(i.tanks[1], 100, flatDamage, { tag: 'burn' });
    expect(1050 - i.tanks[1].hp).toBe(Math.round(100 * 0.35 * 0.92));
  });
  it('can hurt the shooter; friendly fire can be disabled for allies only', () => {
    const g = game([setup('a', 0), setup('c', 0), setup('b', 1), setup('d', 1)], { mode: '2v2', friendlyFire: false });
    const [a, c] = g.m.tanks;
    const r = new Resolver(g.m, a, WEAPONS.STANDARD);
    r.damage(c, 100, flatDamage); r.damage(a, 100, flatDamage);
    expect(c.hp).toBe(1000);
    expect(a.hp).toBeLessThan(1000);
  });
});

describe('turns', () => {
  it('alternates, times out, and fires once per turn', () => {
    const g = game();
    const first = g.m.current!.id, second = first === 'a' ? 'b' : 'a';
    expect(g.fire(second)).toEqual({ ok: false, error: 'NOT_YOUR_TURN' });
    expect(g.fire(first)).toEqual({ ok: true });
    expect(g.fire(first)).toEqual({ ok: false, error: 'ALREADY_FIRED' });
    expect(g.act(first, { type: 'MOVE', direction: 1, steps: 5 })).toEqual({ ok: false, error: 'ALREADY_FIRED' });
    g.settle();
    expect(g.m.current!.id).toBe(second);
    g.wait(26000);
    expect(g.m.current!.id).toBe(first);
    expect(g.m.round).toBe(2);
    expect(g.of('turn:end').at(-1)!.reason).toBe('timeout');
  });
  it('rejects stale turns and duplicate actions', () => {
    const g = game(), id = g.m.current!.id;
    expect(g.fire(id, { turnId: 99 })).toEqual({ ok: false, error: 'WRONG_TURN' });
    expect(g.act(id, { type: 'AIM', angle: 10, direction: 1, actionId: 'k' })).toEqual({ ok: true });
    expect(g.act(id, { type: 'AIM', angle: 10, direction: 1, actionId: 'k' })).toEqual({ ok: false, error: 'DUPLICATE' });
  });
  it('sequence numbers are strictly increasing', () => {
    const g = game(); g.fire(g.m.current!.id); g.settle();
    g.events.reduce((p, e) => { expect(e.seq).toBe(p + 1); return e.seq; }, 0);
  });
});

describe('ammo and fuel', () => {
  it('spends ammo, refuses empty and locked weapons', () => {
    const g = game(), id = g.m.current!.id, t = g.m.tank(id)!;
    expect(g.fire(id, { weaponId: 'NUKE' })).toEqual({ ok: false, error: 'LOCKED' });
    t.ammo.HEAVY = 1;
    expect(g.fire(id, { weaponId: 'HEAVY', angle: 80, power: 90 })).toEqual({ ok: true });
    expect(t.ammo.HEAVY).toBe(0);
    g.settle(); g.until(id);
    expect(g.fire(id, { weaponId: 'HEAVY' })).toEqual({ ok: false, error: 'NO_AMMO' });
    expect(t.ammo.STANDARD).toBe(-1);
  });
  it.each(TANK_IDS)('%s carries at most six shell types, all limited but the standard one, and cannot fire any other', (type) => {
    const g = game([setup('a', 0, { type }), setup('b', 1, { type })]), id = g.m.current!.id, t = g.m.tank(id)!, own = WEAPON_IDS.filter((w) => t.ammo[w] !== 0);
    expect(own.length).toBeLessThanOrEqual(MAX_SHELLS); expect(new Set(own)).toEqual(new Set(TANKS[type].shells)); expect(TANKS[type].shells[0]).toBe('STANDARD');
    for (const w of own) if (w !== 'STANDARD') expect(t.ammo[w]).toBeGreaterThan(0);
    for (const w of WEAPON_IDS) if (!own.includes(w)) { expect(g.fire(id, { weaponId: w })).toEqual({ ok: false, error: 'NO_AMMO' }); expect(g.act(id, { type: 'SELECT', weaponId: w })).toEqual({ ok: false, error: 'NO_AMMO' }); }
  });
  it('every shell type is carried by at least one tank', () => expect(new Set(TANK_IDS.flatMap((t) => TANKS[t].shells)).size).toBe(WEAPON_IDS.length));
  it.each(MAP_IDS)('%s: the supply plane drops ammunition near both sides every second round', (map) => {
    const g = game(undefined, { map, crates: true });
    for (let i = 0; i < 20 && g.of('crate:drop').length < 2; i++) { g.act(g.m.current!.id, { type: 'SKIP' }); g.settle(); g.wait(1000); }
    const plane = g.of('fx:plane')[0], drops = g.of('crate:drop'); expect(g.m.round).toBe(2); expect(plane.kind).toBe('cargo'); expect(drops.length).toBe(2);
    for (const t of g.m.tanks) expect(Math.min(...drops.map((d) => Math.abs(d.crate.x - t.x))), t.id).toBeLessThan(200);
    // the crate leaves the plane where the plane is at that moment
    const e0 = g.events.find((e) => e.type === 'fx:plane')!; for (const e of g.events) if (e.type === 'crate:drop') expect(Math.abs(plane.x0 + ((plane.x1 - plane.x0) * (e.at - e0.at)) / 1000 / plane.duration - e.path[0])).toBeLessThan(6);
  });
  it('a crate gives one round of two own shell types, never a new type, and opponents do not learn which', () => {
    const g = game(), id = g.m.current!.id, t = g.m.tank(id)!, before = { ...t.ammo }; t.ammo.TRIPLE = before.TRIPLE = 0; t.ammo.HEAVY = before.HEAVY = 1;
    g.m.crates.push({ id: 900, x: t.x + 6, y: t.y }); g.act(id, { type: 'MOVE', direction: 1, steps: 6 });
    const e = g.events.find((k) => k.type === 'crate:pickup')! as GameEvent & { type: 'crate:pickup' };
    expect(e.weapons).toEqual(['TRIPLE', 'HEAVY']); expect(t.ammo).toEqual({ ...before, TRIPLE: 1, HEAVY: 2 }); expect(g.m.crates).toHaveLength(0);
    expect(redactEvent(e, 1 - t.team, g.m.tanks)).toMatchObject({ weapons: undefined });
  });
  it('fuel limits movement and refills next turn', () => {
    const g = game(), id = g.m.current!.id, t = g.m.tank(id)!;
    const x0 = t.x;
    for (let i = 0; i < 60; i++) { g.act(id, { type: 'MOVE', direction: i % 2 ? 1 : -1, steps: 10 }); g.wait(200); }
    expect(t.fuel).toBe(0);
    expect(Math.abs(t.x - x0)).toBeLessThan(60);
    expect(g.act(id, { type: 'MOVE', direction: 1, steps: 5 })).toEqual({ ok: false, error: 'NO_FUEL' });
    g.act(id, { type: 'SKIP' }); g.until(id);
    expect(t.fuel).toBe(100);
  });
  it('movement cannot outrun the engine speed', () => {
    const g = game(), id = g.m.current!.id, t = g.m.tank(id)!, x0 = t.x;
    for (let i = 0; i < 20; i++) g.act(id, { type: 'MOVE', direction: 1, steps: 60 });
    expect(Math.abs(t.x - x0)).toBeLessThanOrEqual(41);
  });
});

describe('weapons', () => {
  it.each(WEAPON_IDS)('%s resolves, leaves its mark and settles', (id: WeaponId) => {
    const g = game([setup('a', 0), setup('b', 1)], { seed: 9 });
    g.until('a');
    if (id === 'NUKE') { g.m.round = 5; g.m.tank('b')!.hp = 5000; } // a direct nuke ends the match; here only the shot itself is checked
    const a = g.m.tank('a')!;
    const before = g.m.terrain.checksum();
    a.ammo[id] = 1; // any tank, whatever it normally carries
    expect(g.fire('a', { weaponId: id, direction: a.dir, angle: 50, power: 48 })).toEqual({ ok: true });
    expect(g.m.terrain.checksum()).not.toBe(before);
    const f = g.of('weapon:fire')[0];
    expect(f.duration).toBeGreaterThan(300);
    expect(f.duration).toBeLessThan(20000);
    const last = Math.max(...g.events.map((e) => e.at));
    expect(last - f.at).toBeLessThanOrEqual(f.duration + 50);
    g.settle();
    expect(g.m.current!.id).toBe('b');
  });
  const spawned = (id: WeaponId, visual: string) => {
    const g = game(); g.until('a'); g.m.tank('a')!.ammo[id] = 1;
    g.fire('a', { weaponId: id, direction: g.m.tank('a')!.dir, angle: 55, power: 50 });
    return { g, n: g.of('projectile:spawn').filter((p) => p.visual === visual).length };
  };
  it('counts are right: triple 3, twice fires again, cluster 7, air strike 8, meteor 6, storm 5', () => {
    expect(spawned('TRIPLE', 'dart').n).toBe(3);
const g = game([setup('a', 0, { type: 'OVERLORD' }), setup('b', 1)]); g.until('a'); g.m.tank('a')!.stats.shots = TANKS.OVERLORD.trait.v[0] - 1; g.fire('a', { direction: g.m.tank('a')!.dir, power: 40 });
    const [p, q, ...more] = g.of('projectile:spawn'); expect(more).toEqual([]); expect(q.path.slice(0, 40)).toEqual(p.path.slice(0, 40)); expect(q.at).toBeGreaterThan(p.at); expect(g.m.tank('a')!.stats.shots).toBe(TANKS.OVERLORD.trait.v[0]);
    expect(spawned('CLUSTER_BOMB', 'bomblet').n).toBe(7);
    expect(spawned('AIR_STRIKE', 'bomb').n).toBe(8);
    expect(spawned('METEOR', 'meteor').n).toBe(6);
    expect(spawned('LIGHTNING', '').g.of('fx:strike')).toHaveLength(5);
  });
  it('angle, force and wind alone decide the flight: every shell and every tank, upgraded or not, comes down in the same place', () => {
    const flight = (type: PlayerSetup['type'], weaponId: WeaponId, up: Partial<PlayerSetup> = {}) => {
      const g = game([setup('a', 0, { type, ...up }), setup('b', 1)], { map: 'DESERT_WAR', seed: 5 }); g.until('a'); const a = g.m.tank('a')!; a.ammo[weaponId] = 1; g.m.round = 6; g.m.env.wind = 3;
      g.fire('a', { weaponId, direction: a.dir, angle: 57, power: 58 }); return g.of('projectile:spawn')[0].path.slice(0, 130);
    };
    const same = flight('RANGER', 'STANDARD'); expect(same.length).toBeGreaterThan(80);
    for (const w of WEAPON_IDS) { const p = flight('RANGER', w, { shells: { [w]: 10 }, power: 1.5 }), n = Math.min(p.length, same.length) - 4; expect(p.slice(0, n), w).toEqual(same.slice(0, n)); }
    for (const k of TANK_IDS) expect(flight(k, 'STANDARD'), k).toEqual(same);
  });
  it('drill tunnels before exploding, bounce reflects at most 3 times', () => {
    const d = spawned('DRILL', 'drill').g;
    expect(d.of('projectile:drill')).toHaveLength(1);
    expect(d.of('terrain:destroy').filter((e) => e.op.k === 'dig').length).toBeGreaterThan(0);
    const b = spawned('BOUNCE', 'bounce').g.of('projectile:bounce');
    expect(b.length).toBeGreaterThan(0);
    expect(b.length).toBeLessThanOrEqual(3);
  });
  it('black hole drags tanks towards its centre', () => {
    const g = game(); g.until('a');
    const b = g.m.tank('b')!;
    const spot = { x: b.x - 170, y: b.y };
    const r = new Resolver(g.m, g.m.tank('a')!, WEAPONS.BLACK_HOLE);
    r.impact([WEAPONS.BLACK_HOLE.impact[0]], { ...spot, vx: 0, vy: 1, direct: null, critical: false, projectile: 0 });
    const x0 = b.x; r.run();
    expect(b.x).toBeLessThan(x0 - 60);
  });
});

describe('status effects and zones', () => {
  const hit = (weaponId: WeaponId) => {
    const g = game(); g.until('a');
    const b = g.m.tank('b')!, a = g.m.tank('a')!;
    const r = new Resolver(g.m, a, WEAPONS[weaponId]);
    r.impact(WEAPONS[weaponId].impact, { x: b.x + 30, y: b.y - 5, vx: 0, vy: 100, direct: null, critical: false, projectile: 0 });
    r.run();
    return { g, b, a };
  };
  it('ice blocks movement for one turn but not firing', () => {
    const { g } = hit('ICE');
    g.act('a', { type: 'SKIP' });
    expect(g.act('b', { type: 'MOVE', direction: 1, steps: 3 })).toEqual({ ok: false, error: 'FROZEN' });
    expect(g.fire('b')).toEqual({ ok: true });
    g.settle(); g.until('b');
    expect(g.act('b', { type: 'MOVE', direction: 1, steps: 3 })).not.toEqual({ ok: false, error: 'FROZEN' });
  });
  it('EMP jams skills for two turns', () => {
    const { g } = hit('EMP');
    for (let i = 0; i < 2; i++) { g.act('a', { type: 'SKIP' }); expect(g.act('b', { type: 'ITEM', itemId: 'SHIELD' })).toEqual({ ok: false, error: 'SKILL_JAMMED' }); g.act('b', { type: 'SKIP' }); }
    g.act('a', { type: 'SKIP' });
    expect(g.act('b', { type: 'ITEM', itemId: 'SHIELD' })).toEqual({ ok: true });
  });
  it('napalm burns every round for three rounds', () => {
    const { g } = hit('NAPALM');
    expect(g.m.zones).toHaveLength(1);
    for (let i = 0; i < 12; i++) g.act(g.m.current!.id, { type: 'SKIP' });
    expect(g.of('tank:damage').filter((e) => e.tag === 'burn').length).toBeGreaterThanOrEqual(2);
    expect(g.m.zones).toHaveLength(0);
  });
  it('what a team carries stays its own secret', () => {
    const g = game(); g.until('a'); const see = (team: number) => redactSnapshot(g.m.snapshot(0), team).tanks.find((t) => t.id === 'a')!;
    expect(see(1).items).toEqual({}); expect(see(1).ammo).toEqual({}); expect(see(0).items).toEqual(g.m.tank('a')!.items); const e = { type: 'crate:pickup', id: 1, tankId: 'a', weapons: ['HEAVY'], seq: 1, at: 1 } as GameEvent; expect(redactEvent(e, 1, g.m.tanks)).toMatchObject({ weapons: undefined }); expect(redactEvent(e, 0, g.m.tanks)).toBe(e);
  });
});

describe('items', () => {
  it('one per turn, consumed, validated', () => {
    const kit = { loadout: ['SHIELD', 'TELEPORT'] as ItemId[] }, g = game([setup('a', 0, kit), setup('b', 1, kit)]), id = g.m.current!.id, t = g.m.tank(id)!;
    expect(g.act(id, { type: 'ITEM', itemId: 'LASER' })).toEqual({ ok: false, error: 'NO_ITEM' });
    expect(g.act(id, { type: 'ITEM', itemId: 'NUKE' })).toEqual({ ok: false, error: 'NO_ITEM' });
    expect(g.act(id, { type: 'ITEM', itemId: 'SHIELD' })).toEqual({ ok: true });
    expect(t.shield).toBe(250);
    expect(g.act(id, { type: 'ITEM', itemId: 'TELEPORT', x: 1100 })).toEqual({ ok: false, error: 'ITEM_USED' });
    for (let i = 1; i < ITEMS.SHIELD.uses; i++) { g.act(id, { type: 'SKIP' }); g.until(id); expect(g.act(id, { type: 'ITEM', itemId: 'SHIELD' })).toEqual({ ok: true }); }
    g.act(id, { type: 'SKIP' }); g.until(id);
    expect(g.act(id, { type: 'ITEM', itemId: 'SHIELD' })).toEqual({ ok: false, error: 'NO_ITEM' });
    expect(g.act(id, { type: 'ITEM', itemId: 'TELEPORT', x: 1100 })).toEqual({ ok: true });
    expect(Math.abs(t.x - 1100)).toBeLessThan(260);
  });
});

describe('what works really works', () => {
  const dealt = (o: Partial<PlayerSetup>, before?: (g: ReturnType<typeof game>) => void) => {
    const g = game([setup('a', 0, o), setup('b', 1, { type: 'TITAN' })]); g.until('a'); before?.(g); const a = g.m.tank('a')!, b = g.m.tank('b')!; b.hp = b.maxHp = 9000;
    let best = 0; for (let p = 40; p < 75 && !best; p++) { const r = previewShot(g.m.terrain, { ...a, angle: 55, power: p, dir: a.dir, spec: WEAPONS.STANDARD.projectile }, g.m.env, [tankCircle(b.x, b.y, TANK_HIT_RADIUS)]); if (r.hit === 0) best = p; }
    expect(best).toBeGreaterThan(0); g.fire('a', { angle: 55, power: best, direction: a.dir }); g.settle(); return { dmg: 9000 - b.hp, g, a };
  };
  const plain = dealt({}).dmg;
  it('gun and shell upgrades hit harder', () => {
    expect(plain).toBeGreaterThan(200);
    expect(dealt({ power: 1.2 }).dmg).toBeCloseTo(plain * 1.2, -1);
    expect(dealt({ shells: { STANDARD: 5 } }).dmg).toBeCloseTo(plain * 1.3, -1);
  });
  /** `a` presses a skill; what happened, once it is all over */
  const used = (itemId: ItemId, o: { x?: (b: { x: number }) => number; a?: Partial<PlayerSetup>; before?: (g: ReturnType<typeof game>) => void } = {}) => {
    const g = game([setup('a', 0, { loadout: [itemId], ...o.a }), setup('b', 1, { type: 'TITAN' })]); g.until('a'); o.before?.(g); const a = g.m.tank('a')!, b = g.m.tank('b')!, h = { a: a.hp, b: b.hp }, r = g.act('a', { type: 'ITEM', itemId, x: o.x?.(b) }); expect(r).toEqual({ ok: true });
    return { g, a, b, lost: h.b - b.hp, won: a.hp - h.a, left: a.items[itemId] };
  };
  /** the same shot of `a` with a skill in it or without: right on `b`, or nowhere near */
  const shot = (itemId: ItemId | null, o: { miss?: boolean; bhp?: number; a?: Partial<PlayerSetup> } = {}) => {
    const g = game([setup('a', 0, { loadout: [itemId ?? 'SHIELD'], ...o.a }), setup('b', 1, { type: 'TITAN' })]); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!; a.hp = 400; if (o.bhp) b.hp = o.bhp; const before = b.hp;
    if (itemId) { expect(g.act('a', { type: 'ITEM', itemId })).toEqual({ ok: true }); expect([a.hp, b.hp, b.statuses.length, a.items[itemId]]).toEqual([400, before, 0, ITEMS[itemId].uses]); /* the press alone does nothing */ }
    let best = 0; for (let p = 40; p < 75 && !best; p++) { const r = previewShot(g.m.terrain, { ...a, angle: 55, power: p, dir: a.dir, spec: WEAPONS.STANDARD.projectile }, g.m.env, [tankCircle(b.x, b.y, TANK_HIT_RADIUS)]); if (r.hit === 0) best = p; } expect(best).toBeGreaterThan(0);
    expect(g.fire('a', { angle: 55, power: o.miss ? 15 : best, direction: a.dir })).toEqual({ ok: true });
    return { g, a, b, lost: before - b.hp, won: a.hp - 400, left: itemId ? a.items[itemId]! : 0 };
  };
  const RIDES = (Object.keys(ITEMS) as ItemId[]).filter((i) => ITEMS[i].rides), thick = 1 - TANKS.TITAN.armor;
  it('attack skills and the freeze go with the shell and work only on whom it hits', () => {
    expect(RIDES).toEqual(['MISSILE', 'LASER', 'BURN', 'DRAIN', 'FREEZE']); const bare = shot(null);
    expect(bare.lost).toBeGreaterThan(200); expect(bare.won).toBe(0);
    for (const id of RIDES) { const s = shot(id); expect(s.g.of('item:hit')).toMatchObject([{ tankId: 'a', itemId: id, target: 'b' }]); expect(s.g.of('item:miss')).toHaveLength(0); expect(s.left).toBe(ITEMS[id].uses - 1); expect(s.lost).toBeGreaterThan(bare.lost + 50); expect(s.g.of('projectile:spawn')[0].skill).toBe(id); }
    const m = shot('MISSILE'); expect(m.g.of('projectile:spawn').map((e) => e.visual)).toEqual(['shell', 'rocket', 'rocket', 'rocket']); expect(m.lost - bare.lost).toBeCloseTo(SKILL.missile * SKILL.missiles * thick, -1);
    expect(shot('LASER').g.of('terrain:destroy').length).toBe(bare.g.of('terrain:destroy').length + 1);
    const d = shot('DRAIN'); expect(d.won).toBe(d.lost - bare.lost); expect(d.won).toBe(Math.round(SKILL.drain * thick));
    const f = shot('BURN'); expect(f.g.m.zones).toHaveLength(1); expect(f.g.m.zones[0].damage).toBe(SKILL.fire); const hp = f.b.hp; f.g.settle(); expect(f.g.m.current!.id).toBe('b'); expect(f.b.hp).toBeLessThan(hp - 60);
  });
  it('a miss wastes the skill and gives nothing', () => {
    for (const id of RIDES) { const s = shot(id, { miss: true }); expect(s.lost).toBe(0); expect(s.won).toBeLessThanOrEqual(0); expect(s.b.statuses).toEqual([]); expect(s.g.m.zones).toHaveLength(0); expect(s.left).toBe(ITEMS[id].uses - 1); expect(s.g.of('item:hit')).toHaveLength(0); expect(s.g.of('item:miss')).toMatchObject([{ tankId: 'a', itemId: id }]); }
  });
  it('a loaded skill can be taken out again, is replaced by the other one, and costs nothing without a shot', () => {
    const g = game([setup('a', 0, { loadout: ['DRAIN', 'MISSILE'] }), setup('b', 1)]); g.until('a'); const a = g.m.tank('a')!, press = (itemId: ItemId) => { expect(g.act('a', { type: 'ITEM', itemId })).toEqual({ ok: true }); return g.m.armed; };
    expect(press('DRAIN')).toBe('DRAIN'); expect(g.m.snapshot(0).armed).toBe('DRAIN'); expect(press('DRAIN')).toBe(null); expect(press('DRAIN')).toBe('DRAIN'); expect(press('MISSILE')).toBe('MISSILE');
    g.act('a', { type: 'SKIP' }); expect(g.m.armed).toBe(null); expect(a.items).toEqual({ DRAIN: 2, MISSILE: 2 }); g.until('a'); press('DRAIN'); expect(g.act('a', { type: 'FLY', angle: 60, power: 30, direction: 1 })).toEqual({ ok: true }); g.settle(); expect(a.items.DRAIN).toBe(2); expect(g.m.armed).toBe(null);
  });
  it('one shot sets a skill off once, however many shells it has', () => {
    for (const w of ['TRIPLE', 'CLUSTER_BOMB'] as WeaponId[]) { const g = game([setup('a', 0, { loadout: ['DRAIN'] }), setup('b', 1, { type: 'TITAN' })]); const a = g.m.tank('a')!, b = g.m.tank('b')!; b.hp = b.maxHp = 9000; a.hp = 300; const r = new Resolver(g.m, a, WEAPONS[w]); r.load('DRAIN', 1); for (let i = 0; i < 3; i++) r.impact(WEAPONS[w].impact, { x: b.x, y: b.y - 15, vx: 0, vy: 100, direct: b, critical: false, projectile: 0 }); r.run(); expect(r.events.filter((e) => e.body.type === 'item:hit')).toHaveLength(1); expect(a.hp - 300).toBe(Math.round(SKILL.drain * thick)); }
  });
  it('neither the level nor the kind of the shell makes a skill stronger, the gun does', () => {
    const drain = (a: Partial<PlayerSetup>) => shot('DRAIN', { a: { loadout: ['DRAIN'], ...a } }).won, plain = drain({}); expect(drain({ shells: { STANDARD: 5 } })).toBe(plain); expect(drain({ power: 1.2 })).toBeCloseTo(plain * 1.2, -1);
  });
  it('repair and shield work at once and leave the shot of the turn', () => {
    const r = used('REPAIR', { before: (g) => { g.m.tank('a')!.hp = 400; } }); expect(r.won).toBe(300); const s = used('SHIELD'); expect(s.a.shield).toBe(250); for (const u of [r, s]) { expect(u.left).toBe(1); expect(u.g.fire('a')).toEqual({ ok: true }); }
  });
  it('a frozen tank loses exactly one turn, whatever it tries', () => {
    const { g, b } = shot('FREEZE'); expect(b.statuses).toEqual([{ kind: 'iced', turns: 1 }]);
    g.settle(); expect(g.m.current!.id).toBe('b'); expect(g.fire('b')).toEqual({ ok: false, error: 'FROZEN' }); g.wait(1500); expect(g.m.current!.id).toBe('b'); g.wait(900); expect(g.m.current!.id).toBe('a'); expect(b.statuses).toEqual([]);
    expect(g.act('a', { type: 'ITEM', itemId: 'FREEZE' })).toEqual({ ok: false, error: 'NO_ITEM' }); g.act('a', { type: 'SKIP' }); expect(g.fire('b')).toEqual({ ok: true });
  });
  it('a skill can win the battle, and drains also when the shell alone was enough', () => {
    const bare = shot(null).lost, m = shot('MISSILE', { bhp: bare + 40 }); expect(m.b.alive).toBe(false); m.g.settle(); expect(m.g.m.result).toMatchObject({ winner: 0 });
    const d = shot('DRAIN', { bhp: 20 }); expect(d.b.alive).toBe(false); expect(d.won).toBe(SKILL.drain); expect(d.g.of('item:hit')).toHaveLength(1);
  });
  it('a skill that cannot work is refused and kept', () => {
    const g = game([setup('a', 0, { loadout: ['TELEPORT', 'REPAIR'] }), setup('b', 1)]); g.until('a'); expect(g.act('a', { type: 'ITEM', itemId: 'TELEPORT' })).toEqual({ ok: false, error: 'BAD_TARGET' }); expect(g.act('a', { type: 'ITEM', itemId: 'REPAIR' })).toEqual({ ok: false, error: 'BAD_TARGET' }); expect(g.m.tank('a')!.items).toEqual({ TELEPORT: ITEMS.TELEPORT.uses, REPAIR: ITEMS.REPAIR.uses });
  });
  const hitBy = (type: TankTypeId, talents: TalentId[] = [], target: Partial<PlayerSetup> = {}, hp?: number) => { const g = game([setup('a', 0, { type, talents }), setup('b', 1, target)]); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!; a.hp = 500; if (hp) b.hp = hp; const h0 = b.hp, r = new Resolver(g.m, a, WEAPONS.STANDARD); r.impact(WEAPONS.STANDARD.impact, { x: b.x, y: b.y - 15, vx: 0, vy: 100, direct: b, critical: false, projectile: 0 }); r.run(); return { lost: h0 - b.hp, healed: a.hp - 500, fire: g.m.zones.length }; };
  it('every tank has something only it does, and level 10 makes it stronger', () => {
    const plain = hitBy('FALCON').lost, more = (t: TankTypeId, m = false) => hitBy(t, m ? ['MASTER'] : []);
    for (const m of [false, true]) { const v = (t: TankTypeId) => TANKS[t].trait.v[+m]; expect(more('RANGER', m).lost).toBeCloseTo(plain * (1 + v('RANGER') / 100), -1); expect(more('THUNDER', m).lost).toBe(plain + Math.round(v('THUNDER') * 0.92)); expect(more('PHANTOM', m).healed).toBe(Math.round((plain * v('PHANTOM')) / 100)); expect(more('INFERNO', m).fire).toBe(1); }
    const thick = (hp: number) => hitBy('FALCON', [], { type: 'TITAN' }, hp).lost; expect(thick(500)).toBeCloseTo(thick(TANKS.TITAN.hp) * (1 - TANKS.TITAN.trait.v[0] / 100), -1);
  });
  it('the tanks that are for sale do what their text says', () => {
    const plain = hitBy('FALCON').lost;
    for (const m of [false, true]) {
      const t: TalentId[] = m ? ['MASTER'] : [], v = (id: TankTypeId) => TANKS[id].trait.v[+m];
      expect(hitBy('SABER', t).lost).toBe(plain); expect(hitBy('SABER', t, {}, 450).lost).toBeCloseTo(hitBy('FALCON', [], {}, 450).lost * (1 + v('SABER') / 100), -1);
      expect(hitBy('VIPER', t).fire).toBe(1); expect(hitBy('FALCON', [], { type: 'MAMMOTH', talents: t }).lost).toBe(hitBy('FALCON', [], { type: 'MAMMOTH', talents: [] }).lost + TANKS.MAMMOTH.trait.v[0] - v('MAMMOTH'));
      const g = game([setup('a', 0, { type: 'GLACIER', talents: t }), setup('b', 1)]); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!;
      const hit = () => { const h = b.hp, r = new Resolver(g.m, a, WEAPONS.STANDARD); r.impact(WEAPONS.STANDARD.impact, { x: b.x, y: b.y - 15, vx: 0, vy: 100, direct: b, critical: false, projectile: 0 }); r.run(); return h - b.hp; };
      expect(hit()).toBe(plain); expect(b.statuses.some((q) => q.kind === 'frozen')).toBe(true); expect(hit()).toBeCloseTo(plain * (1 + v('GLACIER') / 100), -1);
    }
  });
  it('phoenix gets up once, and only once', () => {
    const g = game([setup('a', 0), setup('b', 1, { type: 'PHOENIX' })]); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!, kill = () => { const r = new Resolver(g.m, a, WEAPONS.STANDARD); r.damage(b, 5000, flatDamage); r.run(); };
    kill(); expect(b.alive).toBe(true); expect(b.hp).toBe(Math.round(b.maxHp * 0.3)); expect(b.reborn).toBe(true); expect(a.stats.kills).toBe(0); kill(); expect(b.alive).toBe(false); expect(a.stats.kills).toBe(1);
    const q = game([setup('a', 0), setup('b', 1, { type: 'PHOENIX' })]); q.m.forfeit('b', q.now); expect(q.m.result?.winner).toBe(0);
  });
  it('overlord fires every fourth shot twice', () => {
    const g = game([setup('a', 0, { type: 'OVERLORD' }), setup('b', 1)]), n: number[] = [];
    for (let i = 0; i < 5; i++) { g.until('a'); const had = g.of('projectile:spawn').length; g.m.tank('a')!.hp = 1050; g.fire('a', { angle: 88, power: 15 }); n.push(g.of('projectile:spawn').length - had); g.settle(); }
    expect(n).toEqual([1, 1, 1, 2, 1]);
  });
  it('a coin hunt ends after its shots, or as soon as every target is gone', () => {
    const vans = [0, 1].map((i) => setup(`t${i}`, 1, { bot: 'dummy' })), make = () => { const g = game([setup('a', 0), ...vans], { hunt: { shots: 3, level: 1 } }); g.until('a'); return g; };
    const g = make(); for (let i = 0; i < 3; i++) { expect(g.m.phase).toBe('aiming'); g.act('a', { type: 'SKIP' }); g.settle(); } expect(g.m.phase).toBe('ended'); expect(g.m.result!.winner).toBeNull();
    const c = make(); for (const t of c.m.tanks) if (t.bot) t.hp = 1; const r = new Resolver(c.m, c.m.tank('a')!, WEAPONS.STANDARD); for (const t of c.m.tanks) if (t.bot) r.damage(t, 50, flatDamage); r.run(); c.act('a', { type: 'SKIP' }); c.settle(); c.wait(3000); expect(c.m.result?.winner).toBe(0);
  });
  it('talents of the upgrade path work from the first turn', () => {
    const g = game([setup('a', 0, { talents: ['FUEL', 'GUARD', 'STOCK', 'KIT'] }), setup('b', 1)]); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!;
    expect(a.fuel).toBe(b.fuel + TALENT.fuel); expect(a.shield).toBe(a.maxHp * TALENT.guard); expect(a.ammo.HEAVY).toBe(b.ammo.HEAVY + 1); expect(a.ammo.NUKE).toBe(b.ammo.NUKE); expect(a.items.SHIELD).toBe(b.items.SHIELD! + 1);
  });
  it('the nuke is the strongest single hit, yet kills no healthy tank and does not dwarf the rest', () => {
    const sum = (w: WeaponId) => WEAPONS[w].damage; for (const t of TANK_IDS) expect(sum('NUKE') * (1 - TANKS[t].armor)).toBeLessThan(TANKS[t].hp * 0.75);
    for (const w of WEAPON_IDS) if (WEAPONS[w].ammo > 0 && WEAPONS[w].impact[0].type === 'explode' && !WEAPONS[w].count) { const d = WEAPONS[w].impact[0] as { damage: number }, zone = WEAPONS[w].impact.find((i) => i.type === 'zone') as { damage: number } | undefined; expect(d.damage + (zone?.damage ?? 0) + (w === 'CLUSTER_BOMB' ? 6 * 42 : 0), w).toBeGreaterThan(WEAPONS.STANDARD.damage * 1.1); expect(sum('NUKE') / d.damage, w).toBeLessThan(2.9); }
  });
});

describe('terrain and falling', () => {
  it('a tank falls when the ground under it is removed and takes fall damage', () => {
    const g = game(), t = g.m.tank('b')!, y0 = t.y;
    const r = new Resolver(g.m, g.m.tank('a')!, WEAPONS.STANDARD);
    for (let i = 0; i < 6; i++) r.carve({ x: t.x, y: y0 + 30 + i * 45, r: 55 });
    r.run();
    expect(t.y).toBeGreaterThan(y0 + 150);
    expect(g.m.terrain.solid(t.x, t.y - 5)).toBe(false);
    expect(t.hp).toBeLessThan(1000);
  });
  it('dropping into the hazard eliminates the tank and ends the match', () => {
    const g = game(); g.until('a');
    const t = g.m.tank('b')!;
    const r = new Resolver(g.m, g.m.tank('a')!, WEAPONS.STANDARD);
    for (let y = t.y; y < 1300; y += 40) r.carve({ x: t.x, y, r: 60 });
    r.run();
    expect(t.alive).toBe(false);
    g.act('a', { type: 'SKIP' });
    expect(g.m.phase).toBe('ended');
    expect(g.m.result!.winner).toBe(0);
  });
});

describe('win condition and determinism', () => {
  it('forfeit after 60 s offline, not before', () => {
    const g = game(); g.m.setConnected('b', false, g.now);
    g.wait(55000); expect(g.m.phase).not.toBe('ended');
    g.wait(6000); expect(g.m.result!.winner).toBe(0);
    const h = game(); h.m.setConnected('b', false, h.now); h.wait(30000); h.m.setConnected('b', true, h.now); h.wait(40000);
    expect(h.m.phase).not.toBe('ended');
  });
  const play = (map: (typeof MAP_IDS)[number], level: 'easy' | 'normal' | 'hard' | 'expert', seed: number, n = 2) => {
    const g = game(Array.from({ length: n }, (_, i) => setup(`p${i}`, n === 2 ? i : i % 2, { bot: level, type: TANK_IDS[(i + seed) % 6] })), { map, seed, crates: true, mode: n === 2 ? '1v1' : '4v4' });
    for (let i = 0; i < 60000 && g.m.phase !== 'ended'; i++) g.wait(50);
    return g;
  };
  it.each(MAP_IDS)('bots finish a full match on %s without breaking the state', (map) => {
    const g = play(map, 'hard', 11);
    expect(g.m.phase).toBe('ended');
    for (const t of g.m.tanks) { expect(Number.isFinite(t.x + t.y + t.hp)).toBe(true); expect(t.hp).toBeGreaterThanOrEqual(0); expect(t.fuel).toBeGreaterThanOrEqual(0); }
    for (const t of g.m.tanks) for (const w of WEAPON_IDS) if (WEAPONS[w].ammo > 0) expect(t.ammo[w]).toBeGreaterThanOrEqual(0);
  });
  it('same seed and actions give byte-identical event logs', () => {
    const a = play('FROZEN_MOUNTAIN', 'normal', 5), b = play('FROZEN_MOUNTAIN', 'normal', 5);
    expect(a.events).toEqual(b.events);
    expect(a.m.terrain.checksum()).toBe(b.m.terrain.checksum());
  });
  it('8 bots finish a 4v4', () => expect(play('DESTROYED_CITY', 'hard', 3, 8).m.phase).toBe('ended'));
  it('expert out-shoots easy', () => {
    const acc = (l: 'easy' | 'expert') => { let h = 0, s = 0; for (const seed of [1, 2, 3, 4]) for (const p of play('GREEN_VALLEY', l, seed).m.result!.players) { h += p.hits; s += p.shots; } return h / s; };
    const e = acc('easy'), x = acc('expert');
    console.log('accuracy easy', e.toFixed(2), 'expert', x.toFixed(2));
    expect(x).toBeGreaterThan(e + 0.15);
  });
});

describe('pace', () => {
  const hit = (id: WeaponId, type: PlayerSetup['type'], off = 0) => { const g = game([setup('a', 0), setup('b', 1, { type })]), t = g.m.tank('b')!, r = new Resolver(g.m, g.m.tank('a')!, WEAPONS[id]); let n = 0; while (t.alive && n < 30) { n++; r.explode(t.x + off, t.y - 15, { damage: WEAPONS[id].damage, radius: 70, crater: 0, knockback: 0 }, off ? null : { x: t.x, y: t.y, vx: 0, vy: 1, direct: t, critical: false, projectile: 0 }); } return n; };
  it.each(TANK_IDS)('%s dies after 4 to 6 direct standard shells and at most 9 near misses', (type) => {
    expect(hit('STANDARD', type)).toBeGreaterThanOrEqual(4); expect(hit('STANDARD', type)).toBeLessThanOrEqual(6); expect(hit('STANDARD', type, 55)).toBeLessThanOrEqual(9);
  });
  it('no weapon available in round 1 kills a healthy tank in one shot', () => {
    const worst: Record<string, number> = {};
    for (const id of WEAPON_IDS) if (!WEAPONS[id].unlockRound) for (const type of ['FALCON', 'RANGER'] as const) for (const off of [0, 25]) {
      const g = game([setup('a', 0), setup('b', 1, { type })]), t = g.m.tank('b')!, r = new Resolver(g.m, g.m.tank('a')!, WEAPONS[id]), hp = t.hp;
      Object.assign(t, g.m.findSpot(t.x - 250, t)); r.impact(WEAPONS[id].impact, { x: t.x + off, y: t.y - 4, vx: 100, vy: 300, direct: off ? null : t, critical: false, projectile: 0 }); r.run();
      worst[id] = Math.max(worst[id] ?? 0, Math.round(((hp - t.hp) / hp) * 100));
    }
    console.log('worst single-shot loss, % of health', JSON.stringify(worst));
    for (const [id, v] of Object.entries(worst)) expect(v, id).toBeLessThan(80);
  });
  it.each(MAP_IDS)('%s: wind holds for a round, drifts slowly and never flips hard', (map) => {
    const g = game(undefined, { map }), byRound = new Map<number, Set<number>>();
    for (let i = 0; i < 60 && g.m.phase !== 'ended'; i++) g.act(g.m.current!.id, { type: 'SKIP' }), g.settle(), g.wait(1000);
    for (const e of g.of('turn:start')) byRound.set(e.round, (byRound.get(e.round) ?? new Set()).add(e.wind));
    const w = [...byRound.values()].map((s) => { expect(s.size).toBe(1); return [...s][0]; });
    expect(w.length).toBeGreaterThan(10);
    for (let i = 1; i < w.length; i++) expect(Math.abs(w[i] - w[i - 1])).toBeLessThanOrEqual(0.71);
  });
});

describe('fair openings', () => {
  // seen in a real online match: the first heavy shell pushed a full-health tank off the island
  it.each(MAP_IDS)('%s: one heavy shell never throws a healthy tank off the map from its spawn', (map) => {
    const lost: string[] = [];
    for (const n of [2, 8]) for (let seed = 1; seed <= 5; seed++) for (const off of [18, 40]) for (const side of [0, 1]) {
      const g = game(Array.from({ length: n }, (_, i) => setup(`p${i}`, i % 2, { type: 'FALCON' })), { map, seed: seed * 7919, mode: n === 2 ? '1v1' : 'ffa' }), by = [...g.m.tanks].sort((a, b) => a.x - b.x), t = side ? by[n - 1] : by[0], r = new Resolver(g.m, by[side ? 0 : n - 1], WEAPONS.HEAVY);
      r.impact(WEAPONS.HEAVY.impact, { x: t.x + (side ? -off : off), y: t.y, vx: 0, vy: 1, direct: null, critical: false, projectile: 0 }); r.run(); if (!t.alive) lost.push(`${n}p seed ${seed} side ${side} off ${off}`);
    }
    expect(lost).toEqual([]);
  }, 60000);
});

describe('fly', () => {
  const fly = (g: ReturnType<typeof game>, o = {}) => g.act('a', { type: 'FLY', angle: 60, power: 45, direction: 1, ...o });
  it('carries the tank to the place where a standard shell would land and uses up the shot', () => {
    const g = game(); g.until('a'); const t = g.m.tank('a')!, x = t.x, hp = t.hp;
    expect(fly(g)).toEqual({ ok: true });
    expect(g.fire('a')).toMatchObject({ error: 'ALREADY_FIRED' });
    const path = g.of('projectile:spawn').at(-1)!.path, land = g.of('tank:land').at(-1)!;
    expect(Math.abs(land.x - path.at(-2)!)).toBeLessThan(60);
    g.settle();
    expect(Math.abs(t.x - x)).toBeGreaterThan(150); expect(t.alive).toBe(true); expect(t.hp).toBeGreaterThan(hp - 60);
    expect(g.of('terrain:destroy')).toHaveLength(0);
  });
  it('recharges for two of its own turns', () => {
    const g = game(); g.until('a'); fly(g); g.settle();
    for (let i = 0; i < 2; i++) { g.until('b'); g.until('a'); expect(fly(g)).toMatchObject({ error: 'FLY_COOLDOWN' }); }
    g.until('b'); g.until('a'); expect(fly(g)).toEqual({ ok: true });
  });
  it('keeps the tank where it was when the glider finds no ground', () => {
    const g = game(); g.until('a'); const t = g.m.tank('a')!, x = t.x;
    fly(g, { angle: 45, power: 100, direction: -1 }); g.settle();
    expect(t.x).toBe(x); expect(t.alive).toBe(true);
  });
  it('comes down beside a tank it hits, never inside it, and always at the same place', () => {
    let hit = 0;
    for (const map of MAP_IDS) for (const angle of [45, 65]) for (const off of [-30, -12, 0, 12, 30]) {
      const run = () => {
        const free = game(undefined, { map, seed: 7 }); free.until('a'); fly(free, { angle }); const at = free.of('tank:land').at(-1); if (!at) return null;
        const g = game(undefined, { map, seed: 7 }); g.until('a'); const a = g.m.tank('a')!, b = g.m.tank('b')!, spot = g.m.findSpot(at.x + off, a); if (!spot || Math.abs(spot.x - at.x) > 45) return null;
        Object.assign(b, spot); const was = { x: b.x, hp: b.hp }; fly(g, { angle }); g.settle(); const land = g.of('tank:land').at(-1); if (!land) return null;
        return { a: [a.x, a.y], alive: a.alive, b: [b.x, b.y], moved: b.x - was.x, hurt: was.hp - b.hp, land: [land.x, land.y], solid: g.m.terrain.solid(a.x, a.y - 20) };
      };
      const r = run(); if (!r) continue; hit++;
      expect(run()).toEqual(r);
      expect(Math.abs(r.a[0] - r.b[0]) >= TANK_HIT_RADIUS * 2 || Math.abs(r.a[1] - r.b[1]) >= 60, `${map} ${angle} ${off} ${JSON.stringify(r)}`).toBe(true);
      expect(r).toMatchObject({ alive: true, moved: 0, hurt: 0, solid: false });
    }
    expect(hit).toBeGreaterThan(20);
  });
  it('never leaves a tank inside the ground, on any map', () => {
    for (const map of MAP_IDS) for (const power of [25, 50, 75]) for (const angle of [30, 65]) {
      const g = game(undefined, { map, seed: 7 }); g.until('a'); const t = g.m.tank('a')!; fly(g, { power, angle }); g.settle();
      if (t.alive) expect(g.m.terrain.solid(t.x, t.y - 20), `${map} ${angle} ${power}`).toBe(false);
    }
  });
});

describe('stages', () => {
  it('the player opens stages 1 to 3', () => { for (const stage of [1, 2, 3]) for (let i = 0; i < 6; i++) { const g = game([setup('a', 0), setup('b', 1, { bot: 'easy', stage })], { stage, seed: 40 + i }); expect(g.m.current?.id, `${stage} ${i}`).toBe('a'); } });
  it('a plan worked out in pieces is the plan worked out at once', () => {
    const make = () => game([setup('a', 0), setup('b', 1, { bot: 'hard', stage: 12 })], { stage: 12, seed: 77 }).m, p = make(), q = make(), one = new AiBrain('hard', 5, 12), two = new AiBrain('hard', 5, 12), all = two.planning(q, q.tank('b')!); let n = 0, r = all.next();
    for (; !r.done; r = all.next()) n++;
    expect(n).toBeGreaterThan(15); expect(r.value).toEqual(one.plan(p, p.tank('b')!)); expect(two.save()).toEqual(one.save());
  });
  it('a boss climbs out of the hazard, others are lost there', () => {
    for (const boss of [true, false]) {
      const { m } = game([setup('a', 0), setup('b', 1, { bot: 'hard', stage: 5, boss })], { stage: 5 }), b = m.tank('b')!; expect(!!b.boss).toBe(boss); expect(!!m.rescue(b)).toBe(boss);
    }
  });
  /** share of duels the stage bot wins against the same opponent, on every map and with every tank */
  const wins = (stage: number, tough = 1) => {
    let won = 0, n = 0;
    for (let i = 0; i < 36; i++) {
      const type = TANK_IDS[i % 6], g = game([setup('a', 0, { bot: 'normal', stage: 5, type }), setup('b', 1, { bot: stageLevel(stage), stage, tough, type })], { map: MAP_IDS[(i + Math.floor(i / 6)) % 6], seed: 900 + i, crates: true });
      for (let k = 0; k < 4000 && !g.m.result; k++) g.wait(500);
      n++; won += g.m.result?.winner === 1 ? 1 : 0;
    }
    return won / n;
  };
  it('get harder: a later stage wins more duels against the same opponent', () => {
    // measured over 60 duels each: stage 1 25 %, 3 28 %, 5 52 %, 9 70 %, 14 80 %, 20 85 %, 30 87 %
    const [a, b, c] = [1, 9, 20].map((n) => wins(n, stageTough(n)));
    expect(b).toBeGreaterThan(a + 0.15); expect(c).toBeGreaterThan(a + 0.3);
  }, 60000);
  it('give the enemy more health every time, and nobody else', () => {
    const g = game([setup('a', 0), setup('b', 1, { bot: 'hard', stage: 11, tough: stageTough(11) })]);
    expect(g.m.tank('a')!.maxHp).toBe(TANKS.RANGER.hp); expect(g.m.tank('b')!.hp).toBe(Math.round((TANKS.RANGER.hp * stageTough(11)) / 10) * 10);
    for (let s = 6; s < 45; s++) if (s % 5) expect(stageTough(s)).toBeGreaterThan(stageTough(s - (s === 9 ? 6 : 5)));
    expect(stageTough(10)).toBeGreaterThan(stageTough(11)); // a boss
  });
  it('two skills are the most anybody can bring', () => { expect(LOADOUT_SIZE).toBe(2); });
});
