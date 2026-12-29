import { ITEM_PATHS, SKILL_PATHS, UI_PATHS } from '@tl/assets';
import type { ItemId, MapId, SkillId, TankTypeId, WeaponId } from '@tl/shared';
import { WEAPONS } from '@tl/shared';
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { hasArt, loadNamed, art, loadMap, loadTank, tankReady, mapReady, sceneReady, loadScene, paintMap, sheet, wholeTank } from '../game/art';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { useApp, type Screen } from '../store';
import { iconUrl } from './icons';
import { Backdrop } from './Stage';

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
export const TankPic = ({ type, paint, w, flip, className }: { type: TankTypeId; paint: string; w: number; flip?: boolean; className?: string }) => { const ok = useLoaded(tankReady(type), () => loadTank(type), type); return <Paint w={w} h={w * 0.62} className={className} deps={[type, paint, w, flip, ok]} draw={(c) => { if (!ok) return; const im = wholeTank(type, paint), W = w, H = (W * im.height) / im.width; if (flip) { c.translate(w, 0); c.scale(-1, 1); } c.imageSmoothingQuality = 'high'; c.drawImage(shrink(im, im.width, im.height, W * 3), 0, (w * 0.62 - H) / 2, W, H); }} />; };
export const ShellPic = ({ id, w, className }: { id: WeaponId; w: number; className?: string }) => { const pic = `shell-${WEAPONS[id].projectile.visual}`, ok = useLoaded(hasArt(pic), () => loadNamed(pic), pic); return <Paint w={w} h={w * 0.7} className={className} deps={[id, w, ok]} draw={(c) => { if (!ok) return; const v = WEAPONS[id].projectile.visual, im = art(`shell-${v}`), k = (w / (v === 'nuke' ? 135 : v === 'heavy' || v === 'drill' ? 112 : 96)) * (160 / im.width); c.translate(w / 2, w * 0.35); c.rotate(-0.35); c.scale(k, k); c.imageSmoothingQuality = 'high'; c.drawImage(im, -im.width / 2, -im.height / 2); }} />; };

/** Drawn icons, with the shell render or the line icon while a picture is missing. */
const Drawn = ({ name, children }: { name: string; children: ReactNode }) => { const u = iconUrl(name); return u ? <img src={u} alt="" draggable={false} className="drawn" /> : <>{children}</>; };
export const WeaponPic = ({ id, fallback }: { id: WeaponId; fallback: ReactNode }) => <Drawn name={`icon-w-${id}`}>{fallback}</Drawn>;
export const ItemPic = ({ id }: { id: ItemId }) => <Drawn name={`icon-i-${id}`}><ItemIcon id={id} className="drawn fill-current" /></Drawn>;
export const SkillPic = ({ id }: { id: SkillId }) => <Drawn name={`icon-s-${id}`}><SkillIcon id={id} className="drawn fill-current" /></Drawn>;

/** Top line of every inner screen. */
export function Head({ title, back = 'home', onBack, children }: { title: string; back?: Screen; onBack?: () => void; children?: ReactNode }) {
  const go = useApp((s) => s.go), { t } = useT();
  return <header className="head"><Btn className="btn-back" aria-label={t('back')} title={t('back')} onClick={onBack ?? (() => go(back))}><Icon n="back" /></Btn><h1>{title}</h1><i className="head-line" aria-hidden />{children}</header>;
}
export function Page({ title, children, back = 'home', wide, map, foot, head }: { head?: ReactNode; map?: MapId | 'RANDOM'; title: string; children: ReactNode; back?: Screen; wide?: boolean; foot?: ReactNode }) {
  return <>{map && map !== 'RANDOM' ? <MapWall id={map} /> : <Backdrop kind={map ? 'key' : 'hangar'} dim />}<div className="screen page">
    <Head title={title} back={back}>{head}</Head>
    <main data-scroll className={wide ? 'wide' : ''}>{children}</main>{foot}
  </div></>;
}
export const Choice = <T extends string | number>({ value, options, onChange, disabled }: { value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) => <div className="seg" role="radiogroup">{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} disabled={disabled && v !== value} onClick={() => { if (!disabled) { click(); onChange(v); } }}>{l}</button>)}</div>;
export const Toggle = ({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) => <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => { click(); onChange(!on); }} className="switch"><i />{label}</button>;
export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="set-row"><div>{label}</div><div>{children}</div></div>;

/** True once the scenery of this map is here; starts fetching it when it is not. */
export const useMap = (id: MapId) => useLoaded(mapReady(id), () => loadMap(id), id);
/** The same for the full scenery, which only a large picture needs. Waits a moment, so that swiping past a map does not fetch it. */
export function useScene(id: MapId, on: boolean) { const [, set] = useState(0), ok = sceneReady(id); useEffect(() => { if (!on || ok) return; let live = true; const t = setTimeout(() => void loadScene(id).then(() => { if (live) set((n) => n + 1); }, () => {}), 220); return () => { live = false; clearTimeout(t); }; }, [id, on]); return on && ok; } // eslint-disable-line
/** Fetches pictures when they are first shown and draws again when they have arrived. */
function useLoaded(ok: boolean, load: () => Promise<void>, key: string) { const [, set] = useState(0); useEffect(() => { let on = true; if (!ok) void load().then(() => { if (on) set((n) => n + 1); }, () => {}); return () => { on = false; }; }, [key]); return ok; } // eslint-disable-line

/** The selected battlefield painted full screen behind a menu. */
export function MapWall({ id }: { id: MapId }) {
  const ref = useRef<HTMLCanvasElement>(null), ok = useMap(id);
  useEffect(() => {
    if (!ok) return; const cv = ref.current!, w = (cv.width = window.innerHeight > window.innerWidth ? 800 : 1280), h = (cv.height = Math.round((1280 * window.innerHeight) / window.innerWidth)), c = cv.getContext('2d')!;
    paintMap(c, id, w, h);
  }, [id, ok]);
  return <div className="stage stage-map" aria-hidden><canvas ref={ref} key={id} /><i className="veil" /></div>;
}
