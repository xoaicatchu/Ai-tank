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
    hull: [[-28, -13], [-26, -20], [-10, -21.5], [19, -21], [30, -14.5], [26, -11], [-26, -11]], hullR: 6,
    turret: [[-15, -20], [-13, -30], [-5, -33.5], [8, -33], [14, -27], [14, -20]], turretR: 9,
    barrel: { len: 34, w: 4.6, style: 'plain' },
  },
  TITAN: {
    wheels: { n: 6, r: 4.6, x0: -24, x1: 24, y: -5.8, end: 4 }, trackH: 14,
    hull: [[-34, -12], [-34, -22], [-28, -25], [22, -25], [34, -18], [34, -12]], hullR: 7,
    skirt: [[-31, -16], [31, -16], [28, -7.5], [-28, -7.5]],
    turret: [[-20, -23], [-22, -33], [-16, -38], [10, -38], [19, -32], [18, -23]], turretR: 8,
    barrel: { len: 36, w: 7.4, style: 'heavy' },
  },
  FALCON: {
    wheels: { n: 4, r: 5.4, x0: -17, x1: 16, y: -6.4, end: 3.4 }, trackH: 13,
    hull: [[-27, -13], [-29, -20], [-18, -21], [8, -19], [31, -12.5], [26, -10.5], [-24, -10.5]], hullR: 7,
    turret: [[-16, -19], [-19, -25], [-8, -29.5], [4, -29], [15, -22], [12, -18.5]], turretR: 8,
    barrel: { len: 38, w: 3.2, style: 'needle' },
  },
  PHANTOM: {
    wheels: { n: 5, r: 4.2, x0: -19, x1: 19, y: -5.4, end: 3.4 }, trackH: 12,
    hull: [[-31, -9], [-24, -20], [6, -21.5], [32, -10], [27, -6.5], [-27, -6.5]], hullR: 6,
    turret: [[-17, -19.5], [-9, -30], [4, -31], [17, -20]], turretR: 8,
    barrel: { len: 35, w: 5.6, style: 'shroud' }, glow: '#a78bfa',
  },
  THUNDER: {
    wheels: { n: 5, r: 4.6, x0: -20, x1: 20, y: -5.8, end: 4 }, trackH: 13,
    hull: [[-28, -12], [-30, -19], [-22, -23], [16, -23], [29, -16], [27, -11]], hullR: 7,
    turret: [[-14, -21], [-16, -28], [-9, -35], [6, -35], [13, -28], [12, -21]], turretR: 9,
    barrel: { len: 34, w: 4, style: 'coil' }, glow: '#5fd4ff',
  },
  INFERNO: {
    wheels: { n: 5, r: 4.8, x0: -21, x1: 21, y: -6, end: 4 }, trackH: 13.5,
    hull: [[-30, -12], [-31, -21], [-10, -23], [20, -22], [31, -15], [28, -11]], hullR: 6,
    turret: [[-9, -21], [-11, -31], [-3, -35], [9, -34], [16, -27], [15, -21]], turretR: 8,
    barrel: { len: 33, w: 6, style: 'nozzle' }, glow: '#ff9d2e',
  },
};
const INK = '#33211c';

const line = (c: Ctx, pts: Pt[], stroke: string, w: number) => { path(c, pts, false); c.strokeStyle = stroke; c.lineWidth = w; c.stroke(); };
const dot = (c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); };

/** One rounded, glossy body part: base colour, shade below, a soft highlight on top and a thick outline. */
function plate(c: Ctx, pts: Pt[], r: number, paint: string, y0: number, y1: number) {
  const h = y1 - y0, xs = pts.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
  rpath(c, pts, r); c.fillStyle = vgrad(c, y0, y1, [0, shade(paint, 0.3)], [0.45, shade(paint, 0.04)], [1, shade(paint, -0.22)]); c.fill();
  c.save(); rpath(c, pts, r); c.clip();
  c.fillStyle = shade(paint, -0.42, 0.5); c.beginPath(); c.ellipse((x0 + x1) / 2, y1 + h * 0.2, (x1 - x0) * 0.62, h * 0.5, 0, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.ellipse(x0 + (x1 - x0) * 0.42, y0 + h * 0.2, (x1 - x0) * 0.28, h * 0.11, -0.04, 0, 7); c.fill();
  c.restore();
  rpath(c, pts, r); c.lineWidth = 1.7; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke();
}

export function drawTracks(c: Ctx, type: TankTypeId, phase: number) {
  const a = TANK_ART[type], { x0, x1, end } = a.wheels, L = x0 - 8 - end, R = x1 + 8 + end, h = a.trackH + 2.5, q = h / 2;
  const belt = (k = 0) => { c.beginPath(); c.roundRect(L + k, -h + k, R - L - 2 * k, h - 2 * k, q - k); };
  belt(); c.fillStyle = '#54474a'; c.fill();
  // rubber lugs running around the belt
  const per = 2 * (R - L - 2 * q) + 2 * Math.PI * q, n = Math.round(per / 6);
  c.save(); belt(); c.clip(); c.setLineDash([2.6, per / n - 2.6]); c.lineDashOffset = -phase * (per / n); c.lineWidth = 5; c.strokeStyle = '#7d6d6f'; belt(); c.stroke(); c.restore();
  belt(3.1); c.fillStyle = '#3c3134'; c.fill();
  belt(); c.lineWidth = 1.7; c.strokeStyle = INK; c.stroke();
  const wheels = R - L > 66 ? 4 : 3, r = q - 1.7;
  for (let i = 0; i < wheels; i++) {
    const x = L + q + ((R - L - 2 * q) * i) / (wheels - 1), y = -q;
    dot(c, x, y, r, INK); dot(c, x, y, r - 1.1, rgrad(c, x - 1.5, y - 2, r * 1.5, [0, '#fff6dc'], [0.6, '#f0c878'], [1, '#c98a3c']));
    for (let k = 0; k < 3; k++) { const t = (k * Math.PI * 2) / 3 + phase * 2.1; dot(c, x + Math.cos(t) * r * 0.45, y + Math.sin(t) * r * 0.45, 0.9, '#8a5a2a'); }
    dot(c, x, y, r * 0.24, '#7a4a22');
  }
}

export function drawHull(c: Ctx, type: TankTypeId, paint: string) {
  const a = TANK_ART[type];
  const ys = a.hull.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (type === 'INFERNO') for (const x of [-29, -21]) { // rear fuel drums
    c.beginPath(); c.roundRect(x - 4, -34, 8, 16, 3.6); const g = c.createLinearGradient(x - 4, 0, x + 4, 0); g.addColorStop(0, '#d9572b'); g.addColorStop(0.35, '#ffb066'); g.addColorStop(1, '#c2441f');
    c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(); line(c, [[x - 3.2, -28], [x + 3.2, -28]], '#ffe27a', 1.8);
  }
  if (type === 'THUNDER') for (const x of [-24, -18]) { // capacitor stacks
    for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#c8d3e0' : '#33485f'; c.fillRect(x - 2.2, -31 + k * 2.4, 4.4, 2.2); }
    dot(c, x, -33, 2, rgrad(c, x, -33, 2.4, [0, '#ffffff'], [0.5, '#7fe3ff'], [1, '#1c7fb8']));
  }
  plate(c, a.hull, a.hullR, paint, y0, y1);
  if (a.skirt) {
    plate(c, a.skirt, 1, paint, -17, -5);
  }
  if (type === 'PHANTOM') { c.lineCap = 'round'; line(c, [[-22, -11.5], [22, -11.5]], a.glow!, 1.8); }
  // markings
  if (type === 'RANGER') star(c, 1, -16.5, 4.6, '#fff8dc');
  if (type === 'TITAN') { c.save(); rpath(c, [[20, -23.5], [32, -17.5], [32, -14.5], [20, -14.5]], 0.5); c.clip(); for (let i = 0; i < 6; i++) { path(c, [[18 + i * 4, -13], [20 + i * 4, -13], [26 + i * 4, -26], [24 + i * 4, -26]]); c.fillStyle = '#f0b429'; c.fill(); } c.restore(); }
  if (type === 'FALCON') { path(c, [[-12, -18], [16, -16.4], [22, -14], [-6, -14.6]]); c.fillStyle = '#fff4d6'; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1; path(c, [[-20, -18.5], [-14, -18.2], [-8, -14.7], [-14, -14.8]]); c.fillStyle = '#c23a2b'; c.fill(); }
  if (type === 'THUNDER') { path(c, [[3, -21], [-3, -16.4], [0.4, -16.4], [-2, -12.6], [6, -17.6], [2.4, -17.6]]); c.fillStyle = '#ffe45c'; c.fill(); c.strokeStyle = INK; c.lineWidth = 0.5; c.stroke(); }
  if (type === 'INFERNO') { c.beginPath(); c.moveTo(-6, -12.4); c.quadraticCurveTo(-8, -17, -3, -19); c.quadraticCurveTo(-3, -16.5, 0, -17); c.quadraticCurveTo(1, -20, 5, -21.4); c.quadraticCurveTo(4, -17.6, 8, -18); c.quadraticCurveTo(13, -16, 9, -12.4); c.closePath(); c.fillStyle = '#ffb52e'; c.fill(); }
  // headlight
  const hx = a.hull.reduce((m, p) => Math.max(m, p[0]), 0) - 6, hy = y0 + (y1 - y0) * 0.45;
  dot(c, hx, hy, 3.3, INK); dot(c, hx, hy, 2.2, a.glow ?? '#fff3a8'); dot(c, hx - 0.6, hy - 0.7, 0.8, '#fff');
}
export function star(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const t = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); }
  c.closePath(); c.fillStyle = fill; c.fill();
}

const CREW: Record<TankTypeId, { helmet: string; hair?: string; goggles: string }> = {
  RANGER: { helmet: '#7a5230', goggles: '#8fe3ff' }, TITAN: { helmet: '#5d6f86', goggles: '#ffd35c' }, FALCON: { helmet: '#e8483c', goggles: '#fff1b8' },
  PHANTOM: { helmet: '#4b3a86', goggles: '#d9b8ff' }, THUNDER: { helmet: '#2b62c4', goggles: '#fff27a' }, INFERNO: { helmet: '#a52a1a', goggles: '#ffcf6b' },
};
/** The driver looking out of the hatch: big head, bigger eyes. */
function driver(c: Ctx, type: TankTypeId, x: number, y: number) {
  const k = CREW[type];
  c.save(); c.translate(x, y);
  dot(c, 0, 0, 8.7, INK); dot(c, 0, 0, 7.2, rgrad(c, 1, -1, 10, [0, '#ffe6cb'], [0.7, '#ffcfa3'], [1, '#e9a878']));
  c.save(); c.beginPath(); c.arc(0, 0, 7.4, 0, 7); c.clip();
  c.fillStyle = k.helmet; c.beginPath(); c.ellipse(-1.2, -4.4, 9.6, 6, -0.12, 0, 7); c.fill(); c.beginPath(); c.ellipse(-6.6, 0.6, 3.2, 6, 0, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-1, -6, 4, 1.4, -0.1, 0, 7); c.fill(); c.restore();
  // goggles pushed up on the helmet
  c.beginPath(); c.roundRect(-1.6, -5.2, 8.8, 3.9, 1.9); c.fillStyle = k.goggles; c.fill(); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); dot(c, 1, -3.9, 0.7, '#fff');
  // eyes, cheek, grin
  for (const ex of [1, 5.1]) { c.fillStyle = INK; c.beginPath(); c.ellipse(ex, 1.4, 1.25, 1.9, 0, 0, 7); c.fill(); dot(c, ex + 0.4, 0.7, 0.55, '#fff'); }
  dot(c, -1.4, 4, 1.2, 'rgba(255,110,90,.5)'); c.beginPath(); c.arc(3.1, 4, 1.7, 0.15, 2.7); c.strokeStyle = INK; c.lineWidth = 0.9; c.lineCap = 'round'; c.stroke();
  c.restore();
}

export function drawTurret(c: Ctx, type: TankTypeId, paint: string) {
  const a = TANK_ART[type];
  const ys = a.turret.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...a.turret.map((p) => p[0]));
  c.lineCap = 'round';
  if (type !== 'PHANTOM') { line(c, [[x0 + 4, y0 + 5], [x0 - 3, y0 - 9]], INK, 1.4); dot(c, x0 - 3, y0 - 10, 2.3, INK); dot(c, x0 - 3, y0 - 10, 1.4, type === 'THUNDER' ? a.glow! : '#ff5b4a'); }
  driver(c, type, -4, y0 - 4.5);
  plate(c, a.turret, a.turretR, paint, y0, y1);
  if (type === 'PHANTOM') dot(c, 9, -25, 2, a.glow!);
  if (type === 'THUNDER') { dot(c, -7, -27, 4.2, INK); dot(c, -7, -27, 3, rgrad(c, -8, -28, 4, [0, '#ffffff'], [1, a.glow!])); }
  // round joint the barrel turns in
  const m = a.barrel.w * 0.8 + 3.2;
  dot(c, 0, -24, m, INK); dot(c, 0, -24, m - 1.4, rgrad(c, -1.6, -26, m * 1.7, [0, shade(paint, 0.55)], [0.6, shade(paint, 0)], [1, shade(paint, -0.35)]));
}

/** Origin at the pivot, pointing +x. */
export function drawBarrel(c: Ctx, type: TankTypeId, paint: string) {
  const { len, style } = TANK_ART[type].barrel, w = TANK_ART[type].barrel.w * 1.35 + 1, glow = TANK_ART[type].glow;
  const tube = (x0: number, x1: number, h0: number, h1: number, col: string) => {
    const h = Math.max(h0, h1) / 2; rpath(c, [[x0, -h0 / 2], [x1, -h1 / 2], [x1, h1 / 2], [x0, h0 / 2]], Math.min(2.4, h * 0.8));
    c.fillStyle = vgrad(c, -h, h, [0, shade(col, 0.35)], [0.3, shade(col, 0.6)], [0.55, shade(col, 0.05)], [1, shade(col, -0.35)]); c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.5; c.lineJoin = 'round'; c.stroke();
  };
  const steel = '#8d9bb0';
  switch (style) {
    case 'plain': tube(4, len, w, w * 0.82, steel); tube(4, 15, w * 1.35, w * 1.2, paint); tube(len - 6, len, w * 1.35, w * 1.35, steel); break;
    case 'heavy': tube(4, len, w, w * 0.88, steel); tube(4, 17, w * 1.3, w * 1.2, paint); tube(20, 25, w * 1.12, w * 1.12, paint); tube(len - 8, len, w * 1.35, w * 1.45, steel); break;
    case 'needle': tube(4, len, w * 1.2, w * 0.75, steel); tube(4, 16, w * 1.9, w * 1.3, paint); tube(24, 27, w * 1.4, w * 1.4, '#c23a2b'); break;
    case 'shroud': path(c, [[3, -w * 0.62], [len - 5, -w * 0.5], [len, -w * 0.15], [len, w * 0.3], [len - 7, w * 0.5], [3, w * 0.62]]); c.lineJoin = 'round'; c.fillStyle = vgrad(c, -w / 2, w / 2, [0, shade(paint, 0.3)], [0.4, shade(paint, 0)], [1, shade(paint, -0.6)]); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.9; c.stroke(); line(c, [[8, 0.2], [len - 3, 0.2]], glow!, 0.7); break;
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
