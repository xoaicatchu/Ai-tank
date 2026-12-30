import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { TANK_IDS, TANKS, WEAPON_IDS, WEAPONS } from '@tl/shared';
import { Client, closeAll } from './driver';

mkdirSync('docs/screenshots/weapons', { recursive: true });
// a battle left open by the last test would keep drawing and take the processor from the next one
test.afterEach(({ browser }) => closeAll(browser));
/** Fires every weapon once in practice mode through the real controls and photographs the result. */
for (let part = 0; part < 3; part++) test(`all weapons fire and resolve, part ${part + 1}`, async ({ browser }) => {
  const c = await Client.open(await browser.newContext({ viewport: { width: 1000, height: 560 } }), 'Thử'), p = c.page;
  for (const id of WEAPON_IDS.filter((_, i) => i % 3 === part)) {
    // a tank only carries its own shells, so each one is fired from a tank that has it
    const tank = TANK_IDS.find((k) => TANKS[k].shells.includes(id))!; await c.button('Gara xe tăng').click(); await p.getByRole('button', { name: TANKS[tank].name, exact: true }).click(); await c.button('Quay lại').click();
    await c.button('Chơi với máy').click(); await c.button('Luyện tập').click(); await expect(p.locator('.fire')).toBeEnabled({ timeout: 25_000 });
    await expect(p.locator('.shell-btn')).toHaveCount(TANKS[tank].shells.length); await c.button(WEAPONS[id].name.vi).click(); await p.keyboard.press('w'); const bar = (await p.getByRole('slider', { name: 'Lực', exact: true }).boundingBox())!; await p.mouse.click(bar.x + bar.width * 0.62, bar.y + bar.height * 0.7);
    const before = (await c.probe()).carves; await c.button(/^BẮN$/).click(); await expect.poll(async () => (await c.probe()).carves, { timeout: 25_000, intervals: [60] }).toBeGreaterThan(before);
    await p.waitForTimeout(120); await p.screenshot({ path: `docs/screenshots/weapons/${id}.png` });
    await expect(p.locator('.fire')).toBeEnabled({ timeout: 25_000 }); await p.keyboard.press('Escape'); await c.leaveBattle();
  }
  expect(c.errors).toEqual([]);
});
