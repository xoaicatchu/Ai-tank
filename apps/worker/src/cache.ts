import { MemoryCache } from '../../server/src/store/cache';
import type { Sql } from './sqlite.store';

/** Codes and the limits on them outlive the sleep of the object, or a pause of two minutes would open all of them again. Everything else is short and stays in memory. */
export class SqliteCache extends MemoryCache {
  constructor(private sql: Sql) { super(); sql.exec('CREATE TABLE IF NOT EXISTS cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL) WITHOUT ROWID'); }
  private mine(k: string) { return k.startsWith('mail:'); }
  private row(k: string) { return this.sql.exec('SELECT v FROM cache WHERE k = ? AND until > ?', k, Date.now()).toArray()[0]?.v as string | undefined; }
  private put(k: string, v: unknown, seconds: number) { this.sql.exec('DELETE FROM cache WHERE until <= ?', Date.now()); this.sql.exec('INSERT OR REPLACE INTO cache VALUES (?, ?, ?)', k, JSON.stringify(v), Date.now() + seconds * 1000); }
  override async hit(k: string, limit: number, seconds: number) {
    if (!this.mine(k)) return super.hit(k, limit, seconds);
    const had = this.row(k); if (had === undefined) this.put(k, 1, seconds); else this.sql.exec('UPDATE cache SET v = ? WHERE k = ?', String(+had + 1), k);
    return +(had ?? 0) + 1 <= limit;
  }
  override async get<T>(k: string) { if (!this.mine(k)) return super.get<T>(k); const v = this.row(k); return v === undefined ? null : (JSON.parse(v) as T); }
  override async set(k: string, v: unknown, seconds: number) { if (this.mine(k)) this.put(k, v, seconds); else await super.set(k, v, seconds); }
  override async reserve(k: string, seconds: number) { if (!this.mine(k)) return super.reserve(k, seconds); if (this.row(k) !== undefined) return false; this.put(k, 1, seconds); return true; }
  override async del(k: string) { if (this.mine(k)) this.sql.exec('DELETE FROM cache WHERE k = ?', k); else await super.del(k); }
}
