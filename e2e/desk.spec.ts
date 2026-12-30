import { expect, test } from '@playwright/test';
import { Client } from './driver';

/** A computer: tank and two skills on the home screen, then aiming and firing with the mouse alone. */
test('mouse and keyboard', async ({ browser }) => {
  test.setTimeout(180_000);
  const W = 1366, H = 768, c = await Client.open(await browser.newContext({ viewport: { width: W, height: H } }), 'Chuột'), p = c.page, mine = p.locator('.fire.live:enabled');
  const slots = p.locator('.sk-slot'), sheet = p.locator('.sk-sheet');
  await p.getByRole('radio', { name: 'Phantom' }).click(); await expect(slots).toHaveCount(2);
  for (const [i, n] of ['Bắn đúp', 'Tàng hình'].entries()) { await slots.nth(i).click(); await sheet.locator('.sk-card', { hasText: n }).click(); await expect(sheet).toHaveCount(0); await expect(slots.nth(i)).toContainText(n); }
  await c.button('Chơi với máy').click(); await p.keyboard.press('Escape'); await expect(slots.first()).toBeVisible(); // Esc goes back
  await c.button('Chơi với máy').click(); await c.button('Bắt đầu').click(); await expect(mine).toBeVisible({ timeout: 40_000 }); await p.waitForTimeout(1500);
  await expect(p.locator('.sup')).toHaveCount(3); await expect(p.locator('.whose')).toContainText('Bàn 1');
  const s = await p.evaluate(() => (window as unknown as { __tl: () => { cam: { zoom: number; cx: number; cy: number }; tanks: { id: string; x: number; y: number }[] } }).__tl()), me = s.tanks.find((t) => t.id === 'me')!, x = (me.x - s.cam.cx) * s.cam.zoom + W / 2, y = (me.y - s.cam.cy) * s.cam.zoom + H / 2, d = x < W / 2 ? 1 : -1, dial = async () => parseFloat(await p.locator('.dk-aim .stencil').innerText());
  await p.mouse.move(x + d * 60, y - 60); const before = await dial(); await p.mouse.move(x + d * 80, y - 250, { steps: 3 }); expect(await dial()).toBe(before); // only the button aims
  await p.mouse.click(x + d * 80, y - 250); let aim = NaN; await expect.poll(async () => { const was = aim; aim = await dial(); return aim === was; }, { intervals: [300] }).toBe(true); // the barrel glides there expect(aim).toBeGreaterThan(55); await expect(mine).toBeVisible(); // a click on the field is not a shot
  const ruler = (await p.getByRole('slider', { name: 'Lực', exact: true }).boundingBox())!, force = p.locator('.force-num'), fire = c.button(/^BẮN$/), b = (await fire.boundingBox())!, mid = [b.x + b.width / 2, b.y + b.height / 2] as const;
  await p.mouse.click(ruler.x + ruler.width * 0.42, ruler.y + ruler.height / 2); await expect(force).toHaveText('42'); await c.button('Lực +').click(); await expect(force).toHaveText('43'); await p.keyboard.press('-'); await expect(force).toHaveText('42'); expect(await dial()).toBe(aim);
  // held, the force runs; Esc and sliding off the button take the shot back
  await p.mouse.move(...mid); await p.mouse.down(); await expect(p.locator('.force.charging')).toBeVisible(); await p.keyboard.press('Escape'); await p.mouse.up(); await expect(mine).toBeVisible(); await expect(force).toHaveText('42');
  await p.mouse.down(); await p.waitForTimeout(500); await p.mouse.move(mid[0], mid[1] - 300); await p.mouse.up(); await expect(mine).toBeVisible(); await expect(force).toHaveText('42');
  await p.keyboard.press('2'); await expect(p.locator('.sup').nth(2)).toBeDisabled(); await expect(p.locator('.sup').nth(2)).toContainText('Đang bật');
  await fire.click(); await expect(mine).toHaveCount(0); await expect(mine).toBeVisible({ timeout: 45_000 }); await expect(force).toHaveText('42'); // a tap fires, and the force is still there on the next turn
  await p.goto('/'); await expect(mine).toBeVisible({ timeout: 40_000 }); await expect(p.locator('.sup').nth(2)).toContainText('×2'); await p.locator('.hud-tr').getByRole('button', { name: 'Cài đặt' }).click(); await c.leaveBattle(); // a reload picks the battle up where it was
  await c.button('Chơi với máy').click(); await c.button('Luyện tập').click(); await expect(mine).toBeVisible({ timeout: 40_000 }); await p.waitForTimeout(1500); // nobody shoots back here
  await p.mouse.move(...mid); await p.mouse.down(); await p.waitForTimeout(900); await p.mouse.up(); await expect(mine).toHaveCount(0); const held = parseFloat(await force.innerText()); expect(held).toBeGreaterThan(15); expect(held).toBeLessThan(60); // it ran from 0, not from the 42 that was set
  // let go, it fires with what it shows
  await expect(mine).toBeVisible({ timeout: 45_000 }); expect(parseFloat(await force.innerText())).toBe(held); await p.keyboard.press('Space'); await expect(mine).toBeVisible(); expect(parseFloat(await force.innerText())).toBe(held); // a tap on Space is no shot
  await p.keyboard.down('Space'); await p.waitForTimeout(700); await p.keyboard.up('Space'); await expect(mine).toHaveCount(0); expect(parseFloat(await force.innerText())).toBeGreaterThan(8); expect(c.errors).toEqual([]);
});
