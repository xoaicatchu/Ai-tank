import { useEffect, useRef, useState } from 'react';
import type { TankTypeId } from '@tl/shared';
import { heroTank, loadHero } from '../game/art';
import { usePrefs } from '../store';

/** Large pictures of the menus. A picture that is not there yet is simply left out. */
const urls = Object.fromEntries(Object.entries(import.meta.glob(['../art/key-*.webp', '../art/ui-*.webp'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));
export const pic = (name: string): string | undefined => urls[name];
const UPRIGHT = '(orientation: portrait)';
/** The battlefield, wide or upright; the browser fetches only the one that fits the screen. */
export const KeyArt = ({ className }: { className?: string }) => <picture><source media={UPRIGHT} srcSet={pic('key-home-tall')} /><img src={pic('key-home')} alt="" aria-hidden draggable={false} className={className} /></picture>;
/** What the first screen shows; the boot screen waits for these so that home never appears half painted. */
export const loadMenu = () => Promise.all([loadHero(usePrefs.getState().tank).catch(() => {}), ...[matchMedia(UPRIGHT).matches ? 'key-home-tall' : 'key-home', 'ui-logo', 'ui-emblem'].map(async (n) => { const u = urls[n]; if (!u) return; const i = new Image(); i.src = u; await i.decode().catch(() => {}); })]);

/** The chosen tank on the empty spot of the picture (art/keyart.py leaves its shadow there). */
const MyTank = () => { const type = usePrefs((s) => s.tank), paint = usePrefs((s) => s.paints[s.tank]); return <div className="key-tank"><HeroPic key={type} type={type} paint={paint} /></div>; };

const SPARKS = Array.from({ length: 16 }, (_, i) => { const r = (k: number) => { const v = Math.sin(i * 91.7 + k * 47.3) * 9871; return v - Math.floor(v); }; return { left: `${r(1) * 100}%`, bottom: `${-6 + r(2) * 40}%`, width: 2 + r(3) * 3, height: 2 + r(3) * 3, animationDuration: `${7 + r(4) * 9}s`, animationDelay: `${-r(5) * 16}s`, ['--x' as string]: `${8 + r(6) * 22}vw`, ['--o' as string]: 0.5 + r(7) * 0.5 }; });
/** Full-screen art behind a menu. `key`: the battlefield, slowly drifting; `hangar`: the empty service bay. */
export function Backdrop({ kind = 'key', dim }: { kind?: 'key' | 'hangar'; dim?: boolean }) {
  return <div className={`stage stage-${kind}`} aria-hidden>
    {kind === 'key' ? (dim ? <KeyArt /> : <div className="key-box burns"><KeyArt /><MyTank /></div>) : <img src={pic('ui-hangar')} alt="" draggable={false} />}
    {kind === 'key' && !dim && <><i className="gunfire" /><div className="sparks">{SPARKS.map((s, i) => <i key={i} style={s} />)}</div></>}
    <i className={dim ? 'veil' : 'scrim'} />
  </div>;
}

/** The 3/4 portrait of a tank in the player's colour. Keeps the last picture up while the next one loads. */
export function HeroPic({ type, paint, className = '' }: { type: TankTypeId; paint: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), [ok, set] = useState(false);
  useEffect(() => {
    let on = true;
    void loadHero(type).then(() => { const cv = ref.current; if (!on || !cv) return; const im = heroTank(type, paint); cv.width = im.width; cv.height = im.height; cv.getContext('2d')!.drawImage(im, 0, 0); set(true); }, () => {});
    return () => { on = false; };
  }, [type, paint]);
  return <canvas ref={ref} aria-hidden className={`hero-pic ${ok ? 'on' : ''} ${className}`} />;
}

const RANKS = [1200, 1450, 1700, 2000];
export const rankIndex = (elo: number) => RANKS.filter((r) => elo >= r).length;
/** How far a player is inside the present rank, and what is missing to the next one. */
export function rankPart(elo: number) { const i = rankIndex(elo), lo = i ? RANKS[i - 1] : 800, hi = RANKS[i]; return hi ? { part: Math.max(0, Math.min(1, (elo - lo) / (hi - lo))), left: hi - elo, next: hi } : { part: 1, left: 0, next: 0 }; }
const METAL = [['#e0a578', '#6e3d1d'], ['#eef3f8', '#69798a'], ['#ffe39a', '#a86410'], ['#b9ecff', '#2c6f9c'], ['#ffd1a1', '#b3261e']];
/** Shoulder badge: chevrons for the ranks, stars for the officers. */
export function RankBadge({ elo, className = '' }: { elo: number; className?: string }) {
  const i = rankIndex(elo), [a, b] = METAL[i], id = `rk${i}`, star = (x: number, y: number, r: number) => Array.from({ length: 10 }, (_, k) => { const q = k % 2 ? r * 0.44 : r, t = (k * Math.PI) / 5 - Math.PI / 2; return `${(x + q * Math.cos(t)).toFixed(1)},${(y + q * Math.sin(t)).toFixed(1)}`; }).join(' ');
  return <svg viewBox="0 0 64 72" className={className} aria-hidden><defs><linearGradient id={id} x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".28" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient><linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#38424f" /><stop offset="1" stopColor="#0c1016" /></linearGradient></defs>
    <path d="M32 1.500 60 11v27c0 15-11 25.500-28 32C15 63.500 4 53 4 38V11L32 1.500Z" fill={`url(#${id})`} /><path d="M32 7 55 14.700V38c0 12-8.700 20.700-23 26.400C17.700 58.700 9 50 9 38V14.700L32 7Z" fill="#0008" /><path d="M32 8.700 53.500 16v22c0 11.200-8.200 19.300-21.500 24.700C18.700 57.300 10.500 49.200 10.500 38V16L32 8.700Z" fill={`url(#${id}d)`} />
    {i < 2 ? [0, 1, 2].slice(0, i ? 3 : 1).map((k) => <path key={k} d={`M17 ${(i ? 32 : 40) + k * 9} 32 ${(i ? 21 : 29) + k * 9}l15 11v6.500L32 ${(i ? 27.500 : 35.500) + k * 9} 17 ${(i ? 38.500 : 46.500) + k * 9}Z`} fill={`url(#${id})`} />)
      : <>{(i === 2 ? [[32, 30, 13]] : i === 3 ? [[23, 27, 9], [41, 27, 9]] : [[32, 23, 9.500], [21.500, 36, 8], [42.500, 36, 8]]).map(([x, y, r]) => <polygon key={x} points={star(x, y, r)} fill={`url(#${id})`} />)}<path d="M18 45 32 53l14-8v5L32 58.500 18 50Z" fill={`url(#${id})`} /></>}
  </svg>;
}
