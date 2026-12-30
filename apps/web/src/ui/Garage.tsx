import { BOSSES, PAINTS, paintStage, tankLevel, TANK_IDS, TANKS, WEAPONS } from '@tl/shared';
import type { CSSProperties } from 'react';
import { useT } from '../i18n';
import { useApp, usePrefs } from '../store';
import { Head, Icon, TankPic, TraitPic, WeaponPic } from './bits';
import { click } from '../game/sound';
import { hpOf, TankPath, traitText } from './Path';
import { Coins } from './Upgrade';
import { Backdrop, HeroPic } from './Stage';

export function Garage() {
  const p = usePrefs(), room = useApp((s) => s.room), { t, l } = useT(), d = TANKS[p.tank], paint = p.paints[p.tank];
  const Stat = ({ k, v, n }: { k: string; v: number; n: string | number }) => <div className="stat"><span>{k}</span><b className="num">{n}</b><div className="notch"><i style={{ width: `${Math.min(1, v) * 100}%` }} /></div></div>;
  // beside the tank when there is width, at the end of the details on an upright phone; the style sheet shows one of them
  const skill = <div className="g-skill panel cut"><span className="well"><TraitPic tank={p.tank} /></span><div><small>{t('ownTrait')}</small><b>{l(d.trait.name)}</b><p>{traitText(p.tank, tankLevel(p.ups[p.tank]), l)}</p></div></div>;
  return <><Backdrop kind="hangar" /><div className="bay" aria-hidden><i className="bay-shadow" /><HeroPic key={p.tank} type={p.tank} paint={paint} /></div><div className="screen garage">
    <Head title={t('garage')} back={room ? 'room' : 'home'}><Coins /></Head>
    <section data-scroll className="g-left"><p className="tag" style={{ '--k': paint } as CSSProperties}>{l(d.role)}</p><h2 className="g-name">{d.name}</h2><p className="g-desc">{l(d.desc)}</p>{skill}</section>
    <section data-scroll className="g-right panel cut"><h3>{t('upgrade')}<span className="num">{t('level')} {tankLevel(p.ups[p.tank])}</span></h3><TankPath key={p.tank} tank={p.tank} /><p className="up-note">{t('upNote')}</p><h3>{t('stats')}</h3><Stat k={t('hp')} v={hpOf(p.tank, tankLevel(p.ups[p.tank])) / 2000} n={hpOf(p.tank, tankLevel(p.ups[p.tank]))} /><Stat k={t('armor')} v={d.armor / 0.18} n={`${Math.round(d.armor * 100)}%`} /><Stat k={t('speed')} v={d.speed / 135} n={d.speed} />
      <h3>{t('shells')}</h3><ul className="g-shells">{d.shells.map((id) => <li key={id} title={`${l(WEAPONS[id].name)}. ${l(WEAPONS[id].desc)}`} style={{ '--k': WEAPONS[id].colors[1] } as CSSProperties}><WeaponPic id={id} /><span>{l(WEAPONS[id].name)}</span>{!!p.shells[id] && <em className="num">+{p.shells[id]}</em>}<b className="num">{WEAPONS[id].ammo < 0 ? '∞' : WEAPONS[id].ammo}</b></li>)}</ul>{skill}</section>
    <footer className="g-foot"><div className="chips" role="radiogroup" aria-label={t('paint')}>{PAINTS.map((c) => <button key={c} type="button" role="radio" aria-label={c} aria-checked={paint === c} style={{ '--k': c } as CSSProperties} onClick={() => { click(); p.set({ paints: { ...p.paints, [p.tank]: c } }); }}><i /></button>)}{BOSSES.map(({ paint: c, name }, i) => { const n = paintStage(i), shut = p.stage <= n, say = shut ? t('lockedPaint').replace('{n}', `${n}`) : l(name); return <button key={c} type="button" role="radio" className={shut ? 'shut' : ''} aria-label={say} title={say} aria-checked={paint === c} style={{ '--k': c } as CSSProperties} onClick={() => { click(); if (shut) useApp.getState().say(say); else p.set({ paints: { ...p.paints, [p.tank]: c } }); }}><i />{shut && <Icon n="lock" />}</button>; })}</div>
      <div className="racks">{TANK_IDS.map((id) => <button key={id} type="button" aria-pressed={p.tank === id} aria-label={TANKS[id].name} className="rack" onClick={() => { click(); p.set({ tank: id }); }}><TankPic type={id} paint={p.paints[id]} w={112} /><b>{TANKS[id].name}</b>{p.tank === id && <em><Icon n="check" />{t('selected')}</em>}</button>)}</div></footer>
  </div></>;
}
