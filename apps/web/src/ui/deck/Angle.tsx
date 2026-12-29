import './Angle.css';
import { memo, useEffect, useRef, type PointerEvent as PE, type WheelEvent } from 'react';
import { battle } from '../../game/BattleScene';
import { useT } from '../../i18n';
import { useHud } from '../../store';
import { cap, Hold, Live, useLive, usePick } from './shared';

/** The protractor. Its drawing has the centre of the half ring at 0, 0 and y upwards is negative; everything that belongs to the side the tank faces is drawn for the right and mirrored. */
const IN = 76, OUT = 97, RAD = Math.PI / 180, MARKS = [10, 20, 30, 40, 50, 60, 70, 80], NAMES = [[0, 1], [45, 1], [90, 1], [45, -1], [0, -1]];
const at = (a: number, r: number) => `${(Math.cos(a * RAD) * r).toFixed(2)} ${(-Math.sin(a * RAD) * r).toFixed(2)}`;
/** a piece of the ring between two angles; past half a turn SVG has to be told to take the long way round, or it draws an arc about another centre */
const band = (from: number, to: number, r = IN, R = OUT) => { const long = to - from > 180 ? 1 : 0; return `M${at(from, R)}A${R} ${R} 0 ${long} 0 ${at(to, R)}L${at(to, r)}A${r} ${r} 0 ${long} 1 ${at(from, r)}Z`; };
const RING = band(0, 180), QUARTER = band(0, 90), UNDER = band(-180, 0, IN - 2, OUT + 2), GRIP = band(-4, 184, IN - 4, OUT + 7), TICKS = [1, -1].map((s) => MARKS.map((a) => `M${at(s > 0 ? a : 180 - a, IN + 2)}L${at(s > 0 ? a : 180 - a, IN + (a === 30 || a === 60 ? 8 : 6))}`).join(''));
/** How far past the top the mouse goes before the tank turns round. */
const TURN = 4, UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'];
/** The last shot: the hollow triangle of the force ruler, longer than wide so that it plainly points inwards, outside the ring with its tip on the rim, so the needle never covers it. */
const WAS = `M${OUT + 1.5} 0L${OUT + 13} -4.6V4.6Z`;

/** The angle of the gun: grab the ring anywhere, turn the wheel, or hold W and S. The angle changes with every frame, so figure, needle and filled arc are drawn past React. `dk-aim` and `stencil` are what the tests look for. */
export const Angle = memo(function Angle() {
  const { myTurn, charging, last } = usePick((s) => ({ myTurn: s.myTurn, charging: s.charging, last: s.last })), { t, l } = useT(), off = !myTurn || charging;
  const ring = useRef<SVGPathElement>(null), side = useRef<SVGGElement>(null), arc = useRef<SVGPathElement>(null), needle = useRef<SVGGElement>(null), names = useRef<SVGGElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null), holds = useRef(false), rolled = useRef(0);
  useLive((s) => s.angle, (a) => { const turn = `rotate(${-a})`; arc.current!.setAttribute('transform', turn); needle.current!.setAttribute('transform', turn); ring.current!.setAttribute('aria-valuenow', `${a}`); });
  useLive((s) => s.dir, (d) => side.current!.setAttribute('transform', `scale(${d} 1)`));
  // a figure of the ring steps aside for the needle; joined to a string so that it is written only when one of them changes
  useLive((s) => NAMES.map(([a, d]) => ((a === 90 || d === s.dir) && Math.abs(s.angle - (a || 5)) < 9 ? 'under' : d !== s.dir && a !== 90 ? 'far' : s.angle > a && a < 90 ? 'ink' : 'on')).join(' '), (v) => v.split(' ').forEach((c, i) => names.current!.children[i].setAttribute('class', c)));
  const stop = () => { if (holds.current) battle()?.holdAngle(0); holds.current = false; }, hold = (d: number) => { holds.current = true; battle()?.holdAngle(d); };
  // a key that is switched off under the mouse never hears that it was let go
  useEffect(() => { if (off) { stop(); drag.current = null; } }, [off]);

  // the keyboard turns the gun in BattleScene; here it only lights the button that belongs to the key
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const held = new Set<string>(), show = () => { if (box.current) box.current.dataset.key = UP.some((k) => held.has(k)) ? 'w' : DOWN.some((k) => held.has(k)) ? 's' : ''; };
    const down = (e: KeyboardEvent) => { if (e.repeat || !(UP.includes(e.code) || DOWN.includes(e.code)) || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return; held.add(e.code); show(); };
    const up = (e: KeyboardEvent) => { if (held.delete(e.code)) show(); }, clear = () => { held.clear(); show(); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); };
  }, []);

  const aim = (e: PE) => {
    const d = drag.current, scene = battle(), h = useHud.getState(); if (!d || !scene || !h.myTurn || h.charging) return;
    const x = (e.clientX - d.x) * h.dir, y = Math.max(0, d.y - e.clientY); if (Math.hypot(x, y) < 12) return;
    const a = Math.atan2(y, x) / RAD, over = a - 90;
    if (over > TURN) scene.setDir(h.dir === 1 ? -1 : 1);
    scene.setAngle(Math.round((over > TURN ? 180 - a : Math.min(a, 90)) * 2) / 2);
  };
  const end = (e: PE) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  // one notch of a wheel is one step; a touchpad sends many small pieces, which are gathered; on a dense screen a notch counts fewer pixels. With Shift the browser reports the wheel as sideways
  const wheel = (e: WheelEvent) => {
    if (off) return; const v = (e.deltaY || e.deltaX) * (e.deltaMode ? 33 : 1); rolled.current = Math.sign(v) === Math.sign(rolled.current) ? rolled.current + v : v;
    if (Math.abs(rolled.current) < Math.min(40, 90 / devicePixelRatio)) return; battle()?.nudge(-Math.sign(v) * (e.shiftKey ? 0.1 : 1)); rolled.current = 0;
  };
  return <section ref={box} className={`dk-angle dk-aim ${charging ? 'locked' : ''}`} onWheel={wheel}>
    <svg viewBox="-100 -98 200 106">
      <defs><clipPath id="dk-angle-q"><path d={QUARTER} /></clipPath><clipPath id="dk-angle-a" clipPath="url(#dk-angle-q)"><path ref={arc} d={UNDER} /></clipPath></defs>
      <path className="dk-angle-dome" d={`M${-IN} 0A${IN} ${IN} 0 0 1 ${IN} 0Z`} />
      <path className="dk-angle-bed" d={RING} />
      <g className="dk-angle-ring">
        <path className="far" d={RING} />
        <g ref={side}>
          <path className="near" d={QUARTER} /><path className="tick" d={TICKS[0]} /><path className="tick far" d={TICKS[1]} />
          <g clipPath="url(#dk-angle-a)"><path className="arc" d={QUARTER} /><path className="tick ink" d={TICKS[0]} /></g>
          <path className="shine" d={band(0, 180, OUT - 2.2, OUT - 2.2)} /><path className="edge" d={RING} />
          {last && <g transform={`rotate(${-last.angle})`} className="last"><path d={WAS} /><path d={WAS} /></g>}
          <g ref={needle} className="needle"><path d={`M${IN - 3.5} 0L${IN + 2} -5H${OUT - 1.5}Q${OUT + 1} -5 ${OUT + 1} -2.5V2.5Q${OUT + 1} 5 ${OUT - 1.5} 5H${IN + 2}Z`} /><path d={`M${IN + 6} 0H${OUT - 4}`} /></g>
        </g>
        <g ref={names} className="names">{NAMES.map(([a, d], i) => { const r = a === 90 ? 87.5 : 88.5, p = a || 5; return <text key={i} x={Math.cos(p * RAD) * r * d} y={-Math.sin(p * RAD) * r + 4.2}>{a}</text>; })}</g>
      </g>
      <path ref={ring} className="grip" d={GRIP} data-hit role="slider" aria-label={t('angle')} aria-valuemin={0} aria-valuemax={90} tabIndex={off ? -1 : 0} aria-disabled={off}
        onMouseDown={(e) => e.preventDefault() /* the mouse does not leave the keyboard's focus here */}
        onPointerDown={(e) => { if (off || e.button || drag.current) return; const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); drag.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + (r.height * 98) / 106 }; cap(e); aim(e); }}
        onPointerMove={(e) => drag.current?.id === e.pointerId && aim(e)} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} />
    </svg>
    <Live className="num stencil" of={(s) => `${s.angle.toFixed(1)}°`} />
    <Hold label={`${t('angle')} -`} className="dk-btn dk-angle-key less" disabled={off} down={() => hold(-1)} up={stop}><svg viewBox="0 0 12 7" aria-hidden><path d="M2 1.5 6 5.5 10 1.5" /></svg><kbd className="dk-kbd">S</kbd></Hold>
    {last && <span className="dk-angle-was num" title={t('lastShot')} aria-label={`${l({ vi: 'Góc phát trước', en: 'Last angle' })} ${last.angle.toFixed(1)}°`}><svg viewBox="0 0 12 10" aria-hidden><path d="M1.2 1.2H10.8L6 8.8Z" /></svg>{last.angle.toFixed(1)}°</span>}
    <Hold label={`${t('angle')} +`} className="dk-btn dk-angle-key more" disabled={off} down={() => hold(1)} up={stop}><svg viewBox="0 0 12 7" aria-hidden><path d="M2 5.5 6 1.5 10 5.5" /></svg><kbd className="dk-kbd">W</kbd></Hold>
  </section>;
});
