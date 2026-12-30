import { Body, Controller, Get, Header, HttpCode, HttpException, Inject, Param, Patch, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService, cleanName, publicUser } from '../auth/auth.service';
import { mailbox, net, sendMail } from '../auth/mail';
import { CACHE, CONFIG, STORE, type Config } from '../config';
import { Hub } from '../lobby/hub';
import { metrics } from '../metrics';
import type { Cache } from '../store/cache';
import type { Store } from '../store/store';

const fail = (error: string, status: number): never => { throw new HttpException({ error }, status); };
const parse = <T extends z.ZodTypeAny>(s: T, v: unknown): z.output<T> => { const r = s.safeParse(v); return r.success ? r.data : fail('INVALID', 400); };
const Name = z.object({ name: z.string().max(60).default('') });
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,24}$/), password = z.string().min(8).max(128);
const Creds = z.object({ username, password });
// plain letters only: the address goes into the conversation with the mail server
const email = z.string().trim().toLowerCase().max(100).regex(/^[a-z0-9][a-z0-9._%+-]*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/);
const Ask = z.object({ username, email }), Join = z.object({ username, password, email, code: z.string().trim().regex(/^\d{6}$/) });
/** One player's progress is about one kilobyte. What is in it is checked by the page that reads it; the server only keeps it. */
const Progress = z.object({ rev: z.number().int().min(0), data: z.string().max(6000) });
const bearer = (r: Request) => r.headers.authorization?.replace(/^Bearer /, '');

@Controller('api')
export class ApiController {
  constructor(@Inject(AuthService) private auth: AuthService, @Inject(STORE) private store: Store, @Inject(CACHE) private cache: Cache, @Inject(CONFIG) private cfg: Config, @Inject(Hub) private hub: Hub) {}
  private async limit(req: Request, what: string, n: number, sec: number) { if (!(await this.cache.hit(`rl:${what}:${req.ip}`, n, sec))) fail('RATE_LIMITED', 429); }
  private async me(req: Request) { return (await this.auth.verify(bearer(req))) ?? fail('UNAUTHORIZED', 401); }

  @Post('auth/guest') @HttpCode(200) async guest(@Req() req: Request, @Body() b: unknown) { await this.limit(req, 'guest', this.cfg.guestsPerHour, 3600); return this.auth.guest(parse(Name, b ?? {}).name); }
  /** How the last letter went, for /health */
  mail: 'off' | 'set' | 'ok' | 'login' | 'fail' = 'set';
  mailState() { return this.cfg.mail ? this.mail : 'off'; }
  private async free(name: string, box: string) { if (await this.store.byUsername(name)) fail('NAME_TAKEN', 409); if (await this.store.byEmail(box)) fail('EMAIL_TAKEN', 409); }
  /** First half of registering: a code goes to the address. Counted for each mailbox, each connection and the whole day, because the mailbox that sends has a daily limit. */
  @Post('auth/code') @HttpCode(200) async code(@Req() req: Request, @Body() b: unknown) {
    const m = this.cfg.mail ?? fail('MAIL_OFF', 503); await this.limit(req, 'auth', this.cfg.authTries, 600);
    const c = parse(Ask, b), box = mailbox(c.email), at = net(req.ip ?? ''); await this.free(c.username, box);
    if (!(await this.cache.reserve(`mail:wait:${box}`, 60))) fail('MAIL_WAIT', 429);
    if (!(await this.cache.hit(`mail:box:${box}`, 5, 86400)) || !(await this.cache.hit(`mail:ip:${at}`, this.cfg.mailsPerIp, 86400))) fail('MAIL_LIMIT', 429);
    if (!(await this.cache.hit('mail:all', this.cfg.mailsPerDay, 86400))) fail('MAIL_FULL', 429);
    const code = await this.auth.code(box);
    try { await sendMail(m, c.email, `${code} là mã đăng ký Tank Legends`, `Mã đăng ký Tank Legends của bạn: ${code}\n\nMã dùng được trong 10 phút. Đừng đưa mã này cho ai.\nNếu bạn không đăng ký, cứ bỏ qua thư này.\n\nYour Tank Legends sign-up code: ${code}. It works for 10 minutes.\n`); this.mail = 'ok'; } catch (e) {
      const why = (e as Error).message; await this.cache.del(`mail:wait:${box}`); if (why === 'ADDRESS') fail('MAIL_ADDRESS', 400);
      this.mail = why === 'LOGIN' ? 'login' : 'fail'; console.error(`mail: ${why}`); fail('MAIL_FAILED', 502);
    }
    return { wait: 60 };
  }
  @Post('auth/register') @HttpCode(200) async register(@Req() req: Request, @Body() b: unknown) {
    await this.limit(req, 'auth', this.cfg.authTries, 600); const c = parse(Join, b), box = mailbox(c.email); await this.free(c.username, box);
    if (!(await this.auth.proves(box, c.code))) fail('BAD_CODE', 400);
    if (!(await this.cache.hit(`mail:new:${net(req.ip ?? '')}`, this.cfg.accountsPerIp, 86400))) fail('ACCOUNT_LIMIT', 429);
    const r = (await this.auth.register(bearer(req), c.username, c.password, box)) ?? fail('NAME_TAKEN', 409); this.hub.rename(r.user.id, r.user.name); return r;
  }
  @Post('auth/login') @HttpCode(200) async login(@Req() req: Request, @Body() b: unknown) {
    await this.limit(req, 'auth', this.cfg.authTries, 600); const c = parse(Creds, b);
    if (!(await this.cache.hit(`rl:login:${c.username}`, 10, 600))) fail('RATE_LIMITED', 429);
    return (await this.auth.login(c.username, c.password)) ?? fail('BAD_LOGIN', 401);
  }
  @Get('me') async whoami(@Req() req: Request) { return publicUser(await this.me(req)); }
  @Patch('me') async rename(@Req() req: Request, @Body() b: unknown) {
    const u = await this.me(req), name = cleanName(parse(Name, b).name); if (name.length < 2) fail('INVALID', 400);
    await this.limit(req, 'name', 30, 600);
    const r = (await this.store.rename(u.id, name))!; this.hub.rename(u.id, name); return publicUser(r);
  }
  /** Coins and tanks belong to accounts with a name; a guest's stay in the browser. */
  private async member(req: Request) { const u = await this.me(req); return u.username ? u : fail('GUEST', 403); }
  @Get('save') async load(@Req() req: Request) { return (await this.store.progress((await this.member(req)).id)) ?? { rev: 0, data: null }; }
  @Post('save') @HttpCode(200) async save(@Req() req: Request, @Body() b: unknown) {
    const u = await this.member(req), s = parse(Progress, b); if (!(await this.cache.hit(`rl:save:${u.id}`, 40, 60))) fail('RATE_LIMITED', 429);
    return { rev: (await this.store.keep(u.id, s.rev, s.data)) ?? fail('STALE', 409) };
  }
  @Get('rooms') rooms() { return this.hub.publicRooms(); }
  @Get('leaderboard') async leaderboard() {
    const hot = await this.cache.get<object[]>('leaderboard'); if (hot) return hot;
    const rows = (await this.store.top(100)).map((u) => ({ ...publicUser(u), username: null })); await this.cache.set('leaderboard', rows, 10); return rows;
  }
  @Get('history') async history(@Req() req: Request) { return this.store.history((await this.me(req)).id); }
  @Get('replay/:id') async replay(@Param('id') id: string, @Req() req: Request, @Res() res: Response) {
    await this.limit(req, 'replay', 60, 60);
    const z = /^[0-9a-f-]{36}$/.test(id) ? await this.store.replay(id) : null; if (!z) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.setHeader('content-type', 'application/json'); res.setHeader('content-encoding', 'gzip'); res.setHeader('cache-control', 'public, max-age=86400'); res.end(z);
  }
}
@Controller()
export class OpsController {
  constructor(@Inject(STORE) private store: Store, @Inject(CACHE) private cache: Cache, @Inject(CONFIG) private cfg: Config, @Inject(Hub) private hub: Hub) {}
  @Get('health') async health(@Res() res: Response) {
    const ok = (p: Promise<void>) => p.then(() => true, () => false), [db, cache] = await Promise.all([ok(this.store.ping()), ok(this.cache.ping())]);
    res.status(db && cache ? 200 : 503).json({ ok: db && cache, store: this.store.kind, cache: this.cache.kind, db, redis: cache });
  }
  @Get('metrics') @Header('content-type', 'text/plain; version=0.0.4') prom(@Req() req: Request) {
    if (this.cfg.metricsToken && bearer(req) !== this.cfg.metricsToken) fail('UNAUTHORIZED', 401);
    return metrics.render(this.hub.stats());
  }
}
