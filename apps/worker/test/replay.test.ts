import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, it, vi } from 'vitest';
import type { MatchRecord } from '../../server/src/store/store';
import { SqliteStore, type Sql } from '../src/sqlite.store';

vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown) {} } }));
vi.mock('@nestjs/common', () => import('../src/shim')); vi.mock('@nestjs/websockets', () => import('../src/shim')); vi.mock('@nestjs/jwt', () => import('../src/shim'));

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
function sql(): Sql {
  const db = new DatabaseSync(':memory:');
  return { exec(q, ...v) { if (!v.length && /;\s*\S/.test(q)) { db.exec(q); return { toArray: () => [] }; } const rows = db.prepare(q).all(...(v.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)) as never[])); return { toArray: () => rows as Record<string, unknown>[] }; } };
}
it('sends a replay every browser can read', async () => {
  const { default: worker, Game } = await import('../src/index'), db = sql(), game = new Game({ storage: { sql: db } } as never, {} as never);
  // as the Workers runtime does it: a body labelled gzip is unpacked between the object and the worker, the label stays
  const env = { GAME: { getByName: () => ({ async fetch(q: Request) { const r = await game.fetch(q); return r.headers.get('content-encoding') === 'gzip' ? new Response(gunzipSync(await r.arrayBuffer()), { status: r.status, headers: r.headers }) : r; } }) } };
  const id = '10dc13b8-21f4-48fa-8014-aadeeb41a04d', data = { version: '1', start: { matchId: id }, events: [{ type: 'match:start', name: 'Bình' }] };
  await new SqliteStore(db).recordMatch({ id, map: 'GREEN_VALLEY', mode: '1v1', ranked: false, startedAt: new Date(), result: { winner: 0, players: [] }, humans: new Set(), elo: {}, replay: gzipSync(JSON.stringify(data)) } as never as MatchRecord);
  const get = (path: string) => worker.fetch(new Request(`http://localhost${path}`, { headers: { origin: 'http://localhost:5173' } }), env as never);
  const r = await get(`/api/replay/${id}?v=2`), raw = Buffer.from(await r.arrayBuffer());
  expect(r.status).toBe(200); expect(r.headers.get('content-type')).toBe('application/json'); expect(r.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  expect(JSON.parse((r.headers.get('content-encoding') === 'gzip' ? gunzipSync(raw) : raw).toString())).toEqual(data);
  expect((await get('/api/replay/10dc13b8-21f4-48fa-8014-aadeeb41a04e')).status).toBe(404);
});
