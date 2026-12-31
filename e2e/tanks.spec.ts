import { expect, test } from '@playwright/test';
import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { TANK_IDS, TANKS } from '@tl/shared';
import { packOf } from '../apps/web/src/game/packs';

/** The page without a server (Vercel, play page). Once the pictures of one tank were lost while packing: it could be chosen, but nothing started any more. */
const dir = new URL('../apps/web/', import.meta.url).pathname, base = 'http://offline.test/';
test.describe('offline page', () => {
  test.beforeAll(() => { test.setTimeout(120_000); execSync('node scripts/offline.mjs', { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore', env: { ...process.env, VITE_SERVER: '' } }); });

  test('every picture is in its pack and every tank starts the game and a battle', async ({ browser }) => {
    test.setTimeout(420_000);
    const packs: Record<string, Record<string, string>> = {};
    for (const f of readdirSync(`${dir}dist-offline/assets`)) { const m = /^pack-(.+)\.json$/.exec(f); if (m) packs[m[1]] = JSON.parse(readFileSync(`${dir}dist-offline/assets/${f}`, 'utf8')); }
    for (const f of readdirSync(`${dir}src/art`)) { const n = f.replace(/\.webp$/, ''), g = f.endsWith('.webp') && packOf(n); if (g) expect(packs[g]?.[n]?.length ?? 0, `${n} in pack ${g}`).toBeGreaterThan(100); }
    for (const tank of TANK_IDS) {
      const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true }), errors: string[] = [];
      await ctx.route(`${base}**`, (r) => { const p = new URL(r.request().url()).pathname.slice(1) || 'index.html'; return r.fulfill({ path: `${dir}dist-offline/${p}` }); });
      await ctx.addInitScript(([t, ups]) => { localStorage.setItem('tl-dpr', '1'); localStorage.setItem('tl-view', 'free'); if (!localStorage.getItem('tl-prefs')) localStorage.setItem('tl-prefs', JSON.stringify({ state: { tank: t, ups, stickSeen: true }, version: 6 })); }, [tank, Object.fromEntries(TANK_IDS.filter((t) => TANKS[t].price).map((t) => [t, { lv: TANKS[t].start, pick: [0, 0] }]))] as const);
      const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(base); const g = page.frameLocator('iframe'); await g.getByRole('button', { name: 'Hai người một máy' }).click(); // the player's tank against another one
      await g.getByRole('radiogroup', { name: 'Người chơi 2' }).getByRole('radio', { name: tank, exact: false }).click();
      await g.getByRole('button', { name: 'Bắt đầu' }).click(); await g.locator('.fire.live:enabled').waitFor({ timeout: 40_000 });
      expect(errors, tank).toEqual([]); await ctx.close();
    }
  });
});
