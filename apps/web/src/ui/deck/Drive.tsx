import './Drive.css';
import { memo, useEffect, useRef } from 'react';
import { ITEM_PATHS } from '@tl/assets';
import { battle } from '../../game/BattleScene';
import { useT } from '../../i18n';
import { useHud } from '../../store';
import { Icon } from '../bits';
import { complain } from './Note';
import { Hold, Live, useLive, usePick } from './shared';
import { useTip } from './Tip';

const BARS = Array.from({ length: 10 }, (_, i) => i), LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'];
/** 0 to 1 for each of the ten bars, so the last one that is lit drains smoothly */
const part = (fuel: number, i: number) => Math.min(1, Math.max(0, fuel / 10 - i));

/** The links of the belt: stiff plates of one size, set at equal steps along two sides, two round corners and the bottom, and turned with the belt. Dashes on a line would come out as wedges in the corners. */
const LINKS = 31, R = 17.5, SIDE = 25.5, FLOOR = 152, BEND = (Math.PI * R) / 2, STEP = (2 * (SIDE + BEND) + FLOOR) / LINKS;
const BELT = Array.from({ length: LINKS }, (_, i) => {
  const s = (i + 0.5) * STEP, half = SIDE + BEND + FLOOR / 2, d = Math.min(s, 2 * half - s), right = s > half + 0.01;
  const turn = Math.min(1, Math.max(0, (d - SIDE) / BEND)) * 90, a = (turn * Math.PI) / 180;
  const x = 24 - R * Math.cos(a) + Math.max(0, d - SIDE - BEND), y = Math.min(d, SIDE) - 3.5 + R * Math.sin(a);
  return `translate(${(right ? 200 - x : x).toFixed(2)} ${y.toFixed(2)}) rotate(${(right ? turn - 90 : 90 - turn).toFixed(1)})`;
});
/** The still part: dark hull and 31 equal links of a belt from the left foot of the half ring to the right one. It reaches 8 above its box, up to those feet. */
const Track = () => <svg className="dk-drive-track" viewBox="0 0 200 44" aria-hidden>
  <path className="dk-drive-hull" d="M2 -8H198V22A22 22 0 0 1 176 44H24A22 22 0 0 1 2 22Z" />
  <g className="dk-drive-belt">{BELT.map((at) => <rect key={at} x={-3.4} y={-2.5} width={6.8} height={5} rx={1} transform={at} />)}</g>
</svg>;
/** The plate that is pressed. The right one is the same drawing mirrored. */
const End = () => <svg viewBox="0 0 66 44" aria-hidden>
  <g className="dk-drive-plate"><path className="lo" d="M12 -2H57A3 3 0 0 1 60 1V30A3 3 0 0 1 57 33H25A13 13 0 0 1 12 20Z" /><path className="hi" d="M12 -2H57A3 3 0 0 1 60 1V15.5H12Z" /><path className="rim" d="M13 -1H57A2 2 0 0 1 59 1V30A2 2 0 0 1 57 32H25A12 12 0 0 1 13 20Z" /></g>
</svg>;
const Arrow = () => <svg className="dk-drive-arrow" viewBox="0 0 12 14" aria-hidden><path d="M9.5 2.2V11.8L2 7Z" /></svg>;
const Lock = () => <svg className="dk-drive-lock" viewBox="0 0 12 14" aria-hidden><path d="M3 6.5V4.3a3 3 0 0 1 6 0v2.2" /><rect x="1" y="6.2" width="10" height="7" rx="1.4" /></svg>;

/** Backwards, forwards, and the fuel that is left: two ends of a track around a ten bar tank. The fuel falls with every frame of driving, so it is drawn past React. */
export const Drive = memo(function Drive() {
  const { canAim, myTurn, charging, low, dry, frozen } = usePick((s) => ({ canAim: s.canAim, myTurn: s.myTurn, charging: s.charging, low: s.fuel <= 30, dry: s.fuel < 0.5, frozen: !!s.tanks.find((x) => x.id === s.self)?.statuses.some((x) => x.kind === 'frozen') }));
  const { t, l } = useT(), tip = useTip(), box = useRef<HTMLElement>(null), bars = useRef<(HTMLElement | null)[]>([]);
  const empty = l({ vi: 'Hết xăng', en: 'No fuel' }), ice = l({ vi: 'Xe đang bị đóng băng', en: 'Your tracks are frozen' });
  useLive((s) => Math.min(100, Math.max(0, s.fuel)), (v) => { BARS.forEach((i) => { bars.current[i]!.style.transform = `scaleX(${part(v, i)})`; }); });
  const refuse = (why: string) => { complain('middle', why); box.current?.animate([0, -4, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 160); };
  const go = (d: -1 | 1) => { if (!myTurn) { battle()?.setDir(d); return; } if (frozen) return refuse(ice); if (dry) refuse(empty); battle()?.setMove(d); }, stop = () => battle()?.setMove(0);
  // the keyboard drives in BattleScene; here it only lights the plate that belongs to the key
  const words = useRef({ empty, refuse }); words.current = { empty, refuse };
  useEffect(() => {
    const held = new Set<string>(), show = () => { const e = box.current; if (e) e.dataset.key = LEFT.some((k) => held.has(k)) ? 'a' : RIGHT.some((k) => held.has(k)) ? 'd' : ''; };
    const down = (e: KeyboardEvent) => {
      if (e.repeat || !(LEFT.includes(e.code) || RIGHT.includes(e.code)) || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      held.add(e.code); show(); const s = useHud.getState(); if (s.myTurn && s.fuel < 0.5) words.current.refuse(words.current.empty);
    }, up = (e: KeyboardEvent) => { held.delete(e.code); show(); }, clear = () => { held.clear(); show(); };
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear); };
  }, []);
  const key = (d: -1 | 1) => <Hold label={`${t('dkDrive')} ${d < 0 ? '←' : '→'}`} className={`dk-drive-end big ${d < 0 ? 'a' : 'd'}`} disabled={!canAim} down={() => go(d)} up={stop}>
    <End /><span>{frozen && myTurn ? <Lock /> : <Arrow />}<kbd className="dk-kbd">{d < 0 ? 'A' : 'D'}</kbd></span></Hold>;
  return <section ref={box} className={`dk-drive ${low ? 'low' : ''} ${dry && myTurn ? 'dry' : ''} ${frozen && myTurn ? 'ice' : ''} ${!canAim || charging ? 'off' : myTurn ? '' : 'turn'}`}>
    <div className="dk-drive-row">
      <Track />
      {key(-1)}
      <div className="dk-drive-fuel" {...tip({ title: t('fuel'), text: !myTurn ? l({ vi: 'Chưa tới lượt bạn nên xe chưa chạy được. Bấm hai bên để quay trái, quay phải.', en: 'Not your turn, so the tank cannot drive. The two ends turn it left and right.' }) : l({ vi: 'Xăng để chạy xe trong lượt này.', en: 'What you can drive on this turn.' }), note: frozen ? ice : dry ? empty : undefined })}>
        <p>{!myTurn ? <><Lock /><em>{l({ vi: 'Chờ lượt', en: 'Wait' })}</em></> : dry ? <strong>{empty}</strong> : <><Icon d={ITEM_PATHS.FUEL} /><Live className="num" of={(s) => `${Math.round(Math.max(0, s.fuel))}`} /></>}</p>
        <div>{BARS.map((i) => <i key={i}><b ref={(e) => { bars.current[i] = e; }} /></i>)}</div>
      </div>
      {key(1)}
    </div>
  </section>;
});
