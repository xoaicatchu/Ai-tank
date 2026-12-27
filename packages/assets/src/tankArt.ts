import type { TankTypeId } from '@tl/shared';
import { css, path, rgrad, rgb, rpath, shade, vgrad, type Ctx, type Pt } from './color';

/**
 * Original vector art. Local units are world pixels, facing right, with (0,0)
 * at the ground contact point and y up being negative.
 */
interface TankArt {
  wheels: { n: number; r: number; x0: number; x1: number; y: number; end: number };
  trackH: number;
  hull: Pt[]; hullR: number;
  skirt?: Pt[];
  turret: Pt[]; turretR: number;
  barrel: { len: number; w: number; style: 'plain' | 'heavy' | 'needle' | 'shroud' | 'coil' | 'nozzle' };
  glow?: string;
}
export const TANK_ART: Record<TankTypeId, TankArt> = {
  RANGER: {
    wheels: { n: 5, r: 4.6, x0: -20, x1: 20, y: -5.8, end: 3.8 }, trackH: 13,
    hull: [[-28, -13], [-26, -20], [-10, -21.5], [19, -21], [30, -14.5], [26, -11], [-26, -11]], hullR: 3,
    turret: [[-15, -20], [-13, -30], [-5, -33.5], [8, -33], [14, -27], [14, -20]], turretR: 6,
    barrel: { len: 34, w: 4.6, style: 'plain' },
  },
  TITAN: {
    wheels: { n: 6, r: 4.6, x0: -24, x1: 24, y: -5.8, end: 4 }, trackH: 14,
    hull: [[-34, -12], [-34, -22], [-28, -25], [22, -25], [34, -18], [34, -12]], hullR: 2,
    skirt: [[-31, -16], [31, -16], [28, -7.5], [-28, -7.5]],
    turret: [[-20, -23], [-22, -33], [-16, -38], [10, -38], [19, -32], [18, -23]], turretR: 2.5,
    barrel: { len: 36, w: 7.4, style: 'heavy' },
  },
  FALCON: {
    wheels: { n: 4, r: 5.4, x0: -17, x1: 16, y: -6.4, end: 3.4 }, trackH: 13,
    hull: [[-27, -13], [-29, -20], [-18, -21], [8, -19], [31, -12.5], [26, -10.5], [-24, -10.5]], hullR: 2,
    turret: [[-16, -19], [-19, -25], [-8, -29.5], [4, -29], [15, -22], [12, -18.5]], turretR: 3,
    barrel: { len: 38, w: 3.2, style: 'needle' },
  },
  PHANTOM: {
    wheels: { n: 5, r: 4.2, x0: -19, x1: 19, y: -5.4, end: 3.4 }, trackH: 12,
    hull: [[-31, -9], [-24, -20], [6, -21.5], [32, -10], [27, -6.5], [-27, -6.5]], hullR: 0.8,
    turret: [[-17, -19.5], [-9, -30], [4, -31], [17, -20]], turretR: 0.8,
    barrel: { len: 35, w: 5.6, style: 'shroud' }, glow: '#a78bfa',
  },
  THUNDER: {
    wheels: { n: 5, r: 4.6, x0: -20, x1: 20, y: -5.8, end: 4 }, trackH: 13,
    hull: [[-28, -12], [-30, -19], [-22, -23], [16, -23], [29, -16], [27, -11]], hullR: 4,
    turret: [[-14, -21], [-16, -28], [-9, -35], [6, -35], [13, -28], [12, -21]], turretR: 7,
    barrel: { len: 34, w: 4, style: 'coil' }, glow: '#5fd4ff',
  },
  INFERNO: {
    wheels: { n: 5, r: 4.8, x0: -21, x1: 21, y: -6, end: 4 }, trackH: 13.5,
    hull: [[-30, -12], [-31, -21], [-10, -23], [20, -22], [31, -15], [28, -11]], hullR: 2.5,
    turret: [[-9, -21], [-11, -31], [-3, -35], [9, -34], [16, -27], [15, -21]], turretR: 3.5,
    barrel: { len: 33, w: 6, style: 'nozzle' }, glow: '#ff9d2e',
  },
};
const INK = '#0b0f18';

const line = (c: Ctx, pts: Pt[], stroke: string, w: number) => { path(c, pts, false); c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); };
const dot = (c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); };

function plate(c: Ctx, pts: Pt[], r: number, paint: string, y0: number, y1: number) {
  rpath(c, pts, r);
  c.fillStyle = vgrad(c, y0, y1, [0, shade(paint, 0.42)], [0.22, shade(paint, 0.12)], [0.62, shade(paint, -0.18)], [1, shade(paint, -0.55)]);
  c.fill();
  c.save(); c.clip();
  // worn paint and grime
  for (let i = 0; i < 46; i++) {
    const x = ((i * 37.7) % 74) - 37, y = y0 + ((i * 13.3) % (y1 - y0));
    c.fillStyle = i % 3 ? css([10, 10, 16], 0.07) : css([255, 245, 220], 0.09);
    c.fillRect(x, y, 1 + (i % 5), 0.5 + (i % 2) * 0.4);
  }
  c.restore();
  rpath(c, pts, r); c.lineWidth = 1.1; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
  // light catching the upper edges
  c.save(); rpath(c, pts, r); c.clip(); c.translate(0.2, 1); rpath(c, pts, r); c.lineWidth = 0.8; c.strokeStyle = shade(paint, 0.62, 0.75);
  c.beginPath(); c.rect(-60, y0 - 2, 120, (y1 - y0) * 0.45 + 2); c.clip(); rpath(c, pts, r); c.stroke(); c.restore();
}

export function drawTracks(c: Ctx, type: TankTypeId, phase: number) {
  const a = TANK_ART[type], { n, r, x0, x1, y, end } = a.wheels;
  const top = -a.trackH, L = x0 - r - 3.5, R = x1 + r + 3.5;
  // belt silhouette
  const belt = () => { c.beginPath(); c.moveTo(L + 5, 0); c.lineTo(R - 5, 0); c.quadraticCurveTo(R + 1, -2, R + end, top * 0.62); c.quadraticCurveTo(R + end + 0.5, top, R - 1, top); c.lineTo(L + 1, top); c.quadraticCurveTo(L - end - 0.5, top, L - end, top * 0.62); c.quadraticCurveTo(L - 1, -2, L + 5, 0); c.closePath(); };
  belt(); c.fillStyle = '#12151c'; c.fill();
  c.save(); belt(); c.clip(); c.lineWidth = 4.6; c.strokeStyle = '#3a3f49'; belt(); c.stroke();
  // moving links
  const per = 2 * (R - L + 2 * end) + 2 * a.trackH, links = Math.round(per / 3.4);
  c.setLineDash([1.1, per / links - 1.1]); c.lineDashOffset = -phase * (per / links); c.lineWidth = 5; c.strokeStyle = '#767d8a'; belt(); c.stroke();
  c.setLineDash([]); c.restore();
  belt(); c.lineWidth = 1; c.strokeStyle = INK; c.stroke();
  const wheel = (x: number, yy: number, rr: number) => {
    dot(c, x, yy, rr, '#0c0e13');
    dot(c, x, yy, rr - 0.7, rgrad(c, x - rr * 0.3, yy - rr * 0.4, rr * 1.5, [0, '#9aa2b0'], [0.5, '#5b626f'], [1, '#262a33']));
    dot(c, x, yy, rr * 0.55, '#2b303a');
    c.strokeStyle = '#8c94a2'; c.lineWidth = 0.6;
    for (let k = 0; k < 5; k++) { const t = (k * Math.PI * 2) / 5 + phase * 1.26; c.beginPath(); c.moveTo(x + Math.cos(t) * rr * 0.2, yy + Math.sin(t) * rr * 0.2); c.lineTo(x + Math.cos(t) * rr * 0.72, yy + Math.sin(t) * rr * 0.72); c.stroke(); }
    dot(c, x, yy, rr * 0.22, '#c4cad4');
  };
  wheel(L - end + 5.2, top + 5.4, 3.7); wheel(R + end - 5.2, top + 5.4, 3.7);
  for (let i = 0; i < n; i++) wheel(x0 + ((x1 - x0) * i) / (n - 1), y, r);
}

export function drawHull(c: Ctx, type: TankTypeId, paint: string) {
  const a = TANK_ART[type];
  const ys = a.hull.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (type === 'INFERNO') for (const x of [-30, -23]) { // rear fuel drums
    rpath(c, [[x - 3.4, -33], [x + 3.4, -33], [x + 3.4, -19], [x - 3.4, -19]], 2.4);
    const g = c.createLinearGradient(x - 3.4, 0, x + 3.4, 0); g.addColorStop(0, '#51231a'); g.addColorStop(0.35, '#e0793b'); g.addColorStop(1, '#5c2013');
    c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
    line(c, [[x - 3.4, -28.5], [x + 3.4, -28.5]], '#f7d154', 1.1);
  }
  if (type === 'THUNDER') for (const x of [-24, -18]) { // capacitor stacks
    for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#c8d3e0' : '#33485f'; c.fillRect(x - 2.2, -31 + k * 2.4, 4.4, 2.2); }
    dot(c, x, -33, 2, rgrad(c, x, -33, 2.4, [0, '#ffffff'], [0.5, '#7fe3ff'], [1, '#1c7fb8']));
  }
  plate(c, a.hull, a.hullR, paint, y0, y1);
  if (a.skirt) {
    plate(c, a.skirt, 1, paint, -17, -5);
    for (let i = -2; i <= 2; i++) line(c, [[i * 11, -16], [i * 10.4, -7.8]], css([8, 10, 18], 0.55), 0.8);
  }
  // panel lines, hatches, rivets
  const dark = css([8, 10, 18], 0.5), lite = css([255, 250, 235], 0.35);
  if (type === 'PHANTOM') {
    line(c, [[-24, -20], [-8, -9], [6, -21]], dark, 0.7); line(c, [[6, -21.5], [16, -9], [32, -10]], dark, 0.7);
    line(c, [[-26, -9.4], [28, -9.4]], a.glow!, 0.9);
  } else {
    line(c, [[-14, y0 + 1.5], [-15, y1 - 1]], dark, 0.7); line(c, [[12, y0 + 1.5], [15, y1 - 1]], dark, 0.7);
    for (let x = -24; x <= 22; x += 5.4) { dot(c, x, y1 - 2, 0.55, dark); dot(c, x - 0.15, y1 - 2.2, 0.35, lite); }
  }
  // exhaust grille
  c.fillStyle = '#171b24';
  if (type !== 'PHANTOM') { rpath(c, [[-27, y0 + 4], [-17, y0 + 4], [-17, y0 + 8], [-27, y0 + 8]], 0.8); c.fill(); for (let x = -26; x < -17; x += 2) line(c, [[x, y0 + 4.4], [x, y0 + 7.6]], '#5a6270', 0.7); }
  // markings
  if (type === 'RANGER') star(c, 2, -16, 3.1, '#f3efe0');
  if (type === 'TITAN') { c.save(); rpath(c, [[20, -23.5], [32, -17.5], [32, -14.5], [20, -14.5]], 0.5); c.clip(); for (let i = 0; i < 6; i++) { path(c, [[18 + i * 4, -13], [20 + i * 4, -13], [26 + i * 4, -26], [24 + i * 4, -26]]); c.fillStyle = '#f0b429'; c.fill(); } c.restore(); }
  if (type === 'FALCON') { path(c, [[-12, -18], [16, -16.4], [22, -14], [-6, -14.6]]); c.fillStyle = '#fff4d6'; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1; path(c, [[-20, -18.5], [-14, -18.2], [-8, -14.7], [-14, -14.8]]); c.fillStyle = '#c23a2b'; c.fill(); }
  if (type === 'THUNDER') { path(c, [[3, -21], [-3, -16.4], [0.4, -16.4], [-2, -12.6], [6, -17.6], [2.4, -17.6]]); c.fillStyle = '#ffe45c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.5; c.stroke(); }
  if (type === 'INFERNO') { c.beginPath(); c.moveTo(-6, -12.4); c.quadraticCurveTo(-8, -17, -3, -19); c.quadraticCurveTo(-3, -16.5, 0, -17); c.quadraticCurveTo(1, -20, 5, -21.4); c.quadraticCurveTo(4, -17.6, 8, -18); c.quadraticCurveTo(13, -16, 9, -12.4); c.closePath(); c.fillStyle = '#ffb52e'; c.fill(); }
  // headlight
  const hx = a.hull.reduce((m, p) => Math.max(m, p[0]), 0) - 6, hy = y0 + (y1 - y0) * 0.45;
  dot(c, hx, hy, 1.7, INK); dot(c, hx + 0.2, hy, 1.15, a.glow ?? '#fff6c9');
}
export function star(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); }
  c.closePath(); c.fillStyle = fill; c.fill();
}

export function drawTurret(c: Ctx, type: TankTypeId, paint: string) {
  const a = TANK_ART[type];
  const ys = a.turret.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...a.turret.map((p) => p[0]));
  // antenna
  if (type !== 'PHANTOM') { line(c, [[x0 + 4, y0 + 4], [x0 - 3, y0 - 13]], '#1a1f29', 0.8); dot(c, x0 - 3, y0 - 13, 0.9, type === 'FALCON' ? '#ff5b4a' : '#cfd6e2'); }
  // commander's cupola
  if (type === 'RANGER' || type === 'TITAN' || type === 'INFERNO') plate(c, [[-8, y0 - 3.4], [0, y0 - 3.4], [1.5, y0 + 2], [-9.5, y0 + 2]], 1.2, paint, y0 - 4, y0 + 2);
  plate(c, a.turret, a.turretR, paint, y0, y1);
  const dark = css([8, 10, 18], 0.45);
  if (type === 'PHANTOM') { line(c, [[-9, -30], [-2, -20], [4, -31]], dark, 0.7); line(c, [[-12, -21.8], [14, -21.8]], a.glow!, 0.8); dot(c, 6, -25.4, 1.3, a.glow!); }
  else {
    line(c, [[x0 + 5, y1 - 4], [11, y1 - 4]], dark, 0.7);
    rpath(c, [[x0 - 4, y0 + 5], [x0 + 3, y0 + 4], [x0 + 3, y1 - 3], [x0 - 3, y1 - 3]], 1); c.fillStyle = shade(paint, -0.38); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
    dot(c, 3, y0 + 5, 1.1, dark);
  }
  if (type === 'THUNDER') { c.strokeStyle = a.glow!; c.lineWidth = 1.1; c.beginPath(); c.arc(-1.5, -28, 4.4, 0, 7); c.stroke(); dot(c, -1.5, -28, 2.4, rgrad(c, -1.5, -28, 2.6, [0, '#ffffff'], [1, a.glow!])); }
  // mantlet around the barrel pivot (0,-24)
  const m = a.barrel.w * 0.95 + 1.6;
  dot(c, 0, -24, m, INK); dot(c, 0, -24, m - 0.9, rgrad(c, -1.4, -25.8, m * 1.6, [0, shade(paint, 0.35)], [0.6, shade(paint, -0.2)], [1, shade(paint, -0.6)]));
}

/** Origin at the pivot, pointing +x. */
export function drawBarrel(c: Ctx, type: TankTypeId, paint: string) {
  const { len, w, style } = TANK_ART[type].barrel, glow = TANK_ART[type].glow;
  const tube = (x0: number, x1: number, h0: number, h1: number, col: string) => {
    path(c, [[x0, -h0 / 2], [x1, -h1 / 2], [x1, h1 / 2], [x0, h0 / 2]]);
    const h = Math.max(h0, h1) / 2;
    c.fillStyle = vgrad(c, -h, h, [0, shade(col, 0.1)], [0.25, shade(col, 0.55)], [0.55, shade(col, -0.12)], [1, shade(col, -0.62)]); c.fill();
    c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke();
  };
  const steel = '#6d7684';
  switch (style) {
    case 'plain': tube(4, len, w, w * 0.82, steel); tube(4, 15, w * 1.35, w * 1.2, paint); tube(len - 6, len, w * 1.35, w * 1.35, steel); break;
    case 'heavy': tube(4, len, w, w * 0.88, steel); tube(4, 17, w * 1.3, w * 1.2, paint); tube(20, 25, w * 1.12, w * 1.12, paint); tube(len - 8, len, w * 1.35, w * 1.45, steel); c.fillStyle = INK; c.fillRect(len - 6, -w * 0.5, 1.6, w); c.fillRect(len - 3, -w * 0.5, 1.4, w); break;
    case 'needle': tube(4, len, w * 1.2, w * 0.75, steel); tube(4, 16, w * 1.9, w * 1.3, paint); tube(24, 27, w * 1.4, w * 1.4, '#c23a2b'); break;
    case 'shroud': path(c, [[3, -w * 0.62], [len - 5, -w * 0.5], [len, -w * 0.15], [len, w * 0.3], [len - 7, w * 0.5], [3, w * 0.62]]); c.fillStyle = vgrad(c, -w / 2, w / 2, [0, shade(paint, 0.3)], [0.4, shade(paint, 0)], [1, shade(paint, -0.6)]); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); line(c, [[8, 0.2], [len - 3, 0.2]], glow!, 0.7); break;
    case 'coil': tube(4, len, w * 0.8, w * 0.7, '#8fa3b8'); for (let x = 9; x < len - 4; x += 5) { tube(x, x + 2.4, w * 1.9, w * 1.9, '#b87333'); } tube(len - 4, len, w * 1.5, w * 1.1, steel); dot(c, len, 0, 1.5, rgrad(c, len, 0, 1.8, [0, '#fff'], [1, glow!])); break;
    case 'nozzle': tube(4, len - 8, w * 0.8, w * 0.8, steel); tube(4, 15, w * 1.2, w * 1.2, paint); tube(len - 10, len, w * 0.9, w * 1.6, '#4a3b36'); line(c, [[6, w * 0.75], [len - 10, w * 0.62]], '#d9843a', 1.1); dot(c, len - 0.6, 0, 1.6, glow!); break;
  }
}

/** Whole tank for menus. Drawn so that 1 unit = 1 world pixel before the caller's transform. */
export function drawTank(c: Ctx, type: TankTypeId, paint: string, angleDeg = 20, phase = 0) {
  c.save(); c.translate(0, -24); c.rotate((-angleDeg * Math.PI) / 180); drawBarrel(c, type, paint); c.restore();
  drawTurret(c, type, paint);
  drawTracks(c, type, phase);
  drawHull(c, type, paint);
}
export const glowOf = (type: TankTypeId) => rgb(TANK_ART[type].glow ?? '#ffe9b0');
