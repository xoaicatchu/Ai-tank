import { afterEach } from 'vitest';
// The simulations never pause by themselves. On a slow machine one file then keeps its worker silent for over a minute and
// vitest gives up on it although every test passed; this lets it answer between two tests.
afterEach(() => new Promise<void>((r) => setImmediate(r)));
