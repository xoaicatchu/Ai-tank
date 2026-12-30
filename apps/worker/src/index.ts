import { randomBytes } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
// @ts-expect-error provided by the Workers runtime
import { DurableObject } from 'cloudflare:workers';
import { AuthService } from '../../server/src/auth/auth.service';
import type { Config } from '../../server/src/config';
import { ApiController } from '../../server/src/http/api.controller';
import { GameGateway } from '../../server/src/lobby/game.gateway';
import { Hub } from '../../server/src/lobby/hub';
import { mailFrom } from '../../server/src/auth/mail';
import { SqliteCache } from './cache';
import { HttpException, JwtService } from './shim';
import { WireSocket } from './socket';
import { SqliteStore, type Sql } from './sqlite.store';

interface Env { GAME: { getByName(n: string, o?: object): { fetch(r: Request): Promise<Response> } }; ORIGINS?: string; GUESTS?: string; SOCKETS?: string; /** secrets of the mailbox that sends the codes; without them nobody can register */ GMAIL_USER?: string; GMAIL_PASS?: string; /** higher limits, for tests only */ MAILS?: string }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Every room, the queue and all accounts live in this one object, so all players meet. It sleeps when nobody is connected. */
export class Game extends DurableObject {
  declare ctx: { storage: { setAlarm(at: number): Promise<void> } }; private hub: Hub; private gate: GameGateway; private api: ApiController; private auth: AuthService;
  constructor(ctx: { storage: { sql: Sql } }, env: Env) {
    super(ctx, env); const sql = ctx.storage.sql, store = new SqliteStore(sql), cache = new SqliteCache(sql);
    sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)'); sql.exec("INSERT OR IGNORE INTO kv VALUES ('jwt', ?)", randomBytes(32).toString('hex'));
    const secret = sql.exec("SELECT v FROM kv WHERE k = 'jwt'").toArray()[0].v as string, cfg = { trustProxy: 0, guestsPerHour: +(env.GUESTS ?? 60), socketsPerIp: +(env.SOCKETS ?? 40), mail: mailFrom(env as never), authTries: +(env.MAILS ?? 20), mailsPerDay: 400, mailsPerIp: +(env.MAILS ?? 10), accountsPerIp: +(env.MAILS ?? 3) } as Config;
    this.auth = new AuthService(new JwtService(secret) as never, store, cache); this.hub = new Hub(store, cache); this.gate = new GameGateway(this.hub, this.auth, cfg); this.api = new ApiController(this.auth, store, cache, cfg, this.hub);
    // the gateway hands over its check for new connections once; each WireSocket runs it
    this.gate.afterInit({ use: (f: never) => { this.check = f; } } as never);
  }
  /** Cloudflare drops an object nobody is connected to after a minute or two. While a room waits for its owner to come back from another app, an alarm keeps it. */
  private stay() { const n = this.hub.stats(); if (n.rooms && !n.players_online) void this.ctx.storage.setAlarm(Date.now() + 45_000); }
  alarm() { this.stay(); }
  private check!: (s: unknown, next: (e?: Error) => void) => void;
  async fetch(q: Request): Promise<Response> {
    const { pathname } = new URL(q.url), ip = q.headers.get('cf-connecting-ip') ?? 'local';
    if (pathname === '/socket.io/') {
      if (q.headers.get('upgrade') !== 'websocket') return json({ error: 'WEBSOCKET_ONLY' }, 426);
      const [there, here] = Object.values(new (globalThis as never as { WebSocketPair: new () => Record<string, WebSocket> }).WebSocketPair()); (here as never as { accept(): void }).accept();
      new WireSocket(here, ip, (s) => new Promise((ok) => { this.check(s, (e) => { if (!e) s.data.ready = () => this.gate.handleConnection(s as never); ok(e ? e.message : null); }); }), (s) => { this.gate.handleDisconnect(s as never); this.stay(); });
      return new Response(null, { status: 101, webSocket: there } as ResponseInit);
    }
    try { return await this.route(q, pathname, ip); } catch (e) { if (e instanceof HttpException) return json(e.body, e.status); console.error((e as Error).stack); return json({ error: 'UNAVAILABLE' }, 500); }
  }
  private async route(q: Request, path: string, ip: string) {
    const req = { ip, headers: { authorization: q.headers.get('authorization') ?? undefined } } as never, a = this.api;
    let body: unknown; if (q.method !== 'GET') { const t = await q.text(); if (t.length > 8192) return json({ error: 'INVALID' }, 413); try { body = t ? JSON.parse(t) : {}; } catch { return json({ error: 'INVALID' }, 400); } }
    switch (`${q.method} ${path}`) {
      case 'POST /api/auth/guest': return json(await a.guest(req, body));
      case 'POST /api/auth/code': return json(await a.code(req, body));
      case 'POST /api/auth/register': return json(await a.register(req, body));
      case 'POST /api/auth/login': return json(await a.login(req, body));
      case 'GET /api/me': return json(await a.whoami(req));
      case 'PATCH /api/me': return json(await a.rename(req, body));
      case 'GET /api/save': return json(await a.load(req));
      case 'POST /api/save': return json(await a.save(req, body));
      case 'GET /api/rooms': return json(a.rooms());
      case 'GET /api/leaderboard': return json(await a.leaderboard());
      case 'GET /api/history': return json(await a.history(req));
      case 'GET /health': return json({ ok: true, mail: a.mailState(), ...this.hub.stats() });
    }
    if (q.method === 'GET' && path.startsWith('/api/replay/')) {
      // Unpacked here. The runtime unpacks a body labelled gzip on its way out of this object but leaves the label on, and no browser can read that. Cloudflare packs the answer again by itself.
      let out = json({ error: 'NOT_FOUND' }, 404); const h = new Headers();
      await a.replay(path.slice(12), req, { status: () => ({ json() {} }), setHeader: (k: string, v: string) => { if (k !== 'content-encoding') h.set(k, v); }, end: (z: Uint8Array) => { out = new Response(gunzipSync(z) as never, { headers: h }); } } as never); return out;
    }
    return json({ error: 'NOT_FOUND' }, 404);
  }
}
export default {
  async fetch(q: Request, env: Env): Promise<Response> {
    const origin = q.headers.get('origin'), ok = !!origin && ((env.ORIGINS ?? '').split(',').includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
    // a browser always names the page it calls from; only the game's own pages may play here
    if (origin && !ok) return json({ error: 'ORIGIN' }, 403);
    const cors: Record<string, string> = ok ? { 'access-control-allow-origin': origin, vary: 'origin' } : {};
    if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PATCH', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } });
    const r = await env.GAME.getByName('world', { locationHint: 'apac' }).fetch(q); if (r.status === 101) return r;
    const h = new Headers(r.headers); for (const [k, v] of Object.entries(cors)) h.set(k, v); h.set('x-content-type-options', 'nosniff');
    return new Response(r.body, { status: r.status, headers: h });
  },
};
