import { css, path, rgrad, rpath, shade, vgrad, type Ctx, type Pt } from './color';
const INK = '#33211c';
const dot = (c: Ctx, x: number, y: number, r: number, f: string | CanvasGradient) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = f; c.fill(); };

function bullet(c: Ctx, len: number, w: number, body: string, tip: string, fins = false) {
  const h = w / 2, x0 = -len / 2, nose = len * 0.2;
  if (fins) { path(c, [[x0 + 1, -h], [x0 - w * 0.55, -h * 2], [x0 - w * 0.55, h * 2], [x0 + 1, h]]); c.fillStyle = shade(body, -0.35); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.5; c.stroke(); }
  c.beginPath(); c.moveTo(x0, -h); c.lineTo(nose, -h); c.quadraticCurveTo(len / 2, -h * 0.7, len / 2 + 0.5, 0); c.quadraticCurveTo(len / 2, h * 0.7, nose, h); c.lineTo(x0, h); c.closePath();
  c.fillStyle = vgrad(c, -h, h, [0, shade(body, 0.15)], [0.3, shade(body, 0.6)], [0.6, shade(body, 0)], [1, shade(body, -0.55)]); c.fill();
  c.save(); c.clip(); c.fillStyle = tip; c.globalAlpha = 0.85; c.fillRect(nose, -h, len, w); c.globalAlpha = 1; c.fillStyle = css([255, 255, 255], 0.35); c.fillRect(nose, -h * 0.75, len, h * 0.4); c.restore();
  c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke();
}
function sphere(c: Ctx, r: number, a: string, b: string) { dot(c, 0, 0, r + 0.6, INK); dot(c, 0, 0, r, rgrad(c, -r * 0.35, -r * 0.4, r * 1.6, [0, '#ffffff'], [0.25, a], [1, b])); }

/** Every weapon has its own silhouette. Drawn pointing +x, about 16 units long. */
export function drawShell(c: Ctx, visual: string) {
  switch (visual) {
    case 'shell': bullet(c, 13, 5, '#d9a441', '#c4552d'); break;
    case 'heavy': bullet(c, 20, 9, '#5d6673', '#d1441f'); c.fillStyle = '#f0b429'; c.fillRect(-7, -4.4, 1.8, 8.8); break;
    case 'dart': bullet(c, 14, 3.4, '#ffe066', '#ff7a1c', true); break;
    case 'canister': rpath(c, [[-8, -5], [7, -5], [7, 5], [-8, 5]], 2.4); c.fillStyle = vgrad(c, -5, 5, [0, '#c9b26a'], [0.3, '#f7e6a4'], [1, '#6d5a24']); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke(); for (const x of [-4, 0, 4]) { dot(c, x, -1.8, 1.4, '#a53a12'); dot(c, x, 2, 1.4, '#a53a12'); } break;
    case 'bomblet': sphere(c, 3.2, '#ffd166', '#a53a12'); c.fillStyle = INK; c.fillRect(-4.6, -1, 2, 2); break;
    case 'napalm': rpath(c, [[-8, -4], [5, -4], [9, 0], [5, 4], [-8, 4]], 3); c.fillStyle = vgrad(c, -4, 4, [0, '#ff9b50'], [0.4, '#ffcf87'], [1, '#8f1d05']); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke(); dot(c, -9, 0, 2.4, rgrad(c, -9, 0, 3, [0, '#fff6b8'], [1, '#ff6a00'])); break;
    case 'ice': { const p: Pt[] = [[9, 0], [3, -5], [-3, -3.4], [-9, -4.4], [-6, 0], [-9, 4.4], [-3, 3.4], [3, 5]]; path(c, p); c.fillStyle = vgrad(c, -5, 5, [0, '#f0fdff'], [0.5, '#8be4fb'], [1, '#1f86c4']); c.fill(); c.strokeStyle = '#0b4a70'; c.lineWidth = 1.1; c.stroke(); path(c, [[9, 0], [-6, 0], [3, -5], [3, 5]], false); c.strokeStyle = css([255, 255, 255], 0.7); c.stroke(); break; }
    case 'emp': sphere(c, 5, '#9adfff', '#1b3fae'); c.strokeStyle = '#dff6ff'; c.lineWidth = 1; c.beginPath(); c.ellipse(0, 0, 8, 2.6, 0.5, 0, 7); c.stroke(); c.beginPath(); c.ellipse(0, 0, 8, 2.6, -0.5, 0, 7); c.stroke(); break;
    case 'drill': path(c, [[-8, -4.5], [0, -4.5], [0, 4.5], [-8, 4.5]]); c.fillStyle = vgrad(c, -4.5, 4.5, [0, '#ffd27a'], [1, '#9a5b12']); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke(); path(c, [[0, -5.4], [11, 0], [0, 5.4]]); c.fillStyle = vgrad(c, -5, 5, [0, '#e6ebf2'], [1, '#4b5563']); c.fill(); c.stroke(); for (const x of [2.4, 5, 7.6]) { path(c, [[x, -5.4 * (1 - x / 11)], [x + 1.8, 5.4 * (1 - x / 11)]], false); c.stroke(); } break;
    case 'bounce': sphere(c, 6, '#5fe3cf', '#0d6e66'); c.strokeStyle = '#f2ffe9'; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 0, 4.2, -0.7, 0.7); c.stroke(); c.beginPath(); c.arc(0, 0, 4.2, 2.4, 3.9); c.stroke(); break;
    case 'void': dot(c, 0, 0, 8.5, rgrad(c, 0, 0, 8.5, [0, '#000000'], [0.5, '#12001f'], [0.66, '#e0aaff'], [0.78, '#7b2cbf'], [1, 'rgba(90,24,154,0)'])); break;
    case 'nuke': bullet(c, 26, 12, '#8d9a4f', '#e8e2c0', true); dot(c, -3, 0, 3.6, '#ffd60a'); c.fillStyle = INK; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(-3, 0); c.arc(-3, 0, 3, k * 2.094 - 0.5, k * 2.094 + 0.55); c.fill(); } dot(c, -3, 0, 0.9, '#ffd60a'); break;
    case 'flare': bullet(c, 12, 4.4, '#ef476f', '#ffe9a8'); dot(c, -7, 0, 3, rgrad(c, -7, 0, 3.4, [0, '#ffffff'], [0.4, '#ff8fa8'], [1, 'rgba(239,71,111,0)'])); break;
    case 'bomb': bullet(c, 15, 6, '#4b5563', '#ffd166', true); break;
    case 'spark': dot(c, 0, 0, 8, rgrad(c, 0, 0, 8, [0, '#ffffff'], [0.3, '#bfe3ff'], [1, 'rgba(96,165,250,0)'])); path(c, [[7, -1], [1, -4], [2, -0.6], [-7, -1], [-1, 4], [-1.6, 0.8]]); c.fillStyle = '#fffbe0'; c.fill(); c.strokeStyle = '#2b62c9'; c.lineWidth = 1.1; c.stroke(); break;
    case 'gas': rpath(c, [[-7, -4.6], [6, -4.6], [6, 4.6], [-7, 4.6]], 3.4); c.fillStyle = vgrad(c, -5, 5, [0, '#c6f68d'], [0.4, '#7cc63a'], [1, '#23520a']); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.1; c.stroke(); c.fillStyle = '#e8ecef'; c.fillRect(6, -2, 3, 4); dot(c, -0.5, 0, 2.5, '#1b2d0c'); dot(c, -1.4, -0.5, 0.7, '#c6f68d'); dot(c, 0.5, -0.5, 0.7, '#c6f68d'); break;
    case 'beacon': sphere(c, 4.6, '#ffc46b', '#9d0208'); c.strokeStyle = '#ffe3a8'; c.lineWidth = 0.9; c.beginPath(); c.arc(0, 0, 7, 0, 5); c.stroke(); break;
    case 'meteor': path(c, [[9, 1], [5, -7], [-3, -8], [-9, -2], [-7, 6], [1, 9], [7, 6]]); c.fillStyle = rgrad(c, 4, 2, 13, [0, '#ffdf8a'], [0.35, '#e8590c'], [1, '#2b1410']); c.fill(); c.strokeStyle = '#1a0b08'; c.lineWidth = 1.1; c.stroke(); dot(c, -2, -3, 1.8, css([20, 8, 6], 0.6)); dot(c, 0, 4, 1.3, css([20, 8, 6], 0.6)); break;
    case 'fly': path(c, [[18, 0], [-14, -9], [-9, 0], [-14, 7]]); c.fillStyle = vgrad(c, -9, 7, [0, '#ffffff'], [0.55, '#dfe9f5'], [1, '#8fa4bd']); c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke(); path(c, [[18, 0], [-9, 0], [-13, 9]]); c.fillStyle = '#e8432e'; c.fill(); c.stroke(); break;
    default: sphere(c, 4, '#ffd166', '#a53a12');
  }
}
