import { expect, it, vi } from 'vitest';
import * as real from '../../../packages/protocol/src/index';

const names = ['IntentSchema', 'ChatSchema', 'QueueSchema', 'RoomCreateSchema', 'RoomJoinSchema', 'RoomUpdateSchema', 'LoadoutSchema', 'RoomSettingsSchema'] as const;
type Any = { safeParse(v: unknown): { success: boolean; data?: unknown } };
const loadout = { type: 'RANGER', paint: '#6b8e3d', loadout: ['REPAIR', 'SHIELD'] }, settings = { mode: '1v1', map: 'RANDOM', turnSeconds: 25, items: true, friendlyFire: true, crates: false }, base = { turnId: 3, actionId: 'a' };
const good: unknown[] = [
  { ...base, type: 'FIRE', angle: 45, power: 60, direction: 1, weaponId: 'STANDARD' }, { ...base, type: 'MOVE', direction: -1, steps: 5 }, { ...base, type: 'AIM', angle: 3, direction: 1 }, { ...base, type: 'FLY', angle: 45, power: 60, direction: 1 }, { ...base, type: 'SELECT', weaponId: 'HEAVY' }, { ...base, type: 'ITEM', itemId: 'SHIELD', x: 4 }, { ...base, type: 'SKILL' }, { ...base, type: 'SKIP' }, { ...base, type: 'PRACTICE', wind: 2 },
  { text: ' xin chào ' }, { mode: '1v1', ranked: true, loadout }, { settings, password: 'x', isPublic: true, loadout }, { settings, loadout }, { code: ' ab2cd ', loadout, spectate: true }, loadout, settings,
  { op: 'settings', settings: { turnSeconds: 40 } }, { op: 'team', team: 1 }, { op: 'loadout', loadout }, { op: 'addBot', level: 'hard' }, { op: 'kick', playerId: 'x' }, { op: 'host', playerId: 'x' }, { op: 'spectate', on: true },
];
const junk = [undefined, null, 0, -1, 1.5, 1e9, 2 ** 60, NaN, Infinity, '', ' ', 'x'.repeat(400), 'STANDARD', '__proto__', true, [], [1], ['REPAIR', 'REPAIR'], ['REPAIR', 'SHIELD', 'DOUBLE'], {}, { a: 1 }, '#GGGGGG', 'RANDOM'];
it('accepts, rejects and cleans exactly like zod', async () => {
  vi.resetModules(); vi.doMock('zod', () => import('../src/zod')); const mine = await import('../../../packages/protocol/src/index'); expect(mine.IntentSchema).not.toBe(real.IntentSchema);
  let n = 0, passed = 0;
  const same = (v: unknown) => { for (const k of names) { const a = (real[k] as Any).safeParse(v), b = (mine[k] as unknown as Any).safeParse(v); if (a.success !== b.success) throw new Error(`${k} differs on ${JSON.stringify(v)}: zod ${a.success}`); if (a.success) { expect(b.data).toEqual(a.data); passed++; } n++; } };
  for (const v of [...good, ...junk]) same(v);
  for (const g of good) for (const k of [...Object.keys(g as object), 'extra']) {
    for (const j of junk) same({ ...(g as object), [k]: j }); const { [k]: gone, ...rest } = g as Record<string, unknown>; same(rest);
    if (gone && typeof gone === 'object' && !Array.isArray(gone)) for (const q of [...Object.keys(gone), 'extra']) for (const j of junk) same({ ...rest, [k]: { ...gone, [q]: j } });
  }
  expect(n).toBeGreaterThan(5000); expect(passed).toBeGreaterThan(200);
});
