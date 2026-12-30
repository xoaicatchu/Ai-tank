import './Path.css';
import { useState, type CSSProperties } from 'react';
import { armorMul, FORKS, gunMul, MASTER_LV, TALENT, tankCost, TANKS, UP_MAX, type TalentId, type TankTypeId, type LText } from '@tl/shared';
import { pickTalent, upOf, upTank } from '../growth';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { usePrefs } from '../store';
import { Drawn, Icon, TraitPic } from './bits';
import { Coin, Up } from './Upgrade';

const TEXT: Record<Exclude<TalentId, 'MASTER'>, { name: LText; desc: LText; pic: string }> = {
  FUEL: { pic: 'icon-n-FUEL', name: { vi: 'Bình xăng lớn', en: 'Big tank' }, desc: { vi: `Thêm ${TALENT.fuel} xăng mỗi lượt`, en: `${TALENT.fuel} more fuel each turn` } },
  GUARD: { pic: 'icon-i-SHIELD', name: { vi: 'Khiên mở màn', en: 'Opening shield' }, desc: { vi: `Vào trận có khiên bằng ${TALENT.guard * 100}% máu`, en: `Starts with a shield of ${TALENT.guard * 100}% health` } },
  STOCK: { pic: 'icon-i-AMMO', name: { vi: 'Kho đạn', en: 'Ammo store' }, desc: { vi: 'Thêm 1 viên mỗi loại đạn có hạn', en: 'One more round of each limited shell' } },
  KIT: { pic: 'icon-n-KIT', name: { vi: 'Bộ đồ nghề', en: 'Tool box' }, desc: { vi: 'Mỗi skill dùng thêm 1 lần', en: 'Each skill works once more' } },
};
export const hpOf = (tank: TankTypeId, lv: number) => Math.round((TANKS[tank].hp * armorMul(lv) * (TANKS[tank].might ?? 1)) / 10) * 10;
export const traitText = (tank: TankTypeId, lv: number, say: (x: LText) => string) => say(TANKS[tank].trait.desc).replace('{n}', `${TANKS[tank].trait.v[lv >= MASTER_LV ? 1 : 0]}`);
export const gunOf = (tank: TankTypeId, lv: number) => `+${Math.round((gunMul(lv) * (TANKS[tank].might ?? 1) - 1) * 100)}%`;

/** The next level in one line, for the screen after a battle. */
export function TankStep({ tank }: { tank: TankTypeId }) {
  const u = upOf(tank, usePrefs((s) => s.ups)), { t } = useT(), n = u.lv + 1, more = n === MASTER_LV ? t('pathMaster') : FORKS.some((f) => f.lv === n) ? t('pathFork') : undefined;
  return <Up name={TANKS[tank].name} level={u.lv} cost={tankCost(u.lv)} now={`${t('hp')} ${hpOf(tank, u.lv)}`} next={`${hpOf(tank, n)}, ${t('damage').toLowerCase()} ${gunOf(tank, n)}`} more={more && `, ${more}`} buy={() => upTank(tank)} />;
}
/** The whole way of one tank from level 1 to 10: what a level brings, the two forks, and the end of the road. */
export function TankPath({ tank }: { tank: TankTypeId }) {
  const u = upOf(tank, usePrefs((s) => s.ups)), coins = usePrefs((s) => s.coins), { t, l } = useT(), full = u.lv >= UP_MAX, cost = tankCost(u.lv), [hit, set] = useState(0), trait = TANKS[tank].trait;
  return <div className="path">
    <ol className="path-road" role="img" aria-label={`${t('level')} ${u.lv}/${UP_MAX}`} style={{ '--v': (u.lv - 1) / (UP_MAX - 1) } as CSSProperties}>{Array.from({ length: UP_MAX }, (_, i) => { const n = i + 1, f = FORKS.findIndex((x) => x.lv === n); return <li key={n} className={`${n <= u.lv ? 'got' : ''} ${n === u.lv ? 'here' : ''} ${f >= 0 || n === MASTER_LV ? 'stop' : ''}`}><span className="num">{n}</span></li>; })}</ol>
    <div className="path-next"><dl className="num"><div><dt>{t('hp')}</dt><dd>{hpOf(tank, u.lv)}{!full && <><Icon n="right" /><b>{hpOf(tank, u.lv + 1)}</b></>}</dd></div><div><dt>{t('damage')}</dt><dd>{gunOf(tank, u.lv)}{!full && <><Icon n="right" /><b>{gunOf(tank, u.lv + 1)}</b></>}</dd></div></dl>
      <button type="button" key={hit} className={`up-go num ${hit ? 'path-hit' : ''}`} disabled={full || coins < cost} aria-label={full ? t('upMax') : `${t('upgrade')} ${TANKS[tank].name}, ${cost} ${t('coins')}`} onClick={() => { click(); upTank(tank); set(hit + 1); }}>{full ? t('upMax') : <>{t('upgrade')}<Coin />{cost}</>}</button></div>
    {FORKS.map((f, i) => { const open = u.lv >= f.lv; return <section key={f.lv} className={`path-fork ${open ? '' : 'shut'}`}><h4><b className="num">{t('level')} {f.lv}</b>{open ? t('pathPick') : t('pathShut').replace('{n}', `${f.lv}`)}</h4><div role="radiogroup" aria-label={`${t('level')} ${f.lv}`}>{f.talents.map((id, k) => { const d = TEXT[id as keyof typeof TEXT], on = open && u.pick[i] === k; return <button key={id} type="button" role="radio" aria-checked={on} disabled={!open} onClick={() => { click(); pickTalent(tank, i, k as 0 | 1); }}><Drawn name={d.pic}>{null}</Drawn><span><b>{l(d.name)}</b><small>{l(d.desc)}</small></span></button>; })}</div></section>; })}
    <section className={`path-fork master ${full ? '' : 'shut'}`}><h4><b className="num">{t('level')} {MASTER_LV}</b>{t('pathMaster')}</h4><p><TraitPic tank={tank} /><span><b>{l(trait.name)} II</b><small>{l(trait.desc).replace('{n}', `${trait.v[1]}`)}</small></span></p></section>
  </div>;
}
