import { expect, test } from '@playwright/test';
import { Client } from './driver';

/** Starts and leaves nine battles in one page. Memory, DOM and listeners must level off. */
test('repeated matches do not leak', async ({ browser }) => {
  const c = await Client.open(await browser.newContext({ viewport: { width: 844, height: 390 } }), 'Rò'), p = c.page, cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable');
  // the home screen shows the player's own tank on a canvas; no other may stay behind
  const maps = ['Thung lũng xanh', 'Đảo núi lửa', 'Căn cứ Mặt Trăng'], log: { heapMb: number; nodes: number; listeners: number }[] = [];
  for (let i = 0; i < 9; i++) {
    await c.button('Chơi với máy').click(); await p.getByRole('radio', { name: maps[i % 3] }).click(); await c.button('Luyện tập').click(); await expect(p.locator('.fire')).toBeEnabled({ timeout: 20_000 });
    await p.keyboard.down('Space'); await p.waitForTimeout(500); await p.keyboard.up('Space'); await p.waitForTimeout(900);
    await p.keyboard.press('Escape'); await c.button('Bỏ trận').click(); await expect(p.locator('canvas:not(.hero-pic)')).toHaveCount(0); await p.waitForTimeout(200);
    if (i % 3 === 2) { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); log.push({ heapMb: +(m.JSHeapUsedSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners }); }
  }
  console.log(JSON.stringify(log)); const [, b, d] = log;
  expect(d.heapMb).toBeLessThan(b.heapMb + 4); expect(d.listeners).toBeLessThanOrEqual(b.listeners + 5); expect(d.nodes).toBeLessThan(b.nodes + 300); expect(c.errors).toEqual([]);
});
