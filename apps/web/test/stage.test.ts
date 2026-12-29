import { beforeEach, describe, expect, it } from 'vitest';
import { settle, takeGift, upTank } from '../src/growth';
import { ITEM_USES, LOADOUT_SIZE, payFor, stageTough, TANKS, upCost } from '@tl/shared';
import { duels, stageMap, stageRun } from '../src/game/session';
import { myLoadout, usePrefs } from '../src/store';

const foe = (s: ReturnType<ReturnType<typeof stageRun>>) => s.players.find((p) => p.bot)!;
beforeEach(() => usePrefs.getState().set({ stage: 1, loadout: ['SKILL', 'DOUBLE'] }));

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
    for (const t of s.match.tanks) expect(Object.keys(t.items).length + +t.hasSkill, t.id).toBe(2);
    const me = s.match.tank('me')!; expect(me.hasSkill).toBe(true); expect(me.items).toEqual({ DOUBLE: ITEM_USES }); expect(me.maxHp).toBe(TANKS[me.type].hp);
  });
});

describe('growth', () => {
  it('pays a battle once, and coins buy a tank that is stronger only against bots', () => {
    const s = stageRun('1v1')(), r = { winner: 0, players: [{ id: 'me', type: 'RANGER', damage: 1000, hits: 3, kills: 1 }] } as never; s.match.result = r; usePrefs.getState().set({ coins: 0, ups: {}, streak: 0, tank: 'RANGER' });
    const a = settle(s, r)!; expect(settle(s, r)).toBe(a); expect(usePrefs.getState().coins).toBe(a.pay.total); expect(usePrefs.getState().stage).toBe(2);
    upTank('RANGER', 'armor'); expect(usePrefs.getState().coins).toBe(a.pay.total - upCost(0)); upTank('RANGER', 'gun'); expect(usePrefs.getState().coins).toBeGreaterThanOrEqual(0);
    expect(stageRun('1v1')().match.tank('me')!.maxHp).toBeGreaterThan(TANKS.RANGER.hp); expect(duels('GREEN_VALLEY', 'TITAN')().match.tank('me')!.maxHp).toBe(TANKS.RANGER.hp);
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
