import { io, type Socket } from 'socket.io-client';
import { C2S, S2C, type ChatMessage, type GameEvent, type Intent, type IntentReply, type MatchSnapshot, type ReplayData, type Reply, type RoomSettings, type RoomState, type RoomUpdate } from '@tl/protocol';
import type { GameMode } from '@tl/shared';
import { actionId, type IntentInput, type Session } from '../game/session';
import { errText, tr } from '../i18n';
import { follow, forget, syncNow } from './progress';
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
export async function api<T>(path: string, init: { method?: string; body?: unknown; /** goes out even when the page is being closed */ keepalive?: boolean } = {}): Promise<T> {
  if (OFFLINE_BUILD) throw new Error('OFFLINE');
  const token = localStorage.getItem(TOKEN);
  const r = await fetch(`${SERVER}/api${path}`, { method: init.method ?? 'GET', headers: { ...(init.body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: init.body ? JSON.stringify(init.body) : undefined, keepalive: init.keepalive });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? (r.status === 429 ? 'RATE_LIMITED' : 'INVALID'));
  return j as T;
}
const adoptUser = (u: Me) => { useApp.getState().patch({ userId: u.id, elo: u.elo, username: u.username }); if (u.name) usePrefs.getState().set({ name: u.name }); follow(u.username ? u.id : null); };

/** Guests get an account on first contact. The token keeps the same identity across reloads. */
async function ensureToken(): Promise<string> {
  const t = localStorage.getItem(TOKEN);
  if (t) try { adoptUser(await api<Me>('/me')); return t; } catch (e) { if (!['UNAUTHORIZED', 'INVALID'].includes((e as Error).message)) throw e; localStorage.removeItem(TOKEN); }
  const r = await api<{ token: string; user: Me }>('/auth/guest', { method: 'POST', body: { name: usePrefs.getState().name } });
  localStorage.setItem(TOKEN, r.token); adoptUser(r.user);
  return r.token;
}
/** Has a code sent to the address. Resolves to the seconds until another one can be asked for. */
export const askCode = async (username: string, email: string) => (await api<{ wait: number }>('/auth/code', { method: 'POST', body: { username, email } })).wait;
export async function account(kind: 'login' | 'register', username: string, password: string, proof?: { email: string; code: string }) {
  const r = await api<{ token: string; user: Me }>(`/auth/${kind}`, { method: 'POST', body: { username, password, ...proof } });
  localStorage.setItem(TOKEN, r.token); adoptUser(r.user); reconnect(); await syncNow();
}
/** Only when the account holds everything: false, and nothing happens, when the last coins could not be saved. */
export async function logout() { if (!(await syncNow(true))) return false; localStorage.removeItem(TOKEN); forget(); useApp.getState().patch({ userId: null, username: null, saved: 'no', room: null }); reconnect(); return true; }
function reconnect() { socket?.disconnect(); socket = null; void connect(); }

/** The person walked out. Until the server has heard it, whatever it still says about that room is not for us: without this, its last word opened the room again. */
let leaving = false;
async function walkOut() {
  leaving = true; useApp.getState().patch({ room: null, chat: [], again: 0 });
  // without a connection the next one starts with this
  while (!(await ask(C2S.roomLeave)).ok) { if (!socket?.connected) return; await new Promise((r) => setTimeout(r, 500)); }
  leaving = false;
}
/** The rating as the server has it. A match that was just left is booked a moment later, so ask until it shows. */
async function refreshElo(waits = [0]) {
  const { elo, patch } = useApp.getState();
  for (const wait of waits) { await new Promise((r) => setTimeout(r, wait)); try { const u = await api<Me>('/me'); if (u.elo !== elo) { patch({ elo: u.elo }); return; } } catch { /* the next try */ } }
}

export async function connect() {
  if (socket || OFFLINE_BUILD) return;
  let token: string;
  try { token = await ensureToken(); } catch { useApp.getState().patch({ online: false }); setTimeout(() => void connect(), 4000); return; }
  if (socket) return;
  const s = (socket = io(SERVER || undefined, { auth: { token }, transports: SERVER ? ['websocket'] : ['websocket', 'polling'], timeout: 5000, reconnectionDelay: 500, reconnectionDelayMax: 2000 }));
  const app = useApp.getState;
  let first = true;
  s.on('connect', () => {
    app().patch({ online: true }); best = Infinity; asked = 0; void sync(); if (!first) void refreshElo(); first = false;
    if (leaving) { void walkOut(); return; }
    s.emit(C2S.reconnect, { matchId: session?.matchId }, (r: Reply<{ active: boolean }>) => {
      if (r.ok && !r.active && session && !useHud.getState().result) { app().say(tr('finished')); session = null; if (app().screen === 'battle') app().go('home'); }
      // the server forgets who waits when the line breaks; a match found meanwhile has already cleared `queue`
      const q = app().queue; if (r.ok && !r.active && q) void ask(C2S.queueJoin, { mode: q.mode, ranked: q.ranked, loadout: myLoadout() });
    });
  });
  s.on('disconnect', () => { app().patch({ online: false }); });
  s.on('connect_error', (e) => { app().patch({ online: false }); if (e.message === 'UNAUTHORIZED') { localStorage.removeItem(TOKEN); reconnect(); } });
  s.on(S2C.room, (r: RoomState) => { if (leaving) return; const a = app(); a.patch({ room: r, queue: null }); if (['join', 'create', 'queue', 'home'].includes(a.screen) && !r.inMatch) a.go('room'); });
  s.on(S2C.roomClosed, (r: { reason: string }) => { app().patch({ room: null, chat: [] }); if (app().screen === 'room') app().go('home'); if (r.reason) app().say(errText(r.reason)); });
  s.on(S2C.chat, (m: ChatMessage) => app().patch({ chat: [...app().chat, m].slice(-60) }));
  s.on(S2C.queue, (q: { size: number }) => { const c = app().queue; if (c) app().patch({ queue: { ...c, size: q.size } }); });
  s.on(S2C.rating, (r: Record<string, { before: number; delta: number }>) => { useHud.setState({ eloDelta: r }); const id = app().userId; if (id && r[id]) app().patch({ elo: r[id].before + r[id].delta }); });
  s.on(S2C.snapshot, (m: { snapshot: MatchSnapshot; you: string | null; team: number | null }) => {
    if (leaving) return;
    const back = new Set(m.snapshot.tanks.filter((k) => k.connected).map((k) => k.id)), same = session?.matchId === m.snapshot.matchId;
    app().patch({ away: same ? Object.fromEntries(Object.entries(app().away).filter(([id]) => !back.has(id))) : {} });
    if (session?.matchId === m.snapshot.matchId && !session.closed) { session.resync(m.snapshot); return; }
    session = new OnlineSession(m.snapshot, m.you, m.team);
    onMatch(session);
  });
  s.onAny((_n: string, e: GameEvent) => { asked = 0; if (e && typeof e === 'object' && 'seq' in e && 'at' in e) { session?.push(e); presence(e); } });
}
/** Who lost the connection in the running match, and until when the server keeps the place. */
function presence(e: GameEvent) {
  const { away, patch } = useApp.getState();
  if (e.type === 'match:end') patch({ away: {} });
  else if (e.type === 'player:connection' || e.type === 'tank:destroyed') { const { [e.tankId]: _, ...rest } = away; patch({ away: e.type === 'player:connection' && !e.connected && e.graceUntil ? { ...rest, [e.tankId]: e.graceUntil } : rest }); }
}
/** When the oldest question without an answer went out. A line that died without a word is known only by its silence. */
let asked = 0, ticked = 0, sent = 0;
const SILENCE = 3000;
/** Gives up the line and dials again at once. */
const redial = () => { const s = socket; if (!s) return; asked = 0; s.disconnect(); s.connect(); };
async function sync() {
  const s = socket; if (!s?.connected) return;
  asked ||= sent = performance.now();
  const t0 = performance.now(), wall = Date.now();
  s.volatile.emit(C2S.ping, {}, (r: { t: number }) => {
    asked = 0; const rtt = performance.now() - t0; useApp.getState().patch({ ping: Math.round(rtt) });
    // trust the fastest round trip; let it age so drift is still followed
    best += 2; if (rtt <= best) { best = rtt; offset = r.t - (wall + rtt / 2); }
  });
}
setInterval(() => {
  const now = performance.now(), late = now - ticked > 2000; ticked = now; if (document.hidden) { asked = 0; return; }
  if (late && asked) asked = now; // the page itself stood still, the answer may be waiting
  if (socket?.connected && asked && now - asked > Math.max(SILENCE, Math.min(8000, useApp.getState().ping * 3))) { redial(); return; }
  if (now - sent > (session && !session.closed ? 900 : 2400)) { sent = now; void sync(); }
}, 500);
window.addEventListener('offline', redial); window.addEventListener('online', redial);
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
  leave: walkOut,
  /** Out of a running match: it counts as lost, and the lobby shows the new rating. */
  forfeit: async () => { await walkOut(); void refreshElo([300, 1200, 3000]); },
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
/** The last battles as this browser saw them. A server from before the repair sends replays no browser can unpack; then these are shown. */
const seen = new Map<string, OnlineSession>();
/** `v` keeps an unreadable answer of an old server, stored by the browser for a day, from coming back. */
export async function fetchReplay(id: string): Promise<ReplayData> {
  let why = 'NO_REPLAY';
  try { const d = await api<ReplayData>(`/replay/${id}?v=2`); if (d?.start?.matchId && Array.isArray(d.events)) return d; } catch (e) { if ((e as Error).message === 'RATE_LIMITED') why = 'RATE_LIMITED'; }
  const own = seen.get(id)?.replay(); if (own) return own;
  throw new Error(why);
}
const EVENT: Partial<Record<Intent['type'], string>> = { FIRE: C2S.fire, MOVE: C2S.move, AIM: C2S.aim, SELECT: C2S.select, ITEM: C2S.item, FLY: C2S.fly, SKIP: C2S.skip };

/** Thin mirror of a match that lives on the server. */
export class OnlineSession implements Session {
  kind = 'online' as const;
  matchId: string; mine: string[]; delay = 110; closed = false;
  private buf: GameEvent[] = []; private fresh: MatchSnapshot | null = null; private first: MatchSnapshot; private log: GameEvent[] = [];
  constructor(private snap: MatchSnapshot, you: string | null, public team: number | null) { this.matchId = snap.matchId; this.mine = you ? [you] : []; this.first = structuredClone(snap); seen.delete(this.matchId); seen.set(this.matchId, this); if (seen.size > 3) seen.delete(seen.keys().next().value!); }
  now() { return serverNow(); }
  update() {}
  snapshot() { return this.snap; }
  push(e: GameEvent) { this.buf.push(e); this.log.push(structuredClone(e)); }
  drain() { const b = this.buf; this.buf = []; return b; }
  /** What happened in between is unknown, so the own recording starts over from here. */
  resync(s: MatchSnapshot) { this.fresh = s; if (!this.done()) { this.first = structuredClone(s); this.log = []; } }
  private done() { return this.log.some((e) => e.type === 'match:end'); }
  replay(): ReplayData | null { return this.done() ? structuredClone({ version: this.first.engine, start: this.first, events: this.log.filter((e) => e.seq > this.first.seq) }) : null; }
  takeResync() { const f = this.fresh; this.fresh = null; return f; }
  requestTerrain() { socket?.emit(C2S.reconnect, { matchId: this.matchId }, () => {}); }
  async send(i: IntentInput, turnId: number): Promise<IntentReply> {
    const ev = EVENT[i.type]; if (!ev) return { ok: false, error: 'INVALID' };
    const r = await ask(ev, { ...i, turnId, actionId: actionId(), matchId: this.matchId });
    return r as IntentReply;
  }
  leave() { this.closed = true; if (session === this) session = null; }
}
