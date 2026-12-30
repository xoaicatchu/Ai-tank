import { useState } from 'react';
import { BOSSES, bossOf, nextBoss, paintStage, missionsOf, GIFTS, shellExtra, startLevel, TANKS, UP_MAX, upCost, WEAPONS, type TankTypeId, type WeaponId } from '@tl/shared';
import { buyTank, daily, doubles, gift, nextTank, takeGift, takeMission, upShell, waiting, type Earned } from '../growth';
import { click } from '../game/sound';
import { useT, type Key } from '../i18n';
import { usePrefs } from '../store';
import { Icon, Page, TankPic, WeaponPic } from './bits';
import { grownDamage } from './deck/shared';
import { TankStep } from './Path';

export const Coin = () => <svg viewBox="0 0 24 24" className="coin" aria-hidden><circle cx="12" cy="12" r="11" fill="#7a3d04" /><circle cx="12" cy="12" r="9.600" fill="#ffc53d" /><circle cx="12" cy="12" r="7" fill="#f09a1a" /><path d="m12 7 1.500 3.300 3.600.4-2.700 2.400.8 3.500-3.200-1.800-3.200 1.800.8-3.500-2.700-2.400 3.600-.4Z" fill="#fff3c4" /></svg>;
export const Coins = () => { const n = usePrefs((s) => s.coins), { t, lang } = useT(); return <span className="coins num" aria-label={`${n} ${t('coins')}`}><Coin />{n.toLocaleString(lang === 'vi' ? 'de-DE' : 'en-US')}</span>; };
export const useWaiting = () => { const d = usePrefs((s) => s.daily), g = usePrefs((s) => s.gift); return waiting(daily(d), gift(g).open); };

/** One thing to improve: its level, what the next step brings, and the price on the button. */
export function Up({ name, level, cost, now, next, more, buy, pic }: { name: string; level: number; cost: number; now: string; next: string; more?: string; buy: () => void; pic?: React.ReactNode }) {
  const { t } = useT(), coins = usePrefs((s) => s.coins), full = level >= UP_MAX, [hit, set] = useState(0);
  return <div className="up">{pic && <span className="up-pic">{pic}</span>}
    <div className="up-text"><b><span>{name}</span><em className="num">{t('level')} {level}</em></b><p className="num">{now}{!full && <> <Icon n="right" /> <strong>{next}</strong></>}{more && <span>{more}</span>}</p><i className="up-bar" style={{ ['--v' as string]: `${(level / UP_MAX) * 100}%` }}>{hit > 0 && <u key={hit} />}</i></div>
    <button type="button" className="up-go num" disabled={full || coins < cost} aria-label={full ? `${name}: ${t('upMax')}` : `${t('upgrade')} ${name}, ${cost} ${t('coins')}`} onClick={() => { click(); buy(); set(hit + 1); }}>{full ? t('upMax') : <><Coin />{cost}</>}</button></div>;
}
export function ShellUp({ id, pic, tank }: { id: WeaponId; pic?: boolean; tank: TankTypeId }) {
  const l = usePrefs((s) => s.shells[id] ?? 0), { t, l: tx } = useT(), w = WEAPONS[id], gun = usePrefs((s) => s.ups[tank]?.lv ?? startLevel(tank)), dmg = (n: number) => `${grownDamage(id, tank, gun, n)}`, plus = w.ammo > 0 && shellExtra(l + 1) > shellExtra(l) && l < UP_MAX;
  return <Up name={tx(w.name)} level={l} cost={upCost(l)} now={`${t('damage')} ${dmg(l)}`} next={dmg(l + 1)} more={plus ? `, ${t('upRound')}` : undefined} buy={() => upShell(id)} pic={pic && <WeaponPic id={id} />} />;
}

/** Five steps, the last one is the boss; the stages behind you are filled. */
export const RoadBar = ({ stage }: { stage: number }) => <span className="road-bar" role="img" aria-label={`${(stage - 1) % 5}/5`}>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i < (stage - 1) % 5 ? 'done' : i === (stage - 1) % 5 ? 'here' : ''} />)}</span>;
/** The goal further on: the next boss, how far it is, and what beating it brings. `won`: the paint this very battle has unlocked. */
export function BossRoad({ won, tank }: { won?: number; tank?: TankTypeId }) {
  const { t, l } = useT(), stage = usePrefs((s) => s.stage), n = nextBoss(stage), b = bossOf(n), got = won === undefined ? null : BOSSES[won], paints = usePrefs((s) => s.paints), on = !!got && !!tank && paints[tank] === got.paint;
  return <div className="boss-road"><TankPic type={b.type} paint={b.paint} w={54} /><div><b><Icon n="crown" />{t('bossStage')} {n}: {l(b.name)}</b><RoadBar stage={stage} />
    <small>{got ? <>{t('gotPaint')} {l(got.name)} <i style={{ background: got.paint }} /></> : <>{t('prize')}: {n === paintStage(BOSSES.indexOf(b)) && <>{t('newPaint')} <i style={{ background: b.paint }} />, </>}+200 {t('coins')}</>}</small></div>{got && tank && <button type="button" className="up-go paint-now" disabled={on} onClick={() => { click(); usePrefs.getState().set({ paints: { ...paints, [tank]: got.paint } }); }}>{on ? <><Icon n="check" />{t('painted')}</> : t('paintNow')}</button>}</div>;
}
/** The next tank to save for, and how far the coins reach. */
export function TankGoal() {
  const { t, l } = useT(), ups = usePrefs((s) => s.ups), coins = usePrefs((s) => s.coins), id = nextTank(ups); if (!id) return null;
  const d = TANKS[id], price = d.price!, ok = coins >= price;
  return <div className="boss-road goal"><TankPic type={id} paint={d.color} w={54} /><div><b>{d.name}, {l(d.role)}</b><i className="up-bar" style={{ ['--v' as string]: `${Math.min(1, coins / price) * 100}%` }} /><small className="num">{ok ? t('canBuy') : t('toBuy').replace('{n}', `${price - coins}`)}</small></div><button type="button" className="up-go num" disabled={!ok} onClick={() => { click(); buyTank(id); }}>{ok && t('buy')}<Coin />{price}</button></div>;
}
/** How many hunts of today still pay double. */
export const useDoubles = () => doubles(usePrefs((s) => s.hunt));
/** What the battle brought, and the three upgrades that make sense now, without leaving the result. */
export function Pay({ e, tank }: { e: Earned; tank: TankTypeId }) {
  const { t } = useT(), { pay } = e, d = daily(usePrefs((s) => s.daily)), list: [Key, number][] = e.hunt ? [['payVans', pay.base], ['damage', pay.damage], ['payClear', pay.boss], ['payDouble', pay.streak]] : [['payBase', pay.base], ['damage', pay.damage], ['payBoss', pay.boss], ['payStreak', pay.streak]];
  return <div className="pay"><div className="pay-sum panel cut"><b className="num"><Coin />+{pay.total}</b><ul>{list.filter(([, n]) => n > 0).map(([k, n]) => <li key={k}>{t(k)}{k === 'payStreak' ? ` x${e.streak}` : ''}<span className="num">+{n}</span></li>)}</ul>
    <ul className="pay-jobs">{missionsOf(d.day).map((m) => { const n = Math.min(m.goal, d.done[m.kind] ?? 0), ok = n >= m.goal, got = d.claimed.includes(m.kind); return <li key={m.kind} className={ok ? 'ok' : ''}><span>{t(`m_${m.kind}`)} {n}/{m.goal}</span>{got ? <Icon n="check" /> : ok ? <button type="button" onClick={() => { click(); takeMission(m.kind); }}><Coin />+{m.coins}</button> : <span className="num"><Coin />{m.coins}</span>}</li>; })}</ul></div>
    <div className="pay-ups panel cut">{e.hunt ? <TankGoal /> : <BossRoad won={e.paint} tank={tank} />}<h3>{t('stronger')}<Coins /></h3><div className="pay-cards"><TankStep tank={tank} /><ShellUp id={e.shell} tank={tank} /><ShellUp id="STANDARD" tank={tank} /></div></div></div>;
}

/** Gift of the day and the three jobs of the day. */
export function Quests() {
  const { t } = useT(), p = usePrefs(), g = gift(p.gift), d = daily(p.daily), at = Math.min(g.row, GIFTS.length);
  return <Page title={t('quests')} wide head={<Coins />}>
    <h2 className="sub-title">{t('giftTitle')}<span>{t('giftNote')}</span></h2>
    <div className="gifts">{GIFTS.map((c, i) => { const here = i + 1 === at, past = i + 1 < at || (here && !g.open); return <button key={i} type="button" className={`gift ${here && g.open ? 'now' : ''} ${past ? 'past' : ''}`} disabled={!here || !g.open} onClick={() => { click(); takeGift(); }}><small>{t('day')} {i + 1}</small><Coin /><b className="num">+{c}</b><em>{past ? <Icon n="check" /> : here ? t('take') : ''}</em></button>; })}</div>
    <h2 className="sub-title">{t('jobsTitle')}<span>{t('jobsNote')}</span></h2>
    <ul className="jobs">{missionsOf(d.day).map((m) => { const n = Math.min(m.goal, d.done[m.kind] ?? 0), got = d.claimed.includes(m.kind); return <li key={m.kind} className="panel cut"><div><b>{t(`m_${m.kind}`)}</b><i className="up-bar" style={{ ['--v' as string]: `${(n / m.goal) * 100}%` }} /></div><span className="num">{n}/{m.goal}</span><button type="button" className="up-go num" disabled={got || n < m.goal} onClick={() => { click(); takeMission(m.kind); }}>{got ? <Icon n="check" /> : <><Coin />{m.coins}</>}</button></li>; })}</ul>
    <h2 className="sub-title">{t('runTitle')}<span>{t('streakNote')}: {p.streak}</span></h2>
    <BossRoad /><ol className="road">{Array.from({ length: 10 }, (_, i) => { const n = Math.floor((p.stage - 1) / 10) * 10 + i + 1; return <li key={n} className={`${n < p.stage ? 'past' : n === p.stage ? 'now' : ''} ${n % 5 ? '' : 'boss'}`}><b className="num">{n}</b>{n % 5 === 0 && <small>{t('boss')}</small>}</li>; })}</ol>
  </Page>;
}
