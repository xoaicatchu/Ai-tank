import './tokens.css';
import './Deck.css';
import './Top.css';
import { memo, useSyncExternalStore } from 'react';
import type { HudTank } from '../../store';
import { Angle } from './Angle';
import { Drive } from './Drive';
import { FireKey } from './FireKey';
import { Force } from './Force';
import { Guide } from './Guide';
import { Note } from './Note';
import { Perks } from './Perks';
import { css } from './shared';
import { ShellRack } from './ShellRack';
import { TipLayer } from './Tip';

/** How much larger or smaller than on a 1366 x 768 screen. */
const scale = () => Math.max(0.72, Math.min(1.38, innerWidth / 1366, innerHeight / 768));
const watch = (f: () => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };
/** Mouse and keyboard, from left to right: skills, angle with the drive keys under it, force, fire, shells.
 *  Only puts the parts together. It reads nothing from the store, so it is drawn again only when the tank, the turn or the window changes. */
export const Deck = memo(function Deck({ self, dock }: { self: HudTank; dock: string }) {
  const k = css({ '--dk-k': useSyncExternalStore(watch, scale) });
  return <>
    <div className={`dk-floor ${dock}`} style={k} aria-hidden />
    <div className={`hud-bc deck ${dock}`} style={k} data-hit>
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
