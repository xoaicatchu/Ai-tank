import './Tip.css';
import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import { create } from 'zustand';
import { useHud } from '../../store';

export interface TipBody { title: string; text: string; /** its key */ k?: string; /** a figure worth knowing, such as the damage; without a `why` key beside it, it is read as one */ note?: string; /** why it cannot be used now; shown with a red sign */ why?: string; color?: string }
type Open = { body: TipBody; at: HTMLElement };
const useOpen = create<{ tip: Open | null }>(() => ({ tip: null }));
/** ms: before the first hint; how long it outlives the mouse, so that going from one tile to the next swaps the words without a blink */
const WAIT = 250, GRACE = 90;
let timer = 0, mx = -1, my = -1; // -1: the mouse has not moved since the battle began
/** a tile that slid under a resting mouse; its hint waits until the mouse really moves */
let still: Open | null = null;
const hide = () => { clearTimeout(timer); still = null; if (useOpen.getState().tip) useOpen.setState({ tip: null }); };
const show = (tip: Open) => { clearTimeout(timer); still = null; timer = window.setTimeout(() => { if (tip.at.isConnected) useOpen.setState({ tip }); }, useOpen.getState().tip ? 0 : WAIT); };
const leave = () => { clearTimeout(timer); still = null; if (useOpen.getState().tip) timer = window.setTimeout(hide, GRACE); };
/** The hint of a skill, a shell, the fire button, the fuel: <button {...tip({ title, text })}>. Works on disabled buttons too. The button itself is not drawn again when the hint opens.
 *  Pressing anything closes it; the window hears that too, so a part may put its own onPointerDown over this one. */
export const useTip = () => tip;
const tip = (body: TipBody) => ({
  onPointerEnter: (e: React.PointerEvent<HTMLElement>) => { if (e.pointerType === 'touch' || e.buttons) return; const o = { body, at: e.currentTarget }; if (mx < 0 || (e.clientX === mx && e.clientY === my)) still = o; else show(o); }, onPointerLeave: leave, onPointerDown: hide,
  // the keyboard's focus shows it too, a click does not
  onFocus: (e: React.FocusEvent<HTMLElement>) => { if (e.currentTarget.matches(':focus-visible')) show({ body, at: e.currentTarget }); }, onBlur: leave,
});
/** One for the whole console. It stands on the upper edge of the console, over the middle of its tile, so it hides neither that tile nor its neighbours, and never leaves the screen. */
export const TipLayer = memo(function TipLayer() {
  const open = useOpen((s) => s.tip), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = ref.current; if (!open || !e) return;
    const { at } = open, deck = at.closest<HTMLElement>('.deck'), k = (deck && parseFloat(getComputedStyle(deck).getPropertyValue('--dk-k'))) || 1;
    e.style.zoom = `${k}`; // the console is zoomed as well; from here on everything is in its px
    const r = at.getBoundingClientRect(), w = e.getBoundingClientRect().width / k, wide = innerWidth / k, mid = (r.left + r.width / 2) / k, x = Math.max(10, Math.min(wide - w - 10, mid - w / 2));
    e.style.left = `${x}px`; e.style.bottom = `${(innerHeight - (deck ?? at).getBoundingClientRect().top) / k + 20}px`;
    e.style.setProperty('--x', `${Math.max(28, Math.min(w - 30, mid - x))}px`);
    at.setAttribute('aria-describedby', 'dk-tip'); return () => at.removeAttribute('aria-describedby');
  }, [open]);
  useEffect(() => {
    mx = my = -1;
    const move = (e: PointerEvent) => { if (still && (e.clientX !== mx || e.clientY !== my)) show(still); mx = e.clientX; my = e.clientY; }, key = (e: KeyboardEvent) => { if (!e.repeat) hide(); };
    // the turn ends or the force runs: the console moves or needs the eye for something else
    const off = useHud.subscribe((s, was) => { if (s.myTurn !== was.myTurn || s.charging !== was.charging) hide(); });
    addEventListener('pointermove', move, true); addEventListener('pointerdown', hide, true); addEventListener('keydown', key, true); addEventListener('resize', hide); addEventListener('blur', hide);
    return () => { off(); hide(); removeEventListener('pointermove', move, true); removeEventListener('pointerdown', hide, true); removeEventListener('keydown', key, true); removeEventListener('resize', hide); removeEventListener('blur', hide); };
  }, []);
  if (!open) return null;
  const b = open.body, two = 'why' in b, note = two ? b.note : undefined, why = two ? b.why : b.note;
  return <div ref={ref} id="dk-tip" role="tooltip" className="dk-tip">
    <p><strong>{b.title}</strong>{b.k && <kbd className="dk-kbd">{b.k}</kbd>}</p><span>{b.text}</span>{note && <em>{note}</em>}
    {why && <em><svg viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="7" /><path d="M4.6 8h6.8" /></svg>{why}</em>}
    <svg className="dk-tip-beak" viewBox="0 0 28 18" aria-hidden><path d="M3.6 .3H24.4L26 3.6 14 14.6 2 3.6Z" className="f" /><path d="M2 3.6 14 14.6 26 3.6" className="o" /><path d="M2.8 1.5 14 11.75 25.2 1.5" className="i" /></svg>
  </div>;
});
