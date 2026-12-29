import './tokens.css';
import './Deck.css';
import './Top.css';
import { memo, useLayoutEffect, useRef } from 'react';
import type { HudTank } from '../../store';
import { Angle } from './Angle';
import { Drive } from './Drive';
import { FireKey } from './FireKey';
import { Force } from './Force';
import { Guide } from './Guide';
import { Note } from './Note';
import { Perks } from './Perks';
import { ShellRack } from './ShellRack';
import { TipLayer } from './Tip';

/** How much larger or smaller than on a 1366 x 768 screen. */
export const scale = () => Math.max(0.72, Math.min(1.38, innerWidth / 1366, innerHeight / 768));
/** Writes that measure on .hud as --dk-k, before the first picture and whenever the window changes. Console, guide, hints (.dk-*) and the upper frame (Top.css) all take their zoom from there. */
const useScale = () => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hud = ref.current!.closest<HTMLElement>('.hud'); if (!hud) return;
    const put = () => hud.style.setProperty('--dk-k', `${scale()}`); put(); addEventListener('resize', put);
    return () => { removeEventListener('resize', put); hud.style.removeProperty('--dk-k'); };
  }, []);
  return ref;
};
/** Mouse and keyboard, from left to right: skills, angle with the drive keys under it, force, fire, shells.
 *  Only puts the parts together. It reads nothing from the store, so it is drawn again only when the tank or the turn changes. */
export const Deck = memo(function Deck({ self, dock }: { self: HudTank; dock: string }) {
  const ref = useScale();
  return <>
    <div ref={ref} className={`dk-floor ${dock}`} aria-hidden />
    <div className={`hud-bc deck ${dock}`} data-hit>
      <Perks self={self} />
      <Angle />
      <Drive />
      <Note />
      <Force />
      <FireKey />
      <ShellRack self={self} />
    </div>
    <TipLayer /><Guide />
  </>;
});
