import { randomUUID } from 'node:crypto';

type Handler = (data: unknown, ack?: (r: unknown) => void) => void;
const PING = 10_000, TIMEOUT = 12_000, MAX = 8192;
/** The server half of one Socket.IO connection over a plain WebSocket: open, connect with a token, events, answers, heartbeat. The browser keeps the normal client. */
export class WireSocket {
  readonly id = randomUUID(); data: Record<string, unknown> = {}; connected = false;
  handshake: { auth: Record<string, unknown>; headers: Record<string, string>; address: string };
  private on_ = new Map<string, Handler>(); private seen = Date.now(); private beat: ReturnType<typeof setInterval>; private gone = false;
  constructor(private ws: WebSocket, ip: string, private hello: (s: WireSocket) => Promise<string | null>, private bye: (s: WireSocket) => void) {
    this.handshake = { auth: {}, headers: {}, address: ip };
    ws.addEventListener('message', (e) => { void this.read(e.data); }); ws.addEventListener('close', () => this.end()); ws.addEventListener('error', () => this.end());
    this.raw(`0${JSON.stringify({ sid: this.id, upgrades: [], pingInterval: PING, pingTimeout: TIMEOUT, maxPayload: MAX })}`);
    this.beat = setInterval(() => { if (Date.now() - this.seen > PING + TIMEOUT || (!this.connected && Date.now() - this.seen > TIMEOUT)) this.end(); else this.raw('2'); }, PING);
  }
  private raw(s: string) { try { this.ws.send(s); } catch { this.end(); } }
  private async read(m: unknown) {
    if (this.gone) return;
    if (typeof m !== 'string' || m.length > MAX) return this.end();
    this.seen = Date.now();
    try {
      if (m.startsWith('40') && !this.connected) {
        const j = m.indexOf('{'); this.handshake.auth = j < 0 ? {} : JSON.parse(m.slice(j)); const bad = await this.hello(this); if (this.gone) return;
        if (bad) { this.raw(`44${JSON.stringify({ message: bad })}`); return; }
        this.connected = true; this.raw(`40${JSON.stringify({ sid: this.id })}`); this.data.ready instanceof Function && this.data.ready();
      } else if (m.startsWith('41')) this.end();
      else if (m.startsWith('42') && this.connected) {
        const [, id, body] = /^42(\d*)(\[.*)$/s.exec(m)!, [event, data] = JSON.parse(body);
        this.on_.get(event)?.(data, id ? (r) => this.raw(`43${id}${JSON.stringify([r])}`) : undefined);
      }
    } catch { this.end(); }
  }
  on(event: string, f: Handler) { this.on_.set(event, f); }
  emit(event: string, data: unknown) { if (this.connected && !this.gone) this.raw(`42${JSON.stringify([event, data])}`); }
  disconnect(_close?: boolean) { this.raw('41'); this.end(); }
  private end() { if (this.gone) return; this.gone = true; clearInterval(this.beat); try { this.ws.close(1000); } catch { /* already closed */ } if (this.connected) { this.connected = false; this.bye(this); } }
}
