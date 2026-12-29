import { beforeEach, describe, expect, it } from 'vitest';
import { LOADOUT_SIZE, stageTough, TANKS } from '@tl/shared';
import { duels, stageMap, stageRun } from '../src/game/session';
import { myLoadout, usePrefs } from '../src/store';

const foe = (s: ReturnType<ReturnType<typeof stageRun>>) => s.players.find((p) => p.bot)!;
beforeEach(() => usePrefs.getState().set({ stage: 1, loadout: ['SKILL', 'DOUBLE'] }));

describe('stage run', () => {
  it('a win leads to the next stage with a tougher enemy, a loss to another battle of the same stage', () => {
    const next = stageRun('1v1'); let s = next(); expect(s.config).toMatchObject({ stage: 1, map: stageMap(1) }); expect(s.saved).toBe(true);
    for (let n = 2; n < 12; n++) {
      const old = s, health = foe(old).tough!; usePrefs.getState().set({ stage: n }); s = next(true); // the result screen saves the stage
      expect(s.config.stage).toBe(n); expect(s.config.map).not.toBe(old.config.map); expect(foe(s).tough).toBeGreaterThan(health);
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
    const me = s.match.tank('me')!; expect(me.hasSkill).toBe(true); expect(me.items).toEqual({ DOUBLE: 1 }); expect(me.maxHp).toBe(TANKS[me.type].hp);
  });
});
