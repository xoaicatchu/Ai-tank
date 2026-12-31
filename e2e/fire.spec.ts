import { expect, test } from '@playwright/test';
import { Client } from './driver';

/** The button to fire stays where it is for the whole turn, its last seconds too, and into the next one. */
for (const [name, o] of Object.entries({
  'computer': { viewport: { width: 1366, height: 768 } }, 'narrow window': { viewport: { width: 700, height: 900 } }, 'phone': { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
})) test(`the button to fire stays in its place: ${name}`, async ({ browser }) => {
  test.setTimeout(240_000);
  const c = await Client.open(await browser.newContext(o), 'Nút'), p = c.page, frames = () => p.frames().at(-1)!;
  await expect.poll(() => frames().getByRole('button', { name: /Chơi ngay/ }).count(), { timeout: 40_000 }).toBe(1);
  const g = frames(), mine = g.locator('.fire.live:enabled'), play = g.getByRole('button', { name: /Chơi ngay/ }); await ('hasTouch' in o ? play.tap() : play.click());
  await expect(mine).toBeVisible({ timeout: 40_000 }); await p.waitForTimeout(1500);
  const place = async () => { const b = (await g.locator('.fire').boundingBox())!; return [b.x, b.y, b.width, b.height].map(Math.round); }, home = await place(), { width, height } = o.viewport;
  expect(home[0]).toBeGreaterThanOrEqual(0); expect(home[1]).toBeGreaterThanOrEqual(0); expect(home[0]! + home[2]!).toBeLessThanOrEqual(width); expect(home[1]! + home[3]!).toBeLessThanOrEqual(height);
  await expect(g.locator('.dk-fire-left')).toBeVisible({ timeout: 60_000 }); expect(await place()).toEqual(home); await p.waitForTimeout(2000); expect(await place()).toEqual(home);
  await expect(mine).toHaveCount(0, { timeout: 20_000 }); expect(await place()).toEqual(home);
  await expect(mine).toBeVisible({ timeout: 60_000 }); expect(await place()).toEqual(home); expect(c.errors).toEqual([]);
});
