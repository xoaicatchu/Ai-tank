import { useEffect, useRef } from 'react';
import { art, tankPart } from '../game/art';
import { usePrefs } from '../store';

/** The workshop behind the menus, with the selected tank parked in the bay. */
export function HangarScene({ center = 0.5, scale = 1, tank = true }: { center?: number; scale?: number; tank?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const type = usePrefs((s) => s.tank), paint = usePrefs((s) => s.paints[s.tank]);
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!, bg = art('hangar');
    let raf = 0, last = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, dust = Array.from({ length: 46 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 0.5 + ((i * 7) % 10) / 9, v: 0.4 + ((i * 3) % 7) / 7 }));
    const frame = (now: number) => {
      if (now - last < 32) { raf = requestAnimationFrame(frame); return; }
      last = now; const t = now / 1000, k = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
      c.setTransform(k, 0, 0, k, 0, 0); c.imageSmoothingQuality = 'high';
      const q = Math.max(w / bg.width, h / bg.height) * 1.02, x0 = (w - bg.width * q) * (tank ? 1 - center : 0.5), y0 = (h - bg.height * q) * 0.8;
      c.drawImage(bg, x0, y0, bg.width * q, bg.height * q);
      if (tank) {
        const im = tankPart(type, 'hero', paint), H = h * 0.56 * scale, W = (H * im.width) / im.height, x = w * center, y = h * 0.86;
        // contact shadow under the tracks, then a mirrored glimpse in the polished floor
        for (const [a, b, o] of [[0.5, 0.075, 0.55], [0.4, 0.04, 0.8]]) { c.save(); c.translate(x - W * 0.05, y - H * 0.045); c.scale(W * a, H * b * 1.6); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${o})`); g.addColorStop(0.6, `rgba(0,0,0,${o * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }
        c.drawImage(im, x - W / 2, y - H + (still ? 0 : Math.sin(t * 15) * 0.35), W, H);
      }
      c.save(); c.globalCompositeOperation = 'lighter'; for (const d of dust) { const u = still ? 0 : t * 0.012 * d.v, x = ((d.x + u) % 1) * w, y = ((((d.y - u * 1.4) % 1) + 1) % 1) * h, a = 0.16 + 0.14 * Math.sin(t * d.v + d.x * 9); c.fillStyle = `rgba(255,214,150,${a})`; c.beginPath(); c.arc(x, y, d.s, 0, 7); c.fill(); } c.restore();
      if (!still) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const again = () => { if (still) { last = 0; raf = requestAnimationFrame(frame); } }; addEventListener('resize', again);
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', again); };
  }, [type, paint, center, scale, tank]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
