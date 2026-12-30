import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mailbox, net } from '../src/auth/mail';
import { boot, letters, loadout, Player, post, settings, until, wait } from './helpers';

let s: Awaited<ReturnType<typeof boot>>;
beforeAll(async () => { s = await boot({}, true); }); afterAll(() => s.app.close());
const people = (n: number) => Promise.all(Array.from({ length: n }, (_, i) => new Player(s.url, `P${i}`).login()));

describe('accounts', () => {
  it('keeps guest progress when registering, then logs in elsewhere', async () => {
    const [p] = await people(1), name = `u${Date.now().toString(36)}`;
    const r = await p.register(name, 'mat-khau-1'); expect(r.status).toBe(200); expect(r.body.user.id).toBe(p.id);
    const q = new Player(s.url, 'x'); expect((await q.http('/auth/login', 'POST', { username: name, password: 'sai-mat-khau' })).status).toBe(401);
    const ok = await q.http('/auth/login', 'POST', { username: name, password: 'mat-khau-1' }); expect(ok.body.user.id).toBe(p.id); expect(JSON.stringify(ok.body)).not.toContain('passwordHash');
    const [z] = await people(1); expect((await z.register(name, 'mat-khau-2')).body.error).toBe('NAME_TAKEN');
  });
  it('keeps the progress of a named account, refuses an old copy, a guest and too much text', async () => {
    const [p] = await people(1), name = `s${Date.now().toString(36)}`; expect((await p.http('/save', 'POST', { rev: 0, data: '{}' })).body.error).toBe('GUEST');
    await p.register(name, 'mat-khau-1'); expect((await p.http('/save')).body).toEqual({ rev: 0, data: null });
    const data = JSON.stringify({ coins: 1200, ups: { VIPER: { lv: 2, pick: [0, 0] } } }); expect((await p.http('/save', 'POST', { rev: 0, data })).body.rev).toBe(1);
    const q = new Player(s.url, 'x'), l = await q.http('/auth/login', 'POST', { username: name, password: 'mat-khau-1' }); q.token = l.body.token ?? l.body.access ?? q.token; expect((await q.http('/save')).body).toEqual({ rev: 1, data });
    expect((await q.http('/save', 'POST', { rev: 0, data: '{"coins":1}' })).status).toBe(409); expect((await p.http('/save')).body.data).toBe(data); expect((await p.http('/save', 'POST', { rev: 1, data: 'x'.repeat(7000) })).status).toBeGreaterThanOrEqual(400);
  });
  it('makes no account without the code that went to the address, and one for each mailbox', async () => {
    const [p] = await people(1), n = `m${Date.now().toString(36)}`, email = `${n}.a+x@gmail.com`, go = (o: object) => p.http('/auth/register', 'POST', { username: n, password: 'mat-khau-1', email, ...o });
    expect((await go({})).body.error).toBe('INVALID'); expect((await go({ code: '123456' })).body.error).toBe('BAD_CODE');
    for (const bad of ['x', 'a@b', 'a b@c.vn', 'a@c.vn>\r\nRCPT TO:<z@c.vn']) expect((await p.http('/auth/code', 'POST', { username: n, email: bad })).body.error, bad).toBe('INVALID');
    expect((await p.http('/auth/code', 'POST', { username: n, email })).status).toBe(200); const l = letters.at(-1)!; expect(l.to).toBe(email); expect(l.raw).toContain('From: Tank Legends <');
    expect((await p.http('/auth/code', 'POST', { username: n, email })).body.error).toBe('MAIL_WAIT'); expect((await go({ code: l.code, email: `other${n}@test.vn` })).body.error).toBe('BAD_CODE');
    const r = await go({ code: l.code }); expect(r.status).toBe(200); expect(JSON.stringify(r.body)).not.toContain('gmail');
    const [q] = await people(1); expect((await q.register(`${n}2`, 'mat-khau-1', `${n}a@gmail.com`)).body.error).toBe('EMAIL_TAKEN'); expect((await q.register(`${n}3`, 'mat-khau-1', `nobody${n}@test.vn`)).body.error).toBe('MAIL_ADDRESS');
  });
  it('a code is dead after five wrong tries', async () => {
    const [p] = await people(1), n = `w${Date.now().toString(36)}`, email = `${n}@test.vn`; await p.http('/auth/code', 'POST', { username: n, email }); const { code } = letters.at(-1)!, wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await p.http('/auth/register', 'POST', { username: n, password: 'mat-khau-1', email, code: wrong })).body.error).toBe('BAD_CODE');
    expect((await p.http('/auth/register', 'POST', { username: n, password: 'mat-khau-1', email, code })).body.error).toBe('BAD_CODE');
  });
  it('shows the account by its own name, unless the guest had chosen one', async () => {
    const a = await new Player(s.url, 'Pháo thủ 2537').login(), b = await new Player(s.url, 'Hải').login(), n = `d${Date.now().toString(36)}`;
    expect((await a.register(n, 'mat-khau-1')).body.user.name).toBe(n); expect((await a.http('/me')).body.name).toBe(n); expect((await b.register(`${n}b`, 'mat-khau-1')).body.user.name).toBe('Hải');
  });
  it.skipIf(!!process.env.TEST_URL)('is closed without a mailbox, and stops at the limits', async () => {
    const off = await boot(), o = await new Player(off.url, 'x').login(); expect((await o.register('khongmail', 'mat-khau-1')).body.error).toBe('MAIL_OFF'); await off.app.close();
    const few = await boot({ mailsPerIp: 3, accountsPerIp: 1 }, true), f = await new Player(few.url, 'x').login(); expect((await f.register('mot1', 'mat-khau-1')).status).toBe(200);
    const g = await new Player(few.url, 'y').login(); expect((await g.register('hai2', 'mat-khau-1')).body.error).toBe('ACCOUNT_LIMIT'); post.pass = 'other'; expect((await g.register('ba3', 'mat-khau-1')).body.error).toBe('MAIL_FAILED'); post.pass = 'app-pass'; expect((await g.register('bon4', 'mat-khau-1')).body.error).toBe('MAIL_LIMIT'); await few.app.close();
  });
  it('rejects forged tokens over HTTP and WebSocket', async () => {
    const p = new Player(s.url, 'x'); p.token = `eyJhbGciOiJub25lIn0.${Buffer.from('{"sub":"1"}').toString('base64url')}.`;
    expect((await p.http('/me')).status).toBe(401); await expect(p.open()).rejects.toThrow('UNAUTHORIZED');
  });
  it('strips markup from names', async () => { const p = await new Player(s.url, '<b>Hải</b>').login(); expect((await p.http('/me')).body.name).toBe('bHảib'); });
});

describe('rooms', () => {
  it('creates a room and lets a second player in by code', async () => {
    const [a, b] = await people(2), r = await a.ask('room:create', { settings, isPublic: false, loadout }); expect(r.code).toMatch(/^[A-Z0-9]{5}$/);
    expect(await b.ask('room:join', { code: String(r.code).toLowerCase(), loadout })).toMatchObject({ ok: true });
    await until(() => a.room?.players.length === 2); expect(a.room!.players.map((p) => p.team)).toEqual([0, 1]); expect(a.room!.hostId).toBe(a.id);
    const [c] = await people(1); expect(await c.ask('room:join', { code: r.code, loadout })).toMatchObject({ error: 'ROOM_FULL' });
    expect(await c.ask('room:join', { code: r.code, spectate: true, loadout })).toMatchObject({ ok: true });
    expect(await c.ask('room:join', { code: 'ZZZZ9', loadout })).toMatchObject({ error: 'ROOM_NOT_FOUND' });
  });
  it('checks the password and never reveals it', async () => {
    const [a, b] = await people(2), r = await a.ask('room:create', { settings, password: 'bí mật', isPublic: true, loadout });
    expect(await b.ask('room:join', { code: r.code, loadout })).toMatchObject({ error: 'BAD_PASSWORD' }); expect(await b.ask('room:join', { code: r.code, password: 'x', loadout })).toMatchObject({ error: 'BAD_PASSWORD' });
    expect(await b.ask('room:join', { code: r.code, password: 'bí mật', loadout })).toMatchObject({ ok: true }); await until(() => b.room); expect(JSON.stringify(b.room)).not.toContain('bí mật');
  });
  it('only the host changes settings, adds bots, kicks and starts', async () => {
    const [a, b] = await people(2), r = await a.ask('room:create', { settings: { ...settings, mode: '2v2' }, isPublic: true, loadout }); await b.ask('room:join', { code: r.code, loadout });
    expect(await b.ask('room:update', { op: 'settings', settings: { turnSeconds: 40 } })).toMatchObject({ error: 'NOT_HOST' }); expect(await b.ask('match:start')).toMatchObject({ error: 'NOT_HOST' });
    expect(await a.ask('match:start')).toMatchObject({ error: 'NOT_READY' });
    await a.ask('room:update', { op: 'addBot', level: 'hard' }); await a.ask('room:update', { op: 'addBot', level: 'easy' }); expect(await a.ask('room:update', { op: 'addBot', level: 'easy' })).toMatchObject({ error: 'ROOM_FULL' });
    expect(a.room!.players.filter((p) => p.team === 0)).toHaveLength(2);
    expect((await a.http('/rooms')).body.some((x: { code: string }) => x.code === r.code)).toBe(false); // full rooms are not listed
    await a.ask('room:update', { op: 'kick', playerId: b.id }); await until(() => b.closed.includes('KICKED'));
    expect((await a.http('/rooms')).body.some((x: { code: string }) => x.code === r.code)).toBe(true);
  });
  it('passes the host on when the host leaves, and drops empty rooms', async () => {
    const [a, b] = await people(2), r = await a.ask('room:create', { settings, isPublic: false, loadout }); await b.ask('room:join', { code: r.code, loadout });
    await a.ask('room:leave'); await until(() => b.room?.hostId === b.id); await b.ask('room:leave'); expect(await a.ask('room:join', { code: r.code, loadout })).toMatchObject({ error: 'ROOM_NOT_FOUND' });
  });
  it('keeps the seat across a page reload and replaces an older tab', async () => {
    const [a] = await people(1); await a.ask('room:create', { settings, isPublic: false, loadout }); const old = a.sock; const code = a.room!.code;
    await a.open(); await until(() => old.disconnected); expect(a.closed).toContain('REPLACED'); await until(() => a.room?.code === code);
    a.sock.disconnect(); await wait(100); a.room = null; await a.open(); await until(() => a.room?.players[0].connected);
  });
  it('chats inside the room only, cleaned and rate limited', async () => {
    const [a, b, c] = await people(3), r = await a.ask('room:create', { settings, isPublic: false, loadout }); await b.ask('room:join', { code: r.code, loadout });
    await a.ask('chat:message', { text: 'xin\u202e chào' }); await until(() => b.chat.some((m) => m.text === 'xin chào')); expect(c.chat).toHaveLength(0); expect(await c.ask('chat:message', { text: 'hi' })).toMatchObject({ error: 'NOT_IN_ROOM' });
    const out = await Promise.all(Array.from({ length: 12 }, (_, i) => a.ask('chat:message', { text: `m${i}` }))); expect(out.some((x) => x.error === 'RATE_LIMITED')).toBe(true);
  });
  it('survives garbage messages', async () => {
    const [a] = await people(1); for (const junk of [null, 5, 'x', [], { settings: 1 }, { op: '__proto__' }]) expect(await a.ask('room:create', junk as object)).toMatchObject({ ok: false });
    expect(await a.ask('weapon:fire', { angle: 'NaN' })).toMatchObject({ error: 'INVALID' }); expect((await a.ask('net:ping')).t).toBeTypeOf('number');
  });
});

describe('matchmaking', () => {
  it('pairs two ranked players and starts by itself; ranked rooms are locked', async () => {
    const [a, b] = await people(2); for (const p of [a, b]) expect(await p.ask('queue:join', { mode: '1v1', ranked: true, loadout })).toMatchObject({ ok: true });
    await until(() => a.snap && b.snap); expect(a.snap!.matchId).toBe(b.snap!.matchId); expect(a.snap!.config.ranked).toBe(true); expect(await a.ask('room:update', { op: 'addBot', level: 'easy' })).toMatchObject({ ok: false });
    await a.ask('room:leave'); await until(() => b.of('match:end').length); await until(() => b.ratings);
    expect(b.ratings![b.id].delta).toBeGreaterThan(0); expect(b.ratings![a.id].delta).toBe(-b.ratings![b.id].delta);
    await wait(150); expect((await b.http('/me')).body.elo).toBe(1200 + b.ratings![b.id].delta); expect((await b.http('/leaderboard')).body.some((u: { id: string }) => u.id === b.id)).toBe(true);
    const h = (await a.http('/history')).body; expect(h[0]).toMatchObject({ ranked: true, won: false });
  });
  it('leaves the queue on request', async () => { const [a, b] = await people(2); await a.ask('queue:join', { mode: '1v1', ranked: false, loadout }); await a.ask('queue:leave'); await b.ask('queue:join', { mode: '1v1', ranked: false, loadout }); await wait(1200); expect(b.snap).toBeNull(); });
});
describe('mail helpers', () => {
  it('one mailbox and one connection count once, however they are written', () => {
    expect(mailbox('A.b.C+game@googlemail.com')).toBe('abc@gmail.com'); expect(mailbox('a.b+x@test.vn')).toBe('a.b@test.vn');
    expect(net('::ffff:10.0.0.7')).toBe('10.0.0.7'); expect(net('2001:db8:0:1::5')).toBe(net('2001:0db8:0:1:ffff:1:2:3')); expect(net('2001:db8:0:2::5')).not.toBe(net('2001:db8:0:1::5')); expect(net('::1')).toBe('0:0:0:0');
  });
});
