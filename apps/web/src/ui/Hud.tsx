import { memo, useEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type PointerEvent as PE, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ITEM_PATHS } from '@tl/assets';
import { gunMul, shellMul, FLY_COOLDOWN, HP_NOTCH, ITEMS, MAPS, MAX_WIND, TANKS, WEAPONS, type ItemId, type WeaponId } from '@tl/shared';
import { battle, CHARGE_SECONDS } from '../game/BattleScene';
import { teamColor } from '../game/hudInk';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { rooms } from '../net/client';
import { useApp, useHud, usePrefs, type Hud as HudState, type HudTank } from '../store';
import { Btn, Icon, ItemIcon, ShellPic, SkillIcon, TankPic } from './bits';
import { iconUrl } from './icons';
import { SettingsBody } from './Menus';
import { MiniMap } from './MiniMap';

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
const css = (v: Vars) => v;
/** Only the fields a part shows, so a charging power bar does not redraw the whole interface sixty times a second. */
const usePick = <T,>(f: (s: HudState) => T) => useHud(useShallow(f));
/** Key hint, only where there is a mouse and room for it. */
const Key = ({ k }: { k: string }) => <kbd className="key">{k}</kbd>;
/** Rendered icon; the drawn sign stands in until its picture exists. */
const Pic = ({ name, children }: { name: string; children: ReactNode }) => { const u = iconUrl(name); return u ? <img src={u} alt="" draggable={false} className="ico pic" /> : <>{children}</>; };

/** What fits under an icon on a phone; the full name stays the accessible one. */
const SHORT: Record<string, { vi: string; en: string }> = {
  REPAIR: { vi: 'Sửa xe', en: 'Repair' }, SHIELD: { vi: 'Lá chắn', en: 'Shield' }, TELEPORT: { vi: 'Dịch xe', en: 'Teleport' }, DOUBLE: { vi: 'Bắn đúp', en: 'Double' }, AMMO: { vi: 'Thêm đạn', en: 'Ammo' },
  BALLISTIC_EYE: { vi: 'Ngắm', en: 'Aim' }, SHIELD_WALL: { vi: 'Khiên', en: 'Wall' }, OVERDRIVE: { vi: 'Tăng tốc', en: 'Boost' }, CLOAK: { vi: 'Tàng hình', en: 'Cloak' }, PULSE: { vi: 'Xung', en: 'Pulse' }, FLAME_LINE: { vi: 'Lửa', en: 'Flame' },
};

const cap = (e: PE) => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ } };
/** Press and hold button that survives multi-touch. */
function Hold({ down, up, className = 'cap', children, label, disabled }: { down: () => void; up: (at: number) => void; className?: string; children: ReactNode; label: string; disabled?: boolean }) {
  const [on, set] = useState(false), pid = useRef<number | null>(null);
  const end = (e: PE) => { if (pid.current !== e.pointerId) return; pid.current = null; set(false); up(e.timeStamp); };
  return <button type="button" aria-label={label} title={label} disabled={disabled} data-down={on} className={className} onPointerDown={(e) => { if (disabled || pid.current !== null) return; e.preventDefault(); pid.current = e.pointerId; cap(e); set(true); down(); }} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>{children}</button>;
}
/** Small steel key: sound, settings, flip, chat. */
const Cap = ({ label, className = '', onClick, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => <button type="button" aria-label={label} title={label} {...p} className={`cap ${className}`} onClick={(e) => { click(); onClick?.(e); }} />;
/** Upright phone or tablet, phone held sideways, or a roomy screen. Follows the device when it is turned in the middle of a battle. */
const shape = () => { const w = window.innerWidth, h = window.innerHeight; return h >= w ? (w < 600 ? 'tall-s' : 'tall') : h <= 520 ? 'low' : 'wide'; };
const watchSize = (f: () => void) => { const m = matchMedia('(orientation: portrait)'); window.addEventListener('resize', f); m.addEventListener('change', f); return () => { window.removeEventListener('resize', f); m.removeEventListener('change', f); }; };
const useShape = () => useSyncExternalStore(watchSize, shape);
/** Played with the thumbs: a stick on the left, everything that shoots around the fire button on the right. */
const thumbs = () => shape() !== 'wide' || matchMedia('(pointer: coarse)').matches;
const useThumbs = () => useSyncExternalStore(watchSize, thumbs);

function Status({ t }: { t: HudTank }) {
  const { t: tr } = useT();
  return <span className="side-status">{t.shield > 0 && <span className="num side-shield" title={tr('shield')}><ItemIcon id="SHIELD" />{t.shield}</span>}{t.statuses.map((s) => s.kind === 'frozen' ? <Icon key="f" n="frozen" className="text-[#8be4fb]" /> : s.kind === 'emp' ? <Icon key="e" n="emp" className="text-[#7dd3fc]" /> : s.kind === 'cloak' ? <SkillIcon key="c" id="CLOAK" className="text-[#c4b5fd]" /> : s.kind === 'double' ? <ItemIcon key="d" id="DOUBLE" className="text-[#f87171]" /> : s.kind === 'vision' ? <SkillIcon key="v" id="BALLISTIC_EYE" className="text-volt" /> : <SkillIcon key="b" id="OVERDRIVE" className="text-amber" />)}</span>;
}
/** light, body and shade of the health bar */
const hpInk = (q: number): Vars => (q > 0.5 ? { '--k0': '#c9ff9a', '--k': '#4fd13f', '--k1': '#157a2c' } : q > 0.25 ? { '--k0': '#fff0a8', '--k': '#ffab1f', '--k1': '#a5520a' } : { '--k0': '#ffb7a8', '--k': '#f7303c', '--k1': '#8a0a1c' });
/** Steel portrait frame with cut corners and an inner line in the team colour; lit up on the tank's turn. */
const Face = ({ t, right, turn }: { t: HudTank; right?: boolean; turn: boolean }) => { const s = useShape(); return <div className={`side-face ${turn ? 'on' : ''}`}>
  <svg viewBox="0 0 84 68" aria-hidden style={right ? { scale: '-1 1' } : undefined}><path className="f0" d="M19 2h59q4 0 4 4v39q0 2-1.4 3.4L64.4 64.6Q63 66 61 66H6q-4 0-4-4V20q0-2 1.4-3.4L15.6 3.4Q17 2 19 2Z" /><path className="f1" d="M19.8 4.5H77q2.5 0 2.5 2.5v37.5q0 1.5-1 2.5L63 62.5q-1 1-2.5 1H7q-2.5 0-2.5-2.5V21q0-1.5 1-2.5l12-13q1-1 2.3-1Z" /><path className="f2" d="M21.5 8.5H74q1.5 0 1.5 1.5v33.5q0 1-.7 1.7L61.5 58.8q-.7.7-1.7.7H10q-1.5 0-1.5-1.5V22.3q0-1 .7-1.7L19.8 9.2q.7-.7 1.7-.7Z" /></svg>
  <TankPic type={t.type} paint={t.paint} w={s === 'tall-s' ? 37 : s === 'low' ? 45 : 61} flip={right} /></div>; };
/** One side of the duel: portrait at the edge of the screen, a long bar that empties away from it, and the numbers. */
const Side = memo(function Side({ t, right, turn }: { t: HudTank; right?: boolean; turn: boolean }) {
  const q = t.hp / t.maxHp, { t: tr } = useT();
  return <div className={`side ${right ? 'side-r' : ''} ${t.alive ? '' : 'opacity-50 grayscale'}`} style={css({ '--t': teamColor(t.team) })}>
    <Face t={t} right={right} turn={turn} />
    <div className="side-main">
      <div className="side-name"><b className="truncate">{t.name}</b>{t.level !== undefined && <em className="side-lv num">{t.level}</em>}<Status t={t} />{!t.connected && <span className="side-lost">{tr('left')}</span>}</div>
      <div className={`life ${q > 0 && q <= 0.25 ? 'life-low' : ''}`} role="meter" aria-label={`${tr('hp')} ${t.name}`} aria-valuenow={t.hp} aria-valuemin={0} aria-valuemax={t.maxHp} style={css({ ...hpInk(q), '--n': `${(HP_NOTCH / t.maxHp) * 100}%` })}>
        <div className="life-tube"><i className="lost" style={{ width: `${q * 100}%` }} /><i className="now" style={{ width: `${q * 100}%` }} />{t.shield > 0 && <i className="guard" style={{ width: `${Math.min(1, t.shield / t.maxHp) * 100}%` }} />}<u /></div>
        <span className="num">{t.hp}<small>/{t.maxHp}</small></span>
      </div>
    </div>
  </div>;
});
/** The rest of a team, or the other rivals: name and a thin bar each. */
const Mates = memo(function Mates({ list, right, current }: { list: HudTank[]; right?: boolean; current: string | null }) {
  return list.length ? <div className={`mates ${right ? 'mates-r' : ''}`}>{list.map((k) => <div key={k.id} className={`mate ${k.alive ? '' : 'opacity-40 grayscale'} ${k.id === current ? 'on' : ''}`} style={css({ '--t': teamColor(k.team), ...hpInk(k.hp / k.maxHp) })}><span className="truncate">{k.name}</span><span className="mate-bar"><i style={{ width: `${(k.hp / k.maxHp) * 100}%` }} /></span></div>)}</div> : null;
});

/** Half of the wind instrument: five chevrons that light up towards the side the wind blows to, with its strength next to the clock. */
function Vane({ side, wind, word, known }: { side: -1 | 1; wind: number; word: string; known: boolean }) {
  const a = Math.abs(wind), on = a > 0.04 && Math.sign(wind) === side, lead = on || (a <= 0.04 && side === 1);
  return <div className={`vane ${side < 0 ? 'vane-l' : 'vane-r'} ${on ? 'on' : ''}`} style={css({ '--w': a > 3.5 ? '#ff5a4a' : a > 1.8 ? '#ffc53d' : '#7ee85c' })}>
    {lead ? <b className="num">{known ? a.toFixed(1) : '--'}</b> : <span>{word}</span>}
    <svg viewBox="0 0 70 24" aria-hidden>{Array.from({ length: MAX_WIND }, (_, i) => <path key={i} d={`M${1 + i * 13.5} 2h6l9 10-9 10h-6l9-10Z`} className={on && a > i ? 'lit' : ''} style={on && a > i ? css({ '--o': 0.35 + 0.65 * Math.min(1, a - i), animationDelay: `${i * 0.13}s` }) : undefined} />)}</svg>
  </div>;
}
const RING = 2 * Math.PI * 33;
function Clock() {
  const { left, endsAt, turn } = usePick((s) => ({ left: s.left, endsAt: s.endsAt, turn: s.config?.turnSeconds ?? 0 })), low = left <= 5 && !!endsAt, part = turn ? (endsAt ? Math.min(1, left / turn) : 0) : 1;
  return <div className={`clock-c ${low ? 'low' : ''}`}>
    <svg viewBox="0 0 84 84" aria-hidden><circle cx="42" cy="42" r="40" className="c0" /><circle cx="42" cy="42" r="38.7" className="c1" /><circle cx="42" cy="42" r="33" className="c2" /><circle cx="42" cy="42" r="33" className="c3" strokeDasharray={RING} strokeDashoffset={RING * (1 - part)} /><circle cx="42" cy="42" r="33" className="c4" strokeDasharray={`1.3 ${RING / 24 - 1.3}`} /><circle cx="42" cy="42" r="27.5" className="c5" /></svg>
    <span className="num">{turn ? (endsAt ? Math.ceil(left) : '--') : '\u221e'}</span></div>;
}
function TopCenter() {
  // the wind is drawn when the first turn starts; until then there is nothing true to show
  const { stage, round, current, tanks, wind, known, myTurn, alone } = usePick((s) => ({ stage: s.config?.stage, round: s.round, known: s.turnId > 0, current: s.current, tanks: s.tanks, wind: s.wind, myTurn: s.myTurn, alone: s.mine.length === 1 })), { t } = useT(), cur = tanks.find((k) => k.id === current);
  return <div className="hud-tc">
    <div className="clock"><div className="wind" role="img" aria-label={`${t('wind')} ${known ? wind : '--'}`}><Vane side={-1} wind={wind} known={known} word={t('wind')} /><Vane side={1} wind={wind} known={known} word={t('wind')} /></div><Clock /></div>
    <div className={`whose ${myTurn ? 'on' : ''}`} style={css({ '--t': cur ? teamColor(cur.team) : '#8fa3c2' })}><span>{stage && <>{t('stage')} <b className="num">{stage}</b>, </>}{t('round')} <b className="num">{round}</b></span>{cur && <strong className="truncate">{myTurn && alone ? t('yourTurn') : cur.name}</strong>}</div>
  </div>;
}

/** A step of the force; it goes on while the key is held. */
const Step = ({ d, off, name }: { d: 1 | -1; off: boolean; name: string }) => <Hold label={`${name} ${d > 0 ? '+' : '-'}`} className="cap force-step" disabled={off} down={() => battle()?.holdPower(d)} up={() => battle()?.holdPower(0)}>{d > 0 ? '+' : '\u2212'}</Hold>;
/** The long ruler every artillery player knows: set the force on it, it stays there until it is changed. The flag marks the last shot. */
function PowerBar({ named }: { named?: boolean }) {
  const { power, last, myTurn, charging } = usePick((s) => ({ power: s.power, last: s.last, myTurn: s.myTurn, charging: s.charging })), { t } = useT(), ref = useRef<HTMLDivElement>(null), pid = useRef<number | null>(null);
  const set = (e: PE) => { const r = ref.current!.getBoundingClientRect(); battle()?.setPower(Math.round(((e.clientX - r.left) / r.width) * 200) / 2); }, at = { transform: `translateX(${power}%)` };
  const cover = useRef<HTMLElement>(null), now = useRef<HTMLSpanElement>(null), num = useRef<HTMLSpanElement>(null);
  // While charging React stays out of it: cover and needle are transforms that the browser's compositor moves by itself, so they glide even when the battlefield drops a frame.
  // They start from the same instant as the power that will be fired.
  useEffect(() => {
    const scene = battle(); if (!charging || !scene) return;
    const slide = [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], runs = [cover.current!, now.current!].map((e) => { const a = e.animate(slide, { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' }); a.startTime = scene.chargeAt; return a; });
    let id = 0; const tick = () => { num.current!.textContent = scene.power.toFixed(0); id = requestAnimationFrame(tick); }; tick();
    return () => { cancelAnimationFrame(id); runs.forEach((a) => a.cancel()); };
  }, [charging]);
  return <div className={`force ${charging ? 'charging' : ''}`}>
    {named && <span className="force-name">{t('power')}</span>}<Step d={-1} off={!myTurn} name={t('power')} />
    <div ref={ref} data-hit role="slider" aria-label={t('power')} aria-valuenow={power} aria-valuemin={0} aria-valuemax={100} tabIndex={0} className="force-hit" onWheel={(e) => battle()?.setPower(power - Math.sign(e.deltaY))}
      onPointerDown={(e) => { if (!myTurn || charging) return; pid.current = e.pointerId; cap(e); set(e); }} onPointerMove={(e) => pid.current === e.pointerId && set(e)} onPointerUp={() => (pid.current = null)} onPointerCancel={() => (pid.current = null)}>
      <div className="force-scale">{[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((v) => <span key={v} className="num" style={{ left: `${v}%` }}>{v}</span>)}</div>
      <div className="force-track"><i /><s ref={cover} style={at} /><u /></div>
      {last && <span className="force-last" title={t('lastShot')} style={{ left: `${last.power}%` }}><svg viewBox="0 0 18 14" aria-hidden><path d="M2 1h14q1.6 0 .700 1.4L10 12.3q-1 1.3-2 0L1.3 2.4Q.400 1 2 1Z" /></svg></span>}
      <span ref={now} className="force-now" style={at}><i /></span>
    </div>
    <Step d={1} off={!myTurn} name={t('power')} /><span ref={num} className="force-num num" key={charging ? 'run' : 'set'}>{power.toFixed(power % 1 ? 1 : 0)}</span>
  </div>;
}
/** Only the shells this tank carries, with the rounds that are left. */
function Shells({ self, picked, named }: { self: HudTank; picked?: () => void; named?: boolean }) {
  const { weapon, ammo, round, config, myTurn } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, round: s.round, config: s.config, myTurn: s.myTurn })), { l, t } = useT(), phone = ['low', 'tall-s'].includes(useShape());
  return <div className="shells"><Key k="Q" />{TANKS[self.type].shells.map((id) => { const w = WEAPONS[id], n = ammo[id] ?? w.ammo, lock = (w.unlockRound ?? 0) > round && config?.mode !== 'practice'; return <button key={id} type="button" data-on={id === weapon} data-lock={lock || undefined} disabled={n === 0 || lock} aria-pressed={id === weapon} aria-label={l(w.name)} title={`${l(w.name)}. ${l(w.desc)}`} className="shell-btn" style={css({ '--a': w.colors[0], '--b': w.colors[1] })} onClick={() => { click(); if (myTurn) battle()?.select(id); picked?.(); }}><Pic name={`icon-w-${id}`}><ShellPic id={id} w={phone ? 42 : 56} className="ico" /></Pic>{lock ? <span className="shell-lock"><Icon n="lock" />{t('round')} {w.unlockRound}</span> : <span className={`shell-n num ${n === 0 ? 'none' : ''}`}>{n < 0 ? '\u221e' : `x${n}`}</span>}{named && <b className="shell-name">{l(w.name)}</b>}</button>; })}<Key k="E" /></div>;
}
/** iOS shows :active late or not at all; the finger sets the pressed look itself. */
const press = { onPointerDown: (e: PE) => { (e.currentTarget as HTMLElement).dataset.down = ''; }, onPointerUp: (e: PE) => { delete (e.currentTarget as HTMLElement).dataset.down; }, onPointerLeave: (e: PE) => { delete (e.currentTarget as HTMLElement).dataset.down; }, onPointerCancel: (e: PE) => { delete (e.currentTarget as HTMLElement).dataset.down; } };
/** A support button. While it recharges, a dark sweep uncovers it turn by turn. */
const Sup = ({ kind = '', color, name, short = name, tip, k, on, off, wait = 0, of = 1, jam, count = 0, spent, use, children }: { kind?: string; color: string; name: string; short?: string; tip: string; k: string; on?: boolean; off: boolean; wait?: number; of?: number; jam?: boolean; count?: number; spent?: boolean; use: () => void; children: ReactNode }) => <button type="button" {...press} data-state={spent ? 'spent' : wait > 0 || jam ? 'cool' : off ? 'wait' : 'ready'} className={`sup ${kind} ${on ? 'on' : ''}`} style={css({ '--k': color })} aria-pressed={on} aria-label={name} title={tip} disabled={off} onClick={() => { click(); use(); }}>
  {children}<b>{short}</b><i className="k">{k}</i>{count > 1 && <i className="n num">{count}</i>}{(wait > 0 || jam) && <span className="cd num" style={css({ '--cd': `${Math.min(1, jam ? 1 : wait / of) * 360}deg` })}>{jam ? <Icon n="lock" /> : wait}</span>}</button>;
/** Fly, the tank's own skill and every carried item, always in sight: one press uses it. */
function Support({ self }: { self: HudTank }) {
  const { items, itemUsed, myTurn, config, flying, teleporting } = usePick((s) => ({ items: s.items, itemUsed: s.itemUsed, myTurn: s.myTurn, config: s.config, flying: s.flying, teleporting: s.teleporting })), { l, t } = useT(), scene = battle(), skill = TANKS[self.type].skill, phone = ['low', 'tall-s'].includes(useShape()), brief = (id: string) => (phone ? l(SHORT[id]) : undefined);
  const jam = self.statuses.some((s) => s.kind === 'emp'), free = config?.mode === 'practice', own = config?.items ? (Object.keys(items) as ItemId[]) : [], first = self.hasSkill ? 2 : 1;
  return <div className={`support ${own.length > 4 ? 'many' : 'two'}`} data-hit>
    <Sup kind="sup-fly" color="#4cc6ff" name={t('fly')} tip={t('flyHint')} k="F" on={flying} off={!myTurn || self.flyCd > 0} wait={self.flyCd} of={FLY_COOLDOWN} use={() => scene?.fly()}><Pic name="icon-fly"><Icon n="fly" className="ico" /></Pic></Sup>
    {self.hasSkill && <Sup kind="sup-skill" color="#b79bff" name={l(skill.name)} short={brief(skill.id)} tip={`${l(skill.name)}: ${l(skill.desc)}`} k="1" off={!myTurn || self.skillCd > 0 || jam} wait={self.skillCd} of={skill.cooldown} jam={jam} use={() => scene?.skill()}><Pic name={`icon-s-${skill.id}`}><SkillIcon id={skill.id} className="ico" /></Pic></Sup>}
    {own.map((i, n) => <Sup key={i} color={ITEMS[i].color} name={l(ITEMS[i].name)} short={brief(i)} tip={`${l(ITEMS[i].name)}: ${l(ITEMS[i].desc)}`} k={`${n + first}`} on={i === 'TELEPORT' ? teleporting : undefined} spent={!items[i]} off={!myTurn || !items[i] || (itemUsed && !free)} count={items[i]! < 90 ? items[i] : 0} use={() => scene?.item(i)}><Pic name={`icon-i-${i}`}><ItemIcon id={i} className="ico" /></Pic></Sup>)}
  </div>;
}
/** What a direct hit of this shell does with everything bought; only battles without a server count upgrades. */
const useDamage = (id: WeaponId, self: HudTank) => { const ups = usePrefs((s) => s.ups[self.type]), lv = usePrefs((s) => s.shells[id] ?? 0), mine = useHud((s) => s.kind === 'local' && s.mine[0] === self.id && self.level !== undefined); return Math.round(WEAPONS[id].damage * (mine ? gunMul(ups?.gun ?? 0) * shellMul(lv) : 1)); };
/** Between the two big buttons: angle, force and the shell in the barrel. */
function Plate({ self }: { self: HudTank }) {
  const { angle, power, weapon, charging } = usePick((s) => ({ angle: s.angle, power: s.power, weapon: s.weapon, charging: s.charging })), { t, l } = useT(), num = useRef<HTMLElement>(null), dmg = useDamage(weapon, self);
  useEffect(() => { if (!charging) return; let id = 0; const tick = () => { const p = battle()?.power; if (num.current && p !== undefined) num.current.textContent = p.toFixed(0); id = requestAnimationFrame(tick); }; tick(); return () => cancelAnimationFrame(id); }, [charging]);
  return <div className="mid" aria-hidden><p><span>{t('angle')}<b className="num">{angle.toFixed(1)}°</b></span><span>{t('power')}<b ref={num} key={charging ? 'run' : 'set'} className="num">{power.toFixed(power % 1 ? 1 : 0)}</b></span></p><small className="num">{l(WEAPONS[weapon].name)} <strong>{dmg}</strong></small></div>;
}
/** The one thing to press: a domed cap in a steel bezel. A tap fires with the force on the ruler; held, the force runs until it is let go. A finger that slides off fires nothing. */
function Fire() {
  const { myTurn, flying, charging } = usePick((s) => ({ myTurn: s.myTurn, flying: s.flying, charging: s.charging })), { t } = useT(), pid = useRef<number | null>(null), [on, set] = useState(false), let_ = () => { pid.current = null; set(false); };
  const arc = useRef<SVGCircleElement>(null), power = useHud((s) => s.power);
  useEffect(() => { const s = battle(); if (!charging || !s) return; const a = arc.current!.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' }); a.startTime = s.chargeAt; return () => a.cancel(); }, [charging]);
  return <button type="button" aria-label={t('fire')} title={t('fire')} disabled={!myTurn} data-down={on} className={`fire ${myTurn ? 'live' : ''} ${charging ? 'charging' : ''} ${flying ? 'flying' : ''}`} onContextMenu={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail && !pid.current) { battle()?.press(); battle()?.release(); } }}
    onPointerDown={(e) => { if (!myTurn || e.button || pid.current !== null) return; pid.current = e.pointerId; cap(e); set(true); battle()?.press(); }} onPointerCancel={() => { let_(); battle()?.stopCharge(); }}
    onPointerUp={(e) => { if (pid.current !== e.pointerId) return; let_(); const r = e.currentTarget.getBoundingClientRect(), m = 40; if (e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) battle()?.release(e.timeStamp); else battle()?.stopCharge(); }}><svg className="fire-ring" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="45.5" className="r0" /><circle cx="50" cy="50" r="40.5" className="r1" /><circle cx="50" cy="50" r="40.5" className="r3" pathLength={120} strokeDasharray="1.1 3.9" /><circle ref={arc} cx="50" cy="50" r="45.5" className="r4" pathLength={100} strokeDasharray="100 100" style={{ strokeDashoffset: 100 - power }} /></svg><i className="fire-cap" /><span>{t(flying ? 'fly' : 'fire')}</span><Key k={t('space')} /></button>;
}

const REACH = 40;
/** One stick for both jobs: sideways drives, up and down raises and lowers the gun; a small push moves it by a tenth of a degree. The ring around it is the fuel. */
function Stick() {
  const { myTurn, fuel, angle } = usePick((s) => ({ myTurn: s.myTurn, fuel: Math.max(0, s.fuel), angle: s.angle })), { t } = useT(), pid = useRef<number | null>(null), was = useRef({ m: 0, a: 0 }), [at, put] = useState({ x: 0, y: 0 });
  const steer = (m: 0 | 1 | -1, a: number) => { if (m !== was.current.m) battle()?.setMove(m); if (a !== was.current.a) battle()?.holdAngle(a); was.current = { m, a }; };
  const drag = (e: PE) => {
    const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy), k = d > REACH ? REACH / d : 1, { m, a } = was.current;
    // the way it is already pushed keeps the lead, so a thumb on the diagonal does not switch to and fro
    const flat = Math.abs(dx) * (m ? 1.5 : a ? 0.66 : 1) > Math.abs(dy), v = Math.abs(flat ? dx : dy), dead = m || a ? 9 : 13;
    put(flat ? { x: dx * k, y: 0 } : { x: 0, y: dy * k });
    if (v < dead) steer(0, 0); else if (flat) steer(dx > 0 ? 1 : -1, 0); else steer(0, (dy < 0 ? 1 : -1) * (v > 27 ? 1 : 0.1));
  };
  const end = (e: PE) => { if (pid.current !== e.pointerId) return; pid.current = null; steer(0, 0); put({ x: 0, y: 0 }); };
  useEffect(() => { if (!myTurn) { pid.current = null; steer(0, 0); put({ x: 0, y: 0 }); } }, [myTurn]);
  useEffect(() => () => steer(0, 0), []);
  const { x, y } = at;
  return <div className="stick pad" data-hit role="application" aria-label={`${t('angle')} ${angle.toFixed(1)}, ${t('fuel')} ${Math.round(fuel)}`} data-down={!!(x || y)} onPointerDown={(e) => { if (!myTurn || pid.current !== null) return; e.preventDefault(); pid.current = e.pointerId; cap(e); drag(e); }} onPointerMove={(e) => pid.current === e.pointerId && drag(e)} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>
    <svg viewBox="0 0 132 132" aria-hidden><defs><radialGradient id="well"><stop offset=".3" stopColor="#0a121d" stopOpacity=".45" /><stop offset=".92" stopColor="#0a121d" stopOpacity=".82" /></radialGradient></defs><circle cx="66" cy="66" r="64.5" className="s0" /><circle cx="66" cy="66" r="60" className="s1" /><circle cx="66" cy="66" r="60" className={`s2 ${fuel > 30 ? '' : 'low'}`} pathLength={100} strokeDasharray={`${Math.min(100, fuel)} 100`} /><circle cx="66" cy="66" r="60" className="s5" pathLength={100} strokeDasharray=".6 9.4" /><circle cx="66" cy="66" r="63.2" className="s4" />
      {[0, 90, 180, 270].map((d) => <path key={d} d="M66 14.5q1.3 0 2.200 1.1l6.600 8.200q1.200 1.700-.9 1.900-7.900-2.200-15.800 0-2.100-.2-.9-1.900l6.600-8.200q.9-1.100 2.2-1.1Z" transform={`rotate(${d} 66 66)`} className={`s3 ${(d === 0 && y < 0) || (d === 90 && x > 0) || (d === 180 && y > 0) || (d === 270 && x < 0) ? 'on' : ''}`} />)}</svg>
    <i style={{ transform: `translate(${x}px, ${y}px)` }} />
    <span className={`tank-fuel num ${fuel > 30 ? '' : 'low'}`} aria-hidden><Icon d={ITEM_PATHS.FUEL} />{Math.round(fuel)}</span>
  </div>;
}
/** The first turn on a phone: the stick has no labels, so say once what it does. Gone when both ways were tried, at a tap, or with the shot. */
function Teach() {
  const { angle, fuel, myTurn, round } = usePick((s) => ({ angle: s.angle, fuel: Math.round(s.fuel), myTurn: s.myTurn, round: s.round })), seen = usePrefs((s) => s.stickSeen), { t } = useT(), from = useRef<{ angle: number; fuel: number } | null>(null), [ok, set] = useState({ drive: false, gun: false }), done = () => usePrefs.getState().set({ stickSeen: true });
  useEffect(() => { if (seen) return; if (!myTurn) { if (from.current) done(); return; } from.current ??= { angle, fuel }; const f = from.current; if (f.angle !== angle || f.fuel !== fuel) set((k) => ({ drive: k.drive || f.fuel !== fuel, gun: k.gun || f.angle !== angle })); }, [angle, fuel, myTurn, seen, round]);
  useEffect(() => { if (!ok.drive || !ok.gun) return; const i = setTimeout(done, 1100); return () => clearTimeout(i); }, [ok]);
  if (seen || !myTurn) return null;
  const tick = 'M9.5 18.5 3 12l2.300-2.300 4.200 4.200L18.700 4.700 21 7Z';
  return <button type="button" className="teach" onClick={done}><span className={ok.drive ? 'ok' : ''}><Icon d={ok.drive ? tick : 'M8 5 1 12l7 7v-5h8v5l7-7-7-7v5H8Z'} />{t('stickDrive')}</span><span className={ok.gun ? 'ok' : ''}><Icon d={ok.gun ? tick : 'M12 1 5 8h5v8H5l7 7 7-7h-5V8h5Z'} />{t('stickGun')}</span><small>{t('stickFire')}</small></button>;
}
/** The shell in the barrel. A press opens the six, a second one picks. */
function Loaded({ self }: { self: HudTank }) {
  const { weapon, ammo, myTurn } = usePick((s) => ({ weapon: s.weapon, ammo: s.ammo, myTurn: s.myTurn })), { l, t } = useT(), [open, set] = useState(false), w = WEAPONS[weapon], n = ammo[weapon] ?? w.ammo;
  useEffect(() => { if (!myTurn) set(false); }, [myTurn]);
  return <><button type="button" {...press} className={`loaded ${open ? 'on' : ''}`} disabled={!myTurn} aria-expanded={open} aria-label={`${t('shells')}: ${l(w.name)}`} style={css({ '--b': w.colors[1] })} onClick={() => { click(); set(!open); }}><Pic name={`icon-w-${weapon}`}><ShellPic id={weapon} w={44} className="ico" /></Pic><b>{t('dkShell')}</b><i className="n num">{n < 0 ? '\u221e' : n}</i><u /></button>
    {open && <><div className="picker-out" data-hit onPointerDown={() => set(false)} /><div className="picker" data-hit><Shells self={self} named picked={() => set(false)} /></div></>}</>;
}
function Thumbs({ self, dock }: { self: HudTank; dock: string }) {
  const { t } = useT(), p = usePrefs();
  return <div className={`thumbs hud-bc ${dock}`}>
    <Stick /><Teach />
    <Support self={self} /><Loaded self={self} /><Fire /><Plate self={self} />
    <PowerBar />
  </div>;
}

/** Mouse and keyboard: one console, read from left to right in the order of a turn: skills, drive, choose the shell and the force, aim, fire. */
function Deck({ self, dock }: { self: HudTank; dock: string }) {
  const h = usePick((s) => ({ myTurn: s.myTurn, angle: s.angle, last: s.last, weapon: s.weapon, fuel: Math.max(0, s.fuel) })), { t, l } = useT(), scene = battle(), gun = WEAPONS[h.weapon], dmg = useDamage(h.weapon, self);
  const tilt = (d: 1 | -1) => scene?.holdAngle(d);
  return <><div className={`hud-bc deck ${dock}`} data-hit>
    <section className="dk-perks"><h4>{t('dkPerks')}</h4><Support self={self} /></section>
    <section className="dk-drive"><h4>{t('dkDrive')}</h4><div className="keys"><Hold label="\u2190" className="cap big" disabled={!h.myTurn} down={() => scene?.setMove(-1)} up={() => scene?.setMove(0)}><Icon n="left" /><kbd>A</kbd></Hold><Hold label="\u2192" className="cap big" disabled={!h.myTurn} down={() => scene?.setMove(1)} up={() => scene?.setMove(0)}><kbd>D</kbd><Icon n="right" /></Hold></div>
      <div className={`fuel ${h.fuel > 30 ? '' : 'low'}`} title={t('fuel')}><Icon d={ITEM_PATHS.FUEL} /><div><i style={{ width: `${Math.min(100, h.fuel)}%` }} /></div><span className="num">{Math.round(h.fuel)}</span></div></section>
    <section className="dk-gun"><h4>{t('dkShell')}: <strong>{l(gun.name)}</strong><span className="num">{t('damage')} {dmg}{gun.count ? ` x${gun.count}` : ''}</span></h4><Shells self={self} /><PowerBar named /></section>
    <section className="dk-aim"><h4>{t('dkAim')}</h4><div><b className="num stencil">{h.angle.toFixed(1)}°</b><div><Hold label={`${t('angle')} +`} disabled={!h.myTurn} down={() => tilt(1)} up={() => scene?.holdAngle(0)}><Icon n="up" /><kbd>W</kbd></Hold><Hold label={`${t('angle')} -`} disabled={!h.myTurn} down={() => tilt(-1)} up={() => scene?.holdAngle(0)}><Icon n="down" /><kbd>S</kbd></Hold></div></div>
      <p className="num">{h.last ? `${t('lastShot')}: ${h.last.angle.toFixed(1)}°, ${t('power').toLowerCase()} ${h.last.power.toFixed(0)}` : ''}</p></section>
    <section className="dk-fire"><Fire /><p>{t('dkFire')}</p></section>
  </div><Guide /></>;
}
const Mouse = () => <svg viewBox="0 0 48 40" aria-hidden className="g-mouse"><rect x="14" y="4" width="20" height="32" rx="10" /><path className="lit" d="M23 5.200V17H15v-3a9 9 0 0 1 8-8.800Z" /><path className="ln" d="M24 4v13M14.500 17h19" /></svg>;
/** What mouse and keys do. The four steps stay above the console until two shots were fired; H or the question mark shows everything at any time. */
function Guide() {
  const { guide, myTurn } = usePick((s) => ({ guide: s.guide, myTurn: s.myTurn })), shots = usePrefs((s) => s.deskShots), { t } = useT(), close = () => { battle()?.guide(false); usePrefs.getState().set({ deskShots: 2 }); };
  if (!guide && (shots >= 2 || !myTurn)) return null;
  const more = [['gKeys', 'gKeysS'], ['gShell', 'gShellS'], ['gView', 'gViewS'], ['gBack', 'gBackS']] as const;
  return <div className={`guide ${guide ? 'full' : ''}`} data-hit={guide || undefined}>
    <ol><li><span><kbd>A</kbd><kbd>D</kbd></span><b>{t('g1')}</b><small>{t('g1s')}</small></li><li><span><Mouse /></span><b>{t('g2')}</b><small>{t('g2s')}</small></li><li><span className="g-force"><kbd>−</kbd><i /><kbd>+</kbd></span><b>{t('g5')}</b><small>{t('g5s')}</small></li><li><span><kbd>{t('space')}</kbd></span><b>{t('g3')}</b><small>{t('g3s')}</small></li><li><span><kbd>F</kbd><kbd>1</kbd><kbd>2</kbd></span><b>{t('g4')}</b><small>{t('g4s')}</small></li></ol>
    {guide && <dl>{more.map(([a, b]) => <div key={a}><dt>{t(a)}</dt><dd>{t(b)}</dd></div>)}</dl>}
    <footer>{!guide && <Cap label={t('gMore')} className="wide" onClick={() => battle()?.guide(true)}>{t('gMore')}</Cap>}<Cap label={t('gOk')} className="wide lit" onClick={close}>{t('gOk')}</Cap></footer>
  </div>;
}

/** On an upright screen the rival is often outside the picture: an arrow at the edge says where and how far. A tap goes there. */
function Edge() {
  const [e, set] = useState<ReturnType<NonNullable<ReturnType<typeof battle>>['edge']>>(null), { t } = useT();
  useEffect(() => { const i = setInterval(() => set(battle()?.edge() ?? null), 120); return () => clearInterval(i); }, []);
  return e && <button type="button" className={`edge ${e.right ? 'edge-r' : ''}`} aria-label={`${t('distance')} ${e.far.toFixed(1)}`} style={css({ '--t': teamColor(e.team), top: `${e.y}px` })} onClick={() => { click(); battle()?.lookAt(e.at.x, e.at.y - 30); }}><span><svg viewBox="0 0 24 24" aria-hidden><path d="M8 2 21 12 8 22l3-10L8 2Z" /></svg><b className="num">{e.far.toFixed(1)}</b></span></button>;
}

export function Hud() {
  // everything but what changes every frame; those parts read it themselves
  const h = usePick(({ power: _p, left: _l, wind: _w, ...s }) => s), { t } = useT(), p = usePrefs(), app = useApp(), scene = battle(), form = useShape(), tall = form.startsWith('tall'), touch = useThumbs();
  const self = h.tanks.find((k) => k.id === h.self) ?? h.tanks[0];
  if (!h.ready || !self) return null;
  // two people on one screen keep their sides; otherwise you are always on the left
  const left = h.kind === 'local' && h.mine.length > 1 ? h.tanks[0] : self;
  const mates = h.tanks.filter((k) => k.id !== left.id && k.team === left.team), foes = h.tanks.filter((k) => k.team !== left.team).sort((a, b) => +b.alive - +a.alive);
  // opposite you stands the rival whose turn it is, otherwise the first one still in the fight
  const rival = foes.find((k) => k.id === h.current && k.alive) ?? foes[0], rest = h.tanks.filter((k) => k.team !== left.team && k !== rival);
  const watch = !h.mine.length, dock = h.myTurn ? 'dock' : 'dock away';
  // upright, both leave the thumb rows: one stands beside the mini map, the other shares the line of the fuel gauge
  const home = h.free && <Cap label={t('recenter')} className="lit back" onClick={() => scene?.recenter()}><Icon n="target" /><Key k="C" /></Cap>;
  return <div className={`hud ${touch ? 'touch' : ''} ${watch ? '' : dock.endsWith('away') ? 'idle' : ''}`}>
    <div className="hud-tl"><Side t={left} turn={h.current === left.id} /><Mates list={mates} current={h.current} /><div className="under">{form !== 'low' && <MiniMap />}{!watch && home}
      {h.config?.mode === 'practice' && <Practice />}
      {h.kind === 'online' && <Chat />}</div></div>
    <TopCenter />
    <div className="hud-tr">
      {rival && <Side t={rival} right turn={h.current === rival.id} />}
      <div className="tools"><Mates list={rest} right current={h.current} /><div className="caps">
        {h.kind === 'online' && <span className="num ping" style={{ color: app.ping > 200 ? '#ff6a70' : app.ping > 90 ? '#ffc24a' : '#6fe58c' }}>{app.online ? `${app.ping} ms` : t('reconnecting')}</span>}
        {!touch && !watch && <Cap label={t('help')} onClick={() => scene?.guide(!h.guide)}><b>?</b><Key k="H" /></Cap>}{!touch && <Cap label={t('sound')} onClick={() => p.set({ muted: !p.muted })}><Icon n={p.muted ? 'soundOff' : 'soundOn'} /></Cap>}
        <Cap label={t('settings')} onClick={() => useHud.setState({ menu: true })}><Icon n="gear" /></Cap></div>
      </div>
    </div>
    {tall && <Edge />}
    {h.banner && <div key={h.banner.key} className="banner"><b>{h.banner.text}</b>{h.banner.sub && <span>{h.banner.sub}</span>}</div>}
    {h.flying && h.myTurn && <div className="tip"><div className="tip-in">{t('flyHint')}</div></div>}
    {(h.teleporting || h.placing) && <div className="tip"><div className="tip-in">{t(h.placing ? 'placeTarget' : 'pickSpot')}</div><Cap label={t('cancel')} className="wide" onClick={() => useHud.setState({ teleporting: false, placing: false })}>{t('cancel')}</Cap></div>}

    {!watch && touch && <Thumbs self={self} dock={dock} />}
    {!watch && !touch && <Deck self={self} dock={dock} />}
    {h.kind === 'replay' && <div className="hud-bc !w-auto"><Btn className="btn-fire" onClick={() => app.go(app.room ? 'room' : 'home')}><Icon n="close" />{t('close')}</Btn></div>}
    {watch && h.kind === 'online' && <div className="hud-bc !w-auto"><div className="read">{t('spectators')}</div></div>}
    {h.menu && <Menu />}
  </div>;
}

function Practice() {
  const { wind, gravity, config } = usePick((s) => ({ wind: s.wind, gravity: s.gravity, config: s.config })), { t } = useT(), [open, set] = useState(shape() === 'wide');
  return <div className="lab" data-hit><button type="button" onClick={() => set(!open)}>{t('practice')}<Icon n={open ? 'up' : 'down'} /></button>
    {open && <><label>{t('wind')}<span className="num">{wind.toFixed(1)}</span><input type="range" min={-MAX_WIND} max={MAX_WIND} step={0.1} value={wind} onChange={(e) => battle()?.practice({ wind: +e.target.value })} /></label>
      <label>{t('gravity')}<span className="num">{(gravity || MAPS[config!.map].gravity).toFixed(2)}</span><input type="range" min={0.2} max={2} step={0.05} value={gravity} onChange={(e) => battle()?.practice({ gravity: +e.target.value })} /></label>
      <Cap label={t('place')} className="wide" onClick={() => useHud.setState({ placing: true })}><Icon n="target" />{t('place')}</Cap></>}</div>;
}
export function Chat({ inRoom }: { inRoom?: boolean }) {
  const chat = useApp((s) => s.chat), opened = useHud((s) => s.chatOpen), open = inRoom || opened, { t } = useT(), [v, set] = useState(''), box = useRef<HTMLDivElement>(null), [, tick] = useState(0);
  useEffect(() => { box.current?.scrollTo(0, 1e6); const i = setTimeout(() => tick((n) => n + 1), 6100); return () => clearTimeout(i); }, [chat.length, open]);
  const list = open ? chat : chat.filter((m) => Date.now() - m.at < 6000).slice(-2);
  return <div className={inRoom ? 'flex h-full flex-col' : 'w-[220px]'} data-hit={open || undefined}>
    {!inRoom && <Cap label={t('chat')} className="mb-1" onClick={() => useHud.setState({ chatOpen: !open })}><Icon n="chat" /></Cap>}
    {(open || list.length > 0) && <div ref={box} data-scroll className={`${open ? 'panel' : ''} ${inRoom ? 'min-h-0 flex-1' : 'max-h-[104px]'} cut overflow-y-auto px-3 py-1.5 text-sm leading-snug`}>{list.map((m) => <p key={m.id} className="[text-shadow:0_1px_2px_#000]">{m.system ? <i className="text-steel">{m.text}</i> : <><b className="text-amber">{m.name}: </b>{m.text}</>}</p>)}</div>}
    {open && <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); if (v.trim()) void rooms.chat(v); set(''); if (!inRoom) useHud.setState({ chatOpen: false }); }}><input className="field cut !min-h-9 !text-base" autoFocus={!inRoom} maxLength={160} value={v} placeholder={t('chat')} aria-label={t('chat')} onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && useHud.setState({ chatOpen: false })} /><Btn type="submit" className="!min-h-9 !px-3">{t('send')}</Btn></form>}
  </div>;
}
function Menu() {
  const { t } = useT(), app = useApp(), h = usePick((s) => ({ myTurn: s.myTurn, config: s.config, kind: s.kind }));
  return <div className="inset-0 z-30 grid place-items-center bg-[#050a15b3]" data-hit><div className="cut panel flex max-h-[94dvh] w-[min(600px,92vw)] flex-col p-4" style={{ ['--c' as string]: '18px' }}>
    <h2 className="stencil mb-2 text-2xl">{t('settings')}</h2><div data-scroll className="min-h-0 overflow-y-auto pr-2"><SettingsBody /></div>
    <div className="mt-3 flex flex-wrap gap-2"><Btn className="btn-fire flex-1" onClick={() => useHud.setState({ menu: false })}>{t('resume')}</Btn>{h.myTurn && h.config?.mode !== 'practice' && <Btn onClick={() => { battle()?.skip(); useHud.setState({ menu: false }); }}><Icon n="skip" />{t('skip')}</Btn>}<Btn className="btn-danger" onClick={() => { if (h.kind === 'online') void rooms.leave(); app.go('home'); }}>{t('surrender')}</Btn></div>
  </div></div>;
}
