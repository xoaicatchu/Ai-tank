import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type PointerEvent as PE, type ReactNode, type RefObject } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { gunMul, shellMul, startLevel, TANKS, WEAPONS, type TankTypeId, type WeaponId, showdown } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { click } from '../../game/sound';
import { useHud, usePrefs, type Hud, type HudTank } from '../../store';
import { iconUrl } from '../icons';

/** Building blocks of the battle interface, for the console here and the thumb controls in Hud.tsx. This file imports nothing from either. */
export type Vars = CSSProperties & Record<`--${string}`, string | number>;
export const css = (v: Vars) => v;
/** Only the fields a part shows, so a charging power bar does not redraw the whole interface sixty times a second. */
export const usePick = <T,>(f: (s: Hud) => T) => useHud(useShallow(f));
/** For what changes with every frame (angle, fuel, force): `draw` writes to the page itself and React stays out of it. Both functions must depend on their argument alone. */
export function useLive<T>(pick: (s: Hud) => T, draw: (v: T) => void) {
  const f = useRef({ pick, draw }); f.current = { pick, draw };
  useLayoutEffect(() => { let was = f.current.pick(useHud.getState()); f.current.draw(was); return useHud.subscribe((s) => { const v = f.current.pick(s); if (!Object.is(v, was)) f.current.draw((was = v)); }); }, []);
}
/** A figure that follows the store without a render: <Live className="num" of={(s) => s.angle.toFixed(1)} /> */
export function Live({ of, className }: { of: (s: Hud) => string; className?: string }) {
  const ref = useRef<HTMLElement>(null); useLive(of, (v) => { ref.current!.textContent = v; });
  return <b ref={ref} className={className} />;
}
/** Shows the running force while the button is held; ends on the force in the store. */
/** The force to show while nothing runs: none in the own turn, after the shot the one it was fired with. */
export const resting = (s: Hud) => (s.myTurn || !s.last ? 0 : s.power);
export function useChargeText(ref: RefObject<HTMLElement | null>, charging: boolean) {
  useEffect(() => {
    if (!charging) return; let id = 0, was = '';
    const tick = () => { const v = battle()?.power.toFixed(0) ?? was; if (v !== was) ref.current!.textContent = was = v; id = requestAnimationFrame(tick); }; tick();
    return () => { cancelAnimationFrame(id); if (ref.current) ref.current.textContent = force(useHud.getState().power); };
  }, [charging]);
}
export const force = (p: number) => p.toFixed(p % 1 ? 1 : 0);

/** Key hint of the small steel buttons, only where there is a mouse and room for it. The console uses <kbd className="dk-kbd">. */
export const Key = ({ k }: { k: string }) => <kbd className="key">{k}</kbd>;
/** Rendered icon; the drawn sign stands in until its picture exists. */
export const Pic = ({ name, children }: { name: string; children: ReactNode }) => { const u = iconUrl(name); return u ? <img src={u} alt="" draggable={false} className="ico pic" /> : <>{children}</>; };

export const cap = (e: PE) => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ } };
/** Press and hold button that survives multi-touch. */
export function Hold({ down, up, className = 'cap', children, label, disabled }: { down: () => void; up: (at: number) => void; className?: string; children: ReactNode; label: string; disabled?: boolean }) {
  const [on, set] = useState(false), pid = useRef<number | null>(null);
  const end = (e: PE) => { if (pid.current !== e.pointerId) return; pid.current = null; set(false); up(e.timeStamp); };
  return <button type="button" aria-label={label} title={label} disabled={disabled} data-down={on} className={className} onPointerDown={(e) => { if (disabled || pid.current !== null) return; e.preventDefault(); pid.current = e.pointerId; cap(e); set(true); down(); }} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>{children}</button>;
}
/** Small steel key: sound, settings, flip, chat. */
export const Cap = ({ label, className = '', onClick, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => <button type="button" aria-label={label} title={label} {...p} className={`cap ${className}`} onClick={(e) => { click(); onClick?.(e); }} />;
/** What a direct hit of this shell does with everything bought; only battles without a server count upgrades. */
/** What stands behind the strength of a shell that comes down in several pieces: how many, and for a cluster the strength of each. */
export const salvo = (id: WeaponId, dmg: number) => {
  const w = WEAPONS[id]; if (w.count) return `x${w.count}`;
  for (const i of w.impact) {
    if (i.type === 'airstrike') return `x${i.bombs}`; if (i.type === 'meteor') return `x${i.count}`; if (i.type === 'storm') return '';
    if (i.type === 'scatter') { const c = i.childImpact[0]; return c.type === 'explode' ? `+${i.count}x${Math.round((c.damage * dmg) / w.damage)}` : ''; }
  }
  return '';
};
export const useDamage = (id: WeaponId, self: HudTank) => { const ups = usePrefs((s) => s.ups[self.type]), lv = usePrefs((s) => s.shells[id] ?? 0), mine = useHud((s) => s.kind === 'local' && s.mine[0] === self.id && self.level !== undefined); const late = useHud((s) => showdown(s.config?.stage, s.round)); return Math.round((mine ? grownDamage(id, self.type, ups?.lv ?? startLevel(self.type), lv) : WEAPONS[id].damage) * late); };
/** A direct hit with the gun and the shell improved this far: the same figure in the arsenal, after a battle and in it. */
export const grownDamage = (id: WeaponId, tank: TankTypeId, gun: number, level: number) => Math.round(WEAPONS[id].damage * gunMul(gun) * (TANKS[tank].might ?? 1) * shellMul(level));
