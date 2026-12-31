import { beforeEach, describe, expect, it } from 'vitest';
import { pickTalent, settle, takeGift, upTank } from '../src/growth';
import { fromBars, ITEMS, LOADOUT_SIZE, payFor, stageTough, talentsOf, tankCost, TANKS, upCost } from '@tl/shared';
import { duels, stageMap, stageRun } from '../src/game/session';
import { myLoadout, usePrefs } from '../src/store';

const foe = (s: ReturnType<ReturnType<typeof stageRun>>) => s.players.find((p) => p.bot)!;
beforeEach(() => usePrefs.getState().set({ stage: 1, loadout: ['MISSILE', 'LASER'] }));

describe('stage run', () => {
  it('a win leads to the next stage with a tougher enemy, a loss to another battle of the same stage', () => {
    const next = stageRun('1v1'); let s = next(); expect(s.config).toMatchObject({ stage: 1, map: stageMap(1) }); expect(s.saved).toBe(true);
    for (let n = 2; n < 12; n++) {
      const old = s, health = foe(old).tough!; usePrefs.getState().set({ stage: n }); s = next(true); // the result screen saves the stage
      expect(s.config.stage).toBe(n); expect(s.config.map).not.toBe(old.config.map); if (n % 5 !== 1) expect(foe(s).tough).toBeGreaterThan(health); // the stage after a boss is easier than the boss
      expect(foe(s).name.startsWith('Trùm')).toBe(n % 5 === 0);
    }
    const lost = next(false); expect(lost.config.stage).toBe(11); expect(lost.config.map).not.toBe(s.config.map); expect(lost.config.seed).not.toBe(s.config.seed);
  });
  it('a chosen difficulty climbs too, without touching the saved run', () => {
    const next = stageRun('2v2', 'DESERT_WAR', 5); expect(next().config).toMatchObject({ stage: 5, map: 'DESERT_WAR' }); const s = next(true); expect(s.config.stage).toBe(6); expect(s.saved).toBe(false); expect(usePrefs.getState().stage).toBe(1);
    for (const p of s.players) expect(p.tough ?? 1).toBe(p.team ? stageTough(6) : 1); // team mates get no extra health
  });
  it('two people on one screen go on somewhere else', () => { const next = duels('VOLCANO_ISLAND', 'TITAN'); expect(next().config.map).toBe('VOLCANO_ISLAND'); expect(next().config.map).not.toBe('VOLCANO_ISLAND'); });
  it('a battle holds exactly the two chosen skills, for bots too', () => {
    expect(myLoadout().loadout).toHaveLength(LOADOUT_SIZE); const s = stageRun('4v4')();
    for (const t of s.match.tanks) expect(Object.keys(t.items).length, t.id).toBeLessThanOrEqual(2);
    const me = s.match.tank('me')!; expect(me.items).toEqual({ MISSILE: ITEMS.MISSILE.uses, LASER: ITEMS.LASER.uses }); expect(me.maxHp).toBe(TANKS[me.type].hp);
  });
});

describe('growth', () => {
  it('pays a battle once, and coins buy a tank that is stronger only against bots', () => {
    const s = stageRun('1v1')(), r = { winner: 0, players: [{ id: 'me', type: 'RANGER', damage: 1000, hits: 3, kills: 1 }] } as never; s.match.result = r; usePrefs.getState().set({ coins: 0, ups: {}, streak: 0, tank: 'RANGER' });
    const a = settle(s, r)!; expect(settle(s, r)).toBe(a); expect(usePrefs.getState().coins).toBe(a.pay.total); expect(usePrefs.getState().stage).toBe(2);
    usePrefs.getState().set({ coins: tankCost(1) + 5 }); upTank('RANGER'); expect(usePrefs.getState().coins).toBe(5); upTank('RANGER'); expect(usePrefs.getState()).toMatchObject({ coins: 5, ups: { RANGER: { lv: 2 } } });
    expect(stageRun('1v1')().match.tank('me')!.maxHp).toBeGreaterThan(TANKS.RANGER.hp); expect(duels('GREEN_VALLEY', 'TITAN')().match.tank('me')!.maxHp).toBe(TANKS.RANGER.hp);
  });
  it('the two forks give the talent that was picked, level 10 the stronger trait', () => {
    usePrefs.getState().set({ coins: 1e6, ups: {}, tank: 'RANGER' }); const now = () => talentsOf(usePrefs.getState().ups.RANGER); upTank('RANGER'); expect(now()).toEqual([]); upTank('RANGER'); expect(now()).toEqual(['FUEL']); pickTalent('RANGER', 0, 1); expect(now()).toEqual(['GUARD']);
    for (let i = 0; i < 20; i++) upTank('RANGER'); expect(usePrefs.getState().ups.RANGER!.lv).toBe(10); expect(now()).toEqual(['GUARD', 'STOCK', 'MASTER']); expect(stageRun('1v1')().match.tank('me')!.shield).toBeGreaterThan(0); expect(duels('GREEN_VALLEY', 'TITAN')().match.tank('me')!.shield).toBe(0);
  });
  it('what was spent on the two old bars is worth the same on the new path', () => {
    const spent = (n: number) => Array.from({ length: n }, (_, k) => upCost(k)).reduce((a, b) => a + b, 0), worth = (lv: number) => Array.from({ length: lv - 1 }, (_, k) => tankCost(k + 1)).reduce((a, b) => a + b, 0);
    for (const [a, g] of [[0, 0], [1, 0], [3, 2], [10, 0], [10, 10]]) { const r = fromBars(a, g); expect(worth(r.lv) + r.back).toBe(spent(a) + spent(g)); if (r.lv < 10) expect(r.back).toBeLessThan(tankCost(r.lv)); }
  });
  it('a new battle never cashes in the result of the last one, after a win or a loss', () => {
    for (const winner of [0, 1]) {
      const next = stageRun('1v1'), a = next(), r = { winner, players: [{ id: 'me', type: 'RANGER', damage: 1000, hits: 3, kills: 1 }] } as never; a.match.result = r; settle(a, r);
      const b = next(winner === 0), before = JSON.stringify(usePrefs.getState()); expect(settle(b, r)).toBeNull(); expect(JSON.stringify(usePrefs.getState())).toBe(before);
      b.match.result = r; expect(settle(b, r)).not.toBeNull(); // its own end still pays
    }
  });
  it('a boss is the same tank at every try, and does not repair itself', () => {
    usePrefs.getState().set({ stage: 5 }); const next = stageRun('1v1'), all = Array.from({ length: 8 }, () => foe(next(false)));
    expect(new Set(all.map((p) => `${p.type} ${p.tough}`)).size).toBe(1); for (const p of all) expect(p.loadout).not.toContain('REPAIR');
  });
  it('two lost battles buy the cheapest upgrade, but losing never pays like winning', () => {
    for (const level of [0, 3, 9]) for (const stage of [1, 12, 40]) { const cheap = upCost(level), o = { stage, damage: 0, streak: 0, cheap }, lost = payFor({ ...o, won: false }).total, won = payFor({ ...o, won: true }).total; expect(lost).toBeLessThan(won); if (cheap / 2 <= (100 + 10 * Math.min(30, stage)) * 0.75) expect(lost * 2).toBeGreaterThanOrEqual(cheap); }
  });
  it('the first win over a boss unlocks its paint, in the saved run only', () => {
    const end = (s: ReturnType<ReturnType<typeof stageRun>>) => { const r = { winner: 0, players: [{ id: 'me', type: 'RANGER', damage: 1000, hits: 3, kills: 1 }] } as never; s.match.result = r; return settle(s, r)!; };
    usePrefs.getState().set({ stage: 5 }); expect(end(stageRun('1v1', undefined, 5)()).paint).toBeUndefined(); expect(end(stageRun('1v1')()).paint).toBe(0); expect(usePrefs.getState().stage).toBe(6);
  });
  it('gives the gift of a day once', () => { usePrefs.getState().set({ coins: 0, gift: { day: 0, row: 0 } }); takeGift(); takeGift(); expect(usePrefs.getState().coins).toBe(60); });
});
