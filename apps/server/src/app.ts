import 'reflect-metadata';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { AuthService } from './auth/auth.service';
import { CACHE, CONFIG, STORE, loadConfig, type Config } from './config';
import { ApiController, OpsController } from './http/api.controller';
import { GameGateway } from './lobby/game.gateway';
import { Hub } from './lobby/hub';
import { MemoryCache, RedisCache, type Cache } from './store/cache';
import { MemoryStore } from './store/memory.store';
import type { Store } from './store/store';

export async function createApp(over: Partial<Config> = {}) {
  const cfg: Config = { ...loadConfig(), ...over };
  const log = new Logger('Boot');
  const store: Store = cfg.databaseUrl ? new (await import('./store/prisma.store')).PrismaStore(cfg.databaseUrl) : new MemoryStore();
  const cache: Cache = cfg.redisUrl ? new RedisCache(cfg.redisUrl, (e) => log.error(`redis: ${e.message}`)) : new MemoryCache();

  @Module({
    imports: [JwtModule.register({ secret: cfg.jwtSecret, signOptions: { expiresIn: '90d', algorithm: 'HS256' }, verifyOptions: { algorithms: ['HS256'] } })],
    controllers: [ApiController, OpsController],
    providers: [{ provide: CONFIG, useValue: cfg }, { provide: STORE, useValue: store }, { provide: CACHE, useValue: cache }, AuthService, Hub, GameGateway],
  })
  class AppModule implements OnApplicationShutdown {
    constructor(@Inject(STORE) private s: Store, @Inject(CACHE) private c: Cache) {}
    async onApplicationShutdown() { await Promise.allSettled([this.s.close(), this.c.close()]); }
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: new ConsoleLogger({ json: cfg.production, logLevels: cfg.production ? ['log', 'warn', 'error', 'fatal'] : ['log', 'warn', 'error', 'fatal'] }), cors: cfg.corsOrigins.length ? { origin: cfg.corsOrigins } : false });
  app.set('trust proxy', cfg.trustProxy); app.disable('x-powered-by'); app.useBodyParser('json', { limit: '8kb' });
  app.use((_q: Request, r: Response, next: NextFunction) => {
    r.setHeader('x-content-type-options', 'nosniff'); r.setHeader('x-frame-options', 'SAMEORIGIN'); r.setHeader('referrer-policy', 'no-referrer');
    r.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss: data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"); next();
  });
  // one process can serve the whole game; behind Nginx the same files come from there
  const index = join(cfg.webDist, 'index.html');
  if (existsSync(index)) {
    app.useStaticAssets(cfg.webDist, { index: false, setHeaders: (r: Response, p: string) => r.setHeader('cache-control', /[\\/]assets[\\/]/.test(p) ? 'public, max-age=31536000, immutable' : 'no-cache') });
    app.use((q: Request, r: Response, next: NextFunction) => { if (q.method !== 'GET' || /^\/(api|socket\.io|health|metrics)(\/|$)/.test(q.path) || /\.\w+$/.test(q.path)) return next(); r.setHeader('cache-control', 'no-cache'); r.sendFile(index); });
  }
  app.enableShutdownHooks();
  log.log(`store=${store.kind} cache=${cache.kind} web=${existsSync(index)}`);
  if (cfg.production && store.kind === 'memory') log.warn('DATABASE_URL is not set: accounts, ratings and history will be lost on restart');
  return { app, cfg, store, cache };
}
