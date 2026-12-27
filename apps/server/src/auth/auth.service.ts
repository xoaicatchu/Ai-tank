import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { STORE } from '../config';
import type { Store, User } from '../store/store';

const hash = (pw: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(pw, salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));
/** Letters in any script, digits, spaces and a little punctuation. */
export const cleanName = (s: string) => s.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 18);
export const publicUser = (u: User) => ({ id: u.id, name: u.name, username: u.username, elo: u.elo, wins: u.wins, games: u.games, xp: u.xp });

@Injectable()
export class AuthService {
  private decoy = randomBytes(16);
  constructor(@Inject(JwtService) private jwt: JwtService, @Inject(STORE) private store: Store) {}
  private issue(u: User) { return { token: this.jwt.sign({ sub: u.id }), user: publicUser(u) }; }
  async guest(name: string) { return this.issue(await this.store.createUser(cleanName(name) || `Pháo thủ ${randomBytes(2).readUInt16BE() % 9000 + 1000}`)); }
  async verify(token: unknown): Promise<User | null> {
    if (typeof token !== 'string' || !token) return null;
    try { const { sub } = this.jwt.verify<{ sub: string }>(token); return await this.store.user(sub); } catch (e) { if ((e as Error).name?.startsWith('Prisma')) throw e; return null; }
  }
  async register(token: unknown, username: string, password: string) {
    const salt = randomBytes(16), h = `${salt.toString('hex')}:${(await hash(password, salt)).toString('hex')}`;
    const cur = (await this.verify(token)) ?? (await this.store.createUser(cleanName(username) || 'Pháo thủ'));
    const base = cur.username ? await this.store.createUser(cleanName(username) || 'Pháo thủ') : cur;
    const u = await this.store.claim(base.id, username, h);
    return u ? this.issue(u) : null;
  }
  async login(username: string, password: string) {
    const u = await this.store.byUsername(username);
    // hash even for unknown names, so timing does not reveal which exist
    const [salt, want] = u?.passwordHash?.split(':') ?? [this.decoy.toString('hex'), '00'.repeat(32)];
    const got = await hash(password, Buffer.from(salt, 'hex'));
    return timingSafeEqual(got, Buffer.from(want, 'hex')) && u ? this.issue(u) : null;
  }
}
