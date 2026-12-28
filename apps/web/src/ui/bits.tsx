import { ITEM_PATHS, SKILL_PATHS } from '@tl/assets';
import type { ItemId, MapId, SkillId, TankTypeId, WeaponId } from '@tl/shared';
import { WEAPONS } from '@tl/shared';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { art, loadMap, mapReady, paintMap, sheet, wholeTank } from '../game/art';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { useApp, type Screen } from '../store';

const P = {
  fly: 'M1.500 11.500 22.500 2 17 21.500l-5.600-5.200-3.700 4.200-.4-6.300L17 7.500 5.300 13.200 1.500 11.500Z',
  gear: 'M10.300 2h3.400l.5 2.600 1.900.8 2.200-1.500 2.400 2.400-1.500 2.200.8 1.900 2.600.5v3.400l-2.600.5-.8 1.900 1.500 2.200-2.400 2.400-2.200-1.500-1.900.8-.5 2.600h-3.400l-.5-2.600-1.900-.8-2.200 1.500-2.400-2.400 1.500-2.200-.8-1.900L1.400 13.700v-3.400l2.600-.5.8-1.900-1.500-2.200 2.400-2.400 2.200 1.500 1.900-.8.5-2.600ZM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7Z',
  soundOn: 'M3 9v6h4l6 5V4L7 9H3Zm12.500-.500v7a4.500 4.500 0 0 0 0-7Zm0-4.300v2.300a6.500 6.500 0 0 1 0 11v2.300a8.700 8.700 0 0 0 0-15.600Z', soundOff: 'M3 9v6h4l6 5V4L7 9H3Zm18.500.900-1.400-1.400-2.100 2.100-2.100-2.100-1.400 1.400 2.100 2.100-2.100 2.100 1.400 1.400 2.100-2.100 2.100 2.100 1.400-1.400-2.100-2.100 2.100-2.100Z',
  left: 'M16 3v18L5 12 16 3Z', right: 'M8 3v18l11-9L8 3Z', up: 'M3 16h18L12 5 3 16Z', down: 'M3 8h18l-9 11L3 8Z', flip: 'M8 4 2 9.500 8 15v-4h7V8H8V4Zm8 5v4H9v3h7v4l6-5.500L16 9Z',
  target: 'M11 1h2v3.100A8 8 0 0 1 19.900 11H23v2h-3.100A8 8 0 0 1 13 19.900V23h-2v-3.100A8 8 0 0 1 4.100 13H1v-2h3.100A8 8 0 0 1 11 4.100V1Zm1 5.200a5.800 5.800 0 1 0 0 11.600 5.800 5.800 0 0 0 0-11.600ZM12 9.500a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5Z',
  chat: 'M3 3h18v13H11l-5 5v-5H3V3Zm4 4v2h10V7H7Zm0 4v2h7v-2H7Z', bag: 'M8 6V4a4 4 0 0 1 8 0v2h4v15H4V6h4Zm2 0h4V4a2 2 0 0 0-4 0v2Zm-3 6v3h10v-3H7Z', full: 'M3 3h7v2.500H5.500V10H3V3Zm11 0h7v7h-2.500V5.500H14V3ZM3 14h2.500v4.500H10V21H3v-7Zm15.500 0H21v7h-7v-2.500h4.500V14Z', close: 'M5 3 3 5l7 7-7 7 2 2 7-7 7 7 2-2-7-7 7-7-2-2-7 7-7-7Z', crown: 'M2 7l5 4 5-7 5 7 5-4-2 12H4L2 7Z', lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10h2Zm2.500 0h5V7a2.500 2.500 0 0 0-5 0v3Z', back: 'M14 4 5 12l9 8v-5h6V9h-6V4Z', skip: 'M3 4l9 8-9 8V4Zm9 0 7 6.200V4h3v16h-3v-6.200L12 20V4Z',
  frozen: 'M11 1h2v4l2.500-2 1.200 1.600L13 7.500v2.800l2.400-1.400.7-4.400 2 .3-.5 3.100L21 6l1 1.700-3.400 2 2.900 1.200-.7 1.900-4.200-1.600-2.400 1.400 2.400 1.400 4.200-1.600.7 1.900-2.900 1.200 3.400 2L21 19.200l-3.400-2 .5 3.100-2 .3-.7-4.400-2.400-1.400v2.800l3.700 2.900-1.200 1.600L13 20v3h-2v-3l-2.500 2-1.200-1.600 3.700-2.900v-2.800l-2.400 1.400-.7 4.400-2-.3.5-3.100L3 19.200 2 17.500l3.400-2-2.900-1.200.7-1.900 4.200 1.600L9.800 12.600 7.400 11.200 3.200 12.800l-.7-1.900 2.900-1.200L2 7.700 3 6l3.400 2-.5-3.100 2-.3.7 4.400L11 10.400V7.500L7.300 4.600 8.500 3 11 5V1Z', emp: 'M13.500 1.500 5 13h5l-1.500 9.500L18.500 10h-5.300l.3-8.500Z',
};
export type IconName = keyof typeof P;
export const Icon = ({ n, d, className = 'icon' }: { n?: IconName; d?: string; className?: string }) => <svg viewBox="0 0 24 24" className={className} aria-hidden><path d={d ?? P[n!]} /></svg>;
export const ItemIcon = ({ id, className }: { id: ItemId; className?: string }) => <Icon d={ITEM_PATHS[id]} className={className} />;
export const SkillIcon = ({ id, className }: { id: SkillId; className?: string }) => <Icon d={SKILL_PATHS[id]} className={className} />;

export function Btn({ onClick, className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" {...p} className={`btn ${className}`} onClick={(e) => { click(); onClick?.(e); }} />; }

export function Paint({ w, h, draw, deps, className }: { w: number; h: number; draw: (c: CanvasRenderingContext2D) => void; deps: unknown[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current!, k = Math.min(3, window.devicePixelRatio || 1); c.width = w * k; c.height = h * k; const x = c.getContext('2d')!; x.scale(k, k); draw(x); }, deps); // eslint-disable-line
  return <canvas ref={ref} className={className} style={{ width: w, height: h }} />;
}
/** Draws a large picture small in halving steps, so that thin parts such as aerials survive. */
function shrink(src: CanvasImageSource, sw: number, sh: number, w: number) { while (sw > w * 2) { const from = src, a = sw, b = sh; sw = Math.ceil(sw / 2); sh = Math.ceil(sh / 2); const to = sheet(sw, sh, (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, a, b, 0, 0, sw, sh); }); src = to; } return src; }
export const TankPic = ({ type, paint, w, flip, className }: { type: TankTypeId; paint: string; w: number; flip?: boolean; className?: string }) => <Paint w={w} h={w * 0.62} className={className} deps={[type, paint, w, flip]} draw={(c) => { const im = wholeTank(type, paint), W = w, H = (W * im.height) / im.width; if (flip) { c.translate(w, 0); c.scale(-1, 1); } c.imageSmoothingQuality = 'high'; c.drawImage(shrink(im, im.width, im.height, W * 3), 0, (w * 0.62 - H) / 2, W, H); }} />;
export const ShellPic = ({ id, w, className }: { id: WeaponId; w: number; className?: string }) => <Paint w={w} h={w * 0.7} className={className} deps={[id, w]} draw={(c) => { const v = WEAPONS[id].projectile.visual, im = art(`shell-${v}`), k = (w / (v === 'nuke' ? 135 : v === 'heavy' || v === 'drill' ? 112 : 96)); c.translate(w / 2, w * 0.35); c.rotate(-0.35); c.scale(k, k); c.imageSmoothingQuality = 'high'; c.drawImage(im, -im.width / 2, -im.height / 2); }} />;

export function Page({ title, children, back = 'home', wide, map }: { map?: MapId | 'RANDOM'; title: string; children: ReactNode; back?: Screen; wide?: boolean }) {
  const go = useApp((s) => s.go), { t } = useT();
  return <>{map && map !== 'RANDOM' && <MapWall id={map} />}<div className={`screen flex flex-col ${map && map !== 'RANDOM' ? '' : 'bg-[linear-gradient(180deg,#0b1324d9_0%,#0b1324b3_55%,#0b132466_100%)]'}`}>
    <header className="mb-2 flex flex-none items-center gap-3"><Btn className="btn-ghost" onClick={() => go(back)}><Icon n="back" />{t('back')}</Btn><h1 className="stencil title text-2xl leading-none sm:text-3xl">{title}</h1></header>
    <main data-scroll className={`mx-auto min-h-0 w-full flex-1 overflow-y-auto ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}>{children}</main>
  </div></>;
}
export const Choice = <T extends string | number>({ value, options, onChange, disabled }: { value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) => <div className="flex flex-wrap gap-1.5" role="radiogroup">{options.map(([v, l]) => <Btn key={v} role="radio" aria-checked={v === value} disabled={disabled && v !== value} className={v === value ? 'btn-on' : 'btn-ghost'} onClick={() => !disabled && onChange(v)}>{l}</Btn>)}</div>;
export const Toggle = ({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) => <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => { click(); onChange(!on); }} className="flex min-h-10 items-center gap-2.5 text-left font-semibold disabled:opacity-70"><span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${on ? 'bg-[#5fd03a]' : 'bg-[#070d1a]'}`} style={{ boxShadow: 'inset 0 0 0 1px #070d1a' }}><span className={`absolute top-[3px] h-[22px] w-[22px] rounded-full bg-chalk transition-[left] ${on ? 'left-[23px]' : 'left-[3px]'}`} /></span>{label}</button>;
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="grid items-center gap-x-4 gap-y-1 py-1.5 grid-cols-[96px_1fr] sm:grid-cols-[170px_1fr]"><div className="font-semibold text-steel">{label}</div><div>{children}</div></div>;

/** True once the scenery of this map is here; starts fetching it when it is not. */
export function useMap(id: MapId) { const [, set] = useState(0), ok = mapReady(id); useEffect(() => { let on = true; if (!mapReady(id)) void loadMap(id).then(() => { if (on) set((n) => n + 1); }, () => {}); return () => { on = false; }; }, [id]); return ok; }

/** The selected battlefield painted full screen behind a menu. */
export function MapWall({ id }: { id: MapId }) {
  const ref = useRef<HTMLCanvasElement>(null), ok = useMap(id);
  useEffect(() => {
    if (!ok) return; const cv = ref.current!, w = (cv.width = 1280), h = (cv.height = Math.round((1280 * window.innerHeight) / window.innerWidth)), c = cv.getContext('2d')!;
    paintMap(c, id, w, h);
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(8,14,28,.82)'); g.addColorStop(0.5, 'rgba(8,14,28,.6)'); g.addColorStop(1, 'rgba(8,14,28,.25)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  }, [id, ok]);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
