import { beforeEach, describe, expect, it } from 'vitest';
import { TANKS, WEAPONS } from '@tl/shared';
import { settle } from '../src/growth';
import { practice, ReplaySession, resume, stageRun, type LocalSession } from '../src/game/session';
import { clean, usePrefs } from '../src/store';

const box = new Map<string, string>();
Object.assign(globalThis, { sessionStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } });
const wait = (s: LocalSession, ok: () => boolean) => { s.update(50); for (let i = 0; i < 20000 && !ok(); i++) s.update(50); expect(ok()).toBe(true); };
const mine = (s: LocalSession) => () => s.match.phase === 'aiming' && s.match.current?.id === 'me';
beforeEach(() => { box.clear(); usePrefs.getState().set({ stage: 1, tank: 'RANGER', loadout: ['REPAIR', 'SHIELD'] }); });

describe('a page that is loaded again', () => {
  it('goes on with the same battle, even right after a shot, and plays on exactly as it would have', async () => {
    const s = stageRun('1v1')(); wait(s, mine(s)); await s.send({ type: 'FIRE', angle: 50, power: 60, direction: 1, weaponId: 'HEAVY' }, s.match.turnId); s.save();
    const b = resume()!.session; expect(b.saved).toBe(true); expect(b.match.save()).toEqual({ ...s.match.save(), resolveEndsAt: b.match.resolveEndsAt }); expect(b.match.terrain.checksum()).toBe(s.match.terrain.checksum());
    for (const x of [s, b]) { wait(x, () => x.match.current?.id === 'bot0' && x.match.phase === 'aiming'); wait(x, mine(x)); }
    expect(b.match.tanks).toEqual(s.match.tanks); expect(b.replay().events.map((e) => e.type)).toEqual(s.replay().events.map((e) => e.type));
  });
  it('is paid once: nothing is left to go on with after the result or after walking out', async () => {
    const s = stageRun('1v1')(); wait(s, mine(s)); s.match.forfeit('bot0', s.now()); expect(box.size).toBe(1); settle(s, s.match.result!); expect(resume()).toBeNull();
    const q = stageRun('1v1')(); wait(q, mine(q)); expect(resume()).not.toBeNull(); q.leave(); expect(resume()).toBeNull();
    box.set('tl-battle', '{"version":"0"}'); expect(resume()).toBeNull(); expect(box.size).toBe(0);
  });
  it('the next battle after it follows the run', () => {
    const s = stageRun('2v2', undefined, 5)(); wait(s, mine(s)); const r = resume()!; expect(r.make(true).config).toMatchObject({ mode: '2v2', stage: 6 });
  });
});
it('targets in practice burn while they stand in fire', async () => {
  usePrefs.getState().set({ tank: 'INFERNO' }); const s = practice('GREEN_VALLEY', 1); wait(s, mine(s)); const m = s.match, d = m.tanks.find((t) => t.bot === 'dummy')!;
  m.zones.push({ id: 99, kind: 'fire', owner: 'me', rounds: 3, damage: 90, points: [{ x: d.x, y: d.y }], r: 30 }); const hp = d.hp;
  await s.send({ type: 'SKIP' }, m.turnId); wait(s, mine(s)); expect(d.hp).toBeLessThan(hp);
});
it('the best player of a battle against bots is one of the winners', () => {
  const s = stageRun('1v1')(); wait(s, mine(s)); s.match.tank('bot0')!.stats.damage = 5000; s.match.tank('me')!.stats.damage = 10; s.match.forfeit('bot0', s.now());
  expect(s.match.result!.players.find((p) => p.mvp)?.id).toBe('me');
});
it('damaged settings go back to their defaults one by one', () => {
  const d = usePrefs.getState(), c = clean({ lang: 'fr', music: 7, name: 5, tank: 'X', coins: 'a', stage: 12, paints: null, loadout: ['SHIELD', 'x', 'SHIELD'], ups: { RANGER: { lv: 99, pick: [1, 'x'] }, FOO: 1 }, shells: { HEAVY: 3, FOO: 2 }, daily: null, gift: 4 }, d);
  expect(c).toMatchObject({ lang: 'vi', music: 1, name: d.name, tank: d.tank, coins: d.coins, stage: 12, loadout: ['SHIELD', 'MISSILE'], ups: { RANGER: { lv: 10, pick: [1, 0] } }, shells: { HEAVY: 3 }, daily: { day: 0, claimed: [] }, gift: { day: 0, row: 0 } });
  for (const t of Object.values(TANKS)) expect(c.paints[t.id]).toMatch(/^#/); expect(Object.keys(c.shells).every((k) => k in WEAPONS)).toBe(true); for (const v of [null, 5, 'x', []]) expect(clean(v, d).name).toBe(d.name);
  expect(clean({ lang: 'en', name: 'Pháo thủ 7048' }, d).name).toBe('Gunner 7048');
});
it('a replay cuts the thinking time from the clock of the turn as well', () => {
  const s = stageRun('1v1')(), at = 1000, turn = (at: number) => ({ type: 'turn:start', at, seq: at, endsAt: at + 25000 }), r = new ReplaySession({ version: '', start: { ...s.snapshot(), serverTime: at }, events: [turn(2000), turn(80000), turn(200000)] } as never);
  for (let i = 0; i < 100; i++) r.update(250); const all = r.drain(); expect(all).toHaveLength(3); for (const e of all) expect((e as { endsAt: number }).endsAt - e.at).toBe(25000);
});
it('the first two stages bring only tanks with little health and nothing that heals', () => {
  for (const tank of ['RANGER', 'FALCON'] as const) for (let i = 0; i < 12; i++) { usePrefs.getState().set({ stage: 1 + (i % 2), tank }); const p = stageRun('1v1')().players[1]; expect(['RANGER', 'FALCON', 'PHANTOM', 'THUNDER']).toContain(p.type); expect(p.loadout.some((x) => ['REPAIR', 'SHIELD', 'SKILL'].includes(x))).toBe(false); }
});
