// The ground: quiet flat tiles (512 game px, 2 px each), the bold strip on its surface, walls.  node ground.mjs DEST
import { curve, f1, mix, rng, round, save, svg } from './lib.mjs';
const M = 1024, out = [];
/** Repeats a shape across the seams of the tile. */
const wrap = (x, y, r, draw) => { let s = ''; for (const dx of [-M, 0, M]) for (const dy of [-M, 0, M]) if (x + dx > -r && x + dx < M + r && y + dy > -r && y + dy < M + r) s += `<g transform="translate(${f1(x + dx)} ${f1(y + dy)})">${draw}</g>`; return s; };
const blob = (r, R, n = 8, sq = 0.6, j = 0.22) => curve(Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, q = R * (1 - j + r() * j * 2); return [Math.cos(a) * q, Math.sin(a) * q * sq]; }), true);
const band = (r, y, h, amp) => { const a = r() * 6.28, b = r() * 6.28, f = (x, o) => y + o + amp * Math.sin((x / M) * 6.2832 + a) + amp * 0.5 * Math.sin((x / M) * 12.566 + b + o); const p = [], q = []; for (let x = -64; x <= M + 64; x += 64) { p.push([x, f(x, 0)]); q.unshift([x, f(x, h)]); } return `${curve(p)}L${q[0]}${curve(q).replace(/^M[^C]*/, '')}Z`; };
// The tiles repeat every 512 game px, so they hold only what nobody can count: calm colour, bands and faint patches that close over all four edges.
// Stones, plates, cracks, lava, shells and the like are placed once each by apps/web/src/game/terrainMarks.ts, which uses the same colours.
/** Soil: one colour, soft bands, faint patches. */
function soil(name, seed, base, { dark = 0.16 } = {}) {
  const r = rng(seed), lo = mix(base, '#1c1030', dark), hi = mix(base, '#fff2d8', 0.09); let s = `<rect width="${M}" height="${M}" fill="${base}"/>`;
  s += `<path d="${band(r, 180, 150, 26)}" fill="${lo}" opacity=".55"/><path d="${band(r, 640, 190, 30)}" fill="${lo}" opacity=".55"/><path d="${band(r, 430, 70, 24)}" fill="${hi}" opacity=".7"/>`;
  for (let i = 0; i < 16; i++) { const x = r() * M, y = r() * M; s += wrap(x, y, 60, `<path d="${blob(r, 14 + r() * 26, 7, 0.42)}" fill="${i % 3 ? lo : hi}" opacity=".7"/>`); }
  out.push([`tile-${name}`, M, M, svg(M, M, s)]);
}
/** Rock: one calm colour, two bands, faint slanted patches. */
function rock(name, seed, base) {
  const r = rng(seed), lo = mix(base, '#0c0818', 0.13), hi = mix(base, '#ffffff', 0.05); let s = `<rect width="${M}" height="${M}" fill="${base}"/><path d="${band(r, 90, 210, 34)}" fill="${lo}" opacity=".7"/><path d="${band(r, 560, 240, 40)}" fill="${lo}" opacity=".7"/>`;
  for (let i = 0; i < 18; i++) { const x = r() * M, y = r() * M; s += wrap(x, y, 90, `<path d="${blob(r, 24 + r() * 42, 7, 0.36)}" fill="${i % 3 ? lo : hi}" opacity=".55"/>`); }
  out.push([`tile-${name}`, M, M, svg(M, M, s)]);
}
soil('GREEN_soil', 3, '#9a5f34'); rock('GREEN_rock', 4, '#6a5560');
soil('DESERT_soil', 5, '#dc9a4c', { dark: 0.12 }); rock('DESERT_rock', 6, '#a8552f');
soil('FROZEN_soil', 7, '#a6cdea', { dark: 0.13 }); rock('FROZEN_rock', 8, '#5a83b8');
soil('VOLCANO_soil', 9, '#5c4148', { dark: 0.24 }); rock('VOLCANO_rock', 10, '#43303c');
soil('CITY_soil', 11, '#7b6557'); rock('CITY_rock', 12, '#58525c');
soil('MOON_soil', 13, '#b9bfd2', { dark: 0.12 }); rock('MOON_rock', 14, '#7a81a0');

// ---------------------------------------------------------------- walls
{
  const r = rng(21), rows = 16, H = M / rows; let s = `<rect width="${M}" height="${M}" fill="#6b5a55"/>`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < 9; i++) { const w = M / 8, x = i * w - (j % 2) * w * 0.5, t = r(), c = mix('#b9aa98', t > 0.5 ? '#ffffff' : '#5a4a50', Math.abs(t - 0.5) * 0.32), X = x + 4, Y = j * H + 4; if (i === 8 && !(j % 2)) continue; const cc = i === 8 ? null : c, col = cc ?? mix('#b9aa98', '#ffffff', 0.05); s += `<rect x="${f1(X)}" y="${Y}" width="${w - 8}" height="${H - 8}" rx="9" fill="${i === 0 && j % 2 ? mix('#b9aa98', '#ffffff', 0.05) : col}"/><rect x="${f1(X + 8)}" y="${Y + 5}" width="${w - 24}" height="7" rx="3.5" fill="#fff" opacity=".34"/><rect x="${f1(X + 5)}" y="${Y + H - 20}" width="${w - 18}" height="9" rx="4.5" fill="#2a1c28" opacity=".16"/>`; }
  out.push(['tile-brick', M, M, svg(M, M, s)]);
}
{ // ice: calm blue with slanted planes
  const r = rng(22); let s = `<rect width="${M}" height="${M}" fill="#7fd0f2"/>`;
  for (let i = 0; i < 9; i++) { const x = r() * M, y = r() * M, w = 60 + r() * 90, h = 180 + r() * 160; s += wrap(x, y, 400, `<path d="M0 0H${f1(w)}L${f1(w - h * 0.5)} ${f1(h)}H${f1(-h * 0.5)}Z" fill="${i % 3 ? '#a5e2fa' : '#5cb6e2'}" opacity=".6"/>`); }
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

// ================================================================ the four maps of 29 December
soil('JUNGLE_soil', 41, '#7d4c30', { dark: 0.2 }); rock('JUNGLE_rock', 42, '#54665f');
soil('CORAL_soil', 43, '#ecbf7c', { dark: 0.1 }); rock('CORAL_rock', 44, '#c8736a');
soil('SAKURA_soil', 45, '#91604f', { dark: 0.17 }); rock('SAKURA_rock', 46, '#6f6484');
{ // under the neon city: concrete panels
  const r = rng(47), c0 = '#6169ab'; let s = `<rect width="${M}" height="${M}" fill="${c0}"/>`;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = i * 256 + (j % 2) * 128, c = mix(c0, r() > 0.5 ? '#ffffff' : '#1a1440', r() * 0.1); for (const X of x > 768 ? [x, x - M] : [x]) s += `<rect x="${X + 5}" y="${j * 256 + 5}" width="246" height="246" rx="10" fill="${c}"/><path d="M${X + 18} ${j * 256 + 13}h220" stroke="#aab4f2" stroke-width="6" stroke-linecap="round" opacity=".6"/><path d="M${X + 18} ${j * 256 + 242}h220" stroke="#2c2c66" stroke-width="9" stroke-linecap="round" opacity=".45"/>`; }
  out.push(['tile-NEON_soil', M, M, svg(M, M, s)]);
}
rock('NEON_rock', 48, '#474b8a');
{ // temple: courses of 16 game px, some blocks carved, moss in the joints
  const r = rng(50), rows = 32, H = M / rows, c0 = '#a9ae92'; let s = `<rect width="${M}" height="${M}" fill="#5d6853"/>`, moss = '';
  const glyph = [(x, y) => `<path d="M${x} ${y + 16}v-14h16v10h-8v-4" />`, (x, y) => `<path d="M${x} ${y + 15}l8 -13l8 13M${x + 5} ${y + 15}h6"/>`, (x, y) => `<circle cx="${x + 8}" cy="${y + 9}" r="7"/><path d="M${x + 8} ${y + 7}v4"/>`];
  for (let j = 0; j < rows; j++) { const n = 10, w = M / n; for (let i = 0; i <= n; i++) { const x = i * w - (j % 2) * w * 0.5, first = i === 0 || i === n ? rng(900 + j) : r, t = first(), c = mix(c0, t > 0.5 ? '#fff8dc' : '#3a4a40', Math.abs(t - 0.5) * 0.36), Y = j * H; if (i === n && !(j % 2)) continue; s += `<rect x="${f1(x + 2)}" y="${Y + 2}" width="${f1(w - 4)}" height="${H - 4}" rx="5" fill="${c}"/><rect x="${f1(x + 7)}" y="${Y + 4}" width="${f1(w - 16)}" height="4" rx="2" fill="#fff" opacity=".34"/><rect x="${f1(x + 5)}" y="${Y + H - 9}" width="${f1(w - 10)}" height="5" rx="2.5" fill="#26352c" opacity=".2"/>`; if (j % 4 === 1 && i && i < n) s += `<g fill="none" stroke="#69745f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${glyph[(i + j) % 3](x + 20, Y + 6)}${glyph[(i + j + 1) % 3](x + 62, Y + 6)}</g>`; } }
  for (let i = 0; i < 26; i++) { const w = 40 + r() * 90; moss += wrap(r() * M, Math.floor(r() * rows) * H + 2, 150, `<path d="M0 0H${f1(w)}Q${f1(w * 0.9)} 20 ${f1(w * 0.76)} 10Q${f1(w * 0.6)} 34 ${f1(w * 0.45)} 12Q${f1(w * 0.3)} 26 ${f1(w * 0.2)} 9Q${f1(w * 0.06)} 16 0 0Z" fill="${i % 3 ? '#5f9a4a' : '#7db655'}"/>`); }
  out.push(['tile-JUNGLE_brick', M, M, svg(M, M, s + moss)]);
}
/** Wood for piers and bridges. The deck lies on the top rows, the posts (block seed 2) read a strip further down. */
function timber(name, c, line, deck) {
  const r = rng(51); let s = `<rect width="${M}" height="${M}" fill="${c}"/>`;
  for (let i = 0; i < 32; i++) { const x = i * 32, k = mix(c, r() > 0.5 ? '#ffffff' : '#200c18', r() * 0.13); s += `<rect x="${x + 1.5}" width="29" height="${M}" fill="${k}"/><path d="M${x + 6} 0V${M}" stroke="#fff" stroke-width="4" opacity=".2"/><path d="M${x + 31} 0V${M}" stroke="${line}" stroke-width="3"/>`; for (let q = 0; q < 3; q++) { const y = r() * M; s += `<path d="M${x + 16} ${f1(y)}v${f1(30 + r() * 60)}" stroke="${line}" stroke-width="3" stroke-linecap="round" opacity=".5"/>`; } }
  if (deck) { s += `<rect width="${M}" height="34" fill="${deck}"/><rect width="${M}" height="7" y="4" fill="#fff" opacity=".35"/><rect y="28" width="${M}" height="6" fill="${line}"/>`; for (let i = 0; i < 16; i++) s += `<path d="M${i * 64 + 32} 0V28" stroke="${line}" stroke-width="4"/><circle cx="${i * 64 + 14}" cy="17" r="3.5" fill="${line}"/>`; }
  out.push([`tile-${name}`, M, M, svg(M, M, s)]);
}
timber('CORAL_span', '#b07a4e', '#6b4230', '#d9a468'); timber('SAKURA_span', '#d8453a', '#86222c', null);
{ // steel for the walkways and pylons, a light strip under each deck
  const r = rng(52); let s = `<rect width="${M}" height="${M}" fill="#6870b4"/>`;
  for (let i = 0; i < 16; i++) { const x = i * 64; s += `<rect x="${x + 3}" width="58" height="${M}" fill="${mix('#6870b4', r() > 0.5 ? '#ffffff' : '#1a1440', r() * 0.12)}"/><path d="M${x + 9} 0V${M}" stroke="#b9c3ff" stroke-width="5" opacity=".5"/>`; for (let y = 20; y < M; y += 64) s += `<circle cx="${x + 32}" cy="${y}" r="5" fill="#3b3e7c"/>`; }
  s += `<rect width="${M}" height="36" fill="#8a94dc"/><rect y="20" width="${M}" height="9" fill="#4fe3f5"/><rect y="29" width="${M}" height="7" fill="#2c2c66"/><rect y="174" width="${M}" height="36" fill="#7a84cc"/><rect y="180" width="${M}" height="6" fill="#c9d2ff"/><rect y="200" width="${M}" height="10" fill="#33356e"/>`;
  out.push(['tile-NEON_span', M, M, svg(M, M, s)]);
}
{ // night houses: 10 floors of 48 game px, 8 bays of 64; the roof edge (rows 480 to 493) is a lamp
  const r = rng(53), wall = ['#535a9e', '#5e58a4', '#4d63a2', '#5f5596']; let s = '';
  for (let i = 0; i < 8; i++) { const x = i * 128, c = wall[i % 4], glow = ['#4fe3f5', '#f067c8', '#ffd35c', '#4fe3f5', '#f067c8', '#8dff9a', '#4fe3f5', '#f067c8'][i]; s += `<rect x="${x}" width="128" height="${M}" fill="${c}"/><rect x="${x}" width="10" height="${M}" fill="${mix(c, '#ffffff', 0.24)}"/><rect x="${x + 116}" width="12" height="${M}" fill="${mix(c, '#120c30', 0.36)}"/>`;
    for (let j = 0; j < 10; j++) { const y = j * 96, kind = (i * 3 + j * 5) % 7; s += `<rect x="${x + 10}" y="${y}" width="106" height="9" fill="${mix(c, '#120c30', 0.3)}"/>`; if (kind === 3) { s += `<rect x="${x + 20}" y="${y + 26}" width="88" height="50" rx="9" fill="#1b1a48"/><rect x="${x + 25}" y="${y + 31}" width="78" height="40" rx="6" fill="none" stroke="${glow}" stroke-width="6"/>${[`<path d="M${x + 42} ${y + 51}h34m-12 -11l12 11l-12 11"/>`, `<path d="M${x + 42} ${y + 40}l11 11l-11 11M${x + 58} ${y + 40}l11 11l-11 11M${x + 74} ${y + 40}l11 11l-11 11"/>`, `<circle cx="${x + 64}" cy="${y + 51}" r="11"/>`, `<path d="M${x + 40} ${y + 58}l10 -14l10 14l10 -14l10 14"/>`][(i + j) % 4].replace('/>', ` fill="none" stroke="${glow}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`)}`; } else for (const q of [0, 1]) { const t = r(), f = t > 0.62 ? '#ffe08a' : t > 0.46 ? '#8fe9f7' : t > 0.38 ? '#f7a3dc' : '#2a2b63'; s += `<rect x="${x + 21 + q * 46}" y="${y + 24}" width="38" height="54" rx="5" fill="#2a2b63"/><rect x="${x + 25 + q * 46}" y="${y + 28}" width="30" height="46" rx="3" fill="${f}"/>${t > 0.38 ? `<path d="M${x + 25 + q * 46} ${y + 51}h30" stroke="#2a2b63" stroke-width="4"/>` : `<path d="M${x + 30 + q * 46} ${y + 66}l18 -30" stroke="#5a60a8" stroke-width="6" stroke-linecap="round"/>`}`; } }
    s += `<rect x="${x}" y="960" width="128" height="64" fill="${mix(c, '#ffffff', 0.2)}"/><rect x="${x}" y="968" width="128" height="10" fill="${glow}"/><rect x="${x}" y="978" width="128" height="8" fill="#2a2b63"/>`; }
  out.push(['tile-NEON_house', M, M, svg(M, M, s)]);
}
/** One building as a picture: `draw` in game px with the origin at the top left. Its first 13 rows are read from row 480 on. */
const front = (name, back, draw) => { const g = draw(); out.push([`tile-${name}`, M, M, svg(M, M, `<rect width="${M}" height="${M}" fill="${back}"/><g transform="scale(2)"><g>${g}</g><clipPath id="top"><rect y="480" width="512" height="13"/></clipPath><g clip-path="url(#top)"><g transform="translate(0 480)">${g}</g></g></g>`)]); };
front('CORAL_house', '#b07a4e', () => { // hut on the pier: thatched roof 0..46, plank wall 46..94
  let s = '<rect width="128" height="46" fill="#e2b45e"/><rect y="46" width="128" height="62" fill="#c98f5c"/>'; for (let i = 0; i < 12; i++) s += `<path d="M${12 + i * 9.4} 46V108" stroke="#8a5638" stroke-width="1.6"/>`;
  for (let j = 0; j < 4; j++) { const y = 10 + j * 12; let d = `M0 ${y - 12}V${y}`; for (let x = 0; x < 128; x += 8) d += `q4 ${j % 2 ? 6 : 4} 8 0`; s = s.replace('<rect y="46"', `<path d="${d}V${y - 12}Z" fill="${j % 2 ? '#e8bf6c' : '#d6a24e'}"/><path d="${d.replace(/^M0 \S+V/, 'M0 ')}" fill="none" stroke="#a8742f" stroke-width="1.8"/><rect y="46"`); }
  return s + '<rect y="46" width="128" height="5" fill="#7a4a34" opacity=".55"/><rect x="26" y="60" width="26" height="20" rx="2" fill="#fff0cf"/><rect x="29" y="63" width="20" height="14" fill="#3f7f9c"/><path d="M39 63v14" stroke="#fff0cf" stroke-width="2"/><rect x="70" y="58" width="24" height="38" rx="2" fill="#3f9aa0"/><path d="M78 58V96M86 58V96" stroke="#2c6f78" stroke-width="1.6"/><circle cx="90" cy="78" r="1.8" fill="#ffe08a"/>'; });
front('SAKURA_house', '#d8453a', () => { // pagoda, the outline is pagodaHalf() in generate.ts
  let s = '<rect width="128" height="190" fill="#f6ead8"/><rect width="128" height="14" fill="#e8b64c"/><path d="M0 14H128V26H0Z" fill="#4f6e84"/>';
  for (let k = 0; k < 4; k++) { const y = 26 + k * 48, w = 25 + Math.min(2, k) * 8, a = 64 - w, b = 64 + w; s += `<rect y="${y}" width="128" height="20" fill="#4f6e84"/><path d="M0 ${y + 3}H128" stroke="#7f9fb2" stroke-width="2.4"/>${Array.from({ length: 21 }, (_, i) => `<path d="M${4 + i * 6} ${y + 5}V${y + 15}" stroke="#38526a" stroke-width="1.6"/>`).join('')}<rect y="${y + 15}" width="128" height="5" fill="#e8b64c"/><rect y="${y + 20}" width="128" height="28" fill="#fbf1e0"/><rect y="${y + 20}" width="128" height="4" fill="#b9a49a"/><rect y="${y + 43}" width="128" height="5" fill="#d8453a"/>`; for (const x of [a, b - 5, 64 - w * 0.42 - 2.5, 64 + w * 0.42 - 2.5]) s += `<rect x="${f1(x)}" y="${y + 20}" width="5" height="28" fill="#d8453a"/>`; s += `<rect x="58" y="${y + 27}" width="12" height="16" rx="1" fill="#7a3a34"/><path d="M64 ${y + 27}V${y + 43}M58 ${y + 35}H70" stroke="#f6c98a" stroke-width="1.4"/>`; }
  return s; });

const tuft = (f, y, col) => (x0, h, l, w) => `<path d="M${x0 - w} ${y + 8}Q${f1(x0 + l * 0.2)} ${f1(y + 8 - h * 0.6)} ${f1(x0 + l)} ${f1(y + 8 - h)}Q${f1(x0 + l * 0.7)} ${f1(y + 8 - h * 0.4)} ${x0 + w} ${y + 8}Z" fill="${col}"/>`;
cap('JUNGLE_TEMPLE', 61, { base: '#39994a', lite: '#94df52', dark: '#1f6340', thick: 40, hang: [16, 62], n: 30, extra: (r, f, y) => { let s = ''; for (let i = 0; i < 26; i++) { const x = r() * W, l = 36 + r() * 34; s += wx(x, 20, `<path d="M0 ${y + 40}V${f1(y + 40 + l)}" stroke="#1f6340" stroke-width="5" stroke-linecap="round"/>${[0.35, 0.68, 1].map((k, j) => `<ellipse cx="${j % 2 ? 7 : -7}" cy="${f1(y + 40 + l * k)}" rx="9" ry="5" fill="#5dbb4c" transform="rotate(${j % 2 ? 30 : -30} 0 ${f1(y + 40 + l * k)})"/>`).join('')}`); } for (let i = 0; i < 34; i++) { const x = r() * W, h = 18 + r() * 22, a = tuft(f, y, '#39994a'), b = tuft(f, y, '#94df52'); s += wx(x, 50, a(-10, h * 0.8, -20, 8) + a(10, h * 0.86, 20, 8) + b(-4, h, -9, 7) + b(5, h * 0.9, 10, 6)); } return s; } });
cap('CORAL_BAY', 62, { base: '#ffe6a8', lite: '#fffbe2', dark: '#d79a55', thick: 24, hang: [6, 26], n: 24, extra: (r, f, y) => { let s = ''; for (let i = 0; i < 9; i++) { const a = tuft(f, y, '#5cae5a'), h = 24 + r() * 16; s += wx(r() * W, 40, a(-8, h * 0.8, -16, 5) + a(0, h, 3, 5) + a(8, h * 0.75, 17, 5)); } for (let i = 0; i < 10; i++) s += wx(r() * W, 20, `<path d="M-11 ${y + 30}Q-9 ${y + 16} 0 ${y + 16}Q9 ${y + 16} 11 ${y + 30}L0 ${y + 36}Z" fill="${i % 2 ? '#ff9f86' : '#ffffff'}" stroke="#d79a55" stroke-width="3"/>`); return s; } });
cap('SAKURA_HILL', 63, { base: '#74bd55', lite: '#b8ea7c', dark: '#43894a', thick: 34, hang: [12, 38], n: 36, extra: (r, f, y) => { let s = ''; for (let i = 0; i < 38; i++) { const x = r() * W, h = 14 + r() * 16, a = tuft(f, y, '#74bd55'), b = tuft(f, y, '#b8ea7c'); s += wx(x, 40, a(-8, h * 0.8, -10, 5) + a(8, h * 0.8, 10, 5) + b(0, h, r() * 8 - 4, 6)); } for (let i = 0; i < 52; i++) s += wx(r() * W, 20, `<ellipse cx="0" cy="${f1(y + 4 + r() * 38)}" rx="8.5" ry="5" fill="${['#ffc2d8', '#ff9dc0', '#ffe3ee'][i % 3]}" transform="rotate(${f1(r() * 80 - 40)} 0 ${y + 20})"/>`); return s; } });
{ // roof slabs with a lamp under their edge
  const y = 58; out.push(['cap-NEON_CITY', W, 192, svg(W, 192, `<rect y="${y}" width="${W}" height="56" fill="#33366f"/><rect y="${y}" width="${W}" height="38" fill="#8d97e6"/><rect y="${y}" width="${W}" height="16" fill="#e4eaff"/><rect y="${y + 38}" width="${W}" height="10" fill="#4fe3f5"/>` + Array.from({ length: 16 }, (_, i) => `<path d="M${i * 128 + 60} ${y + 2}v35" stroke="#5b63ae" stroke-width="5"/>${i % 4 === 1 ? `<rect x="${i * 128 + 74}" y="${y + 36}" width="102" height="14" rx="6" fill="#ff7ad2"/>` : ''}`).join(''))]);
}
await save(out, process.argv[2]);
