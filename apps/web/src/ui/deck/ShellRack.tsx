import './ShellRack.css';
import { memo, useEffect, useRef, useState } from 'react';
import { TANKS, WEAPONS, type WeaponId } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { click } from '../../game/sound';
import { useT } from '../../i18n';
import { useHud, type HudTank } from '../../store';
import { ShellIcon } from '../shells';
import { complain, useNote } from './Note';
import { salvo, useDamage, usePick } from './shared';
import { useTip } from './Tip';

const Burst = () => <svg viewBox="0 0 16 16" className="dk-shell-burst" aria-hidden><path d="M8 .5L9.9 4.200L13.8 2.200L12.2 6.200L15.8 8L12.2 9.800L13.8 13.800L9.9 11.800L8 15.500L6.1 11.800L2.2 13.800L3.8 9.800L.2 8L3.8 6.200L2.2 2.200L6.1 4.200Z" /></svg>;
const Lock = () => <svg viewBox="0 0 12 14" className="dk-shell-key" aria-hidden><path d="M3 6V4.200a3 3 0 0 1 6 0V6" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="1" y="6" width="10" height="7.5" rx="1.5" fill="currentColor" /></svg>;

// ---------------------------------------------------------------- rack
const left = (id: WeaponId, ammo: Partial<Record<WeaponId, number>>) => ammo[id] ?? WEAPONS[id].ammo;
const locked = (id: WeaponId, round: number, free: boolean) => !free && (WEAPONS[id].unlockRound ?? 0) > round;
/** One notch of the wheel: the next shell that can be fired, in the same order as Q and E (`cycle` in BattleScene). */
const step = (d: 1 | -1) => {
  const h = useHud.getState(), self = h.tanks.find((x) => x.id === h.self); if (!h.myTurn || !self) return;
  const own = TANKS[self.type].shells, n = own.length, i = own.indexOf(h.weapon);
  for (let k = 1; k < n; k++) { const id = own[(i + d * k + n * n) % n]; if (left(id, h.ammo) !== 0 && !locked(id, h.round, h.config?.mode === 'practice')) { click(); battle()?.select(id); return; } }
};
const shake = (e: Element) => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) e.animate([0, -4, 4, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 160); };

/** The shells this tank carries in the order of its gun, with the rounds left. The line above names the chosen one, or the one under the mouse. */
export const ShellRack = memo(function ShellRack({ self }: { self: HudTank }) {
  const { weapon, ammo, round, free, myTurn, fly } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, round: s.round, free: s.config?.mode === 'practice', myTurn: s.myTurn, fly: s.flying }));
  const { l, t } = useT(), tip = useTip(), roll = useRef(0), [over, setOver] = useState<WeaponId | null>(null), note = useNote((s) => (s.place === 'shells' ? s : null));
  const own = TANKS[self.type].shells, seen = over && own.includes(over) ? over : weapon, dmg = useDamage(seen, self), gun = WEAPONS[seen], none = left(seen, ammo) === 0, lock = locked(seen, round, free);
  const out = l({ vi: 'Hết đạn', en: 'No shells left' }), opens = (id: WeaponId) => l({ vi: `Mở ở vòng ${WEAPONS[id].unlockRound}`, en: `Opens in round ${WEAPONS[id].unlockRound}` });
  // chosen with Q, E or the wheel: name that shell, whatever the resting mouse is on
  useEffect(() => setOver(null), [myTurn, weapon]);
  return <section className="dk-shells" data-fly={fly || undefined} data-hit onPointerLeave={() => { setOver(null); roll.current = 0; }}
    onWheel={(e) => { roll.current += e.deltaY * (e.deltaMode ? 33 : 1); if (Math.abs(roll.current) < 50) return; const d = roll.current > 0 ? 1 : -1; roll.current = 0; setOver(null); step(d); }}>
    <div className="dk-shells-line"><kbd className="dk-kbd">Q</kbd>
      <p data-peek={seen !== weapon || undefined}>{note ? <b key={note.key} className="dk-shells-why" role="status">{note.text}</b>
        : <><b>{l(gun.name)}</b>{seen !== weapon && lock ? <span className="dk-shells-shut"><Lock />{t('round')} {gun.unlockRound}</span> : seen !== weapon && none ? <span className="dk-shells-shut">{l({ vi: 'Hết', en: 'Empty' })}</span>
          : <span aria-label={`${t('damage')} ${dmg} ${salvo(seen, dmg)}`}><Burst />{dmg}{salvo(seen, dmg) && <small>{salvo(seen, dmg)}</small>}</span>}</>}</p>
      <kbd className="dk-kbd">E</kbd></div>
    <div className="dk-shells-grid">{own.map((id) => {
      const w = WEAPONS[id], n = left(id, ammo), shut = locked(id, round, free), no = shut ? opens(id) : n === 0 ? out : '';
      const hint = tip({ title: l(w.name), text: l(w.desc), note: no || undefined });
      return <button key={id} type="button" className="dk-shell shell-btn" data-on={id === weapon} data-lock={shut || undefined} data-none={(!shut && n === 0) || undefined} disabled={n === 0 || shut} aria-pressed={id === weapon} aria-label={l(w.name)} {...hint}
        // only a mouse that really moves: tiles also slide under a resting one
        onPointerMove={(e) => { if (over !== id && (e.movementX || e.movementY)) setOver(id); }}
        // a disabled button gets no click, but it does get this
        onPointerDown={(e) => { if (no && e.button === 0) { shake(e.currentTarget); complain('shells', no); } }}
        onClick={() => { click(); if (myTurn) battle()?.select(id); }}>
        <ShellIcon id={id} className="dk-shell-pic" />
        {shut ? <span className="dk-shell-shut"><Lock />{t('round')} {w.unlockRound}</span> : n < 0 ? <svg viewBox="0 0 24 13" className="dk-shell-inf" aria-hidden><path d="M12 6.5C9.6 3.2 8 2 6.2 2A4.3 4.5 0 0 0 6.2 11C8 11 9.6 9.8 12 6.500S16 2 17.8 2A4.3 4.5 0 0 1 17.8 11C16 11 14.4 9.8 12 6.500Z" /></svg> : <span className="dk-shell-n num">{n}</span>}
      </button>;
    })}</div>
  </section>;
});
