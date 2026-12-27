import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { WEAPON_IDS, WEAPONS } from '@tl/shared';
import { Client } from './driver';

mkdirSync('docs/screenshots/weapons', { recursive: true });
/** Fires every weapon once in practice mode through the real controls and photographs the result. */
for (let part = 0; part < 3; part++) test(`all weapons fire and resolve, part ${part + 1}`, async ({ browser }) => {
  const c = await Client.open(await browser.newContext({ viewport: { width: 1000, height: 560 } }), 'Thử'), p = c.page;
  for (const id of WEAPON_IDS.filter((_, i) => i % 3 === part)) {
    await c.button('Chơi với máy').click(); await c.button('Luyện tập').click(); await expect(p.locator('.fire')).toBeEnabled({ timeout: 25_000 });
    await c.button(WEAPONS[id].name.vi).click(); await p.keyboard.press('w'); const bar = (await p.getByRole('slider', { name: 'Lực', exact: true }).boundingBox())!; await p.mouse.click(bar.x + bar.width * 0.62, bar.y + 10);
    const before = (await c.probe()).carves; await c.button(/^BẮN$/).click(); await expect.poll(async () => (await c.probe()).carves, { timeout: 25_000, intervals: [60] }).toBeGreaterThan(before);
    await p.waitForTimeout(120); await p.screenshot({ path: `docs/screenshots/weapons/${id}.png` });
    await expect(p.locator('.fire')).toBeEnabled({ timeout: 25_000 }); await p.keyboard.press('Escape'); await c.button('Bỏ trận').click();
  }
  expect(c.errors).toEqual([]);
});
