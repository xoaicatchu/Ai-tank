import { drawTank, paintScene } from '@tl/assets';
import { useEffect, useRef } from 'react';
import { usePrefs } from '../store';

/** A sunny meadow behind the menus, with the selected tank idling on a little floating island. */
export function HangarScene({ center = 0.5, scale = 1, tank = true }: { center?: number; scale?: number; tank?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const type = usePrefs((s) => s.tank), paint = usePrefs((s) => s.paints[s.tank]);
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!;
    let raf = 0, w = 0, h = 0, k = 1, last = 0, bg: HTMLCanvasElement | null = null;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const puff = (g: CanvasRenderingContext2D, x: number, y: number, s: number) => { g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); for (const [a, b, r] of [[-1.5, 0.1, 0.6], [-0.7, -0.3, 0.85], [0.3, -0.45, 1], [1.2, -0.05, 0.72], [0, 0.25, 0.8]]) { g.moveTo(x + a * s + r * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, 7); } g.fill(); };
    const scenery = () => {
      bg = document.createElement('canvas'); bg.width = w * k; bg.height = h * k; const g = bg.getContext('2d')!; g.scale(k, k);
      for (let i = 0; i < 4; i++) { const o = document.createElement('canvas'), q = Math.max(w / 1500, h / 900); o.width = i ? 1500 : 1280; o.height = i ? 460 : 800; paintScene(o.getContext('2d')!, 'GREEN_VALLEY', i, o.width, o.height); if (i) g.drawImage(o, 0, h - 460 * q + (i - 1) * 26 * q, 1500 * q, 460 * q); else g.drawImage(o, 0, 0, w, h); }
    };
    const size = () => { k = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * k; cv.height = h * k; scenery(); };
    const island = (x: number, y: number, s: number) => {
      c.beginPath(); c.moveTo(x - 50 * s, y); c.bezierCurveTo(x - 46 * s, y + 16 * s, x - 22 * s, y + 13 * s, x - 14 * s, y + 24 * s); c.quadraticCurveTo(x, y + 34 * s, x + 12 * s, y + 23 * s); c.bezierCurveTo(x + 22 * s, y + 13 * s, x + 46 * s, y + 16 * s, x + 50 * s, y); c.closePath();
      const g = c.createLinearGradient(0, y, 0, y + 30 * s); g.addColorStop(0, '#e0a05c'); g.addColorStop(1, '#a9683a'); c.fillStyle = g; c.fill(); c.lineWidth = 1.8 * s; c.strokeStyle = '#5b3418'; c.lineJoin = 'round'; c.stroke();
      c.beginPath(); c.moveTo(x - 51 * s, y - 1 * s); for (let i = 0; i < 9; i++) c.arc(x + (-45.300 + i * 11.330) * s, y + 1.5 * s, 5.700 * s, Math.PI, 0, true); c.bezierCurveTo(x + 48 * s, y - 7 * s, x - 48 * s, y - 7 * s, x - 51 * s, y - 1 * s); c.closePath(); c.fillStyle = '#6cc63a'; c.fill(); c.strokeStyle = '#2f6b1c'; c.stroke();
      c.fillStyle = '#b9ec55'; c.beginPath(); c.ellipse(x - 4 * s, y - 3 * s, 40 * s, 1.700 * s, 0, 0, 7); c.fill();
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); if (now - last < 32) return; const t = still ? 0 : now / 1000; last = now;
      if (cv.clientWidth !== w || cv.clientHeight !== h) size();
      c.setTransform(k, 0, 0, k, 0, 0); c.drawImage(bg!, 0, 0, w, h);
      for (let i = 0; i < 4; i++) { const s = h * (0.04 + (i % 3) * 0.014), W = w + s * 6; puff(c, ((i * 0.29 * W + t * (5 + i * 2)) % W) - s * 3, h * (0.13 + (i % 3) * 0.11), s); }
      if (!tank) return;
      const s = ((h * 0.47) / 62) * scale, x = w * center, y = h * 0.74 + Math.sin(t * 1.2) * h * 0.008;
      island(x, y, s);
      c.save(); c.translate(x, y - 1.500 * s); c.scale(s, s); c.translate(0, Math.sin(t * 16) * 0.12); drawTank(c, type, paint, 16 + Math.sin(t * 0.7) * 12); c.restore();
    };
    size(); raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [type, paint, center, scale, tank]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
