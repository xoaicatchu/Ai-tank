import './ShellRack.css';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { TANKS, WEAPONS, type WeaponId } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { click } from '../../game/sound';
import { useT } from '../../i18n';
import { useHud, type HudTank } from '../../store';
import { complain, useNote } from './Note';
import { useDamage, usePick } from './shared';
import { useTip } from './Tip';

// ---------------------------------------------------------------- pictures
// 48 x 48, ink line of 2.4, two flat tones, light from the left. Every shell has an outline of its own, so it is known without its colour.
const INK = '#0b1018';
/** one inked part: `d` its outline and light tone, `s` the area in shade (inside the outline) */
const P = ({ d, f, s, k }: { d: string; f: string; s?: string; k?: string }) => <><path d={d} fill={f} />{s && <path d={s} fill={k ?? INK} opacity={k ? 1 : 0.24} />}<path d={d} fill="none" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" /></>;
const tilt = (deg: number, c: ReactNode) => <g transform={`rotate(${deg} 24 24)`}>{c}</g>;
const DART = <><P d="M-4.2 8L-6.6 17H6.6L4.2 8Z" f="#ffb52e" s="M0 8H4.2L6.6 17H0Z" /><P d="M-4.2-7H4.2V11H-4.2Z" f="#f4f7ff" s="M0-7H4.2V11H0Z" /><P d="M-4.2-6.500C-4.2-12-2-15.5 0-17.500C2-15.5 4.2-12 4.2-6.500Z" f="#ff6a1a" s="M0-17.500C2-15.5 4.2-12 4.2-6.500H0Z" /></>;
const BLET = <><circle r="5.4" fill="#ff8a2b" /><path d="M0-5.400A5.4 5.4 0 0 1 0 5.400Z" fill={INK} opacity=".24" /><circle r="5.4" fill="none" stroke={INK} strokeWidth="2.4" /></>;
const ART: Record<WeaponId, ReactNode> = {
  STANDARD: tilt(45, <><P d="M16 21H32V41H16Z" f="#ffcb5c" s="M24 21H32V41H24Z" /><P d="M14 40H34V46H14Z" f="#e09a2c" s="M24 40H34V46H24Z" /><P d="M16 22C16 12 20 5 24 1.500C28 5 32 12 32 22Z" f="#f4553a" s="M24 1.500C28 5 32 12 32 22H24Z" /></>),
  HEAVY: tilt(45, <g transform="translate(24 23) scale(.88) translate(-24 -24)"><><P d="M11 33L5 40V46H43V40L37 33Z" f="#8b98ab" s="M24 33H37L43 40V46H24Z" /><P d="M11 17H37V41H11Z" f="#66748a" s="M24 17H37V41H24Z" /><path d="M12.2 27H35.800V32H12.200Z" fill="#ffb52e" /><P d="M11 18C11 8 17 2 24 2S37 8 37 18Z" f="#d63a2a" s="M24 2C31 2 37 8 37 18H24Z" /></></g>),
  TRIPLE: tilt(45, <g transform="translate(24 22) scale(.88) translate(-24 -24)"><><g transform="translate(9 27)">{DART}</g><g transform="translate(24 21)">{DART}</g><g transform="translate(39 27)">{DART}</g></></g>),
  CLUSTER_BOMB: <g transform="translate(24 24.5) scale(.92) translate(-24 -24)"><><P d="M15 0H33L29 8H19Z" f="#8b98ab" s="M24 0H33L29 8H24Z" /><P d="M7 21C7 11 14 5 24 5S41 11 41 21L36 24L30 20L24 24L18 20L12 24Z" f="#66748a" s="M24 5C34 5 41 11 41 21L36 24L30 20L24 24Z" /><path d="M8.4 14.500H39.600L40 18.500H8Z" fill="#ffb52e" /><g transform="translate(9.5 33)">{BLET}</g><g transform="translate(38.5 33)">{BLET}</g><g transform="translate(24 31.5)">{BLET}</g><g transform="translate(16.5 41)">{BLET}</g><g transform="translate(31.5 41)">{BLET}</g></></g>,
  NAPALM: <><P d="M25 2C27 10 40 16 40 30C40 40 33 46 24 46S8 40 8 30C8 23 12 19 14 13C17 15 18 18 18.5 21C22 16 24 10 25 2Z" f="#ff6a1a" s="M25 2C27 10 40 16 40 30C40 40 33 46 24 46C34 36 32 18 25 2Z" k="#d63a1a" /><path d="M25 22C26 28 32 30 32 36.500C32 41 28.5 43.5 24 43.500S16 41 16 36.500C16 33 18 31.5 19 29C20.5 30 21 31 21.5 32C23.5 29 25 26 25 22Z" fill="#ffd45e" /></>,
  ICE: <>{[INK, '#a9ecff'].map((c, i) => <g key={c} fill="none" stroke={c} strokeWidth={i ? 3.6 : 8.4} strokeLinecap="round" strokeLinejoin="round">{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} transform={`rotate(${a} 24 24)`} d="M24 24V5M18.5 7.500L24 13L29.5 7.5" />)}</g>)}<path d="M24 17.500L29.6 20.750V27.250L24 30.500L18.4 27.250V20.750Z" fill="#3fb8ff" stroke={INK} strokeWidth="2" /></>,
  EMP: <g transform="translate(23 24) scale(.84) translate(-24 -24)"><>{[INK, '#6cc6ff'].map((c, i) => <g key={c} fill="none" stroke={c} strokeWidth={i ? 3.4 : 8} strokeLinecap="round"><path d="M11.5 13.500A16.3 16.3 0 0 0 11.5 34.500M36.5 13.500A16.3 16.3 0 0 1 36.5 34.5" /><path d="M5.5 8.500A24.2 24.2 0 0 0 5.5 39.500M42.5 8.500A24.2 24.2 0 0 1 42.5 39.5" /></g>)}<P d="M15.5 24A8.5 8.5 0 1 0 32.5 24A8.5 8.5 0 1 0 15.5 24Z" f="#4f6bff" s="M24 15.500A8.5 8.5 0 0 1 24 32.500Z" /><path d="M25.5 17.500L20 25H23.500L22.5 30.500L28 23H24.500Z" fill="#fff" /></></g>,
  DRILL: tilt(135, <><P d="M15 34H33V46H15Z" f="#ffb52e" s="M24 34H33V46H24Z" /><P d="M9 27H39V35H9Z" f="#7d8ba0" s="M24 27H39V35H24Z" /><P d="M11 27L24 0L37 27Z" f="#dfe7f2" s="M24 0L37 27H24Z" /><path d="M14.5 21L32 17M18.5 12.500L28 10.5" stroke={INK} strokeWidth="2.4" /></>),
  BOUNCE: <>{[INK, '#f4f7ff'].map((c, i) => <path key={c} d="M4 42C7 27 14 27 17 42C19 34 22 30 25 27" fill="none" stroke={c} strokeWidth={i ? 3.2 : 7.6} strokeLinecap="round" strokeLinejoin="round" />)}<P d="M18.5 16A12.5 12.5 0 1 0 43.5 16A12.5 12.5 0 1 0 18.5 16Z" f="#3fd6a6" s="M31 3.5A12.5 12.5 0 0 1 31 28.5Z" /><g transform="rotate(-40 31 16)"><path d="M19.3 12.500H42.700V19.500H19.300Z" fill="#e8edf5" stroke={INK} strokeWidth="2" /><circle cx="31" cy="16" r="5" fill="#ffb52e" stroke={INK} strokeWidth="2" /></g></>,
  BLACK_HOLE: <>{[0, 120, 240].map((a) => <g key={a} transform={`rotate(${a} 24 24)`}><P d="M12 17C17 9 27 8 35 14C40 18 42 24 41 31C47 22 46 11 37 5C27-1 14 5 12 17Z" f="#b06bff" /><path d="M20 7.500C27 3.5 35 6 39.5 13" fill="none" stroke="#e6ccff" strokeWidth="2" strokeLinecap="round" /></g>)}<circle cx="24" cy="24" r="12.5" fill={INK} /><circle cx="24" cy="24" r="10" fill="none" stroke="#e6ccff" strokeWidth="2" /></>,
  NUKE: tilt(-45, <g transform="translate(24 24) scale(.88) translate(-24 -24)"><><P d="M10-1H38L34 8L30 14H18L14 8Z" f="#8b98ab" s="M24-1H38L34 8L30 14H24Z" /><path d="M24 0V10" stroke={INK} strokeWidth="2.4" /><P d="M24 9C34 9 39 16 39 25C39 36 32 46 24 49C16 46 9 36 9 25C9 16 14 9 24 9Z" f="#a9bd4a" s="M24 9C34 9 39 16 39 25C39 36 32 46 24 49Z" /><path d="M12 36.5H36C33 42 29 46.3 24 47.700C19 46.3 15 42 12 36.500Z" fill="#f4553a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" /><g transform="rotate(45 24 24.5)"><circle cx="24" cy="24.5" r="9.4" fill="#ffd45e" stroke={INK} strokeWidth="2" /><g fill={INK}>{[0, 120, 240].map((a) => <path key={a} transform={`rotate(${a} 24 24.5)`} d="M22 21L20.1 17.600A7.9 7.9 0 0 1 27.9 17.600L26 21A4 4 0 0 0 22 21Z" />)}<circle cx="24" cy="24.5" r="1.8" /></g></g></></g>),
  AIR_STRIKE: tilt(45, <><P d="M24 1.500C27 5 28 9 28 14L46 27V33L28 28.500V37L34 42V46L24 43.500L14 46V42L20 37V28.500L2 33V27L20 14C20 9 21 5 24 1.500Z" f="#e8edf5" s="M24 1.500C27 5 28 9 28 14L46 27V33L28 28.500V37L34 42V46L24 43.500Z" /><path d="M24 8C25.5 10 25.7 12 25.7 15H22.300C22.3 12 22.5 10 24 8Z" fill={INK} /><path d="M3.2 27.700L8.5 23.900V30.200L3.2 31.500ZM44.8 27.700L39.5 23.900V30.200L44.8 31.500Z" fill="#f7303c" /></>),
  LIGHTNING: <><P d="M12 27C6 27 2 23.5 2 18.500C2 13.5 6 10.5 10.5 10.500C12 5 17 2 23 2C29.5 2 34.5 5.5 36 11C42 11 46 14.5 46 19.500S42 27 36 27Z" f="#93a5c4" s="M2 18.500C4 21.5 8 22 13 22H35C41 22 44.5 21 46 18.500C46.5 23.5 42 27 36 27H12C6 27 2 23.5 2 18.500Z" /><P d="M27 16L13 33H21.500L17.5 46.500L34 27.500H25.500L31 16Z" f="#ffe04a" /></>,
  POISON: <><P d="M24 3C35 3 42 10 42 20C42 26 39.5 29.5 36 32V41H12V32C8.5 29.5 6 26 6 20C6 10 13 3 24 3Z" f="#a5e03a" s="M24 3C35 3 42 10 42 20C42 26 39.5 29.5 36 32V41H28C36 30 36 10 24 3Z" k="#6fae1f" /><g fill={INK}><path d="M11.5 21C11.5 17.5 14 16 17 16.500S21.5 19.5 21 22.500S18 27 15.5 26.500S11.5 24 11.5 21ZM36.5 21C36.5 17.5 34 16 31 16.500S26.5 19.5 27 22.500S30 27 32.5 26.500S36.5 24 36.5 21ZM24 26L27 31H21Z" /></g><path d="M19.5 35V41M24 35V41M28.5 35V41" stroke={INK} strokeWidth="2.2" /></>,
  METEOR: <><P d="M46 2L39 17L44 17L37.5 30L16 32L8 20L25 6L26 11Z" f="#ff6a1a" s="M46 2L39 17L44 17L37.5 30L26 30Z" k="#d63a1a" /><path d="M37 10L32 22L22 26L17 18L28 12L28.5 15Z" fill="#ffd45e" /><P d="M14 18L24 20L31 28L29 39L20 46L8 44L2 35L5 24Z" f="#a9785a" s="M31 28L29 39L20 46L8 44L2 35C16 40 25 36 31 28Z" /><path d="M10 27L15 25L17 29L13 32ZM21 33L25 32L24 37L20 37Z" fill={INK} opacity=".55" /></>,
};
/** Flat picture of a shell; the parent sets its size. */
export const ShellIcon = memo(({ id }: { id: WeaponId }) => <svg viewBox="0 0 48 48" className="dk-shell-pic" aria-hidden>{ART[id]}</svg>);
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
  const { weapon, ammo, round, free, myTurn } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, round: s.round, free: s.config?.mode === 'practice', myTurn: s.myTurn }));
  const { l, t } = useT(), tip = useTip(), roll = useRef(0), [over, setOver] = useState<WeaponId | null>(null), note = useNote((s) => (s.place === 'shells' ? s : null));
  const own = TANKS[self.type].shells, seen = over && own.includes(over) ? over : weapon, dmg = useDamage(seen, self), gun = WEAPONS[seen], none = left(seen, ammo) === 0, lock = locked(seen, round, free);
  const out = l({ vi: 'Hết đạn', en: 'No shells left' }), opens = (id: WeaponId) => l({ vi: `Mở ở vòng ${WEAPONS[id].unlockRound}`, en: `Opens in round ${WEAPONS[id].unlockRound}` });
  useEffect(() => { if (!myTurn) setOver(null); }, [myTurn]);
  return <section className="dk-shells" data-hit onPointerLeave={() => { setOver(null); roll.current = 0; }}
    onWheel={(e) => { roll.current += e.deltaY * (e.deltaMode ? 33 : 1); if (Math.abs(roll.current) < 50) return; const d = roll.current > 0 ? 1 : -1; roll.current = 0; setOver(null); step(d); }}>
    <div className="dk-shells-line"><kbd className="dk-kbd">Q</kbd>
      <p data-peek={seen !== weapon || undefined}>{note ? <b key={note.key} className="dk-shells-why" role="status">{note.text}</b>
        : <><b>{l(gun.name)}</b>{seen !== weapon && lock ? <span className="dk-shells-shut"><Lock />{t('round')} {gun.unlockRound}</span> : seen !== weapon && none ? <span className="dk-shells-shut">{l({ vi: 'Hết', en: 'Empty' })}</span>
          : <span aria-label={`${t('damage')} ${dmg}`}><Burst />{dmg}{gun.count ? <small>x{gun.count}</small> : null}</span>}</>}</p>
      <kbd className="dk-kbd">E</kbd></div>
    <div className="dk-shells-grid">{own.map((id) => {
      const w = WEAPONS[id], n = left(id, ammo), shut = locked(id, round, free), no = shut ? opens(id) : n === 0 ? out : '';
      const hint = tip({ title: l(w.name), text: l(w.desc), note: no || undefined });
      return <button key={id} type="button" className="dk-shell shell-btn" data-on={id === weapon} data-lock={shut || undefined} data-none={(!shut && n === 0) || undefined} disabled={n === 0 || shut} aria-pressed={id === weapon} aria-label={l(w.name)} {...hint}
        onPointerEnter={(e) => { setOver(id); hint.onPointerEnter(e); }}
        // a disabled button gets no click, but it does get this
        onPointerDown={(e) => { if (no && e.button === 0) { shake(e.currentTarget); complain('shells', no); } }}
        onClick={() => { click(); if (myTurn) battle()?.select(id); }}>
        <ShellIcon id={id} />
        {shut ? <span className="dk-shell-shut"><Lock />{t('round')} {w.unlockRound}</span> : n < 0 ? <svg viewBox="0 0 18 10" className="dk-shell-inf" aria-hidden><path d="M9 5C7 2 5.5 1.3 4.2 1.300a3.7 3.7 0 0 0 0 7.400C5.5 8.7 7 8 9 5S12.5 1.3 13.8 1.300a3.7 3.7 0 0 1 0 7.400C12.5 8.7 11 8 9 5Z" /></svg> : <span className="dk-shell-n num">{n}</span>}
      </button>;
    })}</div>
  </section>;
});
