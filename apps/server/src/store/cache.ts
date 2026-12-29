import { Redis } from 'ioredis';

/** Short-lived shared data: rate limits, cached leaderboard, room codes, who is online. */
export interface Cache {
  readonly kind: 'redis' | 'memory';
  /** counts one hit and says whether it is still within the limit */
  hit(key: string, limit: number, seconds: number): Promise<boolean>;
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, seconds: number): Promise<void>;
  /** true when the key was free */
  reserve(key: string, seconds: number): Promise<boolean>;
  del(key: string): Promise<void>;
  ping(): Promise<void>;
  close(): Promise<void>;
}
export class MemoryCache implements Cache {
  readonly kind = 'memory' as const;
  private m = new Map<string, { v: unknown; until: number }>();
  private sweep = setInterval(() => { const t = Date.now(); for (const [k, e] of this.m) if (e.until < t) this.m.delete(k); }, 60_000);
  constructor() { (this.sweep as { unref?(): void }).unref?.(); }
  private live(k: string) { const e = this.m.get(k); return e && e.until > Date.now() ? e : null; }
  async hit(key: string, limit: number, seconds: number) { const e = this.live(key); if (!e) { this.m.set(key, { v: 1, until: Date.now() + seconds * 1000 }); return limit >= 1; } e.v = (e.v as number) + 1; return (e.v as number) <= limit; }
  async get<T>(key: string) { return (this.live(key)?.v as T) ?? null; }
  async set(key: string, v: unknown, seconds: number) { this.m.set(key, { v, until: Date.now() + seconds * 1000 }); }
  async reserve(key: string, seconds: number) { if (this.live(key)) return false; await this.set(key, 1, seconds); return true; }
  async del(key: string) { this.m.delete(key); }
  async ping() {}
  async close() { clearInterval(this.sweep); }
}
export class RedisCache implements Cache {
  readonly kind = 'redis' as const;
  private r: Redis;
  constructor(url: string, onError: (e: Error) => void) { this.r = new Redis(url, { keyPrefix: 'tl:', maxRetriesPerRequest: 2 }); this.r.on('error', onError); }
  async hit(key: string, limit: number, seconds: number) {
    // SET NX + INCR in one transaction so a counter can never lose its expiry
    const r = await this.r.multi().set(key, 0, 'EX', seconds, 'NX').incr(key).exec();
    return Number(r?.[1]?.[1] ?? limit + 1) <= limit;
  }
  async get<T>(key: string) { const v = await this.r.get(key); return v ? (JSON.parse(v) as T) : null; }
  async set(key: string, v: unknown, seconds: number) { await this.r.set(key, JSON.stringify(v), 'EX', seconds); }
  async reserve(key: string, seconds: number) { return (await this.r.set(key, 1, 'EX', seconds, 'NX')) === 'OK'; }
  async del(key: string) { await this.r.del(key); }
  async ping() { await this.r.ping(); }
  async close() { await this.r.quit(); }
}
