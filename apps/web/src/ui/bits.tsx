import { ITEM_PATHS, SKILL_PATHS, UI_PATHS } from '@tl/assets';
import type { ItemId, MapId, SkillId, TankTypeId, WeaponId } from '@tl/shared';
import { WEAPONS } from '@tl/shared';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { art, loadMap, mapReady, paintMap, sheet, wholeTank } from '../game/art';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { useApp, type Screen } from '../store';

export type IconName = keyof typeof UI_PATHS;
export const Icon = ({ n, d, className = 'icon' }: { n?: IconName; d?: string; className?: string }) => <svg viewBox="0 0 24 24" className={className} aria-hidden><path d={d ?? UI_PATHS[n!]} /></svg>;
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
