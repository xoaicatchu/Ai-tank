import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const num = (k: string, d: number) => { const v = Number(process.env[k]); return Number.isFinite(v) && process.env[k] ? v : d; };
export function loadConfig() {
  const production = process.env.NODE_ENV === 'production';
  let jwtSecret = process.env.JWT_SECRET ?? '';
  // Docker: with no secret configured, make a private one once and keep it on a volume
  const file = process.env.JWT_SECRET_FILE;
  if (!jwtSecret && file) { if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 }); jwtSecret = readFileSync(file, 'utf8').trim(); }
  if (production && jwtSecret.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters in production');
  if (!jwtSecret) jwtSecret = randomBytes(32).toString('hex');
  return {
    production, jwtSecret,
    port: num('PORT', 3000), host: process.env.HOST ?? '0.0.0.0',
    databaseUrl: process.env.DATABASE_URL || null, redisUrl: process.env.REDIS_URL || null,
    /** comma separated origins allowed to call from another site. Same origin always works. */
    corsOrigins: (process.env.CORS_ORIGIN ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    webDist: resolve(process.env.WEB_DIST ?? '../web/dist'),
    /** number of reverse proxies in front, so rate limits see the real address */
    trustProxy: num('TRUST_PROXY', 0),
    guestsPerHour: num('GUESTS_PER_HOUR', 60), socketsPerIp: num('SOCKETS_PER_IP', 40),
    metricsToken: process.env.METRICS_TOKEN || null,
  };
}
export type Config = ReturnType<typeof loadConfig>;
export const CONFIG = Symbol('CONFIG'), STORE = Symbol('STORE'), CACHE = Symbol('CACHE');
