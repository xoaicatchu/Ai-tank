import { createHmac, timingSafeEqual } from 'node:crypto';
// What the shared server code uses of its framework. Classes are put together by hand in game.ts, so the decorators have nothing to do.
const none = () => () => {};
export { none as Inject, none as Injectable, none as Controller, none as Get, none as Post, none as Patch, none as Body, none as Param, none as Req, none as Res, none as Header, none as HttpCode, none as WebSocketGateway };
export class HttpException extends Error { constructor(readonly body: object, readonly status: number) { super('http'); } }
export class Logger { constructor(private at: string) {} log(m: string) { console.log(`[${this.at}] ${m}`); } warn(m: string) { console.warn(`[${this.at}] ${m}`); } error(m: string) { console.error(`[${this.at}] ${m}`); } }
export const monitorEventLoopDelay = () => ({ enable() {}, percentile: () => 0 });
export class Redis {}

const b64 = (s: string) => Buffer.from(s).toString('base64url');
/** Tokens in the format of the other server: HS256, 90 days. */
export class JwtService {
  constructor(private secret: string) {}
  private mac(s: string) { return createHmac('sha256', this.secret).update(s).digest('base64url'); }
  sign(p: object) { const now = Math.floor(Date.now() / 1000), s = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify({ ...p, iat: now, exp: now + 90 * 86400 }))}`; return `${s}.${this.mac(s)}`; }
  verify<T>(token: string): T {
    const [h, p, sig = ''] = token.split('.'), want = Buffer.from(this.mac(`${h}.${p}`)), got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) throw new Error('bad token');
    const d = JSON.parse(Buffer.from(p, 'base64url').toString()) as T & { exp: number }; if (!(d.exp > Date.now() / 1000)) throw new Error('expired'); return d;
  }
}
