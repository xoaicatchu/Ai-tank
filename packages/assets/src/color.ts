export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];
export const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] as [number, number, number]; };
export const css = (c: number[], a = 1) => `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`;
/** amt > 0 lightens towards white, < 0 darkens towards near-black navy */
export function shade(hex: string, amt: number, a = 1) {
  const c = rgb(hex), t = amt > 0 ? [255, 250, 235] : [8, 10, 18], k = Math.abs(amt);
  return css(c.map((v, i) => v + (t[i] - v) * k), a);
}
export const mix = (a: string, b: string, t: number, al = 1) => { const x = rgb(a), y = rgb(b); return css(x.map((v, i) => v + (y[i] - v) * t), al); };
export const hexNum = (hex: string) => parseInt(hex.slice(1), 16);

export function path(c: Ctx, pts: Pt[], close = true) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); }
/** Polygon with rounded corners */
export function rpath(c: Ctx, pts: Pt[], r: number) {
  c.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], o = pts[(i + n - 1) % n];
    if (i === 0) c.moveTo((o[0] + p[0]) / 2, (o[1] + p[1]) / 2);
    const lim = Math.min(Math.hypot(p[0] - o[0], p[1] - o[1]), Math.hypot(q[0] - p[0], q[1] - p[1])) / 2;
    c.arcTo(p[0], p[1], q[0], q[1], Math.min(r, lim));
  }
  c.closePath();
}
export const vgrad = (c: Ctx, y0: number, y1: number, ...s: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); s.forEach(([o, k]) => g.addColorStop(o, k)); return g; };
export const rgrad = (c: Ctx, x: number, y: number, r: number, ...s: [number, string][]) => { const g = c.createRadialGradient(x, y, 0, x, y, r); s.forEach(([o, k]) => g.addColorStop(o, k)); return g; };
/** Small deterministic random for decoration only */
export function artRng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0), ((s ^ (s >>> 12)) >>> 0) / 4294967296); }
