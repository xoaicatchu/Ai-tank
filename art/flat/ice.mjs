/** The ice a tank is locked in, flat facets and an ink edge like everything else: `fx-iceblock` (clear, the tank shows through), `fx-icerow` (crystals in front of its tracks), `fx-crystal` (for the ice blast) and `shell-rocket`. `node art/flat/ice.mjs` writes them to apps/web/src/art. */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), R = (a, b) => a + rnd() * (b - a);
const P = (...p) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`, INK = '#0f3557';
/** One crystal standing on (x, y): three facets and a cut tip, light from the upper left. */
const crystal = (x, y, w, h, lean, a = 1) => {
  const t = w * R(0.7, 1.1), L = [-w / 2, 0], M = [-w * 0.1, 3], N = [w / 2, 0], l = [-w / 2, -h + t], m = [-w * 0.08, -h + t * 1.35], n = [w / 2, -h + t * 0.75], top = [w * 0.02, -h];
  return `<g transform="translate(${x} ${y}) rotate(${lean})" fill-opacity="${a}"><path d="${P(L, M, m, l)}" fill="#c4efff"/><path d="${P(M, N, n, m)}" fill="#59b7ec"/><path d="${P(l, m, top)}" fill="#ffffff"/><path d="${P(m, n, top)}" fill="#a5e2fb"/><path d="M${-w * 0.33} ${-h + t * 1.5}V${-h * 0.35}" stroke="#fff" stroke-width="${w * 0.09}" stroke-linecap="round"/><path d="M${w * 0.28} ${-h * 0.25}V${-h * 0.6}" stroke="#2f86c4" stroke-width="${w * 0.07}" stroke-linecap="round"/><path d="${P(L, N, n, top, l)}" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/></g>`;
};
// 800 x 520, 80 of them free on each side, the ground at y 480: 5 picture pixels to one of the world
const out = [[52, 468], [40, 330], [96, 214], [170, 128], [268, 70], [390, 78], [492, 140], [566, 246], [602, 372], [584, 470]], mid = [[150, 300], [250, 176], [402, 190], [500, 316], [420, 440], [226, 446]];
const face = (c, o, ...p) => `<path d="${P(...p)}" fill="${c}" fill-opacity="${o}"/>`, [A, B, C, D, E_, F, G, H, I, J] = out, [a, b, c, d, e, f] = mid;
const block = `<g transform="translate(80 0)">` + [
  crystal(96, 452, 112, 270, -15, 0.92), crystal(556, 452, 116, 300, 16, 0.92), crystal(196, 420, 100, 375, -11, 0.92), crystal(462, 420, 108, 390, 12, 0.92),
  face('#9fe0fb', 0.62, A, B, a, f), face('#d6f5ff', 0.72, B, C, a), face('#f3fcff', 0.8, C, D, b, a), face('#ffffff', 0.86, D, E_, b), face('#d9f5ff', 0.76, E_, F, c, b), face('#8fd6f8', 0.7, F, G, c), face('#5db8ee', 0.68, G, H, d, c), face('#3f9fdf', 0.68, H, I, d), face('#2f8bcf', 0.68, I, J, e, d), face('#58b2ea', 0.6, A, f, e, J),
  face('#bfeaff', 0.34, a, b, f), face('#9adcfb', 0.3, b, c, e, f), face('#6fc3f2', 0.4, c, d, e),
  `<g fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".9"><path d="${[[a, b], [b, c], [c, d], [a, f], [b, f], [c, e], [d, e], [f, e], [C, a], [D, b], [F, c], [H, d]].map(([p, q]) => `M${p}L${q}`).join('')}" stroke-width="4" stroke-opacity=".75"/><path d="M182 268L262 200M176 304L204 280" stroke-width="13"/><path d="M96 214L156 130" stroke-width="12"/><path d="M330 330L352 372L334 398M352 372L392 384M470 236L452 268L474 292" stroke-width="5"/></g>`,
  `<path d="${P(...out)}" fill="none" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/>`].join('') + '</g>';
const spots = [[60, 74, 128, -24], [586, 78, 138, 25], [118, 62, 92, -10], [528, 66, 104, 12], [186, 54, 66, -16], [462, 52, 72, 9], [252, 46, 48, 6], [400, 48, 56, -8], [326, 50, 42, -3], [28, 44, 58, -36], [616, 44, 60, 38]].sort((p, q) => q[2] - p[2]);
const row = `<g transform="translate(80 0)">` + spots.map(([x, w, h, t]) => crystal(x, 474, w, h, t)).join('') + `<path d="M2 500Q20 462 62 470Q96 452 140 468Q190 454 236 470Q290 456 338 470Q392 454 440 469Q500 452 548 469Q604 458 638 500Q560 512 470 500Q400 514 320 502Q230 514 160 500Q80 512 2 500Z" fill="#f4fdff" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/><path d="M30 494Q90 484 160 492Q240 502 320 494Q400 504 470 492Q550 502 612 492" fill="none" stroke="#a9dcf3" stroke-width="8" stroke-linecap="round"/></g>`;
// four single crystals for the ice blast, 160 x 320 each, standing on the lower edge
const four = [[76, 292, 0], [92, 236, 0], [64, 260, 0], [84, 180, 0]].map(([w, h], i) => `<g transform="translate(${i * 160} 0)">${crystal(80, 312, w, h, 0)}</g>`).join('');
const K = '#1c1626', rocket = `<path d="M70 44L30 18L44 52ZM70 86L30 112L44 78Z" fill="#c4281e" stroke="${K}" stroke-width="6" stroke-linejoin="round"/><path d="M34 46H128Q168 48 186 65Q168 82 128 84H34Z" fill="#eef2f7"/><path d="M34 65H186Q168 82 128 84H34Z" fill="#a9b5c4"/><path d="M128 46Q168 48 186 65Q168 82 128 84Z" fill="#e8432e"/><path d="M128 65H186Q168 82 128 84Z" fill="#a8231a"/><path d="M54 46H70V84H54ZM100 46H110V84H100Z" fill="#4c5a6e"/><path d="M34 46H128Q168 48 186 65Q168 82 128 84H34Z" fill="none" stroke="${K}" stroke-width="6" stroke-linejoin="round"/>`;
const b0 = await chromium.launch(), p = await b0.newPage();
for (const [name, w, h, body] of [['fx-iceblock', 800, 520, block], ['fx-icerow', 800, 520, row], ['fx-crystal', 640, 320, four], ['shell-rocket', 200, 130, rocket]]) {
  const url = await p.evaluate(async ([svg, w, h]) => { const i = new Image(); i.src = 'data:image/svg+xml,' + encodeURIComponent(svg); await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(i, 0, 0, w, h); return c.toDataURL('image/webp', 0.93); }, [`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">${body}</svg>`, w, h]);
  writeFileSync(new URL(`../../apps/web/src/art/${name}.webp`, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
}
await b0.close();
