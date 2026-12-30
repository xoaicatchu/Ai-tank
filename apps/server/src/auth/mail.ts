import { connect as plain, type Socket } from 'node:net';
import { connect as secure } from 'node:tls';

/** The mailbox that sends the codes. For Gmail the password is an app password, never the one of the account. */
export interface Mail { host: string; port: number; tls: boolean; user: string; pass: string }
export const mailFrom = (e: Record<string, unknown>): Mail | null => {
  const s = (k: string) => (typeof e[k] === 'string' ? (e[k] as string).trim() : ''), user = s('GMAIL_USER'), pass = s('GMAIL_PASS').replace(/\s/g, '');
  return user && pass ? { host: s('MAIL_HOST') || 'smtp.gmail.com', port: +s('MAIL_PORT') || 465, tls: s('MAIL_TLS') !== 'off', user, pass } : null;
};
const b64 = (s: string) => Buffer.from(s).toString('base64');

/** One letter over SMTP, which both Node and Cloudflare can speak without a library. Throws LOGIN when the mailbox refuses the password, otherwise what went wrong. */
export function sendMail(m: Mail, to: string, subject: string, text: string): Promise<void> {
  return new Promise((ok, no) => {
    const s: Socket = m.tls ? secure({ host: m.host, port: m.port, servername: m.host }) : plain({ host: m.host, port: m.port });
    const letter = [`From: Tank Legends <${m.user}>`, `To: <${to}>`, `Subject: =?utf-8?B?${b64(subject)}?=`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${Date.now().toString(36)}.${Math.random().toString(36).slice(2)}@${m.user.split('@')[1] ?? 'tank-legends'}>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', ...(b64(text).match(/.{1,76}/g) ?? []), '.'].join('\r\n');
    // what is said, and the answer that lets us go on
    const talk: [string | null, number][] = [[null, 220], ['EHLO tank-legends', 250], [`AUTH PLAIN ${b64(`\0${m.user}\0${m.pass}`)}`, 235], [`MAIL FROM:<${m.user}>`, 250], [`RCPT TO:<${to}>`, 250], ['DATA', 354], [letter, 250]];
    let at = 0, buf = '', done = false;
    const end = (e?: Error) => { if (done) return; done = true; clearTimeout(late); try { if (!e) s.write('QUIT\r\n'); s.end(); if (e) s.destroy(); } catch { /* already closed */ } if (e) no(e); else ok(); };
    const late = setTimeout(() => end(new Error('TIMEOUT')), 12_000);
    s.on('error', (e) => end(e)); s.on('close', () => end(new Error('CLOSED')));
    s.on('data', (d: Uint8Array | string) => {
      buf += typeof d === 'string' ? d : Buffer.from(d).toString('latin1');
      for (let i; !done && (i = buf.indexOf('\n')) >= 0;) {
        const line = buf.slice(0, i).trimEnd(); buf = buf.slice(i + 1); if (line[3] === '-') continue; // more lines follow
        const [, want] = talk[at]; if (+line.slice(0, 3) !== want) { end(new Error(at === 2 ? 'LOGIN' : at === 4 ? 'ADDRESS' : `SMTP ${line.slice(0, 120)}`)); return; }
        if (++at === talk.length) end(); else s.write(`${talk[at][0]}\r\n`);
      }
    });
  });
}
/** Addresses that reach the same mailbox count as one: no parts after a plus sign, and no dots for Gmail. */
export function mailbox(email: string) { const [n, d] = email.toLowerCase().split('@'), host = d === 'googlemail.com' ? 'gmail.com' : d, name = n.split('+')[0]; return `${host === 'gmail.com' ? name.replaceAll('.', '') : name}@${host}`; }
/** One household or phone: an IPv4 address, or the first half of an IPv6 one, whose second half anybody can change at will. */
export function net(ip: string) {
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(ip); if (v4 || !ip.includes(':')) return v4?.[1] ?? ip;
  const [a, b] = ip.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : []; return [...l, ...(b === undefined ? [] : Array<string>(Math.max(0, 8 - l.length - r.length)).fill('0')), ...r].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
