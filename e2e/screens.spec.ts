import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { Client, closeAll } from './driver';

const dir = 'docs/screenshots'; mkdirSync(dir, { recursive: true });
const sizes = [[1920, 1080], [1366, 768], [844, 390], [932, 430], [390, 844], [360, 640]] as const;

// a battle left open by the last test would keep drawing and take the processor from the next one
test.afterEach(({ browser }) => closeAll(browser));

/** Every HUD block inside the screen, none on top of another, page not scrolled, big enough to touch. */
async function layout(page: Page) {
  // the row above the shells is see-through between its two labels, so those are measured one by one
  // upright, the corners at the top wrap around the clock, so their parts are measured instead of their boxes
  // the controls slide in when a turn begins; measure where they come to rest
  await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.dock')).flatMap((e) => e.getAnimations()).map((a) => a.finished.catch(() => {}))));
  const r = await page.evaluate(() => {
    const name = (e: Element) => (e.getAttribute('class') ?? '').split(' ')[0]!, W = innerWidth, H = innerHeight, touch = !!document.querySelector('.hud.touch'), top = touch ? '.side,.mates,.under>*,.hud-tc,.caps>*,.edge>span,.teach' : H >= W ? '.hud-tl>:not(.under),.under>*,.hud-tc,.hud-tr>:not(.tools),.mates-r,.caps,.edge' : '.hud-tl,.hud-tc,.hud-tr', box = Array.from(document.querySelectorAll<HTMLElement>(`${top},${touch ? '.stick,.sup,.loaded,.fire,.force' : '.deck>*'}`)).filter((e) => !e.closest('.away') && e.getClientRects().length).map((e) => { const b = e.getBoundingClientRect(); return { n: name(e) || name(e.parentElement!), l: b.left, t: b.top, r: b.right, b: b.bottom, round: getComputedStyle(e).borderRadius === '50%' }; }), bad: string[] = [];
    // the buttons for the thumbs are round and stand in an arc: their corners may cross, the buttons may not
    type Box = (typeof box)[number]; const meet = (a: Box, c: Box) => { if (!a.round && !c.round) return true; if (!a.round) [a, c] = [c, a]; const x = (a.l + a.r) / 2, y = (a.t + a.b) / 2, r = (a.r - a.l) / 2; return c.round ? Math.hypot(x - (c.l + c.r) / 2, y - (c.t + c.b) / 2) < r + (c.r - c.l) / 2 - 1 : Math.hypot(x - Math.max(c.l, Math.min(x, c.r)), y - Math.max(c.t, Math.min(y, c.b))) < r - 1; };
    for (const a of box) if (a.l < -1 || a.t < -1 || a.r > W + 1 || a.b > H + 1) bad.push(`${a.n} leaves the screen`);
    box.forEach((a, i) => box.slice(i + 1).forEach((c) => { if (a.l < c.r - 1 && c.l < a.r - 1 && a.t < c.b - 1 && c.t < a.b - 1 && meet(a, c)) bad.push(`${a.n} overlaps ${c.n}`); }));
    const fire = document.querySelector('.fire')!.getBoundingClientRect(), pad = document.querySelector('.pad,.deck .big')!.getBoundingClientRect(), cv = document.querySelector('canvas')!.getBoundingClientRect();
    if (Math.min(fire.width, fire.height) < 80) bad.push('fire button too small'); if (Math.min(pad.width, pad.height) < 44) bad.push('move button too small');
    if (H >= W && Array.from(document.querySelectorAll('.shell-btn')).some((e) => { const b = e.getBoundingClientRect(); return Math.min(b.width, b.height) < 47.5; })) bad.push('shell button too small');
    if (touch) { const small = Array.from(document.querySelectorAll('.sup,.loaded,.caps .cap')).filter((e) => { const b = e.getBoundingClientRect(); return b.width && Math.min(b.width, b.height) < 43.5; }); if (small.length) bad.push(`${small.length} buttons under 44 px`); if (!document.querySelector('.loaded') || document.querySelectorAll('.sup').length < 3) bad.push('thumb controls missing'); }
    if (Math.abs(cv.top) > 1 || Math.abs(cv.width - W) > 2 || Math.abs(cv.height - H) > 2) bad.push(`canvas ${cv.top} ${cv.width}x${cv.height}`);
    if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H) bad.push('page scrolls'); return bad;
  });
  expect(r).toEqual([]);
}

/** On a phone the six shells are behind the one in the barrel: open them, measure them like the row on a desk, close them. */
async function shells(page: Page) {
  if (!(await page.locator('.loaded:enabled').count())) return;
  await page.locator('.loaded').tap(); await expect(page.locator('.picker .shell-btn')).toHaveCount(6); await page.waitForTimeout(250);
  const bad = await page.evaluate(() => { const p = document.querySelector('.picker')!.getBoundingClientRect(), bad: string[] = []; if (p.left < 0 || p.top < 0 || p.right > innerWidth || p.bottom > innerHeight) bad.push('picker leaves the screen'); if (Array.from(document.querySelectorAll('.picker .shell-btn')).some((e) => { const b = e.getBoundingClientRect(); return Math.min(b.width, b.height) < 47.5; })) bad.push('shell button too small'); return bad; });
  expect(bad).toEqual([]); await page.locator('.loaded').tap({ force: true }); if (await page.locator('.picker').count()) await page.locator('.picker-out').tap({ position: { x: 4, y: 4 } }); await expect(page.locator('.picker')).toHaveCount(0);
}

for (const [width, height] of sizes) test(`screens at ${width}x${height}`, async ({ browser }) => {
  const upright = height > width, phone = upright || height < 500, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), c = await Client.open(ctx, 'Xoài'), p = c.page, shot = (n: string) => p.screenshot({ path: `${dir}/${n}-${width}x${height}.png` });
  await expect(p.getByText('Chưa kết nối máy chủ')).toHaveCount(0); await p.waitForTimeout(700); await shot('home');
  for (const [n, label] of [['garage', 'Gara xe tăng'], ['arsenal', 'Kho vũ khí'], ['leaderboard', 'Bảng xếp hạng'], ['create', 'Tạo phòng'], ['join', 'Vào phòng'], ['settings', 'Cài đặt']] as const) { await c.button(label).first().click(); await p.waitForTimeout(250); await shot(n); if (n === 'leaderboard') { await c.button('Lịch sử trận đấu').click(); await p.waitForTimeout(250); await shot('history'); await c.button('Quay lại').click(); } await c.button('Quay lại').click(); }
  // a full 4v4 is the most crowded battle HUD
  await c.button('Chơi với máy').click(); await p.getByRole('radio', { name: 'Đảo núi lửa' }).click(); await p.getByRole('button', { name: '4v4' }).or(p.getByRole('radio', { name: '4v4' })).first().click(); await shot('solo');
  await c.button('Hai người một máy').click(); await expect(p.locator('.fire')).toBeEnabled({ timeout: 25_000 }); await p.waitForTimeout(900); await layout(p); if (phone) { await expect(p.locator('.loaded')).toBeEnabled(); await shells(p); } await shot('battle');
  // the phone is turned in the middle of the battle, and back
  if (upright) { await p.setViewportSize({ width: height, height: width }); await p.waitForTimeout(700); await layout(p); await p.setViewportSize({ width, height }); await p.waitForTimeout(700); await layout(p); }
  await expect(p.getByRole('button', { name: 'Lá chắn' })).toBeVisible(); await c.button('Bay').click(); await p.waitForTimeout(300); await shot('items'); await p.keyboard.press('Escape'); await p.locator('.hud-tr').getByRole('button', { name: 'Cài đặt' }).click(); await p.waitForTimeout(150); await shot('menu'); await c.button('Bỏ trận').click();
  await c.button('Chơi với máy').click(); await p.getByRole('radio', { name: '4v4' }).or(p.getByRole('button', { name: '4v4' })).first().click(); await c.button('Bắt đầu').click(); await expect(p.locator('.hud')).toBeVisible({ timeout: 25_000 }); await p.waitForTimeout(1500); await layout(p); await shot('battle-4v4');
  expect(c.errors).toEqual([]);
});
