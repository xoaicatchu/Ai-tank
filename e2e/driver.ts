import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { generateMap, previewShot, tankCircle, type CarveOp, type Terrain } from '@tl/physics';
import type { GameEvent, MatchSnapshot } from '@tl/protocol';
import { MAPS, TANK_HIT_RADIUS, WEAPONS, type WeaponId } from '@tl/shared';

export const closeAll = async (b: Browser) => { await Promise.all(b.contexts().map((c) => c.close())); };

/** Drives one browser like a person would and listens to its WebSocket to know what it was told. */
export class Client {
  snap: MatchSnapshot | null = null; you = ''; events: GameEvent[] = []; carves: CarveOp[] = []; snaps = 0; /** use the finger instead of the mouse */ touch = false; errors: string[] = []; private done = 0; private world: Terrain | null = null;
  constructor(readonly name: string, readonly page: Page) {
    page.on('pageerror', (e) => this.errors.push(String(e.stack)));
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => {
      const m = /^42(\[.*)$/s.exec(String(payload)); if (!m) return; const [name, d] = JSON.parse(m[1]);
      if (name === 'match:snapshot') { this.snap = d.snapshot; this.you = d.you; this.snaps++; this.events = []; this.carves = [...d.snapshot.carves]; this.done = 0; this.world = null; }
      else if (d && typeof d === 'object' && 'seq' in d) { this.events.push(d); if (d.type === 'terrain:destroy') this.carves.push(d.op); }
    }));
  }
  static async open(ctx: BrowserContext, name: string, url = '/') {
    await ctx.addInitScript((n) => { localStorage.setItem('tl-debug', '1'); /* no graphics card here: full sharpness would only make the test slow */ localStorage.setItem('tl-dpr', '1'); if (!localStorage.getItem('tl-prefs')) localStorage.setItem('tl-prefs', JSON.stringify({ state: { name: n, deskShots: 2 }, version: 0 })); }, name);
    const c = new Client(name, await ctx.newPage()); await c.page.goto(url); return c;
  }
  /** out of the battle by the menu; only a battle that counts asks a second time */
  async leaveBattle() { await this.button('Bỏ trận').click(); const sure = this.page.getByRole('alertdialog').getByRole('button', { name: 'Bỏ trận' }); if (await sure.count()) await sure.click(); }
  button(name: string | RegExp) { return this.page.getByRole('button', { name }); }
  probe() { return this.page.evaluate(() => (window as unknown as { __tl: () => { checksum: number; carves: number; tanks: { id: string; hp: number; x: number }[]; particles: number; objects: number; fps: number } }).__tl()); }
  /** the running turn: from the last announcement, or from the snapshot right after a reload */
  get turn(): { turnId: number; tankId: string; wind: number; at: number; seq: number } | undefined {
    const e = this.events.findLast((x) => x.type === 'turn:start') as Extract<GameEvent, { type: 'turn:start' }> | undefined, s = this.snap;
    return e ?? (s?.current && s.phase === 'aiming' ? { turnId: s.turnId, tankId: s.current, wind: s.wind, at: 0, seq: s.seq } : undefined);
  }
  get over() { return this.events.find((e) => e.type === 'match:end') as Extract<GameEvent, { type: 'match:end' }> | undefined; }
  terrain() { this.world ??= generateMap(this.snap!.config.map, this.snap!.config.seed, this.snap!.width, this.snap!.players).terrain; for (; this.done < this.carves.length; this.done++) this.world.carve(this.carves[this.done]); return this.world; }
  /** last known place of a tank, from the messages alone */
  where(id: string) {
    const p = { ...this.snap!.tanks.find((t) => t.id === id)! };
    for (const e of this.events) if ('tankId' in e && e.tankId === id) { if (e.type === 'tank:move') Object.assign(p, { x: e.x, y: e.y, tilt: e.tilt }); if (e.type === 'tank:motion') { const [x, y, tilt] = e.path.slice(-3); Object.assign(p, { x, y, tilt }); } if (e.type === 'tank:damage') p.hp = e.hp; if (e.type === 'tank:respawn') Object.assign(p, { x: e.x, y: e.y, tilt: e.tilt }); if (e.type === 'tank:aim') p.angle = e.angle; }
    return p;
  }
  /** finds an angle and power that land on the enemy, the way a good player estimates it */
  solve(foe: string, weapon: WeaponId) {
    const me = this.where(this.you), it = this.where(foe), t = this.terrain(), env = { gravity: MAPS[this.snap!.config.map].gravity, wind: this.turn!.wind }, dir = it.x > me.x ? 1 : -1; let best = { d: 1e9, angle: 45, power: 60 };
    for (let angle = 30; angle <= 78; angle += 3) for (let power = 25; power <= 100; power += 1.5) {
      const r = previewShot(t, { x: me.x, y: me.y, tilt: me.tilt, angle, power, dir: dir as 1 | -1, spec: WEAPONS[weapon].projectile }, env, [tankCircle(it.x, it.y, TANK_HIT_RADIUS)], 12, 1), x = r.points.at(-2)!, y = r.points.at(-1)!, d = Math.hypot(x - it.x, y - (it.y - 18));
      if (d < best.d) best = { d, angle, power };
    }
    return best;
  }
  async aimAndFire(foe: string, weapon: WeaponId, label: string) {
    const s = this.solve(foe, weapon), k = this.page.keyboard, tap = (l: Locator) => (this.touch ? l.tap() : l.click());
    // thumb controls: the shell in the barrel opens the six, and the stick carries the angle in its name; the desk shows both in the open
    const loaded = this.page.locator('.loaded'), thumbs = (await loaded.count()) > 0;
    if (thumbs) { await tap(loaded); await tap(this.page.locator('.picker').getByRole('button', { name: label })); await expect(this.page.locator('.picker')).toHaveCount(0); await expect(loaded).toHaveAccessibleName(`Đạn mang theo: ${label}`); } else await tap(this.button(label));
    const dial = async () => parseFloat((thumbs ? /[\d.,]+/.exec((await this.page.locator('.stick').getAttribute('aria-label'))!)![0] : await this.page.locator('.hud-bc .stencil').first().innerText()).replace(',', '.'));
    for (let guard = 0; guard < 90; guard++) { const d = Math.round(s.angle - (await dial())); if (!d) break; for (let i = 0; i < Math.min(15, Math.abs(d)); i++) await k.press(d > 0 ? 'w' : 's'); }
    if (!thumbs) { await holdSpace(this.page, s.power); return s; }
    const bar = (await this.page.getByRole('slider', { name: 'Lực', exact: true }).boundingBox())!; const at = [bar.x + (bar.width * s.power) / 100, bar.y + bar.height / 2] as const; await (this.touch ? this.page.touchscreen.tap(...at) : this.page.mouse.click(...at));
    await tap(this.button(/^BẮN$/)); return s;
  }
}
/** On a computer the force only runs under a held key: holds Space inside the page for as long as the force needs, so that a slow machine does not add to it. */
export const holdSpace = (page: Page, power: number) => page.evaluate(async (ms) => {
  const key = (type: string) => document.body.dispatchEvent(new KeyboardEvent(type, { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
  const end = performance.now() + ms; key('keydown'); await new Promise((r) => setTimeout(r, ms - 80)); while (performance.now() < end); key('keyup');
}, power * 36);
