import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { botPerks, MAP_IDS, BOT_NAMES, MODE_SLOTS, TANK_IDS, TANKS, type BotLevel, type GameMode, type PerkId, type TankTypeId } from '@tl/shared';
import { S2C, type ChatMessage, type Intent, type IntentReply, type Loadout, type MatchConfig, type Reply, type RoomSettings, type RoomState, type RoomUpdate } from '@tl/protocol';
import { CACHE, STORE } from '../config';
import { metrics } from '../metrics';
import type { Cache } from '../store/cache';
import type { Store, User } from '../store/store';
import { MatchHost } from './match-host';

interface Member { id: string; name: string; team: number; ready: boolean; connected: boolean; bot: BotLevel | null; type: TankTypeId; paint: string; loadout: PerkId[]; elo: number; games: number; timer?: NodeJS.Timeout }
interface Room {
  code: string; hostId: string; settings: RoomSettings; password: { salt: Buffer; hash: Buffer } | null; isPublic: boolean; ranked: boolean;
  players: Member[]; spectators: Member[]; match: MatchHost | null;
}
interface Waiting { user: User; loadout: Loadout; mode: Exclude<GameMode, 'practice'>; ranked: boolean; since: number }
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** long enough to send the invite in another app and come back */
const LOBBY_GRACE = 300_000, MAX_SPECTATORS = 20;
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });
const key = (pw: string, salt: Buffer) => scryptSync(pw, salt, 32, { N: 1024, r: 8, p: 1 });

/** Rooms, matchmaking and running matches of this process. Talks to players only through `send`. */
@Injectable()
export class Hub implements OnModuleDestroy {
  private log = new Logger('Hub');
  private rooms = new Map<string, Room>(); private where = new Map<string, string>(); private queue = new Map<string, Waiting>();
  private online = new Set<string>();
  send: (userId: string, event: string, data: unknown) => void = () => {};
  /** runs while somebody is connected, so that an empty server can sleep */
  private pairing: NodeJS.Timeout | null = null;
  constructor(@Inject(STORE) private store: Store, @Inject(CACHE) private cache: Cache) {}
  onModuleDestroy() { if (this.pairing) clearInterval(this.pairing); for (const r of this.rooms.values()) { r.match?.stop(); for (const p of [...r.players, ...r.spectators]) clearTimeout(p.timer); } }

  // ------------------------------------------------------------ views
  private view(r: Room): RoomState {
    return {
      code: r.code, hostId: r.hostId, settings: r.settings, hasPassword: !!r.password, ranked: r.ranked, inMatch: !!r.match && !r.match.over, matchId: r.match?.id ?? null,
      players: r.players.map(({ id, name, team, ready, connected, bot, type, paint, elo }) => ({ id, name, team, ready, connected, bot, type, paint, elo })),
      spectators: r.spectators.map(({ id, name }) => ({ id, name })),
    };
  }
  private audience(r: Room) { return [...r.players.filter((p) => !p.bot), ...r.spectators]; }
  private sync(r: Room) { const v = this.view(r); for (const p of this.audience(r)) this.send(p.id, S2C.room, v); }
  private say(r: Room, text: string) { const m: ChatMessage = { id: randomUUID(), from: '', name: '', text, at: Date.now(), system: true }; for (const p of this.audience(r)) this.send(p.id, S2C.chat, m); }
  publicRooms() { return [...this.rooms.values()].filter((r) => r.isPublic && !r.password && !(r.match && !r.match.over) && r.players.length < MODE_SLOTS[r.settings.mode]).slice(0, 50).map((r) => ({ code: r.code, mode: r.settings.mode, map: r.settings.map, players: r.players.length, slots: MODE_SLOTS[r.settings.mode], host: r.players.find((p) => p.id === r.hostId)?.name ?? '' })); }
  stats() { return { players_online: this.online.size, rooms: this.rooms.size, matches: [...this.rooms.values()].filter((r) => r.match && !r.match.over).length, queue: this.queue.size }; }
  private roomOf(id: string) { const c = this.where.get(id); return c ? this.rooms.get(c) ?? null : null; }

  // ------------------------------------------------------------ presence
  connect(u: User) {
    this.online.add(u.id); this.pairing ??= setInterval(() => this.pair(Date.now()), 1000);
    const r = this.roomOf(u.id); if (!r) return;
    const m = this.audience(r).find((p) => p.id === u.id)!; clearTimeout(m.timer); m.timer = undefined; m.connected = true;
    r.match?.connected(u.id, true); this.sync(r);
  }
  disconnect(id: string) {
    this.online.delete(id); this.leaveQueue(id); if (!this.online.size && this.pairing) { clearInterval(this.pairing); this.pairing = null; }
    const r = this.roomOf(id); if (!r) return;
    const m = this.audience(r).find((p) => p.id === id)!; m.connected = false;
    // a running match has its own 60 s clock; in the lobby a reload keeps the seat for a while
    if (r.match && !r.match.over) r.match.connected(id, false); else this.expire(r, m);
    this.sync(r);
  }
  private expire(r: Room, m: Member) { clearTimeout(m.timer); m.timer = setTimeout(() => this.remove(r, m.id), LOBBY_GRACE); }
  /** Sends the full state again: after a reload, a lost connection or a terrain mismatch. */
  reconnect(id: string, matchId?: string) {
    const r = this.roomOf(id), h = r?.match; if (!r || !h) return { ok: true as const, active: false };
    this.send(id, S2C.room, this.view(r));
    if (h.over && matchId !== h.id) return { ok: true as const, active: false };
    h.snapshotTo(id); return { ok: true as const, active: true };
  }
  rename(id: string, name: string) { const r = this.roomOf(id), m = r && this.audience(r).find((p) => p.id === id); if (r && m) { m.name = name; this.sync(r); } }

  // ------------------------------------------------------------ rooms
  private member(u: User, l: Loadout, team: number): Member { return { id: u.id, name: u.name, elo: u.elo, games: u.games, team, ready: false, connected: true, bot: null, type: l.type, paint: l.paint, loadout: l.loadout }; }
  private freeTeam(r: Room, skip?: string): number | null {
    const others = r.players.filter((p) => p.id !== skip), slots = MODE_SLOTS[r.settings.mode]; if (others.length >= slots) return null;
    if (r.settings.mode === 'ffa') { for (let k = 0; k < slots; k++) if (!others.some((p) => p.team === k)) return k; return null; }
    const n = (k: number) => others.filter((p) => p.team === k).length; return n(1) < n(0) ? 1 : 0;
  }
  private async open(settings: RoomSettings, o: { password?: string; isPublic?: boolean; ranked?: boolean }): Promise<Room> {
    for (;;) {
      const code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
      if (this.rooms.has(code) || !(await this.cache.reserve(`room:${code}`, 6 * 3600))) continue;
      const salt = randomBytes(16);
      const r: Room = { code, hostId: '', settings, password: o.password ? { salt, hash: key(o.password, salt) } : null, isPublic: !!o.isPublic, ranked: !!o.ranked, players: [], spectators: [], match: null };
      this.rooms.set(code, r); metrics.inc('rooms_created_total'); return r;
    }
  }
  private seat(r: Room, m: Member, spectate = false) { (spectate ? r.spectators : r.players).push(m); this.where.set(m.id, r.code); if (!r.hostId) r.hostId = m.id; }
  async create(u: User, d: { settings: RoomSettings; password?: string; isPublic: boolean; loadout: Loadout }): Promise<Reply<{ code: string }>> {
    this.leave(u.id); this.leaveQueue(u.id);
    const r = await this.open(d.settings, d); this.leave(u.id);
    this.seat(r, this.member(u, d.loadout, 0)); this.sync(r); return { ok: true, code: r.code };
  }
  async join(u: User, d: { code: string; password?: string; spectate?: boolean; loadout: Loadout }): Promise<Reply<{ code: string }>> {
    const r = this.rooms.get(d.code); if (!r) return bad('ROOM_NOT_FOUND');
    if (this.where.get(u.id) === d.code) { this.sync(r); return { ok: true, code: r.code }; }
    if (r.password) {
      if (!(await this.cache.hit(`rl:pw:${u.id}`, 8, 60))) return bad('RATE_LIMITED');
      if (!d.password || !timingSafeEqual(key(d.password, r.password.salt), r.password.hash)) return bad('BAD_PASSWORD');
    }
    if (this.rooms.get(d.code) !== r) return bad('ROOM_NOT_FOUND');
    const live = !!r.match && !r.match.over, team = this.freeTeam(r);
    // latecomers and overflow may still watch
    const spectate = !!d.spectate || live || r.ranked; if (!spectate && team === null) return bad('ROOM_FULL');
    if (spectate && r.spectators.length >= MAX_SPECTATORS) return bad('ROOM_FULL');
    this.leave(u.id); this.leaveQueue(u.id); this.seat(r, this.member(u, d.loadout, team ?? 0), spectate); this.sync(r); this.say(r, `${u.name} đã vào phòng`);
    if (live) r.match!.snapshotTo(u.id);
    return { ok: true, code: r.code };
  }
  leave(id: string) { const r = this.roomOf(id); if (r) this.remove(r, id); }
  private remove(r: Room, id: string, reason = '') {
    const m = this.audience(r).find((p) => p.id === id); if (!m) return;
    clearTimeout(m.timer); r.match?.forfeit(id);
    r.players = r.players.filter((p) => p.id !== id); r.spectators = r.spectators.filter((p) => p.id !== id); this.where.delete(id);
    if (reason) this.send(id, S2C.roomClosed, { reason });
    const humans = r.players.filter((p) => !p.bot);
    if (!humans.length && !r.spectators.length) return this.close(r);
    if (r.hostId === id) { const next = humans.find((p) => p.connected) ?? humans[0] ?? r.spectators[0]; r.hostId = next.id; next.ready = false; this.say(r, `${next.name} là chủ phòng mới`); }
    this.sync(r); this.say(r, `${m.name} đã rời phòng`);
  }
  private close(r: Room) { r.match?.stop(); for (const p of this.audience(r)) { clearTimeout(p.timer); this.where.delete(p.id); } this.rooms.delete(r.code); void this.cache.del(`room:${r.code}`).catch(() => {}); }

  update(id: string, u: RoomUpdate): Reply {
    const r = this.roomOf(id); if (!r) return bad('NOT_IN_ROOM');
    const me = r.players.find((p) => p.id === id), live = !!r.match && !r.match.over;
    if (['settings', 'addBot', 'kick', 'host'].includes(u.op) && r.hostId !== id) return bad('NOT_HOST');
    if (live && u.op !== 'host') return bad('IN_MATCH');
    if (r.ranked && u.op !== 'loadout') return bad('INVALID');
    switch (u.op) {
      case 'settings': {
        const s = { ...r.settings, ...u.settings }; if (r.players.length > MODE_SLOTS[s.mode]) return bad('ROOM_FULL');
        const moved = s.mode !== r.settings.mode; r.settings = s;
        if (moved) r.players.forEach((p, i) => { p.team = s.mode === 'ffa' ? i : i % 2; });
        for (const p of r.players) p.ready = false; break;
      }
      case 'team': { if (!me || r.settings.mode === 'ffa' || u.team > 1) return bad('INVALID'); if (r.players.filter((p) => p.team === u.team && p.id !== id).length >= MODE_SLOTS[r.settings.mode] / 2) return bad('ROOM_FULL'); me.team = u.team; me.ready = false; break; }
      case 'loadout': { const m = me ?? r.spectators.find((p) => p.id === id); if (m) Object.assign(m, { type: u.loadout.type, paint: u.loadout.paint, loadout: u.loadout.loadout }); break; }
      case 'addBot': {
        const team = this.freeTeam(r); if (team === null) return bad('ROOM_FULL');
        const type = TANK_IDS[randomInt(TANK_IDS.length)], free = BOT_NAMES.filter((n) => !r.players.some((p) => p.name === n)), name = free[randomInt(free.length)];
        r.players.push({ id: `bot-${randomUUID().slice(0, 8)}`, name, team, ready: true, connected: true, bot: u.level, type, paint: TANKS[type].color, loadout: botPerks(type), elo: 1200, games: 0 }); break;
      }
      case 'kick': { if (u.playerId === id) return bad('INVALID'); if (r.players.some((p) => p.id === u.playerId && p.bot)) r.players = r.players.filter((p) => p.id !== u.playerId); else this.remove(r, u.playerId, 'KICKED'); break; }
      case 'host': { const next = this.audience(r).find((p) => p.id === u.playerId); if (!next) return bad('INVALID'); r.hostId = next.id; next.ready = false; break; }
      case 'spectate': {
        if (u.on && me) { if (r.spectators.length >= MAX_SPECTATORS) return bad('ROOM_FULL'); r.players = r.players.filter((p) => p !== me); r.spectators.push(me); me.ready = false; }
        else if (!u.on) { const s = r.spectators.find((p) => p.id === id), team = this.freeTeam(r); if (!s) return bad('INVALID'); if (team === null) return bad('ROOM_FULL'); r.spectators = r.spectators.filter((p) => p !== s); s.team = team; r.players.push(s); }
      }
    }
    this.sync(r); return { ok: true };
  }
  ready(id: string, ready: boolean): Reply { const r = this.roomOf(id), m = r?.players.find((p) => p.id === id); if (!r || !m) return bad('NOT_IN_ROOM'); if (r.match && !r.match.over) return bad('IN_MATCH'); m.ready = ready; this.sync(r); return { ok: true }; }
  start(id: string): Reply {
    const r = this.roomOf(id); if (!r) return bad('NOT_IN_ROOM'); if (r.hostId !== id) return bad('NOT_HOST'); if (r.match && !r.match.over) return bad('IN_MATCH'); if (r.ranked) return bad('INVALID');
    if (new Set(r.players.map((p) => p.team)).size < 2) return bad('NEED_PLAYERS');
    if (r.players.some((p) => !p.bot && p.id !== id && (!p.ready || !p.connected))) return bad('NOT_READY');
    this.launch(r); return { ok: true };
  }
  private launch(r: Room) {
    const s = r.settings, config: MatchConfig = { mode: s.mode, map: s.map === 'RANDOM' ? MAP_IDS[randomInt(MAP_IDS.length)] : s.map, seed: randomInt(1, 2 ** 31 - 1), turnSeconds: s.turnSeconds, items: s.items, friendlyFire: s.friendlyFire, crates: s.crates, ranked: r.ranked };
    r.match = new MatchHost(config, r.players.map((p) => ({ id: p.id, name: p.name, team: p.team, type: p.type, paint: p.paint, loadout: p.loadout, bot: p.bot, elo: p.elo })), () => this.audience(r), (u, e, d) => this.send(u, e, d), (h) => void this.finish(r, h).catch((e) => this.log.error(`saving match ${h.id} failed: ${e.stack}`)));
    this.log.log(`match ${r.match.id} started: ${s.mode} on ${config.map} in room ${r.code}`); metrics.inc('matches_started_total');
    this.sync(r); r.match.start();
  }
  private async finish(r: Room, h: MatchHost) {
    for (const p of r.players) p.ready = false;
    for (const p of this.audience(r)) if (!p.connected) this.expire(r, p);
    this.sync(r);
    if (!h.match.result) return;
    const fresh = new Map<string, { elo: number; games: number }>();
    await Promise.all(h.setups.filter((p) => !p.bot).map(async (p) => { const u = await this.store.user(p.id); if (u) fresh.set(p.id, u); }));
    const elo = h.ratings(fresh); if (h.config.ranked) for (const p of this.audience(r)) this.send(p.id, S2C.rating, elo);
    for (const p of r.players) if (elo[p.id]) p.elo = elo[p.id].before + elo[p.id].delta;
    await this.store.recordMatch(await h.record(elo)); await this.cache.del('leaderboard');
    this.log.log(`match ${h.id} finished: ${h.match.result.reason}, ${h.match.result.rounds} rounds`); metrics.inc('matches_finished_total');
  }

  // ------------------------------------------------------------ play
  intent(id: string, i: Intent, matchId?: string): IntentReply { const h = this.roomOf(id)?.match; if (!h || (matchId && matchId !== h.id)) return { ok: false, error: 'NOT_IN_MATCH' }; return h.handle(id, i); }
  chat(id: string, text: string): Reply {
    const r = this.roomOf(id), m = r && this.audience(r).find((p) => p.id === id); if (!r || !m) return bad('NOT_IN_ROOM');
    const clean = text.replace(/[\p{Cc}\p{Cf}]/gu, '').trim(); if (!clean) return bad('INVALID');
    const msg: ChatMessage = { id: randomUUID(), from: id, name: m.name, text: clean, at: Date.now() }; for (const p of this.audience(r)) this.send(p.id, S2C.chat, msg); return { ok: true };
  }

  // ------------------------------------------------------------ matchmaking
  enqueue(user: User, d: { mode: Exclude<GameMode, 'practice'>; ranked: boolean; loadout: Loadout }): Reply { if (d.ranked && d.mode !== '1v1') return bad('INVALID'); this.leave(user.id); this.queue.set(user.id, { user, ...d, since: Date.now() }); this.pair(Date.now()); return { ok: true }; }
  leaveQueue(id: string) { this.queue.delete(id); }
  private pair(now: number) {
    const lanes = new Map<string, Waiting[]>(); for (const w of this.queue.values()) { const k = `${w.mode}:${w.ranked}`; lanes.set(k, [...(lanes.get(k) ?? []), w]); }
    for (const lane of lanes.values()) {
      const need = MODE_SLOTS[lane[0].mode], ranked = lane[0].ranked; let open = [...lane].sort((a, b) => a.since - b.since);
      for (const first of [...open]) {
        if (!open.includes(first)) continue;
        // the accepted rating gap widens the longer both sides have waited
        const gap = (w: Waiting) => 120 + ((now - w.since) / 1000) * 20, near = open.filter((w) => w === first || !ranked || Math.abs(w.user.elo - first.user.elo) <= Math.min(gap(w), gap(first)))
          .sort((a, b) => (a === first ? -1 : b === first ? 1 : ranked ? Math.abs(a.user.elo - first.user.elo) - Math.abs(b.user.elo - first.user.elo) : a.since - b.since));
        if (near.length < need) continue;
        const group = near.slice(0, need); open = open.filter((w) => !group.includes(w)); for (const w of group) this.queue.delete(w.user.id);
        void this.matchmade(group, ranked).catch((e) => this.log.error(e.stack));
      }
      for (const w of open) this.send(w.user.id, S2C.queue, { size: open.length });
    }
  }
  private async matchmade(group: Waiting[], ranked: boolean) {
    const mode = group[0].mode, r = await this.open({ mode, map: 'RANDOM', turnSeconds: 25, items: true, friendlyFire: true, crates: true }, { ranked });
    const users = await Promise.all(group.map((w) => this.store.user(w.user.id)));
    group.map((w, i) => ({ w, u: users[i] ?? w.user })).sort((a, b) => b.u.elo - a.u.elo).forEach(({ w, u }, i) => { if (!this.online.has(u.id) || this.where.has(u.id)) return; this.seat(r, this.member(u, w.loadout, mode === 'ffa' ? i : [0, 1, 1, 0][i % 4])); });
    if (r.players.length === group.length) { this.launch(r); return; }
    // somebody vanished in between: everyone else goes back to the queue
    const back = group.filter((w) => r.players.some((p) => p.id === w.user.id)); this.close(r); for (const w of back) this.queue.set(w.user.id, w);
  }
}
