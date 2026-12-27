import { drawTank } from '@tl/assets';
import { useEffect, useRef } from 'react';
import { usePrefs } from '../store';

/** Animated hangar behind the menus, with the selected tank on a lift under the work lights. */
export function HangarScene({ center = 0.5, scale = 1 }: { center?: number; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const type = usePrefs((s) => s.tank), paint = usePrefs((s) => s.paints[s.tank]);
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext('2d')!;
    let raf = 0, w = 0, h = 0, k = 1, last = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let bg: HTMLCanvasElement | null = null;
    const sparks: { x: number; y: number; vx: number; vy: number; a: number }[] = [];
    const wall = () => {
      bg = document.createElement('canvas'); bg.width = w * k; bg.height = h * k; const g = bg.getContext('2d')!; g.scale(k, k);
      const fl = h * 0.74;
      const q = g.createLinearGradient(0, 0, 0, fl); q.addColorStop(0, '#0a1223'); q.addColorStop(1, '#223a5c'); g.fillStyle = q; g.fillRect(0, 0, w, fl);
      // corrugated wall
      for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(255,255,255,.022)'; g.fillRect(x, 0, 7, fl); g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x + 13, 0, 3, fl); }
      // hangar door with the dusk behind it
      const dw = Math.min(w * 0.46, h * 1.25), dx = w * center - dw / 2, dy = h * 0.13;
      const sky = g.createLinearGradient(0, dy, 0, fl); sky.addColorStop(0, '#1e4a7a'); sky.addColorStop(0.55, '#e08a4a'); sky.addColorStop(1, '#ffd08a'); g.fillStyle = sky; g.fillRect(dx, dy, dw, fl - dy);
      g.fillStyle = '#4b3b52'; g.beginPath(); g.moveTo(dx, fl); for (let i = 0; i <= 24; i++) g.lineTo(dx + (dw * i) / 24, fl - h * (0.1 + 0.06 * Math.sin(i * 1.3) + 0.045 * Math.sin(i * 2.9 + 1))); g.lineTo(dx + dw, fl); g.fill();
      g.fillStyle = '#2a2638'; g.beginPath(); g.moveTo(dx, fl); for (let i = 0; i <= 30; i++) g.lineTo(dx + (dw * i) / 30, fl - h * (0.045 + 0.022 * Math.sin(i * 1.9 + 2) + 0.015 * Math.sin(i * 4.1))); g.lineTo(dx + dw, fl); g.fill();
      for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#1a2d4b' : '#203656'; g.fillRect(dx - 6, dy - 4 + i * h * 0.022, dw + 12, h * 0.022); }
      g.fillStyle = '#0d1830'; for (const x of [dx - 22, dx + dw]) g.fillRect(x, dy - 14, 22, fl - dy + 14); g.fillRect(dx - 22, dy - 22, dw + 44, 18);
      g.save(); g.beginPath(); g.rect(dx - 22, dy - 22, dw + 44, 18); g.clip(); for (let x = dx - 60; x < dx + dw + 60; x += 34) { g.beginPath(); g.moveTo(x, dy); g.lineTo(x + 17, dy); g.lineTo(x + 36, dy - 24); g.lineTo(x + 19, dy - 24); g.fillStyle = '#e8a11c'; g.fill(); } g.restore();
      // roof trusses
      g.strokeStyle = '#0a1326'; g.lineWidth = 8; for (let x = -40; x < w + 80; x += 130) { g.beginPath(); g.moveTo(x, h * 0.055); g.lineTo(x + 65, -10); g.lineTo(x + 130, h * 0.055); g.stroke(); } g.lineWidth = 11; g.beginPath(); g.moveTo(0, h * 0.06); g.lineTo(w, h * 0.06); g.stroke();
      // shelves, drums and shells along the wall
      for (const [sx, dir] of [[w * 0.03, 1], [w * 0.97, -1]] as const) { for (let r = 0; r < 3; r++) { g.fillStyle = '#0c1730'; g.fillRect(dir > 0 ? sx : sx - w * 0.13, fl - h * (0.12 + r * 0.13), w * 0.13, 6); for (let i = 0; i < 6; i++) { const x = sx + dir * (12 + i * w * 0.019), y = fl - h * (0.12 + r * 0.13); g.fillStyle = ['#8a5a22', '#48617e', '#7b3427', '#56683b'][(i + r) % 4]; g.fillRect(x - 5, y - h * 0.055, 10, h * 0.055); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x - 5, y - h * 0.055, 3, h * 0.055); } } }
      const fg = g.createLinearGradient(0, fl, 0, h); fg.addColorStop(0, '#2b3f5c'); fg.addColorStop(1, '#0a1222'); g.fillStyle = fg; g.fillRect(0, fl, w, h - fl);
      g.strokeStyle = 'rgba(5,10,22,.5)'; g.lineWidth = 2; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(w * center + i * w * 0.05, fl); g.lineTo(w * center + i * w * 0.17, h); g.stroke(); } for (const y of [0.05, 0.16, 0.4]) { g.beginPath(); g.moveTo(0, fl + (h - fl) * y); g.lineTo(w, fl + (h - fl) * y); g.stroke(); }
      const lg = g.createRadialGradient(w * center, fl + 10, 10, w * center, fl + 10, w * 0.35); lg.addColorStop(0, 'rgba(255,190,110,.38)'); lg.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = lg; g.fillRect(0, fl, w, h);
    };
    const size = () => { k = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * k; cv.height = h * k; wall(); };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame); if (now - last < 32) return; const t = still ? 0 : now / 1000, dt = Math.min(0.06, (now - last) / 1000); last = now;
      if (cv.clientWidth !== w || cv.clientHeight !== h) size();
      c.setTransform(k, 0, 0, k, 0, 0); c.drawImage(bg!, 0, 0, w, h);
      const fl = h * 0.74, cx = w * center;
      for (const [i, lx] of [cx - h * 0.42, cx + h * 0.42].entries()) { // swinging work lights
        const a = Math.sin(t * 0.8 + i * 2) * 0.035, L = h * 0.17; c.save(); c.translate(lx, h * 0.06); c.rotate(a); c.strokeStyle = '#0a1326'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, L); c.stroke();
        const g = c.createLinearGradient(0, L, 0, h * 0.72); g.addColorStop(0, 'rgba(255,225,160,.34)'); g.addColorStop(1, 'rgba(255,225,160,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(-16, L + 8); c.lineTo(16, L + 8); c.lineTo(h * 0.25, h * 0.72); c.lineTo(-h * 0.25, h * 0.72); c.fill();
        c.fillStyle = '#e8a11c'; c.beginPath(); c.moveTo(-22, L + 10); c.lineTo(-10, L - 6); c.lineTo(10, L - 6); c.lineTo(22, L + 10); c.fill(); c.fillStyle = '#fff4d0'; c.fillRect(-14, L + 9, 28, 4); c.restore();
      }
      const fy = h * 0.2, fx = w * (center > 0.5 ? 0.2 : 0.86); // extractor fan
      c.save(); c.translate(fx, fy); c.fillStyle = '#070e1c'; c.beginPath(); c.arc(0, 0, h * 0.075, 0, 7); c.fill(); c.rotate(t * 2.2); c.fillStyle = '#334d71'; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.ellipse(h * 0.034, 0, h * 0.034, h * 0.014, 0.4, 0, 7); c.fill(); } c.restore(); c.strokeStyle = '#16294a'; c.lineWidth = 7; c.beginPath(); c.arc(fx, fy, h * 0.075, 0, 7); c.stroke();
      // lift platform
      const s = ((h * 0.5) / 62) * scale, py = fl + h * 0.045; c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(cx, py + h * 0.055, 52 * s, h * 0.04, 0, 0, 7); c.fill();
      c.fillStyle = '#0e1a30'; c.beginPath(); c.ellipse(cx, py + h * 0.03, 47 * s, h * 0.045, 0, 0, 7); c.fill(); const pg = c.createLinearGradient(cx - 47 * s, 0, cx + 47 * s, 0); pg.addColorStop(0, '#2b4569'); pg.addColorStop(0.5, '#7893b5'); pg.addColorStop(1, '#2b4569'); c.fillStyle = pg; c.beginPath(); c.ellipse(cx, py, 47 * s, h * 0.042, 0, 0, 7); c.fill(); c.strokeStyle = '#ffb020'; c.lineWidth = 2.5; c.setLineDash([14, 10]); c.lineDashOffset = -t * 9; c.beginPath(); c.ellipse(cx, py, 43 * s, h * 0.036, 0, 0, 7); c.stroke(); c.setLineDash([]);
      c.save(); c.translate(cx, py + 3); c.scale(s, s); c.translate(0, Math.sin(t * 16) * 0.1); drawTank(c, type, paint, 14 + Math.sin(t * 0.55) * 10); c.restore();
      // welding in the corner
      const wx = w * (center > 0.5 ? 0.42 : 0.93), wy = fl - h * 0.02, on = !still && Math.sin(t * 0.9) > 0.1 && Math.sin(t * 13) > -0.6;
      if (on) { const g = c.createRadialGradient(wx, wy, 0, wx, wy, h * 0.22); g.addColorStop(0, 'rgba(190,230,255,.8)'); g.addColorStop(0.12, 'rgba(120,190,255,.3)'); g.addColorStop(1, 'rgba(120,190,255,0)'); c.fillStyle = g; c.fillRect(wx - h * 0.25, wy - h * 0.25, h * 0.5, h * 0.5); if (sparks.length < 60) for (let i = 0; i < 2; i++) sparks.push({ x: wx, y: wy, vx: (Math.random() - 0.5) * 190, vy: -Math.random() * 190, a: 1 }); }
      c.lineWidth = 1.6; for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.vy += 460 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a -= dt * 1.5; if (p.a <= 0) { sparks.splice(i, 1); continue; } c.strokeStyle = `rgba(255,${170 + p.a * 80},110,${p.a})`; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); c.stroke(); }
    };
    size(); raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [type, paint, center, scale]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
