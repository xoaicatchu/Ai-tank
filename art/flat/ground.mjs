// The ground: quiet flat tiles (512 game px, 2 px each), the bold strip on its surface, walls.  node ground.mjs DEST
import { curve, f1, grad, mix, rng, round, save, svg } from './lib.mjs';
const M = 1024, out = [];
/** Repeats a shape across the seams of the tile. */
const wrap = (x, y, r, draw) => { let s = ''; for (const dx of [-M, 0, M]) for (const dy of [-M, 0, M]) if (x + dx > -r && x + dx < M + r && y + dy > -r && y + dy < M + r) s += `<g transform="translate(${f1(x + dx)} ${f1(y + dy)})">${draw}</g>`; return s; };
const blob = (r, R, n = 8, sq = 0.6, j = 0.22) => curve(Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, q = R * (1 - j + r() * j * 2); return [Math.cos(a) * q, Math.sin(a) * q * sq]; }), true);
const band = (r, y, h, amp) => { const a = r() * 6.28, b = r() * 6.28, f = (x, o) => y + o + amp * Math.sin((x / M) * 6.2832 + a) + amp * 0.5 * Math.sin((x / M) * 12.566 + b + o); const p = [], q = []; for (let x = -64; x <= M + 64; x += 64) { p.push([x, f(x, 0)]); q.unshift([x, f(x, h)]); } return `${curve(p)}L${q[0]}${curve(q).replace(/^M[^C]*/, '')}Z`; };
const stone = (r, R, c, lite, dark) => { const n = 7, a0 = r() * 6, pts = Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * 6.2832, q = R * (0.84 + r() * 0.3); return [Math.cos(a) * q, Math.sin(a) * q * 0.76, R * 0.3]; }), d = round(pts), id = `s${Math.floor(r() * 1e9)}`; return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${c}"/><g clip-path="url(#${id})"><path d="${d}" fill="${lite}" transform="translate(${f1(-R * 0.16)} ${f1(-R * 0.36)})"/></g><path d="${d}" fill="none" stroke="${dark}" stroke-width="${f1(Math.max(3, R * 0.16))}"/>`; };
/** Soil: one colour, two soft bands, a few stones. */
function soil(name, seed, base, { stones = 9, tone = ['#a99c8f', '#cabfb2'], dark = 0.16, extra = () => '' } = {}) {
  const r = rng(seed), lo = mix(base, '#1c1030', dark), hi = mix(base, '#fff2d8', 0.09); let s = `<rect width="${M}" height="${M}" fill="${base}"/>`;
  s += `<path d="${band(r, 180, 150, 26)}" fill="${lo}" opacity=".55"/><path d="${band(r, 640, 190, 30)}" fill="${lo}" opacity=".55"/><path d="${band(r, 430, 70, 24)}" fill="${hi}" opacity=".7"/>`;
  for (let i = 0; i < 16; i++) { const x = r() * M, y = r() * M; s += wrap(x, y, 60, `<path d="${blob(r, 14 + r() * 26, 7, 0.42)}" fill="${i % 3 ? lo : hi}" opacity=".7"/>`); }
  for (let i = 0; i < stones; i++) { const x = r() * M, y = r() * M, R = 13 + r() ** 2 * 26; s += wrap(x, y, 60, stone(r, R, tone[0], tone[1], mix(base, '#120a18', 0.45))); }
  out.push([`tile-${name}`, M, M, svg(M, M, s + extra(r))]);
}
/** Rock: one calm colour, large slanted planes in close tones, some rounded plates, a few cracks. */
function rock(name, seed, base, { vary = 0.07, plates = 15, veins = null, flat = 0.62 } = {}) {
  const r = rng(seed), lo = mix(base, '#0c0818', 0.13), hi = mix(base, '#ffffff', 0.07), joint = mix(base, '#0c0818', 0.36); let s = `<rect width="${M}" height="${M}" fill="${base}"/><path d="${band(r, 90, 210, 34)}" fill="${lo}" opacity=".7"/><path d="${band(r, 560, 240, 40)}" fill="${lo}" opacity=".7"/>`;
  for (let i = 0; i < plates; i++) {
    const w = 90 + r() * 130, h = w * flat * (0.7 + r() * 0.4), t = (r() - 0.4) * 2 * vary, c = t > 0 ? mix(base, '#ffffff', t) : mix(base, '#0c0818', -t * 1.4), k = () => (r() - 0.5) * 0.24, d = round([[w * (0.12 + k()), h * 0.08], [w * (0.62 + k()), 0], [w, h * (0.34 + k())], [w * 0.9, h * (0.82 + k() * 0.5)], [w * (0.4 + k()), h], [0, h * (0.66 + k())]], 22), id = `r${Math.floor(r() * 1e9)}`;
    s += wrap(((i % 4) / 4) * M + r() * 170, ((Math.floor(i / 4) + 0.5 * (i % 2) + r() * 0.3) / 4) * M, 260, `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${joint}" opacity=".55" transform="translate(3 9)"/><path d="${d}" fill="${c}"/><g clip-path="url(#${id})"><path d="${d}" fill="none" stroke="${mix(c, '#ffffff', 0.13)}" stroke-width="13" transform="translate(4 7)"/><path d="M0 ${f1(h * 0.7)}L${f1(w)} ${f1(h * 0.58)}V${f1(h)}H0Z" fill="${mix(c, '#0c0818', 0.13)}"/></g>`);
  }
  for (let i = 0; i < 6; i++) s += wrap(r() * M, r() * M, 90, `<path d="M0 0l22 18l-8 20l24 18l-4 18" fill="none" stroke="${joint}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
  if (veins) for (const p of [[[90, -20], [140, 120], [80, 260], [170, 400], [150, 520]], [[620, 200], [700, 330], [650, 470], [760, 600], [720, 760], [800, 900]], [[330, 640], [420, 720], [380, 860], [470, 960]]]) { const d = curve(p); s += `<path d="${d}" fill="none" stroke="#7a1c10" stroke-width="34" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ff5a1c" stroke-width="20" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#ffc83e" stroke-width="7" stroke-linecap="round"/>`; }
  out.push([`tile-${name}`, M, M, svg(M, M, s)]);
}
soil('GREEN_soil', 3, '#9a5f34'); rock('GREEN_rock', 4, '#6a5560');
soil('DESERT_soil', 5, '#dc9a4c', { tone: ['#c07c3e', '#e8b26e'], dark: 0.12 }); rock('DESERT_rock', 6, '#a8552f', { flat: 0.4 });
soil('FROZEN_soil', 7, '#a6cdea', { tone: ['#7fa9d0', '#dff1fc'], dark: 0.13 }); rock('FROZEN_rock', 8, '#5a83b8');
soil('VOLCANO_soil', 9, '#5c4148', { tone: ['#7c5c62', '#99777b'], dark: 0.24 }); rock('VOLCANO_rock', 10, '#43303c', { veins: true });
soil('CITY_soil', 11, '#7b6557', { tone: ['#9c9a9c', '#c3c1c1'], stones: 12, extra: (r) => Array.from({ length: 7 }, () => wrap(r() * M, r() * M, 60, `<rect x="-22" y="-12" width="44" height="22" rx="4" fill="#b8553c" stroke="#4d2a26" stroke-width="4" transform="rotate(${f1(r() * 90 - 45)})"/>`)).join('') }); rock('CITY_rock', 12, '#58525c');
soil('MOON_soil', 13, '#b9bfd2', { tone: ['#969db6', '#dfe3ee'], dark: 0.12, extra: (r) => Array.from({ length: 6 }, () => { const R = 26 + r() * 34; return wrap(r() * M, r() * M, 80, `<ellipse rx="${f1(R)}" ry="${f1(R * 0.62)}" fill="#dde1ec"/><ellipse cx="0" cy="${f1(R * 0.06)}" rx="${f1(R * 0.82)}" ry="${f1(R * 0.48)}" fill="#8d94ae"/><ellipse cx="${f1(R * 0.1)}" cy="${f1(R * 0.16)}" rx="${f1(R * 0.66)}" ry="${f1(R * 0.34)}" fill="#a3a9c0"/>`); }).join('') }); rock('MOON_rock', 14, '#7a81a0');

// ---------------------------------------------------------------- walls
{
  const r = rng(21), rows = 16, H = M / rows; let s = `<rect width="${M}" height="${M}" fill="#6b5a55"/>`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 9; i++) { const w = M / 8, x = i * w - (j % 2) * w * 0.5, t = r(), c = mix('#b9aa98', t > 0.5 ? '#ffffff' : '#5a4a50', Math.abs(t - 0.5) * 0.32), X = x + 4, Y = j * H + 4; if (i === 8 && !(j % 2)) continue; const cc = i === 8 ? null : c, col = cc ?? mix('#b9aa98', '#ffffff', 0.05); s += `<rect x="${f1(X)}" y="${Y}" width="${w - 8}" height="${H - 8}" rx="9" fill="${i === 0 && j % 2 ? mix('#b9aa98', '#ffffff', 0.05) : col}"/><rect x="${f1(X + 8)}" y="${Y + 5}" width="${w - 24}" height="7" rx="3.5" fill="#fff" opacity=".34"/><rect x="${f1(X + 5)}" y="${Y + H - 20}" width="${w - 18}" height="9" rx="4.5" fill="#2a1c28" opacity=".16"/>`; }
  out.push(['tile-brick', M, M, svg(M, M, s)]);
}
{ // ice: calm blue with a few slanted glints
  const r = rng(22); let s = `<rect width="${M}" height="${M}" fill="#7fd0f2"/>`;
  for (let i = 0; i < 9; i++) { const x = r() * M, y = r() * M, w = 60 + r() * 90, h = 180 + r() * 160; s += wrap(x, y, 400, `<path d="M0 0H${f1(w)}L${f1(w - h * 0.5)} ${f1(h)}H${f1(-h * 0.5)}Z" fill="${i % 3 ? '#a5e2fa' : '#5cb6e2'}" opacity=".6"/>`); }
  for (let i = 0; i < 8; i++) s += wrap(r() * M, r() * M, 120, `<path d="M0 0L-34 68M22 6L2 46" stroke="#f2fcff" stroke-width="9" stroke-linecap="round"/>`);
  out.push(['tile-ice', M, M, svg(M, M, s)]);
}
{ // concrete with joints and a few bolts
  const r = rng(23); let s = `<rect width="${M}" height="${M}" fill="#8d8a92"/>`;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const c = mix('#8d8a92', r() > 0.5 ? '#ffffff' : '#241c30', r() * 0.1); s += `<rect x="${i * 256 + 4}" y="${j * 256 + 4}" width="248" height="248" rx="8" fill="${c}"/><path d="M${i * 256 + 14} ${j * 256 + 12}h228" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".26"/><path d="M${i * 256 + 14} ${j * 256 + 244}h228" stroke="#241c30" stroke-width="9" stroke-linecap="round" opacity=".18"/>${[[28, 34], [228, 34], [28, 222], [228, 222]].map(([a, b]) => `<circle cx="${i * 256 + a}" cy="${j * 256 + b}" r="7" fill="#5d5a66"/>`).join('')}`; }
  out.push(['tile-CITY_span', M, M, svg(M, M, s)]);
}
{ // house front: 10 floors of 48 game px, 8 windows of 64
  const r = rng(24); let s = `<rect width="${M}" height="${M}" fill="#c99b80"/>`;
  for (let j = 0; j < 11; j++) { const y = j * 96; s += `<rect y="${y}" width="${M}" height="13" fill="#e8c3a6"/><rect y="${y + 13}" width="${M}" height="6" fill="#7d5a55" opacity=".5"/>`; for (let i = 0; i < 8; i++) { const x = i * 128 + 30, t = r(), lit = t > 0.86, out_ = t < 0.24; s += `<rect x="${x - 7}" y="${y + 27}" width="82" height="58" rx="5" fill="#8c655c"/><rect x="${x}" y="${y + 33}" width="68" height="46" rx="3" fill="${out_ ? '#332a3c' : lit ? '#ffd57a' : '#6f93b5'}"/>${out_ ? `<path d="M${x} ${y + 33}h22l-10 14l-12 6Z" fill="#8fb0cc"/>` : `<path d="M${x + 8} ${y + 73}l26 -36h13l-26 36Z" fill="#fff" opacity=".3"/><path d="M${x + 34} ${y + 33}v46" stroke="#8c655c" stroke-width="5"/>`}`; } }
  out.push(['tile-CITY_house', M, M, svg(M, M, s)]);
}

// ---------------------------------------------------------------- the strip on the surface: 512 x 48 game px at 4 px, surface line at y = 64
const W = 2048, per = (r, n, a) => { const k = Array.from({ length: n }, (_, i) => [i + 1, a * (0.4 + r()) / (1 + i * 0.35), r() * 6.28]); return (x) => k.reduce((s, [f, q, p]) => s + q * Math.sin((x / W) * 6.2832 * f + p), 0); };
const edge = (f, y, step = 16) => { const p = []; for (let x = -32; x <= W + 32; x += step) p.push([x, y + f(x)]); return p; };
const strip = (top, bot) => `${curve(top)}L${bot.at(-1)}${curve([...bot].reverse()).replace(/^M[^C]*/, '')}Z`;
const wx = (x, w, d) => [-W, 0, W].filter((o) => x + o > -w && x + o < W + w).map((o) => `<g transform="translate(${f1(x + o)} 0)">${d}</g>`).join('');
/** Scalloped lower edge: hanging drops of different width. */
const drops = (r, y, lo, hi, n) => { const w = Array.from({ length: n }, () => 0.6 + r()), t = w.reduce((a, b) => a + b); let x = 0, d = ''; for (const q of w) { const l = (q / t) * W, h = lo + r() * (hi - lo); d += `Q${f1(x + l * 0.06)} ${f1(y + h)} ${f1(x + l * 0.5)} ${f1(y + h)}Q${f1(x + l * 0.94)} ${f1(y + h)} ${f1((x += l))} ${y}`; } return d; };
function cap(map, seed, { base, lite, dark, thick = 40, top = 8, hang = [14, 44], n = 34, ink = null, extra = () => '' }) {
  const r = rng(seed), f = per(r, 9, 2.2), y = 64 - top, foot = 64 + thick; let s = '';
  const body = (o) => `M0 ${foot + o}${drops(rng(seed + 5), foot + o, ...hang, n)}V${64}L${edge(f, y).filter(([x]) => x >= 0 && x <= W).reverse().map((p) => p.map(f1).join(' ')).join('L')}Z`;
  s += `<path d="${body(9)}" fill="#120a1c" opacity=".3"/><path d="${body(0)}" fill="${dark}"/><path d="${body(-12)}" fill="${base}"/><path d="${strip(edge(f, y), edge(per(rng(seed + 9), 14, 2.4), y + 17))}" fill="${lite}"/>`;
  if (ink) s += `<path d="${curve(edge(f, y))}" fill="none" stroke="${ink}" stroke-width="5"/>`;
  out.push([`cap-${map}`, W, 192, svg(W, 192, s + extra(r, f, y))]);
}
cap('GREEN_VALLEY', 31, { base: '#6cc23a', lite: '#a6e65a', dark: '#3f8f2e', extra: (r, f, y) => { let s = ''; for (let i = 0; i < 46; i++) { const x = r() * W, h = 16 + r() * 22, g = y + 8, b = (dx, hh, l, w) => `<path d="M${dx - w} ${g}Q${f1(dx + l * 0.2)} ${f1(g - hh * 0.6)} ${f1(dx + l)} ${f1(g - hh)}Q${f1(dx + l * 0.7)} ${f1(g - hh * 0.4)} ${dx + w} ${g}Z" fill="COL"/>`; s += wx(x, 40, (b(-9, h * 0.7, -11, 5) + b(8, h * 0.8, 11, 5)).replaceAll('COL', '#6cc23a') + b(0, h, r() * 8 - 4, 6).replaceAll('COL', '#a6e65a')); } for (let i = 0; i < 9; i++) { const x = r() * W, c = i % 2 ? '#ffffff' : '#ffd84a'; s += wx(x, 30, `<path d="M0 ${y + 6}V${y - 16}" stroke="#3f8f2e" stroke-width="4"/>${[0, 1, 2, 3, 4].map((k) => `<circle cx="${f1(7 * Math.cos(k * 1.257))}" cy="${f1(y - 18 + 7 * Math.sin(k * 1.257))}" r="5" fill="${c}"/>`).join('')}<circle cy="${y - 18}" r="4.5" fill="#f08a2c"/>`); } return s; } });
cap('DESERT_WAR', 32, { base: '#f6c564', lite: '#ffe7a0', dark: '#c98338', thick: 26, hang: [8, 30], n: 22, extra: (r, f, y) => Array.from({ length: 18 }, () => wx(r() * W, 30, `<path d="M-10 ${y + 6}Q-14 ${y - 8} -20 ${y - 16}M0 ${y + 6}V${y - 22}M9 ${y + 6}Q14 ${y - 8} 18 ${y - 15}" fill="none" stroke="#a8853a" stroke-width="5" stroke-linecap="round"/>`)).join('') });
cap('FROZEN_MOUNTAIN', 33, { base: '#ffffff', lite: '#ffffff', dark: '#8fc2ea', thick: 38, top: 14, hang: [12, 60], n: 30 });
cap('VOLCANO_ISLAND', 34, { base: '#8d6468', lite: '#c08d85', dark: '#4a3039', thick: 20, hang: [8, 26], n: 30, extra: (r, f, y) => Array.from({ length: 10 }, () => wx(r() * W, 60, `<path d="M-24 ${y + 26}L-8 ${y + 14}L6 ${y + 28}L26 ${y + 17}" fill="none" stroke="#ff7a2a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`)).join('') });
cap('DESTROYED_CITY', 35, { base: '#5d5b6b', lite: '#a5a4b2', dark: '#383544', thick: 30, top: 6, hang: [2, 14], n: 40, extra: (r, f, y) => Array.from({ length: 12 }, (_, i) => wx(i * (W / 12) + 40, 90, `<rect x="0" y="${y + 24}" width="76" height="9" rx="3" fill="#f2d36b"/>`)).join('') });
cap('MOON_BASE', 36, { base: '#e6e9f3', lite: '#ffffff', dark: '#8f97b4', thick: 22, hang: [6, 24], n: 26 });
await save(out, process.argv[2]);
