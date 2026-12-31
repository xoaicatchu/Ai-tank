import './Force.css';
import { memo, useEffect, useRef } from 'react';
import { battle, CHARGE_SECONDS } from '../../game/BattleScene';
import { useT } from '../../i18n';
import { complain } from './Note';
import { force, resting, useChargeText, useLive, usePick } from './shared';

/** The ruler is 380 wide for 0 to 100, so one mark of 5 is 19. Its outline is drawn once, 3 outside that box on every side. */
const W = 380, H = 34, TENS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const line = (v: number, h: number) => `M${(v * W) / 100} ${H}v${-h}`;
const FIVES = TENS.slice(0, 10).map((v) => line(v + 5, 8)).join(''), LONG = TENS.slice(1, 10).map((v) => line(v, v === 50 ? 22 : 15)).join('');
/** The long ruler every artillery player knows. It only shows: empty until the force runs, which takes holding Space or the button. The hollow mark is the last shot.
 *  Needle, cover and figure follow the store past React; while the force runs, the browser's compositor moves needle and cover by itself. */
export const Force = memo(function Force() {
  const { last, myTurn, charging } = usePick((s) => ({ last: s.last, myTurn: s.myTurn, charging: s.charging })), { t, l } = useT(), wait = myTurn && !charging;
  const hit = useRef<HTMLDivElement>(null), cover = useRef<HTMLElement>(null), now = useRef<HTMLSpanElement>(null), num = useRef<HTMLSpanElement>(null);
  useLive(resting, (p) => { cover.current!.style.transform = now.current!.style.transform = `translateX(${p}%)`; num.current!.textContent = force(p); hit.current!.setAttribute('aria-valuenow', `${p}`); });
  useChargeText(num, charging);
  // both run on the clock of the shot (`chargeAt`): what is seen is what is fired
  useEffect(() => {
    const scene = battle(); if (!charging || !scene) return;
    const runs = [cover.current!, now.current!].map((e) => { const a = e.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], { duration: CHARGE_SECONDS * 1000, iterations: Infinity, direction: 'alternate' }); a.startTime = scene.chargeAt; return a; });
    return () => runs.forEach((a) => a.cancel());
  }, [charging]);
  return <section className={`dk-force force ${charging ? 'charging' : ''} ${wait ? 'wait' : ''}`}>
    <div className="dk-force-row">
      <p className="dk-force-how"><kbd className="dk-kbd">{t('space')}</kbd>{l({ vi: 'Giữ cho lực chạy, nhả để bắn', en: 'Hold to run the force, let go to fire' })}</p>
      <span className="dk-force-side of">{t('power')}</span>
      <span ref={num} className="dk-force-num force-num num" />
      <span className="dk-force-side" title={last ? `${l({ vi: 'Lực phát trước', en: 'Last force' })} ${force(last.power)}` : undefined}>{last && <><svg viewBox="-7 -9.5 14 11" aria-hidden><path d="M-5.5-8H5.500L0 .5Z" /></svg><b className="num">{force(last.power)}</b></>}</span>
    </div>
    <div ref={hit} data-hit role="meter" aria-label={t('power')} aria-valuemin={0} aria-valuemax={100} className="dk-force-hit" onPointerDown={(e) => { if (wait && !e.button) complain('middle', l({ vi: 'Giữ phím Cách hoặc nút BẮN cho lực chạy', en: 'Hold Space or FIRE to run the force' })); }}>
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
