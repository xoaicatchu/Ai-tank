import { useEffect, useRef } from 'react';
import type { MapId } from '@tl/shared';
import { loadMap, paintMap, sheet, wholeTank } from '../game/art';
import { usePrefs } from '../store';

/** The green valley behind the main menus, with the selected tank parked on a grassy rise. A still picture: nothing runs while you read a menu. */
export function MenuScene({ center = 0.5, scale = 1, tank = true, map = 'GREEN_VALLEY' }: { center?: number; scale?: number; tank?: boolean; map?: MapId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const type = usePrefs((s) => s.tank), paint = usePrefs((s) => s.paints[s.tank]);
  useEffect(() => {
    let on = true;
    const draw = () => {
      const cv = ref.current; if (!on || !cv) return;
      const k = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
      cv.width = Math.round(w * k); cv.height = Math.round(h * k); const c = cv.getContext('2d')!; c.imageSmoothingQuality = 'high';
      const W = Math.min(1600, cv.width), H = Math.round((W * h) / w); c.drawImage(sheet(W, H, (q) => paintMap(q, map, W, H)), 0, 0, cv.width, cv.height); c.scale(k, k);
      const y = h * 0.86, hill = (d: number, f: string) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, y + d + Math.sin((x / w - center) * 5) ** 2 * h * 0.05); c.lineTo(w, h); c.fill(); };
      hill(-3, '#1c2a16'); hill(0, '#acdf58'); hill(6, '#76bc34'); hill(h * 0.05, '#4c8e26');
      if (tank) { const im = wholeTank(type, paint), T = h * 0.5 * scale, U = (T * im.width) / im.height; c.fillStyle = '#1c2a1655'; c.beginPath(); c.ellipse(w * center - U * 0.03, y + 4, U * 0.42, T * 0.06, 0, 0, 7); c.fill(); c.drawImage(im, w * center - U / 2, y - T + 6, U, T); }
    };
    void loadMap(map).then(draw, () => {}); addEventListener('resize', draw);
    return () => { on = false; removeEventListener('resize', draw); };
  }, [type, paint, center, scale, tank, map]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full bg-[#5aa6e2]" aria-hidden />;
}
