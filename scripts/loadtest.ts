/** pnpm loadtest [url] [matches] [seconds]: real sockets, real matches, scripted players. */
import { io, type Socket } from 'socket.io-client';
const [url = 'http://127.0.0.1:3000', nMatches = '50', secs = '45'] = process.argv.slice(2), N = +nMatches;
const loadout = { type: 'RANGER', paint: '#6b8e3d', loadout: ['REPAIR'] }, rtt: number[] = [], fireAck: number[] = []; let shots = 0, events = 0, bytes = 0, errors = 0, ended = 0, connected = 0;
const pct = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]?.toFixed(1) ?? '-';
interface P { s: Socket; id: string }
async function player(i: number): Promise<P> {
  const r = await fetch(`${url}/api/auth/guest`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `L${i}` }) }); if (!r.ok) throw new Error(`guest ${r.status} (start the server with GUESTS_PER_HOUR=100000 SOCKETS_PER_IP=10000)`);
  const { token, user } = (await r.json()) as { token: string; user: { id: string } }, s = io(url, { auth: { token }, transports: ['websocket'], forceNew: true }); await new Promise<void>((ok, no) => { s.once('connect', () => ok()); s.once('connect_error', no); }); connected++;
  s.io.engine.on('packet', (p: { data?: string }) => { bytes += p.data?.length ?? 0; }); s.onAny((_n, e) => { if (e?.seq) events++; }); s.on('disconnect', () => { connected--; });
  s.on('match:end', () => ended++);
  s.on('turn:start', (t: { tankId: string; turnId: number; at: number }) => { if (t.tankId !== user.id) return; setTimeout(async () => { const t0 = performance.now(); try { const a = await s.timeout(5000).emitWithAck('weapon:fire', { turnId: t.turnId, actionId: `${t.turnId}`, angle: 40 + Math.random() * 40, power: 50 + Math.random() * 50, direction: Math.random() < 0.5 ? 1 : -1, weaponId: 'STANDARD' }); fireAck.push(performance.now() - t0); if (a.ok) shots++; else errors++; } catch { errors++; } }, Math.max(0, t.at - Date.now()) + 300 + Math.random() * 900); });
  return { s, id: user.id };
}
async function main() {
  const ps: P[] = []; for (let i = 0; i < N * 2; i += 20) ps.push(...(await Promise.all(Array.from({ length: Math.min(20, N * 2 - i) }, (_, k) => player(i + k)))));
  for (let i = 0; i < N; i++) { const [a, b] = [ps[i * 2].s, ps[i * 2 + 1].s]; const r = await a.emitWithAck('room:create', { settings: { mode: '1v1', map: 'RANDOM', turnSeconds: 25, items: true, friendlyFire: true, crates: true }, isPublic: false, loadout }); await b.emitWithAck('room:join', { code: r.code, loadout }); await b.emitWithAck('player:ready', { ready: true }); const g = await a.emitWithAck('match:start', {}); if (!g.ok) errors++; }
  console.log(`${connected} sockets, ${N} matches running`); const t0 = Date.now(), b0 = bytes;
  const ping = setInterval(() => { for (const p of ps.slice(0, 40)) { const t = performance.now(); p.s.emit('net:ping', {}, () => rtt.push(performance.now() - t)); } }, 500);
  await new Promise((r) => setTimeout(r, +secs * 1000)); clearInterval(ping); const dt = (Date.now() - t0) / 1000;
  const m = await (await fetch(`${url}/metrics`)).text(), g = (k: string) => m.match(new RegExp(`^tl_${k} (.*)$`, 'm'))?.[1] ?? '-';
  console.log(JSON.stringify({ matches: N, sockets: connected, shots, ended, errors, eventsPerSec: Math.round(events / dt), kbPerSecPerPlayer: +((bytes - b0) / dt / 1024 / (N * 2)).toFixed(2), pingMs: { p50: pct(rtt, 0.5), p95: pct(rtt, 0.95), p99: pct(rtt, 0.99) }, fireAckMs: { p50: pct(fireAck, 0.5), p95: pct(fireAck, 0.95), p99: pct(fireAck, 0.99) }, serverRssMb: Math.round(+g('memory_rss_bytes') / 1048576), slowTicks: g('slow_ticks_total'), eventLoopP99ms: g('event_loop_p99_ms') }, null, 1));
  process.exit(0);
}
void main();
