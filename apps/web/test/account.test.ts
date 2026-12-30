import { beforeEach, describe, expect, it } from 'vitest';
import { HUNT, huntPay, startLevel, TANK_IDS, TANKS, vanPay } from '@tl/shared';
import { buyTank, doubles, myTanks, nextTank, owns, settle, today, upOf } from '../src/growth';
import { hunts, stageRun } from '../src/game/session';
import { clean, fresh, usePrefs } from '../src/store';

// a page with a server that keeps one save and can be told to fail
const box = new Map<string, string>(), page = new Map<string, () => void>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }, document: { hidden: false, addEventListener: (k: string, f: () => void) => void page.set(k, f) }, window: globalThis, addEventListener: () => {} });
const server = { rev: 0, data: null as string | null, down: false, posts: 0 };
globalThis.fetch = (async (_: string, o: RequestInit = {}) => {
  if (server.down) throw new Error('down'); const answer = (status: number, v: unknown) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
  if (o.method !== 'POST') return answer(200, { rev: server.rev, data: server.data });
  const b = JSON.parse(o.body as string); if (b.rev !== server.rev) return answer(409, { error: 'STALE' }); server.posts++; server.data = b.data; return answer(200, { rev: ++server.rev });
}) as typeof fetch;
const { follow, forget, merge, pack, syncNow } = await import('../src/net/progress');
const p = () => usePrefs.getState(), saved = () => JSON.parse(server.data!);
beforeEach(() => { forget(); box.clear(); Object.assign(server, { rev: 0, data: null, down: false, posts: 0 }); });

describe('tanks for sale', () => {
  it('six are free, the others need the coins, dearer means stronger', () => {
    expect(myTanks()).toHaveLength(6); const shop = TANK_IDS.filter((t) => TANKS[t].price).map((t) => TANKS[t]); expect(shop).toHaveLength(6);
    for (let i = 1; i < shop.length; i++) { expect(shop[i].price!).toBeGreaterThan(shop[i - 1].price!); expect(shop[i].might!).toBeGreaterThan(shop[i - 1].might!); expect(shop[i].start!).toBeGreaterThanOrEqual(shop[i - 1].start!); }
  });
  it('is paid once and comes at its own level', () => {
    p().set({ coins: 999 }); expect(buyTank('VIPER')).toBe(false); expect(owns('VIPER')).toBe(false); p().set({ coins: 1100 }); expect(buyTank('VIPER')).toBe(true); expect(p()).toMatchObject({ coins: 100, tank: 'VIPER' });
    expect(upOf('VIPER').lv).toBe(startLevel('VIPER')); expect(buyTank('VIPER')).toBe(false); expect(p().coins).toBe(100); expect(nextTank()).toBe('MAMMOTH');
  });
  it('a bought tank enters battles against bots stronger, and a tank that is not owned cannot be picked', () => {
    p().set({ coins: 15000 }); buyTank('OVERLORD'); const me = stageRun('1v1')().match.tank('me')!; expect(me.maxHp).toBeGreaterThan(TANKS.OVERLORD.hp * 1.5);
    expect(clean({ ...p(), ups: {}, tank: 'OVERLORD' }, fresh()).tank).not.toBe('OVERLORD');
  });
});

describe('coin hunt', () => {
  it('has targets, pays for each, doubles the first runs of a day, and leaves stage and streak alone', () => {
    p().set({ stage: 4, streak: 2, coins: 0 }); const s = hunts()(); expect(s.match.tanks.filter((t) => t.bot === 'dummy')).toHaveLength(HUNT.targets); expect(doubles()).toBe(HUNT.double);
    for (let i = 0; i < 400 && s.match.phase !== 'aiming'; i++) s.update(50);
    const me = s.match.tank('me')!; me.stats.kills = 2; me.stats.damage = 1000; for (let i = 0; i < 90000 && !s.match.result; i++) { if (s.match.phase === 'aiming') void s.send({ type: 'SKIP' }, s.match.turnId); s.update(50); }
    const e = settle(s, s.match.result!)!; expect(e.hunt).toBe(true); expect(e.pay).toMatchObject({ base: 2 * vanPay(4), damage: 50, boss: 0 }); expect(e.pay.total).toBe(2 * (2 * vanPay(4) + 50));
    expect(p()).toMatchObject({ coins: e.pay.total, stage: 4, streak: 2, hunt: { day: today(), runs: 1 } }); expect(settle(s, s.match.result!)).toBe(e); expect(p().coins).toBe(e.pay.total);
  });
  it('pays more for shots left over', () => { const o = { level: 5, damage: 1500, kills: 4, cleared: true, double: false }; expect(huntPay({ ...o, left: 3 }).total).toBe(huntPay({ ...o, left: 0 }).total + 45); });
});

describe('progress of an account', () => {
  it('a guest who registers keeps everything', async () => {
    p().set({ coins: 1500, stage: 7 }); buyTank('VIPER'); follow('u1'); expect(await syncNow()).toBe(true); expect(saved()).toMatchObject({ coins: 500, stage: 7, ups: { VIPER: { lv: 2 } } });
  });
  it('another browser gets it, and what it had earned as a guest is added', async () => {
    p().set({ coins: 1500, stage: 7 }); buyTank('VIPER'); follow('u1'); await syncNow(); forget(); box.clear(); expect(p().coins).toBe(fresh().coins);
    p().set({ coins: fresh().coins + 40, stage: 2 }); follow('u1'); expect(await syncNow()).toBe(true); expect(p()).toMatchObject({ coins: 540, stage: 7, ups: { VIPER: { lv: 2 } } }); expect(saved().coins).toBe(540);
    const n = server.posts; await syncNow(true); await syncNow(true); expect(p().coins).toBe(540); expect(server.posts).toBe(n);
  });
  it('two browsers in turn never add the same coins twice', async () => {
    p().set({ coins: 100 }); follow('u1'); await syncNow(); const there = { ...saved(), coins: 130 }; server.data = pack(there); server.rev++; // the other browser earned 30
    p().set({ coins: 150 }); await syncNow(); expect(p().coins).toBe(180); expect(saved().coins).toBe(180);
  });
  it('without a connection nothing is lost and it is sent later', async () => {
    p().set({ coins: 100 }); follow('u1'); await syncNow(); server.down = true; p().set({ coins: 160 }); expect(await syncNow()).toBe(false); expect(p().coins).toBe(160); server.down = false; expect(await syncNow()).toBe(true); expect(saved().coins).toBe(160);
  });
  it('somebody else signing in here does not inherit it', async () => {
    p().set({ coins: 900 }); follow('u1'); await syncNow(); server.rev = 0; server.data = null; follow(null); follow('u2'); await syncNow(); expect(p().coins).toBe(fresh().coins);
  });
  it('takes the higher level of a tank and of a shell', () => {
    const f = fresh(), a = { ...f, ups: { TITAN: { lv: 4, pick: [0, 0] as [0, 0] } }, shells: { HEAVY: 2 as number } }, b = { ...f, ups: { TITAN: { lv: 2, pick: [1, 0] as [1, 0] } }, shells: { HEAVY: 5, ICE: 1 } }; expect(merge(a, b, f)).toMatchObject({ ups: { TITAN: { lv: 4 } }, shells: { HEAVY: 5, ICE: 1 } });
  });
  it('fits into what the server takes', () => { p().set({ coins: 1e6, ups: Object.fromEntries(TANK_IDS.map((t) => [t, { lv: 10, pick: [1, 1] }])) }); expect(pack(p()).length).toBeLessThan(3000); });
});
