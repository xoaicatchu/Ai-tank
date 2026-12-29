import { io, type Socket } from 'socket.io-client';
import { C2S, S2C, type ChatMessage, type GameEvent, type Intent, type IntentReply, type MatchSnapshot, type ReplayData, type Reply, type RoomSettings, type RoomState, type RoomUpdate } from '@tl/protocol';
import type { GameMode } from '@tl/shared';
import { actionId, type IntentInput, type Session } from '../game/session';
import { errText, tr } from '../i18n';
import { myLoadout, useApp, useHud, usePrefs } from '../store';

export interface Me { id: string; name: string; username: string | null; elo: number; wins: number; games: number; xp: number }
let socket: Socket | null = null;
let offset = 0, best = Infinity;
let session: OnlineSession | null = null;
export let onMatch: (s: Session) => void = () => {};
export const setOnMatch = (f: typeof onMatch) => { onMatch = f; };
export const serverNow = () => Date.now() + offset;

/** Address of a game server on another host. Empty: the server stands behind the same address as the page. */
const SERVER: string = import.meta.env.VITE_SERVER ?? '';
/** Practice, bots and same-screen play only: a build without a server, or a page shown inside claude.ai, which may not call other hosts. */
export const OFFLINE_BUILD = import.meta.env.VITE_OFFLINE === '1' && (!SERVER || /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(location.hostname));
const TOKEN = 'tl-token';
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (OFFLINE_BUILD) throw new Error('OFFLINE');
  const token = localStorage.getItem(TOKEN);
  const r = await fetch(`${SERVER}/api${path}`, { method: init.method ?? 'GET', headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? (r.status === 429 ? 'RATE_LIMITED' : 'INVALID'));
  return j as T;
}
const adoptUser = (u: Me) => { useApp.getState().patch({ userId: u.id, elo: u.elo }); if (u.name) usePrefs.getState().set({ name: u.name }); };

/** Guests get an account on first contact. The token keeps the same identity across reloads. */
async function ensureToken(): Promise<string> {
  const t = localStorage.getItem(TOKEN);
  if (t) try { adoptUser(await api<Me>('/me')); return t; } catch (e) { if (!['UNAUTHORIZED', 'INVALID'].includes((e as Error).message)) throw e; localStorage.removeItem(TOKEN); }
  const r = await api<{ token: string; user: Me }>('/auth/guest', { method: 'POST', body: { name: usePrefs.getState().name } });
  localStorage.setItem(TOKEN, r.token); adoptUser(r.user);
  return r.token;
}
export async function account(kind: 'login' | 'register', username: string, password: string) {
  const r = await api<{ token: string; user: Me }>(`/auth/${kind}`, { method: 'POST', body: { username, password } });
  localStorage.setItem(TOKEN, r.token); adoptUser(r.user); reconnect();
}
export function logout() { localStorage.removeItem(TOKEN); useApp.getState().patch({ userId: null, room: null }); reconnect(); }
function reconnect() { socket?.disconnect(); socket = null; void connect(); }

export async function connect() {
  if (socket || OFFLINE_BUILD) return;
  let token: string;
  try { token = await ensureToken(); } catch { useApp.getState().patch({ online: false }); setTimeout(() => void connect(), 4000); return; }
  if (socket) return;
  const s = (socket = io(SERVER || undefined, { auth: { token }, transports: SERVER ? ['websocket'] : ['websocket', 'polling'], reconnectionDelay: 500, reconnectionDelayMax: 3000 }));
  const app = useApp.getState;
  s.on('connect', () => { app().patch({ online: true }); best = Infinity; void sync(); s.emit(C2S.reconnect, { matchId: session?.matchId }, (r: Reply<{ active: boolean }>) => { if (r.ok && !r.active && session && !useHud.getState().result) { app().say(tr('finished')); session = null; } }); });
  s.on('disconnect', () => { app().patch({ online: false, queue: null }); });
  s.on('connect_error', (e) => { app().patch({ online: false }); if (e.message === 'UNAUTHORIZED') { localStorage.removeItem(TOKEN); reconnect(); } });
  s.on(S2C.room, (r: RoomState) => { const a = app(); a.patch({ room: r, queue: null }); if (['join', 'create', 'queue', 'home'].includes(a.screen) && !r.inMatch) a.go('room'); });
  s.on(S2C.roomClosed, (r: { reason: string }) => { app().patch({ room: null, chat: [] }); if (app().screen === 'room') app().go('home'); if (r.reason) app().say(errText(r.reason)); });
  s.on(S2C.chat, (m: ChatMessage) => app().patch({ chat: [...app().chat, m].slice(-60) }));
  s.on(S2C.queue, (q: { size: number }) => { const c = app().queue; if (c) app().patch({ queue: { ...c, size: q.size } }); });
  s.on(S2C.rating, (r: Record<string, { before: number; delta: number }>) => { useHud.setState({ eloDelta: r }); const id = app().userId; if (id && r[id]) app().patch({ elo: r[id].before + r[id].delta }); });
  s.on(S2C.snapshot, (m: { snapshot: MatchSnapshot; you: string | null; team: number | null }) => {
    if (session?.matchId === m.snapshot.matchId && !session.closed) { session.resync(m.snapshot); return; }
    session = new OnlineSession(m.snapshot, m.you, m.team);
    onMatch(session);
  });
  s.onAny((_n: string, e: GameEvent) => { if (e && typeof e === 'object' && 'seq' in e && 'at' in e) session?.push(e); });
}
async function sync() {
  const s = socket; if (!s?.connected) return;
  const t0 = performance.now(), wall = Date.now();
  s.volatile.emit(C2S.ping, {}, (r: { t: number }) => {
    const rtt = performance.now() - t0; useApp.getState().patch({ ping: Math.round(rtt) });
    // trust the fastest round trip; let it age so drift is still followed
    best += 2; if (rtt <= best) { best = rtt; offset = r.t - (wall + rtt / 2); }
  });
}
setInterval(() => { if (!document.hidden) void sync(); }, 2500);
// a phone cuts the connection while another app is in front; on return, ask at once instead of waiting for the next heartbeat to fail
document.addEventListener('visibilitychange', () => { const s = socket; if (document.hidden || !s) return; if (!s.connected) { s.connect(); return; } s.timeout(2500).emit(C2S.ping, {}, (err: unknown) => { if (err && socket === s) { s.disconnect(); s.connect(); } }); });

const ask = <T = object>(ev: string, body: object = {}): Promise<Reply<T>> => new Promise((res) => {
  if (!socket?.connected) { res({ ok: false, error: 'OFFLINE' }); return; }
  socket.timeout(6000).emit(ev, body, (err: unknown, r: Reply<T>) => res(err ? { ok: false, error: 'OFFLINE' } : r));
});
async function tell(p: Promise<Reply>) { const r = await p; if (!r.ok) useApp.getState().say(errText(r.error)); return r.ok; }
export const rooms = {
  create: (settings: RoomSettings, password: string, isPublic: boolean) => tell(ask(C2S.roomCreate, { settings, password: password || undefined, isPublic, loadout: myLoadout() })),
  join: (code: string, password?: string, spectate?: boolean) => tell(ask(C2S.roomJoin, { code: code.toUpperCase(), password: password || undefined, spectate, loadout: myLoadout() })),
  leave: async () => { await ask(C2S.roomLeave); useApp.getState().patch({ room: null, chat: [] }); },
  update: (u: RoomUpdate) => tell(ask(C2S.roomUpdate, u)),
  ready: (ready: boolean) => tell(ask(C2S.ready, { ready })),
  start: () => tell(ask(C2S.start)),
  chat: (text: string) => tell(ask(C2S.chat, { text })),
  list: () => api<{ code: string; mode: string; map: string; players: number; slots: number; host: string }[]>('/rooms'),
};
export const queue = {
  join: async (mode: Exclude<GameMode, 'practice'>, ranked: boolean) => { const a = useApp.getState(); a.patch({ queue: { since: Date.now(), mode, ranked, size: 1 } }); a.go('queue'); if (!(await tell(ask(C2S.queueJoin, { mode, ranked, loadout: myLoadout() })))) { a.patch({ queue: null }); a.go('home'); } },
  leave: async () => { await ask(C2S.queueLeave); useApp.getState().patch({ queue: null }); },
};
export const fetchReplay = (id: string) => api<ReplayData>(`/replay/${id}`);
const EVENT: Partial<Record<Intent['type'], string>> = { FIRE: C2S.fire, MOVE: C2S.move, AIM: C2S.aim, SELECT: C2S.select, ITEM: C2S.item, SKILL: C2S.skill, SKIP: C2S.skip };

/** Thin mirror of a match that lives on the server. */
export class OnlineSession implements Session {
  kind = 'online' as const;
  matchId: string; mine: string[]; delay = 110; closed = false;
  private buf: GameEvent[] = []; private fresh: MatchSnapshot | null = null;
  constructor(private snap: MatchSnapshot, you: string | null, public team: number | null) { this.matchId = snap.matchId; this.mine = you ? [you] : []; }
  now() { return serverNow(); }
  update() {}
  snapshot() { return this.snap; }
  push(e: GameEvent) { this.buf.push(e); }
  drain() { const b = this.buf; this.buf = []; return b; }
  resync(s: MatchSnapshot) { this.fresh = s; }
  takeResync() { const f = this.fresh; this.fresh = null; return f; }
  requestTerrain() { socket?.emit(C2S.reconnect, { matchId: this.matchId }, () => {}); }
  async send(i: IntentInput, turnId: number): Promise<IntentReply> {
    const ev = EVENT[i.type]; if (!ev) return { ok: false, error: 'INVALID' };
    const r = await ask(ev, { ...i, turnId, actionId: actionId(), matchId: this.matchId });
    return r as IntentReply;
  }
  leave() { this.closed = true; if (session === this) session = null; }
}
