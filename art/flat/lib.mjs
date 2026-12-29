// Flat 2D art: every picture is drawn as an SVG and turned into a webp by Chromium. No model, no render, no texture photo.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const f1 = (v) => Math.round(v * 10) / 10;
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
/** Mix two colours. */
export const mix = (a, b, t) => { const p = parse(a), q = parse(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
export const halfLight = (h) => hex(parse(h).map((v) => srgb(lin(v) / 2)));
/** Shade k of the player's paint plus a little white m, for the picture with black (0) or grey (.5) paint: see repaint() in art.ts. */
export const paintTone = (k, m, paint) => { const v = srgb((m + k * paint) / 2); return hex([v, v, v]); };
/** Smooth closed or open curve through points (Catmull-Rom). */
export function curve(p, closed = false, k = 6) {
  const n = p.length, at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]); let d = `M${f1(p[0][0])} ${f1(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); d += `C${f1(b[0] + (c[0] - a[0]) / k)} ${f1(b[1] + (c[1] - a[1]) / k)} ${f1(c[0] - (e[0] - b[0]) / k)} ${f1(c[1] - (e[1] - b[1]) / k)} ${f1(c[0])} ${f1(c[1])}`; }
  return d + (closed ? 'Z' : '');
}
/** Polygon with rounded corners: points [x, y, radius]. */
export function round(p, r0 = 8) {
  const n = p.length; let d = '';
  for (let i = 0; i < n; i++) { const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(b[2] ?? r0, la / 2, lc / 2), s = [b[0] + ((a[0] - b[0]) / la) * r, b[1] + ((a[1] - b[1]) / la) * r], e = [b[0] + ((c[0] - b[0]) / lc) * r, b[1] + ((c[1] - b[1]) / lc) * r]; d += `${i ? 'L' : 'M'}${f1(s[0])} ${f1(s[1])}Q${f1(b[0])} ${f1(b[1])} ${f1(e[0])} ${f1(e[1])}`; }
  return d + 'Z';
}
let id = 0;
export const uid = () => `i${id++}`;
export const grad = (stops, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => { const i = uid(); return [`url(#${i})`, `<linearGradient id="${i}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`]; };
export const svg = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
/** Draws a list of [name, w, h, svg] as webp files. ONLY=regex draws just the names that match. */
export async function save(list, dir, quality = 0.93) {
  if (process.env.ONLY) list = list.filter(([n]) => new RegExp(process.env.ONLY).test(n));
  mkdirSync(dir, { recursive: true }); const b = await chromium.launch(), pages = await Promise.all([0, 1, 2].map(() => b.newPage())); let i = 0, total = 0;
  await Promise.all(pages.map(async (p) => { while (i < list.length) { const [name, w, h, s] = list[i++]; const out = await p.evaluate(async ([w, h, s, q]) => { const im = new Image(); im.src = URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })); await im.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); return c.toDataURL('image/webp', q).split(',')[1]; }, [w, h, s, quality]); const d = Buffer.from(out, 'base64'); total += d.length; writeFileSync(`${dir}/${name}.webp`, d); } }));
  await b.close(); console.log(list.length, 'pictures', Math.round(total / 1024), 'KB');
}
/** A leaf that bends over: from (0, 0) to (x, y), rising by `up` on the way, `w` thick. `cut` feathers its lower edge like a palm frond. */
export function frond(x, y, up, w, cut = 0) {
  const n = cut || 10, side = x < 0 ? -1 : 1, cx = x * 0.45, cy = Math.min(0, y) - up, top = [], low = [];
  const P = (t, h) => { const u = 2 * (1 - t) * cx + 2 * t * (x - cx), v = 2 * (1 - t) * cy + 2 * t * (y - cy), l = Math.hypot(u, v) || 1; return `${f1(2 * (1 - t) * t * cx + t * t * x - (v / l) * h * side)} ${f1(2 * (1 - t) * t * cy + t * t * y + (u / l) * h * side)}`; };
  for (let i = 0; i <= n; i++) { const t = i / n, h = w * Math.sin(Math.PI * t ** 0.7); top.push(P(t, -h * 0.45)); if (i) low.unshift(...(cut ? [P(t - 0.3 / n, h), P(t - 0.72 / n, h * 0.4)] : [P(t, h * 0.6)])); }
  return `M0 0L${top.join('L')}L${low.slice(1).join('L')}Z`;
}
