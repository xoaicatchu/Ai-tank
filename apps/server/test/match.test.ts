import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { boot, duel, loadout, Player, settings, until, wait } from './helpers';

let s: Awaited<ReturnType<typeof boot>>;
beforeAll(async () => { s = await boot(); }); afterAll(() => s.app.close());
/** reaches into the server to shorten a fight; the final blow is still a real shot */
const weaken = (id: string, hp: number) => { const room = (s.hub as unknown as { roomOf(id: string): { match: { match: { tanks: { id: string; hp: number }[] } } } }).roomOf(id); for (const t of room.match.match.tanks) t.hp = hp; };

describe.concurrent('online match', () => {
  it('both clients receive the same shot, the same damage and the same terrain', async () => {
    const { a, b, now } = await duel(s.url); expect(await now.fire({ angle: 88, power: 30, weaponId: 'HEAVY' })).toEqual({ ok: true });
    const turn = now.turn!.turnId; await until(() => a.of('turn:start').some((t) => t.turnId > turn) && b.of('turn:start').some((t) => t.turnId > turn), 25000);
    for (const t of ['weapon:fire', 'projectile:spawn', 'projectile:impact', 'terrain:destroy', 'tank:damage', 'turn:end'] as const) { expect(a.of(t).length, t).toBeGreaterThan(0); if (t !== 'weapon:fire') expect(a.of(t)).toEqual(b.of(t)); }
    const sum = a.of('terrain:checksum').at(-1)!.value; expect(a.terrain()).toBe(sum); expect(b.terrain()).toBe(sum);
    expect(a.of('turn:start').at(-1)!.tankId).not.toBe(now.id);
    const seq = a.events.map((e) => e.seq); expect([...seq].sort((x, y) => x - y)).toEqual(seq);
  });
  it('refuses the wrong player, stale turns, replays, double fire and invented fields', async () => {
    const { now, later } = await duel(s.url);
    expect(await later.fire()).toMatchObject({ error: 'NOT_YOUR_TURN' }); expect(await now.fire({ turnId: 99 })).toMatchObject({ error: 'WRONG_TURN' });
    expect(await now.fire({ angle: 120 })).toMatchObject({ error: 'INVALID' }); expect(await now.fire({ power: 1e9 })).toMatchObject({ error: 'INVALID' }); expect(await now.fire({ weaponId: 'NUCLEAR' })).toMatchObject({ ok: false });
    expect(await now.fire({ matchId: 'other' })).toMatchObject({ error: 'NOT_IN_MATCH' });
    const [x, y] = await Promise.all([now.fire({ actionId: 'same', damage: 99999 }), now.fire({ actionId: 'same' })]); expect([x.ok, y.ok].filter(Boolean)).toHaveLength(1); expect(await now.fire({ actionId: 'other' })).toMatchObject({ ok: false });
    await wait(200); expect(later.of('weapon:fire')).toHaveLength(1);
    expect(await now.ask('tank:move', { matchId: now.snap!.matchId, turnId: now.turn!.turnId, actionId: 'mv', direction: 1, steps: 5 })).toMatchObject({ ok: false }); // no driving after the shot
  });
  it('moves by intent only: the server decides position and fuel', async () => {
    const { now, later } = await duel(s.url), me = now.snap!.tanks.find((t) => t.id === now.id)!; await wait(Math.max(0, now.turn!.at - Date.now() + 50));
    const dir = me.x < now.snap!.width / 2 ? 1 : -1, r = await now.ask('tank:move', { turnId: now.turn!.turnId, actionId: 'm1', direction: dir, steps: 6, x: 9999 }); expect(r).toEqual({ ok: true });
    const m = await until(() => later.of('tank:move')[0]); expect(Math.abs(m.x - me.x)).toBeLessThan(30); expect(m.fuel).toBeLessThan(100);
  });
  it('never sends enemy inventories or the hidden seed', async () => {
    const { a, b } = await duel(s.url), foe = a.snap!.tanks.find((t) => t.id === b.id)!; expect(foe.items).toEqual({}); expect(foe.ammo).toEqual({}); expect(a.snap!.tanks.find((t) => t.id === a.id)!.items).toHaveProperty('REPAIR'); expect(JSON.stringify(a.snap)).not.toMatch(/secret|rng/i);
  });
  it('restores the whole state after a lost connection', async () => {
    const { now, later } = await duel(s.url); await now.fire({ angle: 88, power: 30, weaponId: 'HEAVY' }); await until(() => later.of('terrain:destroy').length); now.sock.disconnect();
    const c = await until(() => later.of('player:connection')[0]); expect(c).toMatchObject({ tankId: now.id, connected: false }); expect(c.graceUntil! - Date.now()).toBeGreaterThan(55_000);
    now.snap = null; await now.open(); expect(await now.ask('match:reconnect', {})).toEqual({ ok: true, active: true }); const snap = await until(() => now.snap);
    expect(snap.carves.length).toBeGreaterThan(0); expect(now.terrain()).toBe(snap.checksum); await until(() => later.of('player:connection').some((e) => e.connected));
    const live = later.of('tank:damage').filter((d) => d.tankId === now.id).at(-1); if (live) expect(snap.tanks.find((t) => t.id === now.id)!.hp).toBe(live.hp);
  });
  it('lets spectators watch without playing', async () => {
    const { now, code } = await duel(s.url), v = await new Player(s.url, 'Xem').login(); expect(await v.ask('room:join', { code, spectate: true, loadout })).toMatchObject({ ok: true }); await until(() => v.snap);
    expect(v.snap!.tanks.every((t) => Object.keys(t.items).length === 0)).toBe(true); await now.fire(); await until(() => v.of('weapon:fire').length);
    expect(await v.ask('weapon:fire', { turnId: now.turn!.turnId, actionId: 'z', angle: 45, power: 50, direction: 1, weaponId: 'STANDARD' })).toMatchObject({ error: 'NOT_IN_MATCH' });
  });
  it.skipIf(!!process.env.TEST_URL)('ends the match, saves it, and serves a replay that rebuilds the same terrain', async () => {
    const { a, b, now, later } = await duel(s.url); weaken(a.id, 40); await now.fire({ angle: 89.5, power: 25 });
    const end = await until(() => a.of('match:end')[0], 25000); expect(end.result.players.find((p) => p.won)!.id).toBe(later.id); expect(b.of('match:end')[0].result).toEqual(end.result);
    await until(() => a.room && !a.room.inMatch); const h = await (async () => { for (let i = 0; i < 40; i++) { const x = (await a.http('/history')).body; if (x.length) return x; await wait(50); } })(); expect(h[0].id).toBe(a.snap!.matchId);
    const r = (await b.http(`/replay/${h[0].id}`)).body; expect(r.events.at(-1).type).toBe('match:end'); expect(r.start.config.seed).toBe(a.snap!.config.seed);
    await b.ask('player:ready', { ready: true }); expect(await a.ask('match:start')).toEqual({ ok: true }); await until(() => a.snap!.matchId !== h[0].id); // rematch in the same room
  });
  it('runs an eight tank free-for-all with bots', async () => {
    const a = await new Player(s.url, 'An').login(); await a.ask('room:create', { settings: { ...settings, mode: 'ffa' }, isPublic: false, loadout });
    for (let i = 0; i < 7; i++) { expect(await a.ask('room:update', { op: 'addBot', level: 'normal' })).toMatchObject({ ok: true }); }
    expect(await a.ask('match:start')).toEqual({ ok: true }); await until(() => a.of('weapon:fire').some((e) => e.tankId !== a.id) || a.turn?.tankId === a.id, 25000); expect(a.snap!.tanks).toHaveLength(8);
  });
});
