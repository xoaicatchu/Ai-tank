import { memo, useEffect, useRef, type PointerEvent as PE } from 'react';
import { DISTANCE_UNIT } from '@tl/shared';
import { rgb, THEMES } from '@tl/assets';
import { along, battle } from '../game/BattleScene';
import { seat, teamColor } from '../game/hudInk';
import { useT } from '../i18n';
import { useHud } from '../store';

const TOP = 130; // the sky above this height is not worth the space
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
/** A small tactical map: lit ground line, liquid, units with their heading, last impact, distance scale and what the camera sees. Tap to look there. */
export const MiniMap = memo(function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null), far = useRef<HTMLElement>(null), { t } = useT();
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!, th = THEMES[useHud.getState().config?.map ?? 'GREEN_VALLEY'], soil = rgb(th.terrain.soil); let seen = -1, ground: HTMLCanvasElement | null = null;
    // the size is read when it changes, not with every picture
    let box: { W: number; H: number; w: number } | null = null, at = 0, later = 0; const measure = () => { box = null; }, resized = () => { measure(); clearTimeout(later); later = window.setTimeout(measure, 700); }, look = new ResizeObserver(resized); look.observe(cv); window.addEventListener('resize', resized); resized();
    let work: { carves: number; x: number; img: ImageData; g: CanvasRenderingContext2D } | null = null;
    const flat = !cv.closest('.touch'); // on a computer the ground has two flat tones like the frame
    // ground in the map's own hue, pulled towards the steel of the frame so that units stand out
    const lit = mix(soil, [235, 244, 255], 0.55), hi = mix(soil, [70, 88, 112], 0.35), lo = mix(soil, [12, 18, 28], 0.86), low = mix(hi, lo, 0.62);
    const draw = () => {
      if (!work && performance.now() - at < 120) return;
      const m = battle()?.overview(); if (!m) return;
      // as many dots as the canvas really covers: the frame around it is zoomed with the window, and its edges snap to whole dots of the screen. One unit k is a px of the unzoomed map.
      if (!box) { cv.style.aspectRatio = `${m.width} / ${m.height - TOP}`; const r0 = cv.getBoundingClientRect(), dpr = Math.min(3, window.devicePixelRatio || 1); box = { W: Math.round(r0.right * dpr) - Math.round(r0.left * dpr), H: Math.round(r0.bottom * dpr) - Math.round(r0.top * dpr), w: cv.clientWidth }; }
      const { W, H } = box;
      if (W < 1 || H < 1) return; // the canvas has no size while its screen is being taken down
      const k = W / (box.w || W), dot = Math.max(1, Math.round(k)); // thin straight lines are whole dots wide, or they turn grey
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; seen = -1; work = null; }
      const s = W / m.width, X = (x: number) => x * s, Y = (y: number) => (y - TOP) * s;
      if (seen !== m.carves) {
        const first = seen < 0, f = flat && k < 2 ? 2 : 1, GW = W * f, GH = H * f, gs = s * f, gk = k * f; // twice as fine, so slopes and walls come out smooth
        if (!work) {
        const o = document.createElement('canvas'); o.width = GW; o.height = GH; const g = o.getContext('2d', { willReadFrequently: true })!, sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0a121d'); sky.addColorStop(1, '#24384f'); g.fillStyle = sky; g.save(); g.scale(f, f); g.fillRect(0, 0, W, H); g.restore();
        work = { carves: m.carves, x: 0, img: g.getImageData(0, 0, GW, GH), g };
        }
        // after a blast a few columns with each picture; the old ground stays until the new one is complete
        const { img, g } = work, d = img.data, end = performance.now() + (first ? Infinity : 1.5);
        for (let x; (x = work.x) < GW && performance.now() < end; work.x++) for (let y = 0, deep = 0; y < GH; y++) {
          if (!m.solid(Math.floor(x / gs), Math.floor(y / gs) + TOP)) { deep = 0; continue; }
          const i = (y * GW + x) * 4, v = deep < 1.6 * gk ? lit : flat ? (deep < 11 * gk ? hi : low) : mix(hi, lo, Math.min(1, deep / (30 * gk))); deep++; d[i] = v[0]; d[i + 1] = v[1]; d[i + 2] = v[2];
        }
        if (work.x >= GW) { g.putImageData(img, 0, 0); g.scale(f, f);
        const y = Math.round(Y(m.hazard)), sea = g.createLinearGradient(0, y, 0, H); sea.addColorStop(0, `${th.hazard.top}d0`); sea.addColorStop(1, `${th.hazard.deep}f0`); g.fillStyle = sea; g.fillRect(0, y, W, H - y); g.fillStyle = th.hazard.glow; g.fillRect(0, y, W, dot); ground = g.canvas; seen = work.carves; work = null; }
      }
      if (performance.now() - at < 120) return; at = performance.now();
      if (ground) c.drawImage(ground, 0, 0, W, H);
      const beat = (performance.now() / 1100) % 1, me = m.tanks.find((q) => q.self), foes = me ? m.tanks.filter((q) => q.team !== me.team) : [];
      const near = me && foes.length ? foes.reduce((a, b) => (Math.abs(a.x - me.x) < Math.abs(b.x - me.x) ? a : b)) : null, gap = near ? Math.abs(near.x - me!.x) / DISTANCE_UNIT : 0;
      if (far.current) far.current.textContent = near ? gap.toFixed(1) : '?';
      if (me) {
        // the classic ruler, laid out from the player: a mark each step, a tall one every fifth
        c.fillStyle = '#e6f0ff'; for (let n = -40; n <= 40; n++) { const x = X(me.x + n * DISTANCE_UNIT); if (x < 0 || x > W) continue; c.globalAlpha = n % 5 ? 0.35 : 0.8; const h = Math.round((n % 5 ? 3 : 6) * k); c.fillRect(Math.round(x - dot / 2), H - h, dot, h); } c.globalAlpha = 1;
        if (near && !((useHud.getState().config?.stage ?? 1) > 1) /* from the second stage on nothing looks like a flight */) { const mx = X((me.x + near.x) / 2), r = Math.abs(X(near.x) - X(me.x)) / 2, y = Math.min(Y(me.y), Y(near.y)) - 7 * k; c.strokeStyle = '#ffd27acc'; c.lineWidth = k; c.setLineDash([3 * k, 3 * k]); c.beginPath(); c.ellipse(mx, y, r, Math.max(0, Math.min(r * 0.42, y - 5 * k)), 0, Math.PI, 0); c.stroke(); c.setLineDash([]); }
      }
      if (m.impact) { const x = X(m.impact.x), y = Y(m.impact.y), r = 3.2 * k; c.lineCap = 'round'; for (const [w, col] of [[3.6, '#1a0a00'], [1.7, '#ffb52e']] as const) { c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); } }
      for (const q of m.tanks) {
        const x = X(q.x), y = Y(q.y) - 4 * k, r = (q.self ? 6 : 5) * k, d = q.dir, col = teamColor(q.team);
        if (q.current) { c.globalAlpha = 1 - beat; c.strokeStyle = col; c.lineWidth = 1.5 * k; c.beginPath(); c.arc(x, y, r * (0.8 + beat * 1.5), 0, 7); c.stroke(); c.globalAlpha = 1; }
        // an arrowhead that points where the tank faces; the notch at the back differs by team, so it also reads without colour
        c.beginPath(); c.moveTo(x + d * r * 1.15, y); c.lineTo(x - d * r * 0.8, y - r * 0.9); c.lineTo(x - d * r * (seat(q.team) % 2 ? 0.8 : 0.25), y); c.lineTo(x - d * r * 0.8, y + r * 0.9); c.closePath();
        c.lineJoin = 'round'; c.strokeStyle = q.self ? '#ffffff' : '#04070c'; c.lineWidth = 2.4 * k; c.stroke(); c.fillStyle = col; c.fill();
      }
      // what the camera sees: everything else a little darker, bright corners
      const b = Math.max(1, Math.round(1.5 * k)), on = (v: number, end: number) => Math.round(Math.min(end - 1.5 * b, Math.max(1.5 * b, v)) - b / 2) + b / 2, x0 = on(X(m.view.x), W), y0 = on(Y(m.view.y), H), x1 = on(X(m.view.x + m.view.w), W), y1 = on(Y(m.view.y + m.view.h), H), n = Math.min(9 * k, (x1 - x0) / 3, (y1 - y0) / 3);
      if (n > 0) { c.fillStyle = '#04080e66'; c.beginPath(); c.rect(0, 0, W, H); c.rect(x0, y0, x1 - x0, y1 - y0); c.fill('evenodd'); c.strokeStyle = '#f2f7ff'; c.lineWidth = 1.5 * k; c.lineCap = 'butt'; c.beginPath(); for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { c.moveTo(x + a * n, y); c.lineTo(x, y); c.lineTo(x, y + b * n); } c.stroke(); }
    };
    draw(); along.add(draw); return () => { along.delete(draw); clearTimeout(later); look.disconnect(); window.removeEventListener('resize', resized); };
  }, []);
  const look = (e: PE<HTMLCanvasElement>) => { const m = battle()?.overview(), r = e.currentTarget.getBoundingClientRect(); if (m) battle()!.lookAt(((e.clientX - r.left) / r.width) * m.width, ((e.clientY - r.top) / r.height) * (m.height - TOP) + TOP); };
  return <div className="minimap" data-hit><canvas ref={ref} role="img" aria-label={t('minimap')} title={t('minimap')} onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } look(e); }} onPointerMove={(e) => { if (e.buttons) look(e); }} /><p><span>{t('distance')}</span><b ref={far} className="num" /></p></div>;
});
