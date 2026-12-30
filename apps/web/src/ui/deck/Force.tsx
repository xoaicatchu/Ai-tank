import './Force.css';
import { memo, useEffect, useRef, type PointerEvent as PE } from 'react';
import { battle, CHARGE_SECONDS } from '../../game/BattleScene';
import { useT } from '../../i18n';
import { useHud } from '../../store';
import { cap, force, Hold, useChargeText, useLive, usePick } from './shared';

/** The ruler is 380 wide for 0 to 100, so one mark of 5 is 19. Its outline is drawn once, 3 outside that box on every side. */
const W = 380, H = 34, TENS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const line = (v: number, h: number) => `M${(v * W) / 100} ${H}v${-h}`;
const FIVES = TENS.slice(0, 10).map((v) => line(v + 5, 8)).join(''), LONG = TENS.slice(1, 10).map((v) => line(v, v === 50 ? 22 : 15)).join('');
/** The minus or plus key: a step for each press, and on while held; a tenth of a step with Shift. */
const Step = ({ d, off, name, by }: { d: 1 | -1; off: boolean; name: string; by: () => number }) => <Hold label={`${name} ${d > 0 ? '+' : '-'}`} className="dk-btn dk-force-step" disabled={off} down={() => battle()?.holdPower(d * by())} up={() => battle()?.holdPower(0)}><svg viewBox="0 0 16 16" aria-hidden><path d={d > 0 ? 'M8 2v12M2 8h12' : 'M2 8h12'} /></svg></Hold>;
/** The long ruler every artillery player knows: set the force on it, it stays there until it is changed. The hollow mark is the last shot.
 *  Needle, cover and figure follow the store past React; while the force runs, the browser's compositor moves needle and cover by itself. */
export const Force = memo(function Force() {
  const { last, canAim, charging } = usePick((s) => ({ last: s.last, canAim: s.canAim, charging: s.charging })), { t, l } = useT(), off = !canAim || charging;
  const hit = useRef<HTMLDivElement>(null), cover = useRef<HTMLElement>(null), now = useRef<HTMLSpanElement>(null), num = useRef<HTMLSpanElement>(null), drag = useRef<{ id: number; l: number; w: number } | null>(null), fine = useRef(false);
  useLive((s) => s.power, (p) => { cover.current!.style.transform = now.current!.style.transform = `translateX(${p}%)`; num.current!.textContent = force(p); hit.current!.setAttribute('aria-valuenow', `${p}`); });
  useChargeText(num, charging);
  // both run on the clock of the shot (`chargeAt`): what is seen is what is fired
  useEffect(() => {
    const scene = battle(); if (!charging || !scene) return;
    const runs = [cover.current!, now.current!].map((e) => { const a = e.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' }); a.startTime = scene.chargeAt; return a; });
    return () => runs.forEach((a) => a.cancel());
  }, [charging]);
  const by = () => (fine.current ? 0.1 : 1), set = (e: PE) => { const d = drag.current!; battle()?.setPower(Math.round(((e.clientX - d.l) / d.w) * 200) / 2); }, end = () => { drag.current = null; };
  return <section className={`dk-force force ${charging ? 'charging' : ''}`} onPointerDownCapture={(e) => { fine.current = e.shiftKey; }}>
    <div className="dk-force-row">
      <Step d={-1} off={off} name={t('power')} by={by} />
      <span className="dk-force-side of">{t('power')}</span>
      <span ref={num} className="dk-force-num force-num num" />
      <span className="dk-force-side" title={last ? `${l({ vi: 'Lực phát trước', en: 'Last force' })} ${force(last.power)}` : undefined}>{last && <><svg viewBox="-7 -9.5 14 11" aria-hidden><path d="M-5.5-8H5.500L0 .5Z" /></svg><b className="num">{force(last.power)}</b></>}</span>
      <Step d={1} off={off} name={t('power')} by={by} />
    </div>
    {/* with Shift the browser turns the wheel sideways, hence deltaX */}
    <div ref={hit} data-hit role="slider" aria-label={t('power')} aria-valuemin={0} aria-valuemax={100} tabIndex={0} className="dk-force-hit" onWheel={(e) => { if (!off) battle()?.setPower(useHud.getState().power - Math.sign(e.deltaY || e.deltaX) * (e.shiftKey ? 0.1 : 1)); }}
      onPointerDown={(e) => { if (off || e.button) return; const r = e.currentTarget.getBoundingClientRect(); drag.current = { id: e.pointerId, l: r.left, w: r.width }; cap(e); set(e); }} onPointerMove={(e) => drag.current?.id === e.pointerId && set(e)} onPointerUp={end} onPointerCancel={end}>
      <div className="dk-force-track"><i /><s ref={cover} /></div>
      <svg className="dk-force-frame" viewBox={`-3 -3 ${W + 6} ${H + 6}`} aria-hidden>
        <path className="tick" d={FIVES + LONG} />
        <path className="lit" d="M10.4 2H374Q378 2 378 6V23.6L369.6 32H6Q2 32 2 28V10.4Z" />
        <path className="ink" d="M10-1.25H375Q381.25-1.25 381.25 5V24L370 35.25H5Q-1.25 35.25-1.25 29V10Z" />
      </svg>
      <div className="dk-force-scale">{TENS.map((v) => <span key={v} className="num" style={{ left: `${v}%` }}>{v}</span>)}</div>
      {last && <span className="dk-force-last" style={{ left: `${last.power}%` }}><svg viewBox="-9 -11 18 48" aria-hidden><path className="ink" d="M-5.5-8H5.500L0 .5Z" /><path d="M-5.5-8H5.500L0 .5Z" /></svg></span>}
      <span ref={now} className="dk-force-now"><i /></span>
    </div>
  </section>;
});
