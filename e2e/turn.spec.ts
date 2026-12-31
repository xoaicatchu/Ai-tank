import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';

/** A phone held upright shows the game sideways, without any lock of the browser (apps/web/turn.js). */
const root = new URL('..', import.meta.url).pathname, out = '/tmp/tl-turn', base = 'http://turn.test/';
test('sideways on an upright phone', async ({ browser }) => {
  test.setTimeout(180_000); execSync('node scripts/offline.mjs', { cwd: root, stdio: 'ignore', env: { ...process.env, VITE_SERVER: '', OUT: out } });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 700 }, screen: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors: string[] = [];
  await ctx.route(`${base}**`, (r) => r.fulfill({ path: `${out}/${new URL(r.request().url()).pathname.slice(1) || 'index.html'}` }));
  await ctx.addInitScript(() => { localStorage.setItem('tl-dpr', '1'); });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); await p.goto(base);
  const g = p.frameLocator('iframe'), play = g.getByRole('button', { name: /Chơi ngay/ }), size = () => p.evaluate(() => { const w = document.querySelector('iframe')!.contentWindow!; return [w.innerWidth, w.innerHeight].join('x'); });
  await expect(play).toBeVisible({ timeout: 40_000 }); expect(await size()).toBe('700x393');
  // the keyboard stands upright, so the page does too while a name is typed
  const name = g.getByRole('textbox', { name: 'Tên' }); await name.tap(); await expect.poll(size).toBe('393x700'); await expect(name).toBeFocused(); await name.fill('Xe Ngang'); await name.press('Enter'); await expect.poll(size).toBe('700x393'); await expect(name).toHaveValue('Xe Ngang');
  // in the settings the phone may lead again
  await g.getByRole('button', { name: 'Cài đặt' }).tap(); await g.getByRole('radio', { name: 'Theo tay cầm' }).tap(); await expect.poll(size).toBe('393x700'); await g.getByRole('radio', { name: 'Luôn ngang' }).tap(); await expect.poll(size).toBe('700x393'); await g.getByRole('button', { name: 'Quay lại' }).tap();
  await play.tap(); const fire = g.locator('.fire.live:enabled'); await expect(fire).toBeVisible({ timeout: 40_000 }); await p.waitForTimeout(1000);
  // up in the picture is to the right on the glass
  const stick = g.locator('.stick'), angle = async () => parseFloat(/[\d.]+/.exec((await stick.getAttribute('aria-label'))!)![0]), was = await angle(), b = (await stick.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2, cdp = await ctx.newCDPSession(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 38, y }] }); await p.waitForTimeout(500); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(angle).toBeGreaterThan(was + 2);
  // turned for real in the middle of the battle: the same battle, standing up
  await p.setViewportSize({ width: 700, height: 393 }); await expect.poll(size).toBe('700x393'); expect(await p.locator('iframe').evaluate((e) => e.style.transform)).toBe(''); await fire.tap(); await expect(fire).toHaveCount(0); expect(errors).toEqual([]);
});
