import { io, type Socket } from 'socket.io-client';
import { generateMap, Terrain, type CarveOp } from '@tl/physics';
import type { GameEvent, MatchSnapshot, RoomState } from '@tl/protocol';
import { createApp } from '../src/app';
import { Hub } from '../src/lobby/hub';
import type { Cache } from '../src/store/cache';
import type { Store } from '../src/store/store';

/** TEST_URL runs the same tests against a server that is already up, such as the Cloudflare one. */
export async function boot() {
  if (process.env.TEST_URL) return { app: { close: async () => {} }, url: process.env.TEST_URL } as unknown as { app: { close(): Promise<void> }; store: Store; cache: Cache; hub: Hub; url: string };
  const { app, store, cache } = await createApp({ guestsPerHour: 1e6, socketsPerIp: 1e4, databaseUrl: process.env.TEST_DATABASE_URL ?? null, redisUrl: process.env.TEST_REDIS_URL ?? null });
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
