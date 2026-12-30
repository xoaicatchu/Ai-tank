import { createServer } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { generateMap, Terrain, type CarveOp } from '@tl/physics';
import type { GameEvent, MatchSnapshot, RoomState } from '@tl/protocol';
import { createApp } from '../src/app';
import type { Config } from '../src/config';
import { Hub } from '../src/lobby/hub';
import type { Cache } from '../src/store/cache';
import type { Store } from '../src/store/store';

/** A mail server that only listens: the letters it was given, newest last. For TEST_URL start the server with GMAIL_USER, GMAIL_PASS=app-pass and MAIL_HOST, MAIL_PORT=2525, MAIL_TLS=off. */
export const letters: { to: string; code: string; raw: string }[] = [];
export const post = { pass: 'app-pass' };
async function mailServer() {
  const s = createServer((c) => {
    let buf = '', to = '', data = false; c.on('error', () => {}); c.write('220 test\r\n');
    c.on('data', (d) => {
      buf += d; for (;;) {
        const i = buf.indexOf(data ? '\r\n.\r\n' : '\r\n'); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + (data ? 5 : 2));
        if (data) { data = false; const text = Buffer.from(l.split('\r\n\r\n')[1], 'base64').toString(); letters.push({ to, code: /\b\d{6}\b/.exec(text)![0], raw: l }); c.write('250 ok\r\n'); }
        else if (l.startsWith('EHLO')) c.write('250-test\r\n250 AUTH PLAIN\r\n');
        else if (l.startsWith('AUTH PLAIN ')) c.write(Buffer.from(l.slice(11), 'base64').toString().endsWith(`\0${post.pass}`) ? '235 ok\r\n' : '535-5.7.8 no\r\n535 5.7.8 no\r\n');
        else if (l.startsWith('RCPT TO:<')) { to = l.slice(9, -1); c.write(to.startsWith('nobody') ? '550 unknown\r\n' : '250 ok\r\n'); }
        else if (l === 'DATA') { data = true; c.write('354 go\r\n'); } else if (l === 'QUIT') c.end('221 bye\r\n'); else c.write('250 ok\r\n');
      }
    });
  });
  await new Promise<void>((ok) => s.listen(process.env.TEST_URL ? 2525 : 0, '127.0.0.1', ok)); s.unref(); return (s.address() as { port: number }).port;
}
/** TEST_URL runs the same tests against a server that is already up, such as the Cloudflare one. */
export async function boot(o: Partial<Config> = {}, withMail = false) {
  const mail = withMail ? { host: '127.0.0.1', port: await mailServer(), tls: false, user: 'game@test.vn', pass: 'app-pass' } : null;
  if (process.env.TEST_URL) return { app: { close: async () => {} }, url: process.env.TEST_URL } as unknown as { app: { close(): Promise<void> }; store: Store; cache: Cache; hub: Hub; url: string };
  const { app, store, cache } = await createApp({ guestsPerHour: 1e6, socketsPerIp: 1e4, mail, authTries: 1e4, mailsPerIp: 1e4, accountsPerIp: 1e4, ...o, databaseUrl: process.env.TEST_DATABASE_URL ?? null, redisUrl: process.env.TEST_REDIS_URL ?? null });
  app.useLogger(['error', 'fatal']); await app.listen(0, '127.0.0.1');
  return { app, store, cache, hub: app.get(Hub), url: await app.getUrl() };
}
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function until<T>(f: () => T | undefined | null | false, ms = 15000): Promise<T> { const t = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timed out: ${f}`); await wait(15); } }
export const loadout = { type: 'RANGER', paint: '#6b8e3d', loadout: ['REPAIR', 'SHIELD'] };
export const settings = { mode: '1v1', map: 'GREEN_VALLEY', turnSeconds: 25, items: true, friendlyFire: true, crates: false };

/** A player as the browser sees it: only HTTP, socket and what arrives there. */
export class Player {
  token = ''; id = ''; elo = 0; sock!: Socket; room: RoomState | null = null; snap: MatchSnapshot | null = null; snaps = 0; events: GameEvent[] = []; closed: string[] = []; chat: { text: string; system?: boolean }[] = []; ratings: Record<string, { before: number; delta: number }> | null = null;
  carves: CarveOp[] = []; private n = 0;
  constructor(readonly url: string, readonly name: string) {}
  async http(path: string, method = 'GET', body?: unknown) { const r = await fetch(`${this.url}/api${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${this.token}` }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: (await r.json()) as any }; }
  async login() { const r = await this.http('/auth/guest', 'POST', { name: this.name }); this.token = r.body.token; this.id = r.body.user.id; this.elo = r.body.user.elo; await this.open(); return this; }
  async open() {
    const mine = (this.sock = io(this.url, { auth: { token: this.token }, transports: ['websocket'], forceNew: true, reconnection: false }));
    this.sock.on('room:update', (r) => (this.room = r)); this.sock.on('room:closed', (r) => { this.closed.push(r.reason); if (this.sock === mine) this.room = null; }); this.sock.on('chat:message', (m) => this.chat.push(m)); this.sock.on('match:rating', (r) => (this.ratings = r));
    this.sock.on('match:snapshot', (m) => { this.snap = m.snapshot; this.snaps++; this.events = []; this.carves = [...m.snapshot.carves]; });
    this.sock.onAny((_e, e) => { if (e && 'seq' in e && 'at' in e) { this.events.push(e); if (e.type === 'terrain:destroy') this.carves.push(e.op); } });
    await new Promise<void>((ok, no) => { this.sock.once('connect', () => ok()); this.sock.once('connect_error', no); });
  }
  /** both steps of registering */
  async register(username: string, password: string, email = `${username}@test.vn`) { const c = await this.http('/auth/code', 'POST', { username, email }); if (c.status !== 200) return c; return this.http('/auth/register', 'POST', { username, password, email, code: letters.at(-1)!.code }); }
  ask(ev: string, body: object = {}): Promise<{ ok: boolean; error?: string; [k: string]: unknown }> { return this.sock.timeout(5000).emitWithAck(ev, body); }
  of<T extends GameEvent['type']>(t: T) { return this.events.filter((e) => e.type === t) as Extract<GameEvent, { type: T }>[]; }
  get turn() { return this.of('turn:start').at(-1); }
  fire(o: object = {}) { return this.ask('weapon:fire', { matchId: this.snap!.matchId, turnId: this.turn!.turnId, actionId: `${this.id}-${this.n++}`, angle: 60, power: 55, direction: 1, weaponId: 'STANDARD', ...o }); }
  /** rebuilds the battlefield from the seed and the deltas this client received */
  terrain() { const s = this.snap!, t: Terrain = generateMap(s.config.map, s.config.seed, s.width, s.players).terrain; for (const c of this.carves) t.carve(c); return t.checksum(); }
}
/** Two people in one room, match running, first turn announced. */
export async function duel(url: string, over: object = {}) {
  const [a, b] = await Promise.all([new Player(url, 'An').login(), new Player(url, 'Bình').login()]);
  const r = await a.ask('room:create', { settings: { ...settings, ...over }, isPublic: false, loadout }); await b.ask('room:join', { code: r.code, loadout });
  await b.ask('player:ready', { ready: true }); await a.ask('match:start'); await until(() => a.turn && b.turn);
  const first = a.turn!.tankId === a.id ? a : b; return { a, b, now: first, later: first === a ? b : a, code: r.code as string };
}
