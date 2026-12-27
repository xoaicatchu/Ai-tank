import { randomInt, randomUUID } from 'node:crypto';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { Logger } from '@nestjs/common';
import { Match, redactEvent, redactSnapshot } from '@tl/game-engine';
import { eloDelta, ENGINE_VERSION } from '@tl/shared';
import type { GameEvent, Intent, IntentReply, MatchConfig, MatchSnapshot, PlayerSetup, ReplayData } from '@tl/protocol';
import { metrics } from '../metrics';
import type { MatchRecord } from '../store/store';

const zip = promisify(gzip);
const TICK_MS = 50, WARMUP_MS = 2200;
export type Send = (userId: string, event: string, data: unknown) => void;

/** Runs one authoritative match and hands every viewer only what they may see. */
export class MatchHost {
  readonly id = randomUUID();
  readonly match: Match;
  private log: GameEvent[] = []; private first: MatchSnapshot; private timer: NodeJS.Timeout | null = null;
  private startedAt = new Date(); private teams = new Map<string, number>();
  constructor(readonly config: MatchConfig, readonly setups: PlayerSetup[], private viewers: () => { id: string }[], private send: Send, private done: (h: MatchHost) => void) {
    for (const p of setups) if (!p.bot) this.teams.set(p.id, p.team);
    // the dice for wind, crates and bots use a private seed that clients never receive
    this.match = new Match(this.id, config, setups, (e) => this.publish(e), randomInt(1, 2 ** 31 - 1));
    this.first = this.match.snapshot(Date.now());
  }
  get over() { return !!this.match.result; }
  team(userId: string) { return this.teams.get(userId) ?? null; }
  start() {
    for (const v of this.viewers()) this.snapshotTo(v.id);
    this.match.start(Date.now() + WARMUP_MS);
    this.timer = setInterval(() => {
      const t0 = performance.now();
      try { this.match.tick(Date.now()); } catch (e) { new Logger('Match').error(`tick failed in ${this.id}: ${(e as Error).stack}`); metrics.inc('match_errors_total'); this.stop(); this.done(this); return; }
      const ms = performance.now() - t0; if (ms > 40) metrics.inc('slow_ticks_total');
      if (this.over) { this.stop(); this.done(this); }
    }, TICK_MS);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  snapshotTo(userId: string) {
    const team = this.team(userId);
    this.send(userId, 'match:snapshot', { snapshot: redactSnapshot(this.match.snapshot(Date.now()), team), you: team === null ? null : userId, team });
  }
  private publish(events: GameEvent[]) {
    this.log.push(...events); metrics.inc('events_total', events.length);
    for (const v of this.viewers()) { const team = this.team(v.id); for (const e of events) { const r = redactEvent(e, team, this.match.tanks); if (r) this.send(v.id, r.type, r); } }
  }
  handle(userId: string, i: Intent): IntentReply {
    if (!this.teams.has(userId)) return { ok: false, error: 'NOT_IN_MATCH' };
    const r = this.match.handle(userId, i, Date.now());
    metrics.inc(r.ok ? 'intents_total' : `intents_rejected_total{reason="${r.error}"}`);
    return r;
  }
  connected(userId: string, on: boolean) { if (!this.over && this.teams.has(userId)) this.match.setConnected(userId, on, Date.now()); }
  forfeit(userId: string) { if (!this.over && this.teams.has(userId)) { this.match.forfeit(userId, Date.now()); if (this.over && this.timer) { this.stop(); this.done(this); } } }

  /** Rating changes compare each player with the average rating of their opponents. */
  ratings(games: Map<string, { elo: number; games: number }>) {
    const out: Record<string, { before: number; delta: number }> = {}, r = this.match.result!;
    if (!this.config.ranked) return out;
    for (const p of r.players) {
      const me = games.get(p.id), foes = r.players.filter((q) => q.team !== p.team).map((q) => games.get(q.id)?.elo ?? 1200); if (!me || !foes.length) continue;
      out[p.id] = { before: me.elo, delta: Math.max(100 - me.elo, eloDelta(me.elo, foes.reduce((a, b) => a + b, 0) / foes.length, r.winner === null ? 0.5 : p.won ? 1 : 0, me.games)) };
    }
    return out;
  }
  async record(elo: MatchRecord['elo']): Promise<MatchRecord> {
    const data: ReplayData = { version: ENGINE_VERSION, start: this.first, events: this.log };
    return { id: this.id, engine: ENGINE_VERSION, map: this.config.map, mode: this.config.mode, seed: this.config.seed, ranked: this.config.ranked, startedAt: this.startedAt, result: this.match.result!, humans: new Set(this.teams.keys()), elo, replay: await zip(JSON.stringify(data)) };
  }
}
