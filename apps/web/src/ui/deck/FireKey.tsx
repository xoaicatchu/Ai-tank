import './FireKey.css';
import { memo, useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { battle, CHARGE_SECONDS } from '../../game/BattleScene';
import { useT } from '../../i18n';
import { useHud } from '../../store';
import { cap, css, resting, useLive, usePick } from './shared';
import { useTip } from './Tip';

/** how far beside the button the mouse may let go and still fire, in CSS px */
const SLIP = 40;
/** the gauge runs clockwise over this many degrees; the rest, at the bottom, belongs to the key */
export const HALF = 152; const turn = (d: number) => `rotate(${d}deg)`;
/** Outlines of the letters, 40 high on a stem of 11: [width, path]. Drawn for this button, so the word has the same weight and corners as the tiles. */
const GLYPHS: Record<string, [number, string]> = {
  B: [29, 'M0 0H21L28 6V15L24.5 19.5L29 24V34L22 40H0ZM11 9.5H17.5V15.5H11ZM11 24H18V30.5H11Z'],
  A: [32, 'M10.5 0H21.5L32 40H20.7L18.9 32.5H13.1L11.3 40H0ZM16 11L18.6 24H13.4Z'],
  Ắ: [32, 'M10.5 0H21.5L32 40H20.7L18.9 32.5H13.1L11.3 40H0ZM16 11L18.6 24H13.4ZM3.5 -14.5H11.5L14 -10.5H18L20.5 -14.5H28.5L23.5 -5H8.5ZM13.5 -18.5L17.5 -27H27.5L21.5 -18.5Z'],
  N: [29, 'M0 0H9.5L18.5 20V0H29V40H19.5L10.5 20V40H0Z'],
  F: [24, 'M0 0H24V9.5H11V16H22V25.5H11V40H0Z'],
  I: [11, 'M0 0H11V40H0Z'],
  R: [30, 'M0 0H21L28 6V18.5L23.5 23.5L30 40H18.5L13.5 26.5H11V40H0ZM11 9.5H17.5V17H11Z'],
  E: [24, 'M0 0H24V9.5H11V15.5H22V24.5H11V30.5H24V40H0Z'],
  Y: [32, 'M0 0H11.8L16 12L20.2 0H32L21.5 24V40H10.5V24Z'],
  Ả: [32, 'M10.5 0H21.5L32 40H20.7L18.9 32.5H13.1L11.3 40H0ZM16 11L18.6 24H13.4ZM9.5 -18.5H20L24 -15V-10.5L19.5 -7.5V-4.5H12.5V-10.5L16.5 -12.500H9.5Z'],
  Ỷ: [32, 'M0 0H11.8L16 12L20.2 0H32L21.5 24V40H10.5V24ZM9.5 -18.5H20L24 -15V-10.5L19.5 -7.5V-4.5H12.5V-10.5L16.5 -12.5H9.5Z'],
  Ữ: [35, 'M0 0H11V30.5H18V0H26V-6H35V3L29 9V33L22 40H7L0 33ZM1 -8L4 -18H11L17 -14.5L18 -18H25L22 -8H15L9 -11.5L8 -8Z'],
  D: [29, 'M0 0H22L29 7V33L22 40H0ZM11 9.5V30.5H18V9.5Z'],
  U: [29, 'M0 0H11V30.5H18V0H29V33L22 40H7L0 33Z'],
  C: [27, 'M7 0H27V9.5H11V30.5H27V40H7L0 33V7Z'],
  T: [28, 'M0 0H28V9.5H19.5V40H8.5V9.5H0Z'],
  H: [29, 'M0 0H11V15H18V0H29V40H18V24.5H11V40H0Z'],
  O: [29, 'M7 0H22L29 7V33L22 40H7L0 33V7ZM11 9.5V30.5H18V9.5Z'],
  G: [29, 'M7 0H28V9.5H11V30.5H18V25H14.5V16.5H29V40H7L0 33V7Z'],
  L: [23, 'M0 0H11V30.5H23V40H0Z'],
};
const GAP = 4.5;
/** One word in capitals: solid ink behind, two flat tones in front. */
const Line = ({ text, y, k }: { text: string; y: number; k: number }) => {
  let x = 0; const parts = [...text].map((c) => { const g = GLYPHS[c] ?? [0, '']; const at = x; x += g[0] + GAP; return { at, d: g[1] }; }), w = x - GAP, all = parts.map((p, i) => <path key={i} transform={`translate(${p.at})`} d={p.d} />);
  return <g transform={`translate(55 ${y}) skewX(-7) scale(${Math.min(k, 92 / w)}) translate(${-w / 2} -20)`}><g className="ink" transform="translate(0 4)">{all}</g><g className="ink">{all}</g><g className="face">{all}</g><g className="shade" clipPath="url(#dk-fire-low)">{all}</g></g>;
};
/** The label, in the optical middle of the cap: accents stand above it, two words on two lines. */
const Word = ({ text }: { text: string }) => {
  const s = text.normalize('NFC').toUpperCase(), rows = s.split(' ');
  return <svg className="dk-fire-word" viewBox="0 0 110 110" fillRule="evenodd" aria-hidden><defs><clipPath id="dk-fire-low"><path d="M-20 21H140V60H-20Z" /></clipPath></defs>
    {rows.length > 1 ? rows.map((r, i) => <Line key={i} text={r} y={i ? (/[^A-Z]/.test(r) ? 79 : 73) : /[^A-Z]/.test(rows[1]!) ? 33 : 36} k={/[^A-Z]/.test(rows[1]!) ? 0.6 : 0.7} />) : <Line text={s} y={/[^A-Z]/.test(s) ? 62 : 54} k={0.75} />}</svg>;
};
/** point on the gauge at `d` degrees from the top */
export const on = (d: number, r: number) => `${(75 + r * Math.sin((d * Math.PI) / 180)).toFixed(2)} ${(75 - r * Math.cos((d * Math.PI) / 180)).toFixed(2)}`;
export const TICKS = Array.from({ length: 9 }, (_, i) => (i + 1) * 0.2 * HALF - HALF);

/** The one thing to press: held, the force runs until it is let go. On a computer a short press only says so. Let go well outside, nothing is fired.
 *  The rim shows the force: two half rings turn into their windows, so the compositor can run them by itself on the clock of the shot (`chargeAt`). */
export const FireKey = memo(function FireKey({ thumb }: { /** on a phone a tap fires with the force that is set, and the rim shows it */ thumb?: boolean }) {
  const { myTurn, flying, charging, left, out } = usePick((s) => ({ out: s.out, myTurn: s.myTurn, flying: s.flying, charging: s.charging, left: s.myTurn && s.endsAt && s.left <= 5 ? Math.ceil(s.left) : 0 })), { t, l } = useT(), word = out ? l({ vi: 'HUỶ', en: 'CANCEL' }) : charging ? l({ vi: 'THẢ', en: 'LET GO' }) : myTurn && !thumb ? l({ vi: flying ? 'GIỮ BAY' : 'GIỮ BẮN', en: 'HOLD' }) : t(flying ? 'fly' : 'fire');
  const pid = useRef<number | null>(null), [down, set] = useState(false), setOut = (v: boolean) => { if (useHud.getState().out !== v) useHud.setState({ out: v }); }, box = useRef<DOMRect | null>(null), one = useRef<SVGSVGElement>(null), two = useRef<SVGSVGElement>(null), needle = useRef<HTMLElement>(null);
  const free = () => { pid.current = null; set(false); setOut(false); }, near = (e: PE) => { const r = box.current!; return e.clientX > r.left - SLIP && e.clientX < r.right + SLIP && e.clientY > r.top - SLIP && e.clientY < r.bottom + SLIP; };
  useLive(thumb ? (s) => s.power : resting, (p) => { const d = (p / 100) * 2 * HALF; one.current!.style.transform = turn(Math.min(d, HALF) - HALF); two.current!.style.transform = turn(Math.max(d - HALF, 0) - HALF); needle.current!.style.transform = turn(d - HALF); });
  useEffect(() => {
    const scene = battle(); if (!charging || !scene) return;
    const run = (e: Element, ...at: number[]) => { const a = e.animate(at.map((d) => ({ transform: turn(d) })), { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' }); a.startTime = scene.chargeAt; return a; };
    const runs = [run(one.current!, -HALF, 0, 0), run(two.current!, -HALF, -HALF, 0), run(needle.current!, -HALF, 0, HALF)];
    return () => runs.forEach((a) => a.cancel());
  }, [charging]);
  // the turn can end under a held button, which then never hears of the release
  useEffect(() => { if (!myTurn) free(); }, [myTurn]);
  const tip = useTip()({ title: t(flying ? 'fly' : 'fire'), text: t(flying ? 'flyHint' : 'dkFire'), k: t('space') });
  return <section className="dk-fire">
    <button type="button" aria-label={t('fire')} disabled={!myTurn} {...tip} data-down={down && !out} data-out={out} className={`dk-fire-key fire ${myTurn ? 'live' : ''} ${charging ? 'charging' : ''} ${flying ? 'flying' : ''} ${left ? 'dk-fire-last' : ''}`} onContextMenu={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail && pid.current === null) { battle()?.press(); battle()?.release(); } }}
      onPointerDown={(e) => { tip.onPointerDown(); if (!myTurn || e.button || pid.current !== null) return; pid.current = e.pointerId; box.current = e.currentTarget.getBoundingClientRect(); cap(e); set(true); battle()?.press(); }} onPointerMove={(e) => { if (pid.current === e.pointerId) setOut(!near(e)); }}
      onPointerCancel={() => { free(); battle()?.stopCharge(); }} onPointerUp={(e) => { if (pid.current !== e.pointerId) return; const ok = near(e); free(); if (ok) battle()?.release(e.timeStamp); else battle()?.stopCharge(); }}>
      <i className="dk-fire-wave" />
      <svg className="dk-fire-rim" viewBox="0 0 150 150" aria-hidden><circle cx="75" cy="75" r="74" className="ink" /><path d={`M${on(-HALF, 66)}A66 66 0 1 1 ${on(HALF, 66)}`} className="track" /></svg>
      <span className="dk-fire-half left"><svg ref={one} viewBox="0 0 150 150" aria-hidden><path d={`M${on(-HALF, 66)}A66 66 0 0 1 ${on(0, 66)}`} /></svg></span>
      <span className="dk-fire-half right"><svg ref={two} viewBox="0 0 150 150" aria-hidden><path d={`M${on(0, 66)}A66 66 0 0 1 ${on(HALF, 66)}`} /></svg></span>
      <svg className="dk-fire-ticks" viewBox="0 0 150 150" aria-hidden>{TICKS.map((d) => <path key={d} d={`M${on(d, 60)}L${on(d, 72)}`} />)}</svg>
      <i ref={needle} className="dk-fire-needle" />
      <svg className="dk-fire-side" viewBox="0 0 150 150" aria-hidden><circle cx="75" cy="78" r="55" /></svg>
      <span className="dk-fire-cap"><svg viewBox="0 0 110 110" aria-hidden><circle cx="55" cy="55" r="54" className="body" /><path d="M2 55A53 53 0 0 1 108 55Q55 65 2 55Z" className="top" /><circle cx="55" cy="55" r="51.5" className="edge" /></svg><i /><Word text={word} /></span>
      {left ? <b className="dk-fire-left num">{left}</b> : <kbd className="dk-kbd">{t('space')}</kbd>}</button>
  </section>;
});
