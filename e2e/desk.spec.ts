import { expect, test } from '@playwright/test';
import { Client } from './driver';

/** A computer: tank and two skills on the home screen, then aiming and firing with the mouse alone. */
test('mouse and keyboard', async ({ browser }) => {
  const W = 1366, H = 768, c = await Client.open(await browser.newContext({ viewport: { width: W, height: H } }), 'Chuột'), p = c.page, mine = p.locator('.fire.live:enabled');
  const perks = p.getByRole('group', { name: 'Chọn 2 skill' }), chosen = perks.locator('[aria-pressed=true]');
  await p.getByRole('radio', { name: 'Phantom' }).click(); await expect(chosen).toHaveCount(2);
  for (const n of ['Nhân đôi', 'Ngụy trang']) await perks.getByRole('button', { name: n }).click(); await expect(chosen).toHaveText(['Ngụy trang', 'Nhân đôi']); // never more than two
  await c.button('Chơi với máy').click(); await p.keyboard.press('Escape'); await expect(perks).toBeVisible(); // Esc goes back
  await c.button('Chơi với máy').click(); await c.button('Bắt đầu').click(); await expect(mine).toBeVisible({ timeout: 40_000 }); await p.waitForTimeout(1500);
  await expect(p.locator('.sup')).toHaveCount(3); await expect(p.locator('.whose')).toContainText('Bàn 1');
  const s = await p.evaluate(() => (window as unknown as { __tl: () => { cam: { zoom: number; cx: number; cy: number }; tanks: { id: string; x: number; y: number }[] } }).__tl()), me = s.tanks.find((t) => t.id === 'me')!, x = (me.x - s.cam.cx) * s.cam.zoom + W / 2, y = (me.y - s.cam.cy) * s.cam.zoom + H / 2, d = x < W / 2 ? 1 : -1, dial = async () => parseFloat(await p.locator('.dk-aim .stencil').innerText());
  await p.mouse.move(x + d * 60, y - 60); await p.mouse.move(x + d * 80, y - 250, { steps: 3 }); await p.waitForTimeout(250); const aim = await dial(); expect(aim).toBeGreaterThan(55);
  const b = (await p.locator('.sup').nth(1).boundingBox())!; await p.mouse.move(b.x + 20, b.y + 20, { steps: 10 }); await expect.poll(dial).toBe(aim); // on the way to a button the gun keeps its aim
  await p.mouse.move(x + d * 80, y - 250); await p.mouse.down(); await p.waitForTimeout(40); await p.mouse.up(); await expect(mine).toBeVisible(); // a click is not a shot
  await p.mouse.down(); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.mouse.up(); await expect(mine).toBeVisible(); await expect(c.button('Bỏ trận')).toHaveCount(0);
  await p.keyboard.press('2'); await expect(p.locator('.sup').nth(2)).toHaveAttribute('data-state', 'spent');
  await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up(); await expect(mine).toHaveCount(0); expect(c.errors).toEqual([]);
});
