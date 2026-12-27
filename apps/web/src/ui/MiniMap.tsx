import { useEffect, useRef, type PointerEvent as PE } from 'react';
import { DISTANCE_UNIT, TEAM_COLORS } from '@tl/shared';
import { battle } from '../game/BattleScene';
import { useT } from '../i18n';
import { rgb, THEMES } from '@tl/assets';
import { useHud } from '../store';

const TOP = 120; // the sky above this height is not worth the space
/** The whole field at a glance: ground, tanks, last impact and what the camera sees. Tap to look there. */
export function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null), far = useRef<HTMLElement>(null), { t } = useT();
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!, ground = document.createElement('canvas'); let seen = -1; const tone = rgb(THEMES[useHud.getState().config?.map ?? 'GREEN_VALLEY'].terrain.soil);
    const draw = () => {
      const m = battle()?.overview(); if (!m) return;
      const k = Math.min(2, window.devicePixelRatio || 1), W = Math.round(cv.clientWidth * k), H = Math.round((W * (m.height - TOP)) / m.width);
      if (!W || H < 1) return; // the canvas has no size while its screen is being taken down
      if (cv.width !== W || cv.height !== H) { cv.width = ground.width = W; cv.height = ground.height = H; seen = -1; }
      const s = W / m.width, X = (x: number) => x * s, Y = (y: number) => (y - TOP) * s;
      if (seen !== m.carves) {
        seen = m.carves; const g = ground.getContext('2d')!, img = g.createImageData(W, H), d = img.data;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m.solid(Math.floor(x / s), Math.floor(y / s) + TOP)) { const i = (y * W + x) * 4, edge = !m.solid(Math.floor(x / s), Math.floor((y - 2 * k) / s) + TOP); const v = edge ? 1.9 : 1; d[i] = tone[0] * v; d[i + 1] = tone[1] * v; d[i + 2] = tone[2] * v; d[i + 3] = 255; }
        g.putImageData(img, 0, 0);
      }
      c.clearRect(0, 0, W, H); c.drawImage(ground, 0, 0);
      // the ruler: distance to the nearest opponent in classic steps, ten to a screen
      const me = m.tanks.find((q) => q.self), foes = me ? m.tanks.filter((q) => q.team !== me.team).map((q) => Math.abs(q.x - me.x) / DISTANCE_UNIT) : [];
      if (far.current) far.current.textContent = foes.length ? Math.min(...foes).toFixed(1) : '?';
      c.strokeStyle = '#ffffffb0'; c.lineWidth = k; c.strokeRect(X(m.view.x), Y(m.view.y), m.view.w * s, m.view.h * s);
      if (m.impact) { const x = X(m.impact.x), y = Y(m.impact.y), r = 4 * k; c.strokeStyle = '#ffc53d'; c.lineWidth = 2 * k; c.beginPath(); c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); c.stroke(); }
      for (const q of m.tanks) {
        const x = X(q.x), y = Y(q.y) - 3 * k, r = (q.current ? 5 : 4) * k; c.fillStyle = TEAM_COLORS[q.team % 8]; c.strokeStyle = q.self ? '#ffffff' : '#050b18'; c.lineWidth = 1.5 * k; c.beginPath();
        // same shapes as the pennants on the field: squares and triangles
        if (q.team % 2) { c.moveTo(x - r, y + r); c.lineTo(x + r, y + r); c.lineTo(x, y - r); c.closePath(); } else c.rect(x - r, y - r, 2 * r, 2 * r);
        c.fill(); c.stroke();
      }
    };
    draw(); const i = setInterval(draw, 120); return () => clearInterval(i);
  }, []);
  const look = (e: PE<HTMLCanvasElement>) => { const m = battle()?.overview(), r = e.currentTarget.getBoundingClientRect(); if (m) battle()!.lookAt(((e.clientX - r.left) / r.width) * m.width, ((e.clientY - r.top) / r.height) * (m.height - TOP) + TOP); };
  return <div className="cut panel minimap p-1" data-hit><canvas ref={ref} role="img" aria-label={t('minimap')} title={t('minimap')} className="block w-full cursor-pointer touch-none" onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic events */ } look(e); }} onPointerMove={(e) => { if (e.buttons) look(e); }} /><p className="num flex justify-between px-1 text-xs font-bold leading-tight"><span className="text-steel">{t('distance')}</span><b ref={far} className="text-amber" /></p></div>;
}
