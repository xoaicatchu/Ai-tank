import { randomUUID } from 'node:crypto';
import type { HistoryRow, MatchRecord, Save, Store, User } from './store';

const KEEP = 200;
/** Used when DATABASE_URL is not set: everything works, nothing survives a restart. */
export class MemoryStore implements Store {
  readonly kind = 'memory' as const;
  private users = new Map<string, User>(); private matches: MatchRecord[] = []; private saves = new Map<string, Save>();
  async createUser(name: string) { const u: User = { id: randomUUID(), name, username: null, passwordHash: null, email: null, elo: 1200, wins: 0, games: 0, xp: 0 }; this.users.set(u.id, u); return { ...u }; }
  async user(id: string) { const u = this.users.get(id); return u ? { ...u } : null; }
  async byUsername(n: string) { for (const u of this.users.values()) if (u.username === n) return { ...u }; return null; }
  async byEmail(e: string) { for (const u of this.users.values()) if (u.email === e) return { ...u }; return null; }
  async claim(id: string, username: string, passwordHash: string, email: string) {
    const u = this.users.get(id); if (!u || u.username || (await this.byUsername(username)) || (await this.byEmail(email))) return null;
    Object.assign(u, { username, passwordHash, email }); return { ...u };
  }
  async rename(id: string, name: string) { const u = this.users.get(id); if (!u) return null; u.name = name; return { ...u }; }
  async progress(id: string) { const s = this.saves.get(id); return s ? { ...s } : null; }
  async keep(id: string, rev: number, data: string) { if ((this.saves.get(id)?.rev ?? 0) !== rev) return null; this.saves.set(id, { rev: rev + 1, data }); return rev + 1; }
  async recordMatch(m: MatchRecord) {
    this.matches.unshift(m); this.matches.length = Math.min(this.matches.length, KEEP);
    for (const p of m.result.players) { const u = m.humans.has(p.id) ? this.users.get(p.id) : null; if (!u) continue; u.games++; u.wins += +p.won; u.xp += p.xp; u.elo = Math.max(100, u.elo + (m.elo[p.id]?.delta ?? 0)); }
  }
  async history(userId: string): Promise<HistoryRow[]> {
    return this.matches.filter((m) => m.humans.has(userId)).slice(0, 30).map((m) => {
      const me = m.result.players.find((p) => p.id === userId)!;
      return { id: m.id, map: m.map, mode: m.mode, ranked: m.ranked, at: m.startedAt.toISOString(), won: me.won, eloDelta: m.elo[userId]?.delta ?? 0, damage: me.damage, kills: me.kills, hasReplay: true, players: m.result.players.map(({ name, team, type, won }) => ({ name, team, type, won })) };
    });
  }
  async replay(id: string) { return this.matches.find((m) => m.id === id)?.replay ?? null; }
  async top(n: number) { return [...this.users.values()].filter((u) => u.games > 0).sort((a, b) => b.elo - a.elo || b.wins - a.wins).slice(0, n).map((u) => ({ ...u })); }
  async ping() {}
  async close() {}
}
