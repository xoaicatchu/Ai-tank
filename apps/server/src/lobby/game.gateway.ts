import { Inject, Logger } from '@nestjs/common';
import { WebSocketGateway, type OnGatewayConnection, type OnGatewayDisconnect, type OnGatewayInit } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { C2S, ChatSchema, IntentSchema, QueueSchema, RoomCreateSchema, RoomJoinSchema, RoomUpdateSchema } from '@tl/protocol';
import { AuthService } from '../auth/auth.service';
import { CONFIG, type Config } from '../config';
import { metrics } from '../metrics';
import type { User } from '../store/store';
import { Hub } from './hub';

/** Allows `burst` calls at once and `rate` per second after that. */
class Bucket { private left: number; private at = Date.now(); constructor(private burst: number, private rate: number) { this.left = burst; } take() { const n = Date.now(); this.left = Math.min(this.burst, this.left + ((n - this.at) / 1000) * this.rate); this.at = n; if (this.left < 1) return false; this.left--; return true; } }
const INTENTS: Record<string, string> = { [C2S.fire]: 'FIRE', [C2S.move]: 'MOVE', [C2S.aim]: 'AIM', [C2S.select]: 'SELECT', [C2S.item]: 'ITEM', [C2S.skill]: 'SKILL', [C2S.fly]: 'FLY', [C2S.skip]: 'SKIP' };
const None = z.unknown();

@WebSocketGateway({ pingInterval: 5000, pingTimeout: 8000, maxHttpBufferSize: 8192, serveClient: false })
export class GameGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private log = new Logger('Gateway'); private sockets = new Map<string, Socket>(); private perIp = new Map<string, number>();
  constructor(@Inject(Hub) private hub: Hub, @Inject(AuthService) private auth: AuthService, @Inject(CONFIG) private cfg: Config) {}
  afterInit(io: Server) {
    io.use((s, next) => { void this.auth.verify(s.handshake.auth?.token).then((u) => { if (!u) return next(new Error('UNAUTHORIZED')); s.data.user = u; next(); }, () => next(new Error('UNAVAILABLE'))); });
    this.hub.send = (id, event, data) => { this.sockets.get(id)?.emit(event, data); };
  }
  private ip(s: Socket) {
    const chain = String(s.handshake.headers['x-forwarded-for'] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
    return (this.cfg.trustProxy > 0 && chain[chain.length - this.cfg.trustProxy]) || s.handshake.address;
  }
  handleConnection(s: Socket) {
    const u = s.data.user as User, ip = this.ip(s), n = (this.perIp.get(ip) ?? 0) + 1; this.perIp.set(ip, n); s.data.ip = ip;
    if (n > this.cfg.socketsPerIp) { s.emit('room:closed', { reason: 'RATE_LIMITED' }); s.disconnect(true); return; }
    // one live connection per account: the newest tab wins
    const old = this.sockets.get(u.id); this.sockets.set(u.id, s); if (old) { old.emit('room:closed', { reason: 'REPLACED' }); old.disconnect(true); }
    this.wire(s, u); this.hub.connect(u); metrics.inc('connections_total');
  }
  handleDisconnect(s: Socket) {
    const ip = s.data.ip as string | undefined; if (ip) { const n = (this.perIp.get(ip) ?? 1) - 1; if (n > 0) this.perIp.set(ip, n); else this.perIp.delete(ip); }
    const u = s.data.user as User | undefined; if (u && this.sockets.get(u.id) === s) { this.sockets.delete(u.id); this.hub.disconnect(u.id); }
  }
  /** Every message passes the same gate: rate limit, schema, handler, acknowledgement. */
  private wire(s: Socket, u: User) {
    const all = new Bucket(80, 45), chat = new Bucket(5, 0.7), room = new Bucket(12, 3); let abuse = 0;
    const on = <T extends z.ZodTypeAny>(event: string, schema: T, run: (d: z.output<T>, raw: Record<string, unknown>) => unknown, extra?: Bucket) => {
      s.on(event, async (raw: unknown, ack?: unknown) => {
        const reply = (r: unknown) => { if (typeof ack === 'function') ack(r); };
        if (!all.take() || (extra && !extra.take())) { metrics.inc('rate_limited_total'); if (++abuse > 400) s.disconnect(true); return reply({ ok: false, error: 'RATE_LIMITED' }); }
        const d = schema.safeParse(raw); if (!d.success) { metrics.inc('invalid_messages_total'); return reply({ ok: false, error: 'INVALID' }); }
        try { reply(await run(d.data, raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {})); } catch (e) { this.log.error(`${event} failed: ${(e as Error).stack}`); reply({ ok: false, error: 'INVALID' }); }
      });
    };
    const fresh = async () => (await this.auth.verify(s.handshake.auth.token)) ?? u;
    on(C2S.ping, None, () => ({ t: Date.now() }));
    on(C2S.roomCreate, RoomCreateSchema, async (d) => this.hub.create(await fresh(), d), room);
    on(C2S.roomJoin, RoomJoinSchema, async (d) => this.hub.join(await fresh(), d), room);
    on(C2S.roomLeave, None, () => { this.hub.leave(u.id); return { ok: true }; }, room);
    on(C2S.roomUpdate, RoomUpdateSchema, (d) => this.hub.update(u.id, d), room);
    on(C2S.ready, z.object({ ready: z.boolean() }), (d) => this.hub.ready(u.id, d.ready), room);
    on(C2S.start, None, () => this.hub.start(u.id), room);
    on(C2S.chat, ChatSchema, (d) => this.hub.chat(u.id, d.text), chat);
    on(C2S.queueJoin, QueueSchema, async (d) => this.hub.enqueue(await fresh(), d), room);
    on(C2S.queueLeave, None, () => { this.hub.leaveQueue(u.id); return { ok: true }; }, room);
    on(C2S.reconnect, z.object({ matchId: z.string().max(64).optional() }).nullish(), (d) => this.hub.reconnect(u.id, d?.matchId), room);
    for (const [event, type] of Object.entries(INTENTS)) on(event, z.record(z.string(), z.unknown()).transform((d) => ({ ...d, type })).pipe(IntentSchema), (d, raw) => this.hub.intent(u.id, d, typeof raw.matchId === 'string' ? raw.matchId : undefined));
  }
}
