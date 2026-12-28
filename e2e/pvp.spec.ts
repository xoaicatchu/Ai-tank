import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { WEAPONS } from '@tl/shared';
import { Client } from './driver';

const shots = 'docs/screenshots'; mkdirSync(shots, { recursive: true });
/** Two separate browsers, one real server: room, invite link, a whole fight, reload in the middle, results, replay, rematch. */
test.afterEach(async () => { for (const c of clients) { if (c.errors.length) console.log(c.name, c.errors.slice(0, 2)); console.log(c.name, 'turn', JSON.stringify(c.turn), 'last', c.events.slice(-4).map((e) => e.type).join(','), 'you', c.you); } });
const clients: Client[] = [];
test('two people play a complete online match', async ({ browser }) => {
  const desktop = await browser.newContext({ viewport: { width: 1366, height: 768 } }), phone = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const a = await Client.open(desktop, 'An'); await expect(a.page.getByText('Chưa kết nối máy chủ')).toHaveCount(0);
  await a.button('Tạo phòng').click(); await a.page.getByRole('radio', { name: 'Thung lũng xanh' }).click(); await a.button('Tạo phòng').click();
  const code = (await a.page.getByTestId('code').innerText()).trim(); expect(code).toMatch(/^[A-Z0-9]{5}$/);
  const b = await Client.open(phone, 'Bình', `/?room=${code}`); await expect(b.page.getByTestId('code')).toHaveText(code);
  await b.button(/^Sẵn sàng$/).click(); await expect(a.page.getByText('Sẵn sàng').first()).toBeVisible();
  await a.page.screenshot({ path: `${shots}/room-1366x768.png` }); await b.page.screenshot({ path: `${shots}/room-844x390.png` });
  await a.button('Bắt đầu').click(); await expect(a.page.locator('.fire')).toBeVisible({ timeout: 30_000 }); await expect(b.page.locator('.fire')).toBeVisible({ timeout: 30_000 });
  clients.push(a, b); expect(a.you).not.toBe(b.you); expect(a.snap!.matchId).toBe(b.snap!.matchId);

  const plan = [['HEAVY', 'Pháo hạng nặng'], ['BOUNCE', 'Đạn nảy'], ['DRILL', 'Đạn khoan'], ['STANDARD', 'Đạn thường']] as const; const left: Record<string, Record<string, number>> = {};
  let turns = 0, reloaded = false;
  while (!a.over && turns < 40) {
    await expect.poll(() => !!a.over || (!!a.turn && a.turn.turnId === b.turn?.turnId && Date.now() > a.turn.at + 250 && !a.events.some((e) => (e.type === 'weapon:fire' || e.type === 'turn:end') && e.seq > a.turn!.seq)), { timeout: 40_000 }).toBe(true);
    if (a.over) break;
    const me = a.turn!.tankId === a.you ? a : b, foe = me === a ? b : a, turn = me.turn!.turnId;
    await expect(me.page.locator('.fire')).toBeEnabled({ timeout: 12_000 }); await expect(foe.page.locator('.fire')).toBeDisabled();
    const ammo = (left[me.you] ??= { HEAVY: WEAPONS.HEAVY.ammo, BOUNCE: 0, DRILL: 0, STANDARD: 1e9 }), [weapon, label] = plan.find(([w]) => ammo[w] > 0)!; ammo[weapon]--;
    await me.aimAndFire(foe.you, weapon, label); turns++;
    await expect.poll(() => foe.events.some((e) => e.type === 'weapon:fire' && e.seq > foe.turn!.seq) || foe.turn!.turnId > turn || !!foe.over, { timeout: 8000 }).toBe(true);
    if (turns === 1) { await me.page.waitForTimeout(900); await foe.page.screenshot({ path: `${shots}/pvp-flight-${foe === a ? '1366x768' : '844x390'}.png` }); }
    if (turns === 3 && !reloaded) {
      // reload one browser in the middle of the match: it must come back to the same fight
      reloaded = true; await expect.poll(() => a.turn!.turnId > turn || !!a.over, { timeout: 40_000 }).toBe(true); const id = b.snap!.matchId; await b.page.reload(); await expect.poll(() => b.snaps, { timeout: 20_000 }).toBe(2); expect(b.snap!.matchId).toBe(id);
      await expect(b.page.locator('.fire')).toBeAttached({ timeout: 20_000 }); await expect.poll(async () => (await b.probe()).checksum).toBe(b.terrain().checksum());
    }
  }
  expect(a.over, `no winner after ${turns} shots`).toBeTruthy();
  const result = a.over!.result, first = a.snap!.matchId; await expect.poll(() => !!b.over).toBe(true); expect(b.over!.result).toEqual(result);
  const winner = result.players.find((p) => p.won)!.id, w = winner === a.you ? a : b, l = w === a ? b : a;
  await expect(w.page.getByText('Chiến thắng', { exact: true })).toBeVisible({ timeout: 25_000 }); await expect(l.page.getByText('Thất bại', { exact: true })).toBeVisible({ timeout: 25_000 });
  // what both players see on screen is built from the same terrain as the server
  const [pa, pb] = await Promise.all([a.probe(), b.probe()]); expect(pa.checksum).toBe(pb.checksum); expect(pa.checksum).toBe(a.terrain().checksum());
  await a.page.screenshot({ path: `${shots}/result-1366x768.png` }); await b.page.screenshot({ path: `${shots}/result-844x390.png` });
  await a.button('Xem replay').click(); await expect(a.page.locator('.hud')).toBeVisible(); await a.page.waitForTimeout(2500); await a.button('Đóng').click();
  await b.button('Về phòng').click(); await b.button(/^Sẵn sàng$/).click(); await expect(a.page.getByTestId('code')).toHaveText(code); await a.button('Bắt đầu').click(); await expect.poll(() => a.snap!.matchId !== first && a.snap!.matchId === b.snap!.matchId, { timeout: 15_000 }).toBe(true);
  expect(a.errors).toEqual([]); expect(b.errors).toEqual([]); console.log(`match decided after ${turns} shots, ${result.rounds} rounds`);
});
