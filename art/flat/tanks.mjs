// Six battle tanks, strictly from the side, big plain shapes with three tones and an outline in the paint's own dark tone.  node tanks.mjs DEST
import { curve, grad, halfLight, paintTone, round, save, svg } from './lib.mjs';
const W = 480, H = 320, GY = 290, LINE = 6;
/** Colours of one version: P = the player's paint, C = a fixed colour. */
function pal(paint) {
  const P = (k, m = 0) => paintTone(k, m, paint), C = halfLight;
  return { P, C, ink: P(0.07, 0.004), dark: P(0.36, 0.004), mid: P(0.62, 0.006), base: P(0.98, 0.012), light: P(1.3, 0.05), hi: P(1.45, 0.2), steel: C('#8d97a8'), steelD: C('#525b6b'), steelL: C('#c9d2de'), gun: C('#3a414e'), inkS: C('#171b24'), white: C('#f3f5f8'), gold: C('#ffc13d'), red: C('#e8453c'), cyan: C('#5fe6ff'), cyanD: C('#1a86b8'), hot: C('#ff8a2b') };
}
let defs = '', n = 0;
/** One solid part: base tone with a soft top light, a hard shade along its foot, a bright upper edge, the outline. */
function part(c, d, { y0, y1, tone = [c.light, c.base], shade = c.mid, foot = 0.3, edge = c.hi, ink = c.ink, extra = '' }) {
  const [u, g] = grad([[0, tone[0]], [1, tone[1]]]), id = `c${n++}`; defs += g + `<clipPath id="${id}"><path d="${d}"/></clipPath>`; const y = y1 - (y1 - y0) * foot;
  return `<path d="${d}" fill="${u}"/><g clip-path="url(#${id})"><path d="M0 ${y}H480V400H0Z" fill="${shade}"/>${extra}<path d="${d}" fill="none" stroke="${edge}" stroke-width="${LINE * 1.9}" transform="translate(0 ${LINE * 0.75})" style="clip-path:inset(0)" opacity="0"/><path d="${d}" fill="none" stroke="${edge}" stroke-width="7" stroke-dasharray="none" transform="translate(1 5.4)" mask="url(#top)"/></g><path d="${d}" fill="none" stroke="${ink}" stroke-width="${LINE}" stroke-linejoin="round"/>`;
}
const line = (d, c, w = 4, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const dot = (x, y, r, f, s = '', w = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${s ? `stroke="${s}" stroke-width="${w}"` : ''}/>`;
const box = (x, y, w, h, r, f, s = '', sw = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${s ? `stroke="${s}" stroke-width="${sw}"` : ''}/>`;

/** Belt and wheels. wheels: [x, r]; the two ends sit higher. Four frames make one link of 22 px. */
function track(f, { x0, x1, top = 214, wheels, end = 20, disc = ['#aab3c2', '#6b7485'] }) {
  const b = 11, yb = GY - b - 1, ye = top + end + b, e0 = x0 + end + b, e1 = x1 - end - b, sag = (x0 + x1) / 2;
  const d = `M${e0} ${top + b}Q${sag} ${top + b + 5} ${e1} ${top + b}A${end} ${end} 0 0 1 ${e1 + end * 0.75} ${ye + end * 0.66}L${e1 - 26} ${yb - 4}Q${e1 - 31} ${yb} ${e1 - 38} ${yb}H${e0 + 38}Q${e0 + 31} ${yb} ${e0 + 26} ${yb - 4}L${e0 - end * 0.75} ${ye + end * 0.66}A${end} ${end} 0 0 1 ${e0} ${top + b}Z`;
  const links = Math.round((2 * (x1 - x0) - 40) / 22), L = links * 22; let s = `<path d="${d}" fill="#12151c" stroke="#12151c" stroke-width="28" stroke-linejoin="round"/>`;
  s += `<path d="${d}" fill="none" stroke="#59606f" stroke-width="17" stroke-dasharray="17 5" pathLength="${L}" stroke-dashoffset="${-f * 5.5}"/><path d="${d}" fill="none" stroke="#8b94a5" stroke-width="5" stroke-dasharray="11 11" pathLength="${L}" stroke-dashoffset="${-f * 5.5 - 3}"/><path d="${d}" fill="#1c212b"/>`;
  const wheel = (x, y, r) => { let q = dot(x, y, r, '#12151c') + dot(x, y, r - 4, '#3b4250') + dot(x, y, r - 9, disc[0]) + `<path d="M${x - r + 9} ${y}A${r - 9} ${r - 9} 0 0 0 ${x + r - 9} ${y}Z" fill="${disc[1]}"/>`; for (let k = 0; k < 5; k++) { const a = ((k + f / 4) / 5) * Math.PI * 2; q += dot((x + Math.cos(a) * (r - 9) * 0.62).toFixed(1), (y + Math.sin(a) * (r - 9) * 0.62).toFixed(1), (r * 0.105).toFixed(1), '#2a303c'); } return q + dot(x, y, r * 0.22, '#e6ebf2', '#2a303c', 2.5); };
  for (const x of [e0, e1]) s += wheel(x, ye, end - 1); for (const [x, r] of wheels) s += wheel(x, yb - b + 1 - r, r);
  return s;
}
const star = (x, y, r, f) => { let d = ''; for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 - 1.5708, q = i % 2 ? r * 0.42 : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; } return `<path d="${d}Z" fill="${f}"/>`; };
const rivets = (c, pts) => pts.map(([x, y]) => dot(x, y, 3.2, c.dark) + dot(x - 0.8, y - 1, 1.5, c.hi)).join('');
/** Gun: tube from x = 20 to `len`, thickness t, with a collar and a muzzle. */
function gun(c, { len, t, muzzle = 'brake', sleeve = 0.42, paint = true }) {
  const y = 50, h = t / 2, e = 20 + len, s0 = 20 + len * sleeve, steel = { tone: [c.steelL, c.steel], shade: c.steelD, edge: c.white, ink: c.inkS }; let s = '';
  s += part(c, round([[8, y - h, 4], [e - 4, y - h, 3], [e - 4, y + h, 3], [8, y + h, 4]]), { y0: y - h, y1: y + h, foot: 0.42, ...steel });
  if (sleeve) s += part(c, round([[14, y - h - 4, 7], [s0 - 10, y - h - 4, 5], [s0, y - h + 1, 4], [s0, y + h - 1, 4], [s0 - 10, y + h + 4, 5], [14, y + h + 4, 7]]), { y0: y - h - 6, y1: y + h + 6, foot: 0.36, ...(paint ? {} : steel) });
  if (muzzle === 'brake') s += part(c, round([[e - 34, y - h - 7, 5], [e, y - h - 7, 5], [e, y + h + 7, 5], [e - 34, y + h + 7, 5]]), { y0: y - h - 7, y1: y + h + 7, foot: 0.36, tone: [c.steel, c.steelD], shade: c.gun, edge: c.steelL, ink: c.inkS }) + box(e - 23, y - h - 1, 8, t + 2, 3, c.inkS);
  if (muzzle === 'ring') s += part(c, round([[e - 14, y - h - 5, 4], [e, y - h - 5, 4], [e, y + h + 5, 4], [e - 14, y + h + 5, 4]]), { y0: y - h - 5, y1: y + h + 5, foot: 0.36, ...steel });
  return s;
}
const cupola = (c, x, y, w = 46) => part(c, round([[x, y + 20, 2], [x + 5, y, 6], [x + w - 5, y, 6], [x + w, y + 20, 2]]), { y0: y, y1: y + 20, foot: 0.35 }) + box(x + 10, y + 6, w - 20, 7, 3, c.cyanD) + box(x + 12, y + 7, (w - 24) * 0.45, 3, 1.5, c.cyan);
const antenna = (c, x, y, h, bend = -14) => line(`M${x} ${y}Q${x} ${y - h * 0.6} ${x + bend} ${y - h}`, c.inkS, 4) + dot(x + bend, y - h, 4.5, c.red, c.inkS, 2);
const lamp = (c, x, y) => dot(x, y, 9, c.steelL, c.inkS, 4) + dot(x + 1, y - 1, 4.5, c.white);
const pipe = (c, x, y) => part(c, round([[x - 30, y - 8, 5], [x, y - 8, 4], [x, y + 8, 4], [x - 30, y + 8, 5]]), { y0: y - 8, y1: y + 8, tone: [c.steel, c.steelD], shade: c.gun, edge: c.steelL, ink: c.inkS }) + box(x - 31, y - 4, 7, 8, 2, c.inkS);

/** Things that make a machine of a shape: plates, slits, launchers, stowage, a gun on the roof, the shadow of the turret. */
const plate = (c, p, tone = 'base', r = 4) => `<path d="${round(p, r)}" fill="${c[tone]}" stroke="${c.dark}" stroke-width="3.5" stroke-linejoin="round"/>` + line(`M${p[0][0] + 5} ${p[0][1] + 4.5}L${p[1][0] - 5} ${p[1][1] + 4.5}`, tone === 'mid' ? c.base : c.light, 3);
const slits = (c, x, y, k, w = 26) => Array.from({ length: k }, (_, i) => line(`M${x} ${y + i * 8}h${w}`, c.ink, 4.5) + line(`M${x + 1} ${y + i * 8 + 3.6}h${w - 2}`, c.light, 1.8)).join('');
const tubes = (c, x, y, k = 3) => Array.from({ length: k }, (_, i) => box(x + i * 13, y - i * 2, 11, 19, 3, c.gun, c.inkS, 3.5) + box(x + i * 13 + 2, y - i * 2 + 1.5, 7, 5, 2, c.red)).join('');
const mg = (c, x, y) => box(x - 7, y, 14, 16, 3, c.gun, c.inkS, 4) + line(`M${x - 14} ${y + 3}H${x + 40}`, c.inkS, 10) + line(`M${x - 12} ${y + 2}H${x + 38}`, c.steel, 4.5);
const roll = (c, x, y, w = 34) => box(x, y, w, 17, 8, c.C('#c2a26b'), c.inkS, 4.5) + box(x + 4, y + 9.5, w - 8, 5, 2.5, c.C('#8d7040')) + line(`M${x + 10} ${y}v17M${x + w - 10} ${y}v17`, c.C('#5d4726'), 3.5);
const crate = (c, x, y, w, h) => part(c, round([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], 4), { y0: y, y1: y + h, foot: 0.34, tone: [c.base, c.base] }) + line(`M${x + w * 0.5} ${y + 3}v${h * 0.35}`, c.dark, 4);
const under = (d) => `<path d="${d}" fill="#000" opacity=".34"/>`;
const camo = (c, list) => list.map((p) => `<path d="${curve(p, true)}" fill="${c.mid}"/>`).join('');
const skirt = (c, xs, y0, y1, extra = {}) => xs.map(([x, w, cut0 = 0, cut1 = 0], i) => part(c, round([[x, y0, 3], [x + w, y0, 3], [x + w - cut1, y1, 6], [x + cut0, y1, 6]]), { y0, y1, foot: 0.34, tone: [c.base, c.base], extra: extra[i] ?? '' }) + rivets(c, [[x + 11, y0 + 12], [x + w - 11, y0 + 12]])).join('');

const TANKS = {
  RANGER: {
    len: 214, track: { x0: 66, x1: 410, wheels: [[142, 27], [203, 27], [264, 27], [325, 27]] },
    hull: (c) => pipe(c, 84, 206) + part(c, round([[58, 190, 6], [74, 176, 5], [336, 176, 10], [424, 210, 5], [398, 236, 6], [84, 236, 6]]), { y0: 176, y1: 236, foot: 0.4, extra: camo(c, [[[128, 170], [176, 172], [186, 206], [150, 226], [120, 200]], [[300, 172], [346, 186], [330, 216], [292, 204]]]) + under('M140 170H312L296 194H152Z') + `<path d="M356 170L382 246H398L372 170Z" fill="${c.white}"/>` }) + slits(c, 84, 190, 3) + line('M124 180V212M336 178L352 212', c.dark, 3.5) + skirt(c, [[74, 78, 12], [154, 78], [234, 78], [314, 74, 0, 22]], 214, 242) + lamp(c, 398, 206),
    turret: (c) => antenna(c, 146, 126, 78) + roll(c, 104, 146, 36) + mg(c, 226, 74) + cupola(c, 196, 86, 52) + part(c, round([[126, 134, 5], [158, 104, 6], [262, 104, 8], [330, 146, 5], [306, 180, 5], [286, 188, 5], [152, 188, 5], [128, 172, 5]]), { y0: 104, y1: 188, foot: 0.36, extra: camo(c, [[[140, 100], [190, 100], [178, 132], [146, 140]], [[238, 150], [280, 140], [296, 176], [250, 192]]]) }) + plate(c, [[262, 112], [280, 122], [312, 146], [262, 146]], 'light') + tubes(c, 240, 156) + star(196, 148, 22, c.white) + rivets(c, [[148, 134], [146, 168], [226, 118], [170, 118]]),
    gun: { t: 23, muzzle: 'brake' },
  },
  TITAN: {
    len: 192, track: { x0: 52, x1: 424, wheels: [[128, 25], [184, 25], [240, 25], [296, 25], [352, 25]] },
    hull: (c) => pipe(c, 70, 194) + part(c, round([[44, 180, 8], [62, 162, 6], [366, 162, 10], [440, 196, 6], [424, 226, 6], [58, 226, 8]]), { y0: 162, y1: 226, foot: 0.34, extra: under('M112 160H326L306 184H128Z') }) + slits(c, 70, 178, 3, 30) + line('M112 166V198M368 164L388 200', c.dark, 3.5) + skirt(c, [[48, 92, 18], [142, 92], [236, 92], [330, 94, 0, 26]], 202, 262, { 0: `<path d="M84 190l36 90h20l-36 -90Z" fill="${c.gold}"/>`, 2: `<path d="M262 190l36 90h20l-36 -90Z" fill="${c.gold}"/>` }) + lamp(c, 416, 192),
    turret: (c) => antenna(c, 126, 96, 66) + antenna(c, 142, 96, 48) + mg(c, 206, 50) + cupola(c, 176, 62, 60) + crate(c, 74, 116, 36, 44) + part(c, round([[102, 106, 6], [130, 82, 6], [284, 82, 8], [336, 122, 6], [336, 160, 6], [304, 180, 6], [128, 180, 6], [102, 158, 6]]), { y0: 82, y1: 180, foot: 0.36 }) + plate(c, [[284, 92], [300, 100], [326, 124], [284, 124]], 'light') + plate(c, [[138, 100], [234, 100], [246, 112], [246, 160], [226, 168], [138, 168]], 'light') + line('M170 134H214M192 112V156', c.white, 14) + tubes(c, 262, 140, 4) + rivets(c, [[118, 118], [118, 156], [148, 110], [236, 116], [148, 158], [270, 98]]),
    gun: { t: 36, muzzle: 'brake', sleeve: 0.5 },
  },
  FALCON: {
    len: 246, track: { x0: 74, x1: 410, top: 218, end: 18, wheels: [[148, 30], [214, 30], [280, 30], [344, 28]] },
    hull: (c) => pipe(c, 74, 208) + part(c, round([[50, 184, 4], [98, 182, 5], [306, 188, 14], [440, 224, 4], [402, 238, 5], [78, 238, 6]]), { y0: 182, y1: 238, foot: 0.38, extra: under('M136 176H320L300 200H152Z') + `<path d="M40 216H460V224H40Z" fill="${c.white}"/>` }) + slits(c, 78, 194, 2, 34) + line('M128 186V214M318 192L334 214', c.dark, 3.5) + lamp(c, 404, 220),
    turret: (c) => part(c, round([[96, 100, 3], [126, 96, 4], [176, 146, 5], [140, 160, 4]]), { y0: 96, y1: 160, tone: [c.light, c.base] }) + line('M108 108H132', c.white, 6) + cupola(c, 206, 108, 44) + part(c, round([[126, 152, 4], [174, 126, 6], [264, 126, 14], [346, 172, 4], [314, 190, 5], [146, 190, 6]]), { y0: 126, y1: 190, foot: 0.36, extra: `<path d="M192 120L222 200H240L210 120Z" fill="${c.white}"/><path d="M220 120L250 200H256L226 120Z" fill="${c.white}"/>` }) + plate(c, [[262, 134], [278, 140], [316, 164], [268, 164]], 'light') + tubes(c, 152, 154, 2) + rivets(c, [[150, 150], [186, 178], [300, 176]]),
    gun: { t: 18, muzzle: 'brake', sleeve: 0.34 },
  },
  PHANTOM: {
    len: 208, track: { x0: 84, x1: 398, wheels: [[156, 25], [212, 25], [268, 25], [324, 25]], disc: ['#8a84b8', '#544e80'] },
    hull: (c) => part(c, round([[36, 200, 3], [104, 172, 4], [318, 172, 5], [446, 224, 2], [358, 252, 4], [112, 252, 4]]), { y0: 172, y1: 252, foot: 0.44, extra: under('M150 168H316L300 188H160Z') + `<path d="M104 172L134 212L112 252L36 200Z" fill="${c.mid}"/><path d="M318 172L446 224H306Z" fill="${c.light}"/>` }) + line('M104 174L134 212L114 250M318 174L304 214L356 250M134 212H304L440 224', c.dark, 3.5) + line('M150 230H206M222 230H278', c.cyanD, 11) + line('M150 230H206M222 230H278', c.cyan, 5) + line('M398 215L424 222', c.cyan, 6),
    turret: (c) => part(c, round([[92, 118, 2], [140, 112, 3], [178, 148, 4], [136, 160, 3]]), { y0: 112, y1: 160 }) + line('M108 121L136 118', c.cyan, 5) + part(c, round([[118, 160, 3], [186, 110, 4], [252, 110, 5], [346, 166, 2], [298, 188, 4], [144, 188, 4]]), { y0: 110, y1: 188, foot: 0.4, extra: `<path d="M186 110L208 154L144 188L118 160Z" fill="${c.mid}"/><path d="M252 110L346 166H262Z" fill="${c.light}"/>` }) + line('M186 112L208 154L146 186M208 154H336', c.dark, 3.5) + `<path d="${round([[218, 122, 3], [246, 122, 3], [274, 144, 2], [226, 144, 3]])}" fill="${c.cyanD}" stroke="${c.ink}" stroke-width="4"/>` + line('M226 129H244', c.cyan, 5),
    gun: { t: 22, muzzle: 'twin' },
  },
  THUNDER: {
    len: 216, track: { x0: 66, x1: 410, wheels: [[142, 27], [203, 27], [264, 27], [325, 27]] },
    hull: (c) => part(c, round([[54, 194, 6], [74, 176, 6], [344, 176, 10], [424, 210, 5], [400, 238, 6], [80, 238, 6]]), { y0: 176, y1: 238, foot: 0.38, extra: under('M136 170H322L304 192H150Z') }) + slits(c, 78, 192, 3, 28) + line('M122 180V212M340 178L358 214', c.dark, 3.5) + [134, 188, 242].map((x) => box(x, 198, 44, 16, 5, c.cyanD, c.ink, 4.5) + box(x + 5, 202, 22, 5.5, 2.5, c.cyan)).join('') + skirt(c, [[72, 64, 10], [138, 64], [204, 64], [270, 64], [336, 56, 0, 18]], 220, 244) + lamp(c, 398, 206),
    turret: (c) => [118, 146].map((x) => box(x - 9, 104, 18, 34, 4, c.C('#c97a38'), c.inkS, 4.5) + line(`M${x - 7} 113h14M${x - 7} 122h14M${x - 7} 131h14`, c.C('#7a4018'), 3.5) + dot(x, 101, 8, c.steelL, c.inkS, 4)).join('') + part(c, round([[176, 114, 3], [186, 76, 4], [222, 76, 4], [232, 114, 3]]), { y0: 76, y1: 114, tone: [c.C('#eba565'), c.C('#c97a38')], shade: c.C('#8a4a1c'), edge: c.C('#ffd9ac'), ink: c.inkS }) + line('M182 90H226M178 102H230', c.inkS, 4) + dot(204, 62, 22, c.cyanD, c.inkS, 6) + `<path d="M187 60A18 18 0 0 1 206 44" fill="none" stroke="${c.white}" stroke-width="6" stroke-linecap="round"/>` + dot(208, 66, 9, c.cyan) + part(c, round([[118, 142, 5], [152, 110, 6], [270, 110, 8], [330, 148, 5], [310, 180, 5], [288, 188, 5], [146, 188, 5], [120, 172, 5]]), { y0: 110, y1: 188, foot: 0.36 }) + plate(c, [[268, 118], [284, 126], [314, 148], [268, 148]], 'light') + `<path d="M222 120L184 156H206L192 184L238 144H214L232 120Z" fill="${c.gold}" stroke="${c.ink}" stroke-width="4.5" stroke-linejoin="round"/>` + rivets(c, [[142, 140], [138, 170], [252, 122], [284, 172], [252, 176]]),
    gun: { t: 30, muzzle: 'rail' },
  },
  INFERNO: {
    len: 202, track: { x0: 64, x1: 412, wheels: [[142, 27], [203, 27], [264, 27], [325, 27]] },
    hull: (c) => pipe(c, 74, 200) + pipe(c, 74, 218) + part(c, round([[54, 190, 6], [72, 172, 6], [334, 172, 10], [428, 212, 5], [404, 238, 6], [78, 238, 6]]), { y0: 172, y1: 238, foot: 0.38, extra: under('M150 168H326L306 190H164Z') }) + line('M334 174L354 212', c.dark, 3.5) + skirt(c, [[70, 86, 14], [158, 86], [246, 86], [334, 72, 0, 24]], 212, 246, Object.fromEntries([0, 1, 2, 3].map((i) => [i, [0, 1, 2].map((k) => `<path d="M${72 + i * 88 + k * 32} 260l24 -52h15l-24 52Z" fill="${c.gold}"/>`).join('')]))) + lamp(c, 402, 206),
    turret: (c) => [100, 139].map((x) => part(c, round([[x, 86, 16], [x + 37, 86, 16], [x + 37, 176, 10], [x, 176, 10]]), { y0: 86, y1: 176, foot: 0.3, tone: [c.C('#f0f3f7'), c.C('#c3ccd8')], shade: c.C('#7f8a9b'), edge: c.C('#ffffff'), ink: c.inkS }) + box(x, 108, 37, 12, 0, c.red, c.inkS, 3) + box(x, 150, 37, 9, 0, c.gun) + box(x + 13, 76, 11, 12, 3, c.steel, c.inkS, 4)).join('') + cupola(c, 214, 96, 50) + part(c, round([[164, 134, 5], [194, 114, 5], [276, 114, 8], [336, 152, 5], [312, 180, 5], [292, 188, 5], [156, 188, 5]]), { y0: 114, y1: 188, foot: 0.36 }) + plate(c, [[274, 122], [290, 130], [320, 152], [274, 152]], 'light') + `<path d="M234 180C208 174 208 150 228 138C226 150 235 150 237 124C258 140 270 158 256 174C251 180 243 182 234 180Z" fill="${c.hot}" stroke="${c.ink}" stroke-width="4.5" stroke-linejoin="round"/><path d="M239 177C228 173 230 162 241 153C250 163 252 173 239 177Z" fill="${c.gold}"/>` + rivets(c, [[182, 136], [174, 172], [286, 168]]),
    gun: { t: 28, muzzle: 'flame', sleeve: 0.5 },
  },
};
function barrel(c, name, { len, gun: g }) {
  const y = 50, e = 20 + len; let s = '';
  if (g.muzzle === 'twin') { for (const o of [-11, 11]) s += part(c, round([[30, y + o - 6, 3], [e, y + o - 6, 3], [e, y + o + 6, 3], [30, y + o + 6, 3]]), { y0: y + o - 6, y1: y + o + 6, tone: [c.steel, c.steelD], shade: c.gun, edge: c.steelL, ink: c.inkS }) + line(`M${e - 40} ${y + o}H${e - 12}`, c.cyan, 4); return s + part(c, round([[12, y - 16, 5], [100, y - 24, 4], [136, y, 3], [100, y + 24, 4], [12, y + 16, 5]]), { y0: y - 24, y1: y + 24, foot: 0.4 }); }
  if (g.muzzle === 'rail') { s += box(30, y - 6, len - 30, 12, 4, c.cyan, c.cyanD, 4); for (const o of [-15, 15]) s += part(c, round([[20, y + o - 6, 3], [e - 12, y + o - 6, 3], [e, y + o + 1, 2], [e - 12, y + o + 6, 3], [20, y + o + 6, 3]]), { y0: y + o - 6, y1: y + o + 6, tone: [c.steelL, c.steel], shade: c.steelD, edge: c.white, ink: c.inkS }); for (const x of [92, 134, 176]) s += part(c, round([[x, y - 25, 5], [x + 16, y - 25, 5], [x + 16, y + 25, 5], [x, y + 25, 5]]), { y0: y - 25, y1: y + 25, tone: [c.C('#f0ab6b'), c.C('#c97a38')], shade: c.C('#8a4a1c'), edge: c.C('#ffe0b8'), ink: c.inkS }); return s + part(c, round([[12, y - 18, 8], [70, y - 22, 6], [70, y + 22, 6], [12, y + 18, 8]]), { y0: y - 24, y1: y + 24, foot: 0.36 }); }
  if (g.muzzle === 'flame') s = part(c, round([[e - 44, y - 13, 3], [e, y - 24, 4], [e, y + 24, 4], [e - 44, y + 13, 3]]), { y0: y - 24, y1: y + 24, foot: 0.4, tone: [c.steel, c.steelD], shade: c.gun, edge: c.steelL, ink: c.inkS }) + box(e - 6, y - 18, 7, 36, 3, c.hot);
  return g.muzzle === 'flame' ? gun(c, { ...g, len: len - 30, muzzle: 'none' }) + s : gun(c, { len, ...g });
}
const top = '<mask id="top" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="400"><rect width="480" height="400" fill="#fff"/></mask>', out = [];
const page = (w, h, make) => { defs = top; const b = make(); return svg(w, h, b, defs); };
for (const [name, t] of Object.entries(TANKS)) {
  for (let f = 0; f < 4; f++) out.push([`tank-${name}-track-${f}`, W, H, page(W, H, () => track(f, t.track))]);
  for (const [v, p] of [['a', 0], ['b', 0.5]]) { const c = pal(p); for (const q of ['hull', 'turret']) out.push([`tank-${name}-${q}-${v}`, W, H, page(W, H, () => t[q](c))]); out.push([`tank-${name}-barrel-${v}`, 280, 100, page(280, 100, () => barrel(c, name, t))]); }
}
await save(out, process.argv[2], 0.96);
