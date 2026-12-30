import { randomUUID } from 'node:crypto';
import type { HistoryRow, MatchRecord, Save, Store, User } from '../../server/src/store/store';

export type Sql = { exec(q: string, ...v: unknown[]): { toArray(): Record<string, unknown>[] } };
const KEEP = 300, COLS = 'id, name, username, passwordHash, email, elo, wins, games, xp';
/** Accounts, ratings and the last battles in the database that belongs to the Durable Object. */
export class SqliteStore implements Store {
  readonly kind = 'memory' as const;
  constructor(private sql: Sql) {
    sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE, passwordHash TEXT, elo INTEGER NOT NULL DEFAULT 1200, wins INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS by_elo ON users (elo DESC) WHERE games > 0;
      CREATE TABLE IF NOT EXISTS matches (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE, info TEXT NOT NULL, replay BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS played (userId TEXT, n INTEGER, PRIMARY KEY (userId, n)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS saves (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, data TEXT NOT NULL);`);
    // accounts from before codes were asked for: they keep working without an address, and are shown by their own name instead of the guest's
    if (!sql.exec("SELECT 1 FROM pragma_table_info('users') WHERE name = 'email'").toArray().length) sql.exec(`ALTER TABLE users ADD COLUMN email TEXT;
      UPDATE users SET name = substr(username, 1, 18) WHERE username IS NOT NULL AND (name = 'Pháo thủ' OR name GLOB 'Pháo thủ [0-9][0-9][0-9][0-9]' OR name GLOB 'Gunner [0-9][0-9][0-9][0-9]');`);
    sql.exec('CREATE UNIQUE INDEX IF NOT EXISTS by_email ON users (email)');
  }
  private one(q: string, ...v: unknown[]) { return (this.sql.exec(q, ...v).toArray()[0] as unknown as User) ?? null; }
  async createUser(name: string) { return this.one(`INSERT INTO users (id, name) VALUES (?, ?) RETURNING ${COLS}`, randomUUID(), name)!; }
  async user(id: string) { return this.one(`SELECT ${COLS} FROM users WHERE id = ?`, id); }
  async byUsername(u: string) { return this.one(`SELECT ${COLS} FROM users WHERE username = ?`, u); }
  async byEmail(e: string) { return this.one(`SELECT ${COLS} FROM users WHERE email = ?`, e); }
  async claim(id: string, username: string, hash: string, email: string) { return (await this.byUsername(username)) || (await this.byEmail(email)) ? null : this.one(`UPDATE users SET username = ?, passwordHash = ?, email = ? WHERE id = ? AND username IS NULL RETURNING ${COLS}`, username, hash, email, id); }
  async rename(id: string, name: string) { return this.one(`UPDATE users SET name = ? WHERE id = ? RETURNING ${COLS}`, name, id); }
  async progress(id: string) { return (this.sql.exec('SELECT rev, data FROM saves WHERE id = ?', id).toArray()[0] as unknown as Save) ?? null; }
  async keep(id: string, rev: number, data: string) {
    const r = rev ? this.sql.exec('UPDATE saves SET rev = rev + 1, data = ? WHERE id = ? AND rev = ? RETURNING rev', data, id, rev) : this.sql.exec('INSERT OR IGNORE INTO saves VALUES (?, 1, ?) RETURNING rev', id, data);
    return (r.toArray()[0]?.rev as number) ?? null;
  }
  async recordMatch(m: MatchRecord) {
    const info = { id: m.id, map: m.map, mode: m.mode, ranked: m.ranked, at: m.startedAt.toISOString(), elo: m.elo, players: m.result.players.map(({ id, name, team, type, won, damage, kills }) => ({ id, name, team, type, won, damage, kills })) };
    const z = m.replay, n = this.sql.exec('INSERT INTO matches (id, info, replay) VALUES (?, ?, ?) RETURNING n', m.id, JSON.stringify(info), z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength)).toArray()[0].n as number;
    for (const p of m.result.players) if (m.humans.has(p.id)) {
      this.sql.exec('INSERT OR IGNORE INTO played VALUES (?, ?)', p.id, n);
      this.sql.exec('UPDATE users SET games = games + 1, wins = wins + ?, xp = xp + ?, elo = max(100, elo + ?) WHERE id = ?', +p.won, p.xp, m.elo[p.id]?.delta ?? 0, p.id);
    }
    this.sql.exec('DELETE FROM matches WHERE n <= ?', n - KEEP);
  }
  async history(userId: string): Promise<HistoryRow[]> {
    return this.sql.exec('SELECT m.info FROM played p JOIN matches m ON m.n = p.n WHERE p.userId = ? ORDER BY p.n DESC LIMIT 30', userId).toArray().map((r) => {
      const { elo, players, ...m } = JSON.parse(r.info as string), me = players.find((p: { id: string }) => p.id === userId);
      return { ...m, won: me.won, eloDelta: elo[userId]?.delta ?? 0, damage: me.damage, kills: me.kills, hasReplay: true, players: players.map(({ name, team, type, won }: HistoryRow['players'][number]) => ({ name, team, type, won })) };
    });
  }
  async replay(id: string) { const r = this.sql.exec('SELECT replay FROM matches WHERE id = ?', id).toArray()[0]; return r ? Buffer.from(r.replay as ArrayBuffer) : null; }
  async top(n: number) { return this.sql.exec(`SELECT ${COLS} FROM users WHERE games > 0 ORDER BY elo DESC, wins DESC LIMIT ?`, n).toArray() as unknown as User[]; }
  async ping() {}
  async close() {}
}
