import { expect, it } from 'vitest';
import { codeOf } from '../src/game/keys';
it('knows a key that comes without a code', () => {
  for (const [keyCode, want] of [[32, 'Space'], [70, 'KeyF'], [49, 'Digit1'], [39, 'ArrowRight'], [229, '']] as const) expect(codeOf({ code: '', keyCode })).toBe(want);
  expect(codeOf({ code: 'KeyW', keyCode: 229 })).toBe('KeyW');
});
