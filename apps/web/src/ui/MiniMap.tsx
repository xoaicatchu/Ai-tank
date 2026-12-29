import { memo, useEffect, useRef, type PointerEvent as PE } from 'react';
import { DISTANCE_UNIT } from '@tl/shared';
import { rgb, THEMES } from '@tl/assets';
import { battle } from '../game/BattleScene';
import { teamColor } from '../game/hudInk';
import { useT } from '../i18n';
import { useHud } from '../store';

const TOP = 130; // the sky above this height is not worth the space
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
/** A small tactical map: lit ground line, liquid, units with their heading, last impact, distance scale and what the camera sees. Tap to look there. */
export const MiniMap = memo(function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null), far = useRef<HTMLElement>(null), { t } = useT();
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!, ground = document.createElement('canvas'), th = THEMES[useHud.getState().config?.map ?? 'GREEN_VALLEY'], soil = rgb(th.terrain.soil); let seen = -1;
    // ground in the map's own hue, pulled towards the steel of the frame so that units stand out
    const lit = mix(soil, [235, 244, 255], 0.55), hi = mix(soil, [70, 88, 112], 0.35), lo = mix(soil, [12, 18, 28], 0.86);
    const draw = () => {
      const m = battle()?.overview(); if (!m) return;
      const k = Math.min(3, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * k), H = Math.round((W * (m.height - TOP)) / m.width);
      if (!W || H < 1) return; // the canvas has no size while its screen is being taken down
      if (cv.width !== W || cv.height !== H) { cv.width = ground.width = W; cv.height = ground.height = H; seen = -1; }
      const s = W / m.width, X = (x: number) => x * s, Y = (y: number) => (y - TOP) * s;
      if (seen !== m.carves) {
        seen = m.carves; const g = ground.getContext('2d')!, sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a121d'); sky.addColorStop(1, '#24384f'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
        const img = g.getImageData(0, 0, W, H), d = img.data;
        for (let x = 0; x < W; x++) for (let y = 0, deep = 0; y < H; y++) {
          if (!m.solid(Math.floor(x / s), Math.floor(y / s) + TOP)) { deep = 0; continue; }
          const i = (y * W + x) * 4, v = deep < 1.6 * k ? lit : mix(hi, lo, Math.min(1, deep / (30 * k))); deep++; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2];
        }
        g.putImageData(img, 0, 0);
        const y = Y(m.hazard), sea = g.createLinearGradient(0, y, 0, H); sea.addColorStop(0, `${th.hazard.top}d0`); sea.addColorStop(1, `${th.hazard.deep}f0`); g.fillStyle = sea; g.fillRect(0, y, W, H - y); g.fillStyle = th.hazard.glow; g.fillRect(0, y - k / 2, W, k);
      }
      c.drawImage(ground, 0, 0);
      const beat = (performance.now() / 1100) % 1, me = m.tanks.find((q) => q.self), foes = me ? m.tanks.filter((q) => q.team !== me.team) : [];
      const near = me && foes.length ? foes.reduce((a, b) => (Math.abs(a.x - me.x) < Math.abs(b.x - me.x) ? a : b)) : null, gap = near ? Math.abs(near.x - me!.x) / DISTANCE_UNIT : 0;
      if (far.current) far.current.textContent = near ? gap.toFixed(1) : '?';
      if (me) {
        // the classic ruler, laid out from the player: a mark each step, a tall one every fifth
        c.fillStyle = '#e6f0ff'; for (let n = -40; n <= 40; n++) { const x = X(me.x + n * DISTANCE_UNIT); if (x < 0 || x > W) continue; c.globalAlpha = n % 5 ? 0.35 : 0.8; c.fillRect(Math.round(x), H - (n % 5 ? 3 : 6) * k, k, 6 * k); } c.globalAlpha = 1;
        if (near) { const mx = X((me.x + near.x) / 2), r = Math.abs(X(near.x) - X(me.x)) / 2, y = Math.min(Y(me.y), Y(near.y)) - 7 * k; c.strokeStyle = '#ffd27acc'; c.lineWidth = k; c.setLineDash([3 * k, 3 * k]); c.beginPath(); c.ellipse(mx, y, r, Math.min(r * 0.42, y - 5 * k), 0, Math.PI, 0); c.stroke(); c.setLineDash([]); }
      }
      if (m.impact) { const x = X(m.impact.x), y = Y(m.impact.y), r = 3.2 * k; c.lineCap = 'round'; for (const [w, col] of [[3.6, '#1a0a00'], [1.7, '#ffb52e']] as const) { c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); } }
      for (const q of m.tanks) {
        const x = X(q.x), y = Y(q.y) - 4 * k, r = (q.self ? 6 : 5) * k, d = q.dir, col = teamColor(q.team);
        if (q.current) { c.globalAlpha = 1 - beat; c.strokeStyle = col; c.lineWidth = 1.5 * k; c.beginPath(); c.arc(x, y, r * (0.8 + beat * 1.5), 0, 7); c.stroke(); c.globalAlpha = 1; }
        // an arrowhead that points where the tank faces; the notch at the back differs by team, so it also reads without colour
        c.beginPath(); c.moveTo(x + d * r * 1.15, y); c.lineTo(x - d * r * 0.8, y - r * 0.9); c.lineTo(x - d * r * (q.team % 2 ? 0.8 : 0.25), y); c.lineTo(x - d * r * 0.8, y + r * 0.9); c.closePath();
        c.lineJoin = 'round'; c.strokeStyle = q.self ? '#ffffff' : '#04070c'; c.lineWidth = 2.4 * k; c.stroke(); c.fillStyle = col; c.fill();
      }
      // what the camera sees: everything else a little darker, bright corners
      const x0 = Math.max(k, X(m.view.x)), y0 = Math.max(k, Y(m.view.y)), x1 = Math.min(W - k, X(m.view.x + m.view.w)), y1 = Math.min(H - k, Y(m.view.y + m.view.h)), n = Math.min(9 * k, (x1 - x0) / 3, (y1 - y0) / 3);
      if (n > 0) { c.fillStyle = '#04080e66'; c.beginPath(); c.rect(0, 0, W, H); c.rect(x0, y0, x1 - x0, y1 - y0); c.fill('evenodd'); c.strokeStyle = '#f2f7ff'; c.lineWidth = 1.5 * k; c.lineCap = 'butt'; c.beginPath(); for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { c.moveTo(x + a * n, y); c.lineTo(x, y); c.lineTo(x, y + b * n); } c.stroke(); }
    };
    draw(); const i = setInterval(draw, 120); return () => clearInterval(i);
  }, []);
  const look = (e: PE<HTMLCanvasElement>) => { const m = battle()?.overview(), r = e.currentTarget.getBoundingClientRect(); if (m) battle()!.lookAt(((e.clientX - r.left) / r.width) * m.width, ((e.clientY - r.top) / r.height) * (m.height - TOP) + TOP); };
  return <div className="minimap" data-hit><canvas ref={ref} role="img" aria-label={t('minimap')} title={t('minimap')} onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } look(e); }} onPointerMove={(e) => { if (e.buttons) look(e); }} /><p><span>{t('distance')}</span><b ref={far} className="num" /></p></div>;
});
