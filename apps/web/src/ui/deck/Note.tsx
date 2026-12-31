import './Note.css';
import { memo, useEffect } from 'react';
import { create } from 'zustand';
import { ITEMS } from '@tl/shared';
import { useT } from '../../i18n';
import { useHud, type Hud } from '../../store';
import { Icon } from '../bits';

/** Why something did not work, said next to the part it belongs to: `complain('perks', 'Máu đang đầy')`. Gone after 1.6 s. A new one replaces the old one, so messages never pile up. */
export type Place = 'perks' | 'shells' | 'middle';
export const useNote = create<{ place: Place | null; text: string; key: number }>(() => ({ place: null, text: '', key: 0 }));
let timer = 0;
export const complain = (place: Place, text: string) => { clearTimeout(timer); useNote.setState((s) => ({ place, text, key: s.key + 1 })); timer = window.setTimeout(() => useNote.setState({ place: null }), 1600); };
const drop = (place?: Place) => { const n = useNote.getState(); if (n.place && (!place || n.place === place)) { clearTimeout(timer); useNote.setState({ place: null }); } };
/** The line above the force ruler: what to do while charging, picking a spot or flying, or why something did not work. That comes first; the advice returns after it. */
export const Note = memo(function Note() {
  const text = useNote((s) => (s.place === 'middle' ? s.text : '')), key = useNote((s) => s.key), { l, t } = useT();
  const now = useHud((s) => (!s.myTurn ? null : s.charging ? 'charge' : s.placing ? 'place' : s.teleporting ? 'jump' : s.flying ? 'fly' : s.armed ? 'load' : null)), armed = useHud((s) => s.armed);
  const esc = <><kbd className="dk-kbd">Esc</kbd>{l({ vi: 'để huỷ', en: 'to cancel' })}</>;
  // whatever does work, by mouse or by key, takes the old complaint away
  useEffect(() => useHud.subscribe((s, was) => {
    if (s.weapon !== was.weapon) drop('shells');
    if (s.items !== was.items || s.itemUsed !== was.itemUsed || s.flying !== was.flying || s.teleporting !== was.teleporting || s.armed !== was.armed || s.placing !== was.placing) drop('perks');
    if (s.charging !== was.charging || s.myTurn !== was.myTurn) drop();
  }), []);
  return <div className="dk-note" aria-live="polite">{text ? <p key={key} className="bad"><svg viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="7" /><path d="M8 4.3v4.2M8 11.4v.1" /></svg>{text}</p>
    : now && <p key={now} className={now}>{now === 'charge' ? <>{l({ vi: 'Nhả để bắn,', en: 'Let go to fire,' })}{esc}</>
      : now === 'fly' ? <><Icon n="fly" />{l({ vi: 'Ngắm rồi bắn: xe bay tới chỗ rơi', en: 'Aim and fire: the tank flies to the landing spot' })}</>
      : now === 'load' ? armed && <><Icon n="target" />{l(ITEMS[armed].name)}: {t('loadedHint')}</>
      : <><Icon n="target" />{now === 'jump' ? l({ vi: 'Bấm chỗ muốn tới,', en: 'Click where to go,' }) : l({ vi: 'Bấm chỗ đặt mục tiêu,', en: 'Click where to put the target,' })}{esc}</>}</p>}</div>;
});
