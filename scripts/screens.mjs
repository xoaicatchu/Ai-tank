/** Visits every menu screen at every size, checks the layout and photographs it.
 *  Needs the server (PORT=3311 node dist/main.js in apps/server) and the dev page (API_URL=http://127.0.0.1:3311 pnpm exec vite --port 5311 in apps/web).
 *  node scripts/screens.mjs [size,size] [screen,screen]   pictures: OUT (default /tmp/screens) */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
const exe = process.env.CHROMIUM ?? '/opt/pw-browsers/chromium', out = process.env.OUT ?? '/tmp/screens', url = process.env.URL ?? 'http://127.0.0.1:5311/'; mkdirSync(out, { recursive: true });
const pick = (i, all) => (process.argv[i] && process.argv[i] !== 'all' ? process.argv[i].split(',') : all);
const sizes = pick(2, ['360x640', '390x844', '430x932', '768x1024', '844x390', '1366x768']);
const screens = pick(3, ['home', 'offline', 'garage', 'arsenal', 'solo', 'create', 'join', 'joinempty', 'queue', 'room', 'room4', 'roomset', 'leaderboard', 'history', 'settings', 'result', 'result8']);
const MAPS = ['GREEN_VALLEY', 'DESERT_WAR', 'FROZEN_MOUNTAIN', 'VOLCANO_ISLAND', 'DESTROYED_CITY', 'MOON_BASE'], NAMES = ['Pháo thủ 4821', 'Xoài', 'Bình Minh Rực Rỡ', 'An', 'Đại úy Hùng', 'Mít', 'Sấm Sét 99', 'Cốm'];
const board = Array.from({ length: 24 }, (_, i) => ({ id: `u${i}`, name: NAMES[i % 8], username: null, elo: 2140 - i * 43, wins: 60 - i, games: 90 - i, xp: 1 }));
const past = Array.from({ length: 9 }, (_, i) => ({ id: `m${i}`, map: MAPS[i % 6], mode: ['1v1', '2v2', 'ffa'][i % 3], ranked: i % 2 === 0, at: new Date(17e11 + i * 1e7).toISOString(), won: i % 3 !== 1, eloDelta: i % 3 === 1 ? -14 : 18, damage: 1240 - i * 90, kills: i % 4, hasReplay: i !== 2, players: [] }));
const open = Array.from({ length: 6 }, (_, i) => ({ code: `AB${i}CD`, mode: '2v2', map: ['RANDOM', ...MAPS][i], players: 1 + (i % 3), slots: 4, host: NAMES[i] }));
const b = await chromium.launch({ ...(existsSync(exe) ? { executablePath: exe } : {}), args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
let bad = 0;
await Promise.all(sizes.map(async (size) => {
  const [width, height] = size.split('x').map(Number), phone = Math.min(width, height) < 500, ctx = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), p = await ctx.newPage(); let empty = false;
  p.on('pageerror', (e) => { bad++; console.log(size, 'ERROR', e.message); });
  await ctx.addInitScript(() => localStorage.setItem('tl-prefs', JSON.stringify({ state: { name: 'Pháo thủ 4821', quality: 'low' }, version: 3 })));
  await p.route('**/api/leaderboard', (r) => r.fulfill({ json: board })); await p.route('**/api/history', (r) => r.fulfill({ json: past })); await p.route('**/api/rooms', (r) => r.fulfill({ json: empty ? [] : open }));
  await p.goto(url, { waitUntil: 'commit', timeout: 90000 }); await p.waitForSelector('.home', { timeout: 120000 }); await p.waitForTimeout(1200);
  for (const name of screens) {
    empty = name === 'joinempty';
    await p.evaluate(async ([name, NAMES]) => {
      const { useApp, useHud } = await import('/src/store.ts'), a = useApp.getState(), T = ['RANGER', 'TITAN'], ids = Object.keys((await import('/src/store.ts')).usePrefs.getState().paints);
      const player = (i, n, o = {}) => ({ id: i ? `p${i}` : a.userId ?? 'me', name: NAMES[i], team: i % 2, type: ids[i % ids.length], paint: ['#4f7d3a', '#3a78b5', '#b5483a', '#c79a35'][i % 4], elo: 1200 + i * 130, ready: i % 3 !== 1, connected: true, bot: i > 2 ? 'normal' : null, loadout: [], ...o });
      a.go('home'); a.patch({ room: null, notice: null, online: name !== 'offline', chat: [{ id: '1', from: 'x', name: 'Xoài', text: 'Vào đi, bắt đầu nào', at: 1 }], userId: a.userId ?? 'me' }); await new Promise((r) => setTimeout(r, 60));
      const room = (mode, n) => { a.patch({ room: { code: 'K7XQ2', hostId: a.userId ?? 'me', hasPassword: true, isPublic: true, inMatch: false, settings: { mode, map: mode === '1v1' ? 'GREEN_VALLEY' : 'DESERT_WAR', turnSeconds: 25, items: true, friendlyFire: true, crates: true }, players: Array.from({ length: n }, (_, i) => player(i, n)), spectators: [] } }); a.go('room'); };
      if (name === 'offline') a.go('home'); else if (name === 'joinempty') a.go('join'); else if (name === 'queue') { a.patch({ queue: { since: Date.now() - 14000, mode: '1v1', ranked: true, size: 3 } }); a.go('queue'); }
      else if (name === 'room') room('1v1', 1); else if (name === 'room4') room('4v4', 6); else if (name === 'roomset') room('2v2', 2);
      else if (!name.startsWith('result')) a.go(name);
    }, [name, NAMES]);
    if (name === 'roomset') await p.getByRole('button', { name: 'Cài đặt' }).click();
    if (name.startsWith('result')) {
      await p.locator('.home button[aria-label="Chơi với máy"]').click(); await p.getByRole('button', { name: 'Bắt đầu' }).click(); await p.waitForSelector('.hud', { timeout: 60000 }); await p.waitForTimeout(2500);
      await p.evaluate(async ([n, NAMES]) => { const { useHud } = await import('/src/store.ts'), h = useHud.getState(), t = h.tanks; const players = Array.from({ length: n }, (_, i) => ({ id: t[i]?.id ?? `z${i}`, name: NAMES[i], team: i % 2, type: t[i % t.length].type, won: i % 2 === 0, mvp: i === 0, damage: 980 - i * 90, shots: 9, hits: 6 - (i % 4), accuracy: 66, kills: i % 3, favorite: i % 3 ? 'HEAVY' : 'STANDARD', xp: 140 })); useHud.setState({ result: { winner: 0, reason: 'elimination', rounds: 6, players }, ...(n > 2 ? { config: { ...h.config, ranked: true }, eloDelta: Object.fromEntries(players.map((q, i) => [q.id, { before: 1400, delta: i % 2 ? -12 : 14 }])) } : {}) }); }, [name === 'result' ? 2 : 8, NAMES]);
    }
    await p.waitForTimeout(name === 'garage' || name.startsWith('result') ? 1800 : 1000); await p.evaluate(async () => (await import('/src/store.ts')).useApp.getState().patch({ notice: null }));
    await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 5000).map((a) => a.finished.catch(() => {}))));
    const r = await p.evaluate(([touch]) => {
      const W = innerWidth, H = innerHeight, bad = [], root = document.querySelector('.result') ?? document.querySelector('.screen'), label = (e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ').slice(0, 2).join('.')}"${(e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 18)}"`;
      if (document.documentElement.scrollWidth > W || document.documentElement.scrollHeight > H) bad.push('page scrolls');
      // the part of an element that its scrolling parents let through
      const seen = (e) => { const b = e.getBoundingClientRect(); let l = b.left, t = b.top, r = b.right, o = b.bottom, inS = false; for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { const s = getComputedStyle(q); if (/auto|scroll|hidden|clip/.test(s.overflowX + s.overflowY)) { const c = q.getBoundingClientRect(); l = Math.max(l, c.left); t = Math.max(t, c.top); r = Math.min(r, c.right); o = Math.min(o, c.bottom); if (/auto|scroll/.test(s.overflowX + s.overflowY)) inS = true; } } return { l, t, r, b: o, w: b.width, h: b.height, full: b, inS }; };
      const act = [...root.querySelectorAll('button,input,a')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && !(document.querySelector('.result') && !e.closest('.result'))).map((e) => ({ e, ...seen(e) }));
      for (const a of act) { const n = label(a.e); if (!a.inS && (a.full.left < -1 || a.full.top < -1 || a.full.right > W + 1 || a.full.bottom > H + 1)) bad.push(`${n} leaves the screen`); if (touch && (a.w < 43.5 || a.h < 43.5)) bad.push(`${n} ${Math.round(a.w)}x${Math.round(a.h)}`); }
      act.forEach((a, i) => act.slice(i + 1).forEach((c) => { if (a.e.matches('.mode') && c.e.matches('.mode')) return; /* slanted: only their boxes meet */ if (a.e.contains(c.e) || c.e.contains(a.e)) return; const x = Math.min(a.r, c.r) - Math.max(a.l, c.l), y = Math.min(a.b, c.b) - Math.max(a.t, c.t); if (x > 2 && y > 2) bad.push(`${label(a.e)} overlaps ${label(c.e)}`); }));
      for (const e of root.querySelectorAll('b,h1,h2,h3,small,p,span,button,td')) { const s = getComputedStyle(e); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth && s.overflowX === 'hidden' && s.display !== 'inline' && !e.matches('.mode,.go')) bad.push(`cut text ${label(e)}`); const b = seen(e); if (!b.inS && b.w && s.position !== 'absolute' && b.full.right > W + 1) bad.push(`${label(e)} too wide`); }
      const sc = [...root.querySelectorAll('[data-scroll]')].filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => `${String(e.className) || e.tagName} ${e.scrollHeight}/${e.clientHeight}`);
      return { bad: [...new Set(bad)], sc };
    }, [phone]);
    bad += r.bad.length; if (r.bad.length || r.sc.length) console.log(size, name, r.bad.slice(0, 9).join('; '), r.sc.length ? `[scrolls ${r.sc}]` : '');
    await p.screenshot({ path: `${out}/${size}-${name}.png` });
    if (name.startsWith('result')) { await p.evaluate(async () => (await import('/src/store.ts')).useApp.getState().go('home')); await p.waitForTimeout(200); }
  }
  await ctx.close();
}));
await b.close(); console.log(`${bad} findings`);
