import { BOSSES, PAINTS, paintStage, TANK_IDS, TANKS, WEAPONS, type TankTypeId } from '@tl/shared';
import { useEffect, type CSSProperties } from 'react';
import { buyTank, owns, upOf } from '../growth';
import { useT } from '../i18n';
import { useApp, usePrefs } from '../store';
import { Head, Icon, TankPic, TraitPic, WeaponPic } from './bits';
import { click } from '../game/sound';
import { gunOf, hpOf, TankPath, traitText } from './Path';
import { Rail } from './Rail';
import { Coin, Coins } from './Upgrade';
import { Backdrop, HeroPic } from './Stage';

export function Garage() {
  const p = usePrefs(), room = useApp((s) => s.room), look = useApp((s) => s.look), { t, l, lang } = useT(), id = look ?? p.tank, d = TANKS[id], paint = p.paints[id], mine = owns(id, p.ups), lv = upOf(id, p.ups).lv, price = d.price ?? 0, num = (n: number) => n.toLocaleString(lang === 'vi' ? 'de-DE' : 'en-US');
  const view = (t: TankTypeId) => { useApp.getState().patch({ look: null }); if (owns(t, p.ups)) p.set({ tank: t }); else useApp.getState().patch({ look: t }); };
  useEffect(() => () => useApp.getState().patch({ look: null }), []);
  const Stat = ({ k, v, n }: { k: string; v: number; n: string | number }) => <div className="stat"><span>{k}</span><b className="num">{n}</b><div className="notch"><i style={{ width: `${Math.min(1, v) * 100}%` }} /></div></div>;
  // beside the tank when there is width, at the end of the details on an upright phone; the style sheet shows one of them
  const skill = <div className="g-skill panel cut"><span className="well"><TraitPic tank={id} /></span><div><small>{t('ownTrait')}</small><b>{l(d.trait.name)}</b><p>{traitText(id, lv, l)}</p></div></div>;
  return <><Backdrop kind="hangar" /><div className="bay" aria-hidden><i className="bay-shadow" /><HeroPic key={id} type={id} paint={paint} /></div><div className="screen garage">
    <Head title={t('garage')} back={room ? 'room' : 'home'}><Coins /></Head>
    <section data-scroll className="g-left"><p className="tag" style={{ '--k': paint } as CSSProperties}>{l(d.role)}</p><h2 className="g-name">{d.name}</h2><p className="g-desc">{l(d.desc)}</p>{skill}</section>
    <section data-scroll className="g-right panel cut">{mine ? <><h3>{t('upgrade')}<span className="num">{t('level')} {lv}</span></h3><TankPath key={id} tank={id} /><p className="up-note">{t('upNote')}</p></> : <div className="buy"><h3>{t('buyTitle')}<span className="num">{t('level')} {lv}</span></h3><p>{t('buyNote').replace('{hp}', num(hpOf(id, lv))).replace('{gun}', gunOf(id, lv)).replace('{n}', `${lv}`)}</p><button type="button" className="up-go num" disabled={p.coins < price} onClick={() => { click(); if (buyTank(id)) { useApp.getState().patch({ look: null }); useApp.getState().say(`${d.name}: ${t('bought')}`); } }}>{t('buy')}<Coin />{num(price)}</button>{p.coins < price && <><i className="up-bar" style={{ ['--v' as string]: `${(p.coins / price) * 100}%` }} /><small className="num">{t('toBuy').replace('{n}', num(price - p.coins))}</small></>}<p className="up-note">{t('upNote')}</p></div>}<h3>{t('stats')}</h3><Stat k={t('hp')} v={hpOf(id, lv) / 2000} n={hpOf(id, lv)} /><Stat k={t('armor')} v={d.armor / 0.18} n={`${Math.round(d.armor * 100)}%`} /><Stat k={t('speed')} v={d.speed / 135} n={d.speed} />
      <h3>{t('shells')}</h3><ul className="g-shells">{d.shells.map((id) => <li key={id} title={`${l(WEAPONS[id].name)}. ${l(WEAPONS[id].desc)}`} style={{ '--k': WEAPONS[id].colors[1] } as CSSProperties}><WeaponPic id={id} /><span>{l(WEAPONS[id].name)}</span>{!!p.shells[id] && <em className="num">+{p.shells[id]}</em>}<b className="num">{WEAPONS[id].ammo < 0 ? '∞' : WEAPONS[id].ammo}</b></li>)}</ul>{skill}</section>
    <footer className="g-foot"><div className="chips" role="radiogroup" aria-label={t('paint')}>{PAINTS.map((c) => <button key={c} type="button" role="radio" aria-label={c} aria-checked={paint === c} style={{ '--k': c } as CSSProperties} onClick={() => { click(); p.set({ paints: { ...p.paints, [id]: c } }); }}><i /></button>)}{BOSSES.map(({ paint: c, name }, i) => { const n = paintStage(i), shut = p.stage <= n, say = shut ? t('lockedPaint').replace('{n}', `${n}`) : l(name); return <button key={c} type="button" role="radio" className={shut ? 'shut' : ''} aria-label={say} title={say} aria-checked={paint === c} style={{ '--k': c } as CSSProperties} onClick={() => { click(); if (shut) useApp.getState().say(say); else p.set({ paints: { ...p.paints, [id]: c } }); }}><i />{shut && <Icon n="lock" />}</button>; })}</div>
      <Rail at={id} className="racks">{TANK_IDS.map((k) => <button key={k} type="button" aria-pressed={id === k} aria-label={owns(k, p.ups) ? TANKS[k].name : `${TANKS[k].name}, ${TANKS[k].price} ${t('coins')}`} className={`rack ${owns(k, p.ups) ? '' : 'shut'}`} onClick={() => { click(); view(k); }}><TankPic type={k} paint={p.paints[k]} w={112} /><b>{TANKS[k].name}</b>{!owns(k, p.ups) ? <em className="price num"><Coin />{num(TANKS[k].price!)}</em> : p.tank === k && <em><Icon n="check" />{t('selected')}</em>}</button>)}</Rail></footer>
  </div></>;
}
