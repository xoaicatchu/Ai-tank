// Explosions, dust, smoke and debris as flat hand-timed frames: whole shapes that grow and shrink, no gradients, no lighting.  node fx.mjs DEST
import { curve, f1, rng, round, save, svg } from './lib.mjs';
const out = [], cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t) => 1 - (1 - cl(t)) ** 3, C = (l, c) => `<g fill="${c}">${l.filter((p) => p[2] > 0.8).map((p) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(p[2])}"/>`).join('')}</g>`;
const grow = (l, d, dx = 0, dy = 0) => l.filter((p) => p[2] > 0.8).map(([x, y, r]) => [x + dx, y + dy, r + d]);
const star = (x, y, r, k, n, c, r0 = 0, j = () => 0.5) => `<path d="${Array.from({ length: n * 2 }, (_, i) => { const a = (i * Math.PI) / n + r0, q = i % 2 ? r * k : r * (0.72 + 0.28 * j()); return `${i ? 'L' : 'M'}${f1(x + Math.cos(a) * q)} ${f1(y + Math.sin(a) * q)}`; }).join('')}Z" fill="${c}"/>`;
const sheet = (name, cols, w, h, n, f) => out.push([`fx-${name}`, cols * w, Math.ceil(n / cols) * h, svg(cols * w, Math.ceil(n / cols) * h, Array.from({ length: n }, (_, i) => `<svg x="${(i % cols) * w}" y="${Math.floor(i / cols) * h}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${f(i, n)}</svg>`).join(''))]);
// fire ball: smoke outside, then red, orange, yellow, white; the hot colours go out first
sheet('boom', 4, 448, 448, 16, (i) => {
  const r = rng(7), t = i / 15, g = ease(t * 2.6), P = Array.from({ length: 15 }, (_, k) => { const a = (k / 15) * Math.PI * 2 + r() * 0.35, d = (k % 2 ? 84 : 112) * (0.75 + 0.4 * r()); return [Math.cos(a), Math.sin(a), d, 38 + r() * 24, r()]; });
  if (i < 2) { const j = rng(3); return star(224, 224, i ? 200 : 120, 0.42, 13, '#ff7a1c', 0.1, j) + star(224, 224, i ? 150 : 88, 0.5, 13, '#ffd84a', 0.1, rng(3)) + `<circle cx="224" cy="224" r="${i ? 74 : 40}" fill="#fff"/>`; }
  const at = (s, late) => P.map(([c, q, d, R, z]) => [224 + c * d * g, 224 + q * d * g - t * 14, R * s * cl(1 - (t - late - z * 0.16) / 0.42) * (0.55 + 0.45 * g)]).concat([[224, 224 - t * 14, 100 * s * g * cl(1 - (t - late) / 0.4)]]);
  const sm = at(1, 0.55), a = at(0.93, 0.3), b = at(0.74, 0.2), c = at(0.5, 0.1), s = rng(21), sp = Array.from({ length: 16 }, () => { const q = s() * 6.28, v = 150 + s() * 66, p = ease(t * 1.7 + 0.12), len = 26 * (1 - t); return t < 0.72 ? `<path d="M${f1(224 + Math.cos(q) * v * p)} ${f1(224 + Math.sin(q) * v * p + t * t * 50)}l${f1(-Math.cos(q) * len)} ${f1(-Math.sin(q) * len)}" stroke="${s() > 0.5 ? '#ffd84a' : '#ff7a1c'}" stroke-width="${f1(9 * (1 - t))}" stroke-linecap="round"/>` : ''; }).join('');
  return (i < 5 ? star(224, 224, 214, 0.62, 15, '#ff8a2b', 0.1, rng(3)) : '') + sp + C(grow(sm, 6), '#2c2434') + C(sm, '#5a4c56') + C(grow(sm, -9, -5, -7), '#7a6870') + C(a, '#d93a1c') + C(b, '#ff8a22') + C(c, '#ffd84a') + (i < 7 ? `<circle cx="224" cy="224" r="${f1(84 * (1 - (i - 2) / 5))}" fill="#fffbe6"/>` : '');
});
// earth thrown up; drawn in greys because the game tints it with the colour of the ground
sheet('dirt', 4, 384, 448, 16, (i) => {
  const r = rng(12), t = (i + 1) / 16, h = [], jets = [], rise = (v, f) => v * f * (t * 3.1 - t * t * 2.6), thin = cl(1.5 - t * 1.5);
  for (let k = 0; k < 9; k++) {
    const u = (k - 4) / 4, v = (1 - u * u * 0.5) * (300 + r() * 110), sway = u * 128 + (r() - 0.5) * 24, x = (f) => 192 + u * 30 + sway * f * f * (0.35 + 0.65 * ease(t * 1.5)), w = (13 + r() * 8) * cl(t * 5) * thin, top = Math.max(0, rise(v, 1)), L = [], R = [];
    if (top > 14 && w > 1.5) { for (let q = 0; q <= 5; q++) { const f = q / 5, y = 446 - top * f, ww = w * (1.25 - 0.78 * f) * (q === 4 ? 1.3 : 1); L.push([x(f) - ww, y]); R.unshift([x(f) + ww, y]); } jets.push([...L, [x(1.04), 446 - top - w * 0.8], ...R]); }
    for (let q = 0; q < 2; q++) h.push([192 + u * 30 + sway * (1 + q * 0.22) * ease(t * 1.4) + (r() - 0.5) * 26, 440 - (v * (0.9 + q * 0.2) * (t * 3.1 - t * t * 2.9) + 10), (6 + r() * 6) * cl(1.7 - t * 1.5)]);
  }
  const b = Array.from({ length: 9 }, (_, k) => { const u = (k - 4) / 4; return [192 + u * (60 + 92 * ease(t * 1.5)), 434 - (1 - u * u) * 18, (30 + r() * 14) * ease(t * 3) * cl(1.75 - t * 1.6)]; }), J = (c, sw, x = '') => jets.map((p) => `<path d="${curve(p, true)}" fill="${c}" ${sw ? `stroke="${c}" stroke-width="${sw}"` : ''} ${x}/>`).join(''), H = h.filter((p) => p[1] < 430);
  return J('#6e6e6e', 10) + C([...grow(b, 5), ...grow(H, 4)], '#6e6e6e') + J('#cfcfcf', 0) + C([...b, ...H], '#cfcfcf') + jets.map((p) => `<path d="${curve(p.slice(1, 6).map(([x, y], q) => [x + 7 - q * 0.6, y]))}" fill="none" stroke="#fafafa" stroke-width="${f1(6 * thin)}" stroke-linecap="round"/>`).join('') + C(grow(b, -8, -4, -6), '#f4f4f4');
});
sheet('mush', 5, 480, 540, 20, (i) => {
  const t = (i + 1) / 20, g = ease(t * 1.35), r = rng(5), cy = 500 - 330 * g, W = 60 + 140 * g, fade = cl((1.1 - t) / 0.14, 0.4, 1), cap = [], stem = [], foot = [];
  for (let k = 0; k < 13; k++) { const a = Math.PI + (k / 12) * Math.PI; cap.push([240 + Math.cos(a) * W * 0.86, cy + 26 * g + Math.sin(a) * W * 0.62, (36 + r() * 22) * (0.5 + 0.6 * g) * fade]); }
  cap.push([240, cy - 20 * g, W * 0.62 * fade], [240 - W * 0.45, cy, W * 0.42 * fade], [240 + W * 0.45, cy, W * 0.42 * fade]);
  for (let k = 0; k < 12; k++) { const f = k / 11; stem.push([240 + Math.sin(k * 1.9 + i * 0.5) * 6, 488 - (488 - cy) * f, (34 - 14 * Math.sin(f * Math.PI)) * (0.6 + 0.5 * g) * fade]); }
  for (let k = 0; k < 11; k++) { const u = (k - 5) / 5; foot.push([240 + u * (44 + 104 * g), 492 - u * u * 12 /* round below, and nothing reaches the lower edge of the cell */, (27 - Math.abs(u) * 9 + r() * 9) * (0.5 + 0.6 * g) * fade]); }
  const all = [...stem, ...foot, ...cap], hot = cl(1.25 - t * 0.95), fire = (k, c) => { const q = k * hot, R = W * 0.62; return q < 0.06 ? '' : `<path d="M240 496L${f1(240 + Math.sin(i) * 3)} ${f1(cy)}" stroke="${c}" stroke-width="${f1(46 * q * (0.5 + 0.5 * g))}" stroke-linecap="round"/>` + C([[240, cy - 16 * g, R * q], [240 - W * 0.42, cy + 6 * g, R * 0.66 * q], [240 + W * 0.42, cy + 6 * g, R * 0.66 * q], [240 - W * 0.68, cy + 14 * g, R * 0.42 * q], [240 + W * 0.68, cy + 14 * g, R * 0.42 * q]], c); };
  return C(grow(all, 6), '#2c2434') + C(all, '#5f4a50') + C(grow(all, -9, -5, -8), '#806468') + fire(0.95, '#d93a1c') + fire(0.72, '#ff8a22') + fire(0.44, '#ffd84a') + (i < 7 ? `<circle cx="240" cy="${f1(cy)}" r="${f1((W * 0.5 * (7 - i)) / 7)}" fill="#fffbe6"/>` : '');
});
sheet('smoke', 6, 192, 192, 24, (i) => {
  const v = i > 11, t = (i % 12) / 11, r = rng(v ? 31 : 17), l = Array.from({ length: 9 }, (_, k) => { const a = (k / 8) * 6.28 + r(), d = k === 8 ? 0 : 26 + r() * 14, s = 1 + t * 0.9; return [96 + Math.cos(a) * d * s * 1.15, 98 + Math.sin(a) * d * s * 0.72 - t * 10, (k === 8 ? 34 : 17 + r() * 10) * (0.8 + 0.5 * ease(t * 2)) * cl(1 - (t - 0.35 - r() * 0.2) / 0.5)]; });
  return t > 0.95 ? '' : C(grow(l, 3), '#8f8f98') + C(l, '#d2d2da') + C(grow(l, -5, -3, -4), '#ffffff');
});
// flying bits: earth, metal, ice (8 each)
const P = (p, c, d, k, x = '') => { const s = round(p, 8); return `<path d="${s}" fill="${c}" stroke="${k}" stroke-width="8" stroke-linejoin="round"/><path d="${d}" fill="${x}"/>`; };
sheet('bits', 8, 160, 160, 24, (i) => {
  const r = rng(i * 7 + 3), k = i % 8, row = Math.floor(i / 8);
  if (!row) { const n = 6, p = Array.from({ length: n }, (_, q) => { const a = (q / n) * 6.28 + r() * 0.5, d = 44 + r() * 16; return [80 + Math.cos(a) * d, 80 + Math.sin(a) * d * 0.84, 12]; }); return `<clipPath id="e${i}"><path d="${round(p, 12)}"/></clipPath>` + P(p, '#dcdcdc', '', '#5c5c5c') + `<path clip-path="url(#e${i})" d="M0 ${92 + r() * 10}Q80 ${112} 160 ${70 + r() * 14}V160H0Z" fill="#a6a6a6"/>`; }
  if (row === 1) { const D = '#3f4350', q = (d, c = '#c9ced8') => `<path d="${d}" fill="${c}" stroke="${D}" stroke-width="8" stroke-linejoin="round"/>`; return [q('M34 60L92 34L128 74L98 126L52 112Z'), q('M40 92L70 40L124 58L104 90L118 116L66 122Z', '#a9aeba'), `<circle cx="80" cy="80" r="44" fill="none" stroke="${D}" stroke-width="34"/><circle cx="80" cy="80" r="44" fill="none" stroke="#9aa0ae" stroke-width="18"/>`, q('M24 64H136V98H24Z') + q('M44 64V98M116 64V98'), q('M52 34H108L122 62L108 88H52L38 62Z') + q('M66 88H94V134H66Z', '#a9aeba'), `<path d="M44 126Q52 60 120 38" fill="none" stroke="${D}" stroke-width="30" stroke-linecap="round"/><path d="M44 126Q52 60 120 38" fill="none" stroke="#a9aeba" stroke-width="14" stroke-linecap="round"/>`, q('M30 84L60 36L86 62L128 50L112 104L70 124Z', '#b9bec9'), `<path d="M50 34L110 50L50 66L110 82L50 98L110 114L50 130" fill="none" stroke="${D}" stroke-width="20" stroke-linejoin="round"/><path d="M50 34L110 50L50 66L110 82L50 98L110 114L50 130" fill="none" stroke="#c9ced8" stroke-width="8" stroke-linejoin="round"/>`][k]; }
  const S = (x, y, l, w, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M${-w} ${l * 0.5}V${-l * 0.2}L0 ${-l * 0.5}L${w} ${-l * 0.2}V${l * 0.5}Z" fill="#8fd8fb" stroke="#1f5f9c" stroke-width="7" stroke-linejoin="round"/><path d="M0 ${-l * 0.42}L${w * 0.8} ${-l * 0.18}V${l * 0.46}H0Z" fill="#4fa9e6"/></g>`;
  return k < 5 ? S(80, 80, 124 - k * 6, 17 + (k % 2) * 7, [48, 110, 65, 22, 0][k]) : S(52, 104, 84, 13, -24) + S(108, 102, 84, 13, 24) + S(80, 84, 142, 17, (k - 6) * 6);
});
await save(out, process.argv[2], 0.94);
