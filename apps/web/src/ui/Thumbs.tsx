import './Thumbs.css';
import { memo, useEffect, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react';
import { ITEM_PATHS } from '@tl/assets';
import { ITEMS, TANKS, WEAPONS } from '@tl/shared';
import { battle, CHARGE_SECONDS, coarse } from '../game/BattleScene';
import { click, sound } from '../game/sound';
import { useT } from '../i18n';
import { useHud, usePrefs, type HudTank } from '../store';
import { Icon } from './bits';
import { FireKey, HALF, on, TICKS } from './deck/FireKey';
import { complain, useNote } from './deck/Note';
import { clear, Plate, Ring, usePerks, type Perk } from './deck/Perks';
import { cap, css, force, Hold, Live, resting, useChargeText, useLive, usePick } from './deck/shared';
import { ShellIcon } from './shells';

/** The controls for two thumbs, in the material of the console in ui/deck. Left the stick with fly and the skills over it, right the fire button with the shell over it, the ruler under all of it.
 *  The figures stand on the instruments themselves: the angle on the stick, the force on the ruler. With a mouse the force only runs while Space or the button is held, as at the console. */

const shake = (e: Element | null) => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) e?.animate([0, -4, 4, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 180); };
/** iOS shows :active late or not at all; the finger sets the pressed look itself. */
const lift = (e: PE) => { delete (e.currentTarget as HTMLElement).dataset.down; };
const press = { onPointerDown: (e: PE) => { (e.currentTarget as HTMLElement).dataset.down = ''; }, onPointerUp: lift, onPointerLeave: lift, onPointerCancel: lift };
/** Chamfered tile: picture, rounds left, name on an ink foot. When it is blocked the foot says why in a word, a press in a sentence. */
function Tile({ id, name, k, on: lit, block, count = 0, use, children, at }: Pick<Perk, 'name' | 'k' | 'on' | 'block' | 'count' | 'use'> & { id: string; children: ReactNode; /** place in the row of small ones */ at?: number }) {
  const { l } = useT(), ref = useRef<HTMLButtonElement>(null), small = at !== undefined, foot = (block?.state !== 'cool' && block?.word) || name;
  const go = () => { if (!block) { clear(); click(); use(); } else if (block.state !== 'wait') { complain('perks', block.why); sound()?.sfx('error'); shake(ref.current); } };
  return <button ref={ref} type="button" {...press} data-state={block?.state ?? 'ready'} style={small ? css({ '--i': at % 4, '--j': Math.floor(at / 4) }) : undefined} className={`tk-tile sup sup-${id.toLowerCase()} ${small ? 'small' : ''} ${lit ? 'on' : ''} ${count > 0 ? 'counted' : ''}`} aria-pressed={lit} aria-disabled={!!block} aria-label={name} onClick={go}>
    <Plate w={60} h={62} foot={43} /><span className="tk-art">{block?.turns ? <Ring n={block.turns} of={block.of ?? block.turns} /> : block?.state === 'jam' ? <Icon n="lock" className="tk-lock" /> : children}</span>
    {!coarse.matches && <kbd className="tk-k">{k}</kbd>}{count > 0 && <i className="tk-n num">{count}</i>}<b className={foot.length > 8 ? 'long' : ''}>{foot}</b>{lit && !block && <em className="tk-tag">{l({ vi: 'Bấm lại để tắt', en: 'Tap again to cancel' })}</em>}</button>;
}
/** Fly and the two skills over the stick; what practice brings besides stands in a row above the skills. */
function Support({ self }: { self: HudTank }) {
  const { list } = usePerks(self);
  return <div className={`support ${list.length > 3 ? 'many' : ''}`}>{list.map((p, i) => <Tile key={p.id} {...p} at={i > 2 ? i - 3 : undefined} />)}</div>;
}
/** The shell in the barrel. A press opens the six, a second one picks. */
function Loaded({ self }: { self: HudTank }) {
  const { weapon, ammo, myTurn, canAim, flying } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, myTurn: s.myTurn, canAim: s.canAim, flying: s.flying })), { l, t } = useT(), ref = useRef<HTMLButtonElement>(null), [open, set] = useState(false), w = WEAPONS[weapon], n = ammo[weapon] ?? w.ammo;
  useEffect(() => { if (!canAim || flying) set(false); }, [myTurn, canAim, flying]);
  // a touch anywhere else closes it and still does what it was meant for
  useEffect(() => { if (!open) return; const f = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.picker, .loaded')) set(false); }; addEventListener('pointerdown', f, true); return () => removeEventListener('pointerdown', f, true); }, [open]);
  const go = () => { if (flying) { complain('shells', l({ vi: 'Đang bật Bay, tắt Bay để chọn đạn', en: 'Fly is on, cancel it to pick a shell' })); sound()?.sfx('error'); shake(ref.current); } else { click(); set(!open); } };
  return <><button ref={ref} type="button" {...press} className={`tk-tile loaded ${open ? 'on' : ''}`} data-state={flying ? 'fly' : 'ready'} disabled={!canAim} aria-disabled={flying || undefined} aria-expanded={open} aria-label={`${t('shells')}: ${l(w.name)}`} onClick={go}>
    <Plate w={60} h={62} foot={43} /><svg className="tk-more" viewBox="0 0 12 8" aria-hidden><path d="M2 6.500L6 2L10 6.500" /></svg><span className="tk-art"><ShellIcon id={weapon} className="ico" /></span><i className="tk-n num">{n < 0 ? '\u221e' : n}</i><b>{t('dkShell')}</b></button>
    {open && <div className="picker" data-hit><Shells self={self} picked={() => set(false)} /></div>}</>;
}
/** Only the shells this tank carries, with the rounds that are left. */
function Shells({ self, picked }: { self: HudTank; picked: () => void }) {
  const { weapon, ammo, round, free } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, round: s.round, free: s.config?.mode === 'practice' })), { l, t } = useT();
  return <div className="shells">{TANKS[self.type].shells.map((id) => {
    const w = WEAPONS[id], n = ammo[id] ?? w.ammo, lock = (w.unlockRound ?? 0) > round && !free;
    return <button key={id} type="button" {...press} data-on={id === weapon} data-lock={lock || undefined} disabled={n === 0 || lock} aria-pressed={id === weapon} aria-label={l(w.name)} className="shell-btn" onClick={() => { click(); battle()?.select(id); picked(); }}>
      <ShellIcon id={id} className="ico" />{lock ? <span className="shell-lock"><Icon n="lock" />{t('round')} {w.unlockRound}</span> : <span className="shell-n num">{n < 0 ? '\u221e' : n}</span>}<b className="shell-name">{l(w.name)}</b></button>;
  })}</div>;
}

/** One line over the controls: how to finish or take back what has begun, or why a press did nothing. */
function Line() {
  const text = useNote((s) => (s.place ? s.text : '')), key = useNote((s) => s.key), now = useHud((s) => (!s.myTurn ? null : s.out ? 'out' : s.charging ? 'charge' : s.flying ? 'fly' : s.armed ? 'load' : null)), armed = useHud((s) => s.armed), { l, t } = useT();
  return <div className="tk-line" aria-live="polite">{text && now !== 'charge' && now !== 'out' ? <p key={key} className="bad"><svg viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="7" /><path d="M8 4.3v4.2M8 11.4v.1" /></svg>{text}</p>
    : now && <p key={now}>{now === 'out' ? l({ vi: 'HUỶ: thả tay là không bắn', en: 'CANCEL: let go and nothing is fired' }) : now === 'charge' ? l({ vi: 'Thả để bắn, kéo ra ngoài để huỷ', en: 'Let go to fire, slide off to cancel' }) : now === 'load' ? armed && `${l(ITEMS[armed].name)}: ${t('loadedHint')}` : l({ vi: 'Ngắm rồi bắn: xe bay tới chỗ rơi', en: 'Aim and fire: the tank flies there' })}</p>}</div>;
}
/** The first turn on a phone: the stick has no labels, so say once what it does. Gone when both ways were tried, at a tap, or with the shot. */
function Teach() {
  const seen = usePrefs((s) => s.stickSeen), { angle, fuel, myTurn, round, busy } = usePick((s) => ({ angle: seen ? 0 : s.angle, fuel: seen ? 0 : Math.round(s.fuel), myTurn: s.myTurn, round: s.round, busy: s.charging || s.flying })), { t } = useT(), from = useRef<{ angle: number; fuel: number } | null>(null), [ok, set] = useState({ drive: false, gun: false }), done = () => usePrefs.getState().set({ stickSeen: true });
  useEffect(() => { if (seen) return; if (!myTurn) { if (from.current) done(); return; } from.current ??= { angle, fuel }; const f = from.current; if (f.angle !== angle || f.fuel !== fuel) set((k) => ({ drive: k.drive || f.fuel !== fuel, gun: k.gun || f.angle !== angle })); }, [angle, fuel, myTurn, seen, round]);
  useEffect(() => { if (!ok.drive || !ok.gun) return; const i = setTimeout(done, 1100); return () => clearTimeout(i); }, [ok]);
  if (seen || !myTurn || busy) return null;
  const tick = 'M9.5 18.5 3 12l2.300-2.300 4.200 4.200L18.700 4.700 21 7Z';
  return <button type="button" className="teach" onClick={done}><span className={ok.drive ? 'ok' : ''}><Icon d={ok.drive ? tick : 'M8 5 1 12l7 7v-5h8v5l7-7-7-7v5H8Z'} />{t('stickDrive')}</span><span className={ok.gun ? 'ok' : ''}><Icon d={ok.gun ? tick : 'M12 1 5 8h5v8H5l7 7 7-7h-5V8h5Z'} />{t('stickGun')}</span><small>{t(coarse.matches ? 'stickFire' : 'stickHold')}</small></button>;
}

const REACH = 40, ARC = `M${on(-HALF, 66)}A66 66 0 1 1 ${on(HALF, 66)}`;
/** One stick for both jobs: sideways drives, up and down raises and lowers the gun; a small push moves it by a tenth of a degree. The rim is the fuel, drawn like the force around the fire button. */
function Stick() {
  const { myTurn, canAim, dry, low, frozen } = usePick((s) => ({ myTurn: s.myTurn, canAim: s.canAim, dry: s.fuel < 0.5, low: s.fuel <= 30, frozen: !!s.tanks.find((x) => x.id === s.self)?.statuses.some((x) => x.kind === 'frozen') })), { t, l } = useT(), pid = useRef<number | null>(null), was = useRef({ m: 0, a: 0 }), said = useRef(false), [at, put] = useState({ x: 0, y: 0 }), rim = useRef<SVGPathElement>(null), hand = useRef<SVGPathElement>(null), box = useRef<HTMLDivElement>(null);
  // the rim follows the fuel by itself; the words for a screen reader are written a few times a second at most
  useLive((s) => Math.max(0, s.fuel), (v) => { const p = rim.current!; p.style.visibility = v > 0 ? '' : 'hidden'; p.setAttribute('stroke-dasharray', `${Math.min(100, v)} 200`); });
  useEffect(() => { const say = () => { const s = useHud.getState(), v = `${t('angle')} ${s.angle.toFixed(1)}, ${t('fuel')} ${Math.round(Math.max(0, s.fuel))}`; if (box.current?.getAttribute('aria-label') !== v) box.current?.setAttribute('aria-label', v); }; say(); const i = setInterval(say, 150); return () => clearInterval(i); }, [t]);
  // the hand of the dial points where the gun does
  useLive((s) => (s.dir < 0 ? -1 : 1) * (90 - s.angle), (d) => hand.current!.setAttribute('transform', `rotate(${d} 75 75)`));
  const stuck = !myTurn ? '' : frozen ? l({ vi: 'Đóng băng', en: 'Frozen' }) : dry ? l({ vi: 'Hết xăng', en: 'No fuel' }) : '';
  const steer = (m: 0 | 1 | -1, a: number) => {
    if (m !== was.current.m) { battle()?.setMove(m); if (m && stuck && !said.current) { said.current = true; complain('middle', frozen ? l({ vi: 'Xe đang bị đóng băng', en: 'Your tracks are frozen' }) : stuck); } }
    if (a !== was.current.a) battle()?.holdAngle(a); was.current = { m, a };
  };
  const drag = (e: PE) => {
    const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy), k = d > REACH ? REACH / d : 1, { m, a } = was.current;
    // the way it is already pushed keeps the lead, so a thumb on the diagonal does not switch to and fro
    const flat = Math.abs(dx) * (m ? 1.5 : a ? 0.66 : 1) > Math.abs(dy), v = Math.abs(flat ? dx : dy), dead = m || a ? 9 : 13;
    put(flat ? { x: dx * k, y: 0 } : { x: 0, y: dy * k });
    if (v < dead) steer(0, 0); else if (flat) steer(dx > 0 ? 1 : -1, 0); else steer(0, (dy < 0 ? 1 : -1) * (v > 27 ? 1 : 0.1));
  };
  const rest = () => { pid.current = null; said.current = false; steer(0, 0); put({ x: 0, y: 0 }); }, end = (e: PE) => { if (pid.current === e.pointerId) rest(); };
  useEffect(() => { if (!canAim) rest(); }, [canAim]);
  useEffect(() => () => steer(0, 0), []);
  const { x, y } = at, way = (d: number) => (d === 0 && y < 0) || (d === 90 && x > 0) || (d === 180 && y > 0) || (d === 270 && x < 0);
  return <div ref={box} className={`stick pad ${low ? 'low' : ''} ${stuck ? 'stuck' : ''} ${myTurn ? '' : 'wait'}`} data-hit role="application" data-down={!!(x || y)} onPointerDown={(e) => { if (!canAim || pid.current !== null) return; e.preventDefault(); pid.current = e.pointerId; cap(e); drag(e); }} onPointerMove={(e) => pid.current === e.pointerId && drag(e)} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>
    <svg viewBox="0 0 150 150" aria-hidden><circle cx="75" cy="75" r="74" className="ink" /><path d={ARC} className="track" /><path ref={rim} d={ARC} className="fuel" pathLength={100} />{TICKS.map((d) => <path key={d} d={`M${on(d, 60)}L${on(d, 72)}`} className="tick" />)}
      <circle cx="75" cy="75" r="57" className="dish" /><path d="M18 75A57 57 0 0 0 132 75Z" className="low" /><circle cx="75" cy="75" r="54.5" className="lip" />
      {[0, 90, 180, 270].map((d) => <path key={d} d="M75 24.500L86 37.500H64Z" transform={`rotate(${d} 75 75)`} className={`way ${d % 180 ? 'level' : ''} ${way(d) ? 'on' : ''}`} />)}
      <path ref={hand} d="M75 20.500L80 42H70Z" className="hand" /></svg>
    <i style={{ transform: `translate(${x * 0.7}px, ${y * 0.7}px)` }}><svg viewBox="0 0 60 60" aria-hidden><path d="M20 3H40L57 20V40L40 57H20L3 40V20Z" className="ink" /><path d="M20.8 5H39.200L55 20.800V30H5V20.800Z" className="hi" /><path d="M5 30H55V39.200L39.200 55H20.800L5 39.200Z" className="lo" /><path d="M21.600 7H38.400L53 21.600V38.400L38.400 53H21.600L7 38.400V21.600Z" className="lip" /></svg><Live className="num" of={(s) => `${s.angle.toFixed(s.angle % 1 ? 1 : 0)}°`} /></i>
    <span className="tank-fuel num" aria-hidden>{stuck || <><Icon d={ITEM_PATHS.FUEL} /><Live of={(s) => `${Math.round(Math.max(0, s.fuel))}`} /></>}</span>
  </div>;
}

/** A step of the force; it goes on while the key is held. */
const Step = ({ d, off, name }: { d: 1 | -1; off: boolean; name: string }) => <Hold label={`${name} ${d > 0 ? '+' : '-'}`} className="dk-btn force-step" disabled={off} down={() => battle()?.holdPower(d)} up={() => battle()?.holdPower(0)}><svg viewBox="0 0 16 16" aria-hidden><path d={d > 0 ? 'M8 2v12M2 8h12' : 'M2 8h12'} /></svg></Hold>;
/** The long ruler every artillery player knows. A finger sets the force on it and it stays; with a mouse it is empty until the force runs. The figure rides beside the needle, the hollow mark is the last shot. */
function PowerBar() {
  const { last, canAim, charging, myTurn } = usePick((s) => ({ last: s.last, canAim: s.canAim, charging: s.charging, myTurn: s.myTurn })), { t, l } = useT(), hold = !coarse.matches, wait = hold && myTurn && !charging, off = !canAim || charging, ref = useRef<HTMLDivElement>(null), pid = useRef<number | null>(null), cover = useRef<HTMLElement>(null), now = useRef<HTMLSpanElement>(null), num = useRef<HTMLElement>(null);
  const set = (e: PE) => { const r = ref.current!.getBoundingClientRect(); battle()?.setPower(Math.round(((e.clientX - r.left) / r.width) * 200) / 2); }, end = () => { pid.current = null; };
  useLive(hold ? resting : (s) => s.power, (p) => { cover.current!.style.transform = now.current!.style.transform = `translateX(${p}%)`; num.current!.textContent = force(p); num.current!.dataset.far = `${p > 50}`; ref.current!.setAttribute('aria-valuenow', `${p}`); }); useChargeText(num, charging);
  // cover and needle are moved by the browser's compositor, so they glide even when the battlefield drops a frame; they run on the clock of the shot
  useEffect(() => {
    const scene = battle(); if (!charging || !scene) return; const time = { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' } as const;
    const runs = [cover.current!, now.current!].map((e) => e.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], time)); for (const a of runs) a.startTime = scene.chargeAt;
    return () => runs.forEach((a) => a.cancel());
  }, [charging]);
  return <div className={`force ${charging ? 'charging' : ''} ${wait ? 'wait' : ''}`}>{!hold && <Step d={-1} off={off} name={t('power')} />}
    <div ref={ref} data-hit role={hold ? 'meter' : 'slider'} aria-label={t('power')} aria-valuemin={0} aria-valuemax={100} tabIndex={hold ? undefined : 0} className="force-hit" onPointerDown={(e) => { if (hold) { if (wait && !e.button) complain('middle', l({ vi: 'Giữ phím Cách hoặc nút BẮN cho lực chạy', en: 'Hold Space or FIRE to run the force' })); return; } if (off) return; pid.current = e.pointerId; cap(e); set(e); }} onPointerMove={(e) => pid.current === e.pointerId && set(e)} onPointerUp={end} onPointerCancel={end}>
      <div className="force-frame"><div className="force-track"><i /><s ref={cover} /><u /></div></div>
      {last && <svg className="force-last" style={{ left: `${last.power}%` }} viewBox="-9 -10 18 12" aria-hidden><path d="M-6-8H6L0 .5Z" /></svg>}
      {wait && <p className="force-how">{l({ vi: 'Giữ Cách hoặc nút BẮN', en: 'Hold Space or FIRE' })}</p>}
      <span ref={now} className="force-now"><i /><b ref={num} className="num" /></span>
      <div className="force-scale">{[0, 20, 40, 60, 80, 100].map((v) => <span key={v} className="num" style={{ left: `${v}%` }}>{v}</span>)}</div>
    </div>
    {!hold && <Step d={1} off={off} name={t('power')} />}</div>;
}

export const Thumbs = memo(function Thumbs({ self, dock }: { self: HudTank; dock: string }) {
  return <div className={`thumbs hud-bc ${dock}`}>
    <Stick /><FireKey thumb={coarse.matches} /><Support self={self} /><Loaded self={self} /><PowerBar /><div className="tk-stack"><Line /><Teach /></div>
  </div>;
});
