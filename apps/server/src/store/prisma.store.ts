import { Prisma, PrismaClient } from '@prisma/client';
import type { HistoryRow, MatchRecord, Store } from './store';

export class PrismaStore implements Store {
  readonly kind = 'postgres' as const;
  private db: PrismaClient;
  constructor(url: string) { this.db = new PrismaClient({ datasourceUrl: url }); }
  createUser(name: string) { return this.db.user.create({ data: { name } }); }
  user(id: string) { return this.db.user.findUnique({ where: { id } }); }
  byUsername(username: string) { return this.db.user.findUnique({ where: { username } }); }
  byEmail(email: string) { return this.db.user.findUnique({ where: { email } }); }
  async claim(id: string, username: string, passwordHash: string, email: string) {
    try {
      const r = await this.db.user.updateMany({ where: { id, username: null }, data: { username, passwordHash, email } });
      return r.count ? this.user(id) : null;
    } catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; throw e; }
  }
  async rename(id: string, name: string) { const r = await this.db.user.updateMany({ where: { id }, data: { name } }); return r.count ? this.user(id) : null; }
  progress(userId: string) { return this.db.progress.findUnique({ where: { userId }, select: { rev: true, data: true } }); }
  async keep(userId: string, rev: number, data: string) {
    if (rev) return (await this.db.progress.updateMany({ where: { userId, rev }, data: { rev: rev + 1, data } })).count ? rev + 1 : null;
    try { await this.db.progress.create({ data: { userId, rev: 1, data } }); return 1; } catch (e) { if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return null; throw e; }
  }
  async recordMatch(m: MatchRecord) {
    await this.db.$transaction([
      this.db.match.create({ data: {
        id: m.id, engine: m.engine, map: m.map, mode: m.mode, seed: m.seed, ranked: m.ranked, winner: m.result.winner, reason: m.result.reason, rounds: m.result.rounds, startedAt: m.startedAt, replay: new Uint8Array(m.replay),
        players: { create: m.result.players.map((p, slot) => ({ slot, userId: m.humans.has(p.id) ? p.id : null, name: p.name, team: p.team, tank: p.type, won: p.won, mvp: p.mvp, damage: p.damage, shots: p.shots, hits: p.hits, kills: p.kills, xp: p.xp, eloBefore: m.elo[p.id]?.before ?? null, eloDelta: m.elo[p.id]?.delta ?? 0 })) },
      } }),
      ...m.result.players.filter((p) => m.humans.has(p.id)).map((p) => this.db.user.update({ where: { id: p.id }, data: { games: { increment: 1 }, wins: { increment: p.won ? 1 : 0 }, xp: { increment: p.xp }, elo: { increment: m.elo[p.id]?.delta ?? 0 } } })),
    ]);
  }
  async history(userId: string): Promise<HistoryRow[]> {
    const rows = await this.db.match.findMany({ where: { players: { some: { userId } } }, orderBy: { endedAt: 'desc' }, take: 30, omit: { replay: true }, include: { players: { orderBy: { slot: 'asc' } } } });
    return rows.map((m) => { const me = m.players.find((p) => p.userId === userId)!; return { id: m.id, map: m.map, mode: m.mode, ranked: m.ranked, at: m.startedAt.toISOString(), won: me.won, eloDelta: me.eloDelta, damage: me.damage, kills: me.kills, hasReplay: true, players: m.players.map((p) => ({ name: p.name, team: p.team, type: p.tank, won: p.won })) }; });
  }
  async replay(id: string) { const r = await this.db.match.findUnique({ where: { id }, select: { replay: true } }); return r?.replay ? Buffer.from(r.replay) : null; }
  top(n: number) { return this.db.user.findMany({ where: { games: { gt: 0 } }, orderBy: [{ elo: 'desc' }, { wins: 'desc' }], take: n }); }
  async ping() { await this.db.$queryRaw`SELECT 1`; }
  async close() { await this.db.$disconnect(); }
}
