import { useEffect, useState } from 'react';
import { BOSSES, MAPS, WEAPONS } from '@tl/shared';
import { fetchReplay, queue, rooms } from '../net/client';
import { ReplaySession, type LocalSession, type Session } from '../game/session';
import { errText, FALL, useT } from '../i18n';
import { settle, type Earned } from '../growth';
import { useApp, useHud, usePrefs } from '../store';
import { Btn, Icon, TankPic } from './bits';
import { ShellIcon } from './shells';
import { Pay } from './Upgrade';
import { HeroPic, KeyArt } from './Stage';

export function Result({ session, play, again }: { session: Session; play: (s: Session) => void; again?: (won: boolean) => void }) {
  // a replay ends on the result of the battle it was opened from
  const seen = session.kind === 'replay' ? (session as ReplaySession) : null, own = seen?.from ?? session, { mine, team } = own;
  const { result: r, eloDelta: elo, config, fallen } = useHud(), eloDelta = seen?.elo ?? elo, app = useApp(), { t, l } = useT();
  // booked once, when the result first shows; nothing to press can lose it
  const [earned, book] = useState<Earned | null>(null), stage = config?.stage, worn = usePrefs((s) => s.paints);
  useEffect(() => { if (r) book(settle(own, r)); }, [r, own]);
  if (!r) return null;
  const single = team !== null, won = single && r.winner === team, head = r.winner === null ? t('draw') : !single ? (r.winner !== null && r.players.filter((p) => p.team === r.winner).length > 1 ? t('teamWon').replace('{n}', `${r.winner + 1}`) : t('nameWon').replace('{n}', () => r.players.find((p) => p.won)?.name ?? '')) : won ? t('victory') : t('defeat');
  const hunt = config?.hunt, vans = r.players.find((p) => p.id === 'me')?.kills ?? 0;
  const xp = r.players.find((p) => mine.includes(p.id))?.xp, online = own.kind === 'online';
  // after the battle nobody is ready; whoever is again wants another round
  const eager = online && app.room && !app.room.ranked && !app.room.inMatch ? app.room.players.filter((p) => !p.bot && p.ready && p.connected && p.id !== app.userId).map((p) => p.name) : [];
  // who is still there for another round; somebody who only watches now has not left
  const room = online && app.room && !app.room.ranked ? app.room : null, here = new Set(room?.players.map((p) => p.id)), gone = room ? r.players.filter((p) => !p.bot && p.id !== app.userId && !here.has(p.id)) : [], left = gone.filter((p) => !room!.spectators.some((s) => s.id === p.id)), alone = gone.length > 0 && !room!.players.some((p) => p.id !== app.userId);
  const watch = async () => { try { const s = new ReplaySession(seen ? seen.data : session.kind === 'local' ? structuredClone((session as LocalSession).replay()) : await fetchReplay(session.matchId)); s.from = seen ? seen.from : session; s.elo = eloDelta; play(s); } catch (e) { app.say(errText((e as Error).message)); } };
  const star = r.players.find((p) => mine.includes(p.id) && (single || p.won)) ?? r.players.find((p) => p.mvp) ?? r.players[0], paint = useHud.getState().tanks.find((k) => k.id === star?.id)?.paint ?? '#7a8594', mood = r.winner === null ? (config?.hunt ? 'win' : 'even') : won || !single ? 'win' : 'loss';
  return <div className={`result ${mood} ${earned ? 'paid' : ''}`}><KeyArt className="res-art" /><i className="rays" aria-hidden />
    <div className="res-main"><header><i aria-hidden /><h2 className={`res-head ${head.length > 12 ? 'long' : ''}`}>{hunt && !won ? t('huntOver') : head}</h2><i aria-hidden /></header>{won && r.reason === 'forfeit' && <p className="res-why">{t('foeLeft')}</p>}{fallen.length > 0 && config && <p className="res-why fell">{fallen.map((id) => r.players.find((p) => p.id === id)?.name).filter(Boolean).join(', ')} {l(FALL[MAPS[config.map].hazard])}</p>}{hunt && <p className="res-xp num">{t('huntHit').replace('{n}', `${vans}/${r.players.length - 1}`)}</p>}{!hunt && xp !== undefined && <p className="res-xp num">{stage && <>{t('stage')} {stage}, </>}+{xp} {t('xp')}</p>}
    <div className="res-body">{star && <div className="res-star"><HeroPic type={star.type} paint={earned?.paint !== undefined && worn[star.type] === BOSSES[earned.paint].paint ? worn[star.type] : paint} /><b>{star.name}</b></div>}
    <div data-scroll className="res-table panel cut"><table className="num"><thead><tr>{[t('player'), t('damage'), t('shots'), t('hits'), t('accuracy'), t('kills'), t('favorite'), ...(config?.ranked ? [t('elo')] : [])].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
      <tbody>{[...r.players].sort((a, b) => +mine.includes(b.id) - +mine.includes(a.id) || +b.won - +a.won || b.damage - a.damage).map((p) => { const d = eloDelta[p.id]; const tank = useHud.getState().tanks.find((k) => k.id === p.id); return <tr key={p.id} className={!mine.includes(p.id) ? '' : single || p.won ? 'mine' : 'mine plain'}><td className="res-name"><div><TankPic type={p.type} paint={tank?.paint ?? '#7a8594'} w={42} /><span className="truncate">{p.name}</span>{p.mvp && <span className="mvp"><Icon n="crown" className="icon" />MVP</span>}</div></td><td data-l={t('damage')} className="strong">{p.damage}</td><td data-l={t('shots')}>{p.shots}</td><td data-l={t('hits')}>{p.hits}</td><td data-l={t('accuracy')}>{p.accuracy}%</td><td data-l={t('kills')}>{p.kills}</td><td data-l={t('favorite')} className="res-fav">{p.favorite ? <span title={l(WEAPONS[p.favorite].name)}><ShellIcon id={p.favorite} w={30} /></span> : '0'}</td>{config?.ranked && <td data-l={t('elo')} className="strong res-elo">{d ? <>{d.before + d.delta} <span className={d.delta >= 0 ? 'text-ok' : 'text-alarm'}>{d.delta >= 0 ? '+' : ''}{d.delta}</span></> : ''}</td>}</tr>; })}</tbody></table></div>
    </div></div>{earned && star && <Pay e={earned} tank={star.type} />}{eager.length > 0 && <p role="status" className="res-why res-again">{eager.join(', ')} {t('wantsAgain')}</p>}{left.length > 0 && !(won && r.reason === 'forfeit') && <p role="status" className="res-why">{left.map((p) => p.name).join(', ')} {t('leftRoom')}</p>}<footer>
      <Btn className="btn-ghost" onClick={() => { if (online) void rooms.leave(); app.go('home'); }}>{t('home')}</Btn>
      <Btn onClick={() => void watch()}>{t('replay')}</Btn>
      {online && config?.ranked && <Btn className="btn-fire" onClick={async () => { await rooms.leave(); void queue.join('1v1', true); }}>{t('next')}</Btn>}
      {app.room && !app.room.ranked && <><Btn className={alone ? 'btn-fire' : ''} onClick={() => app.go('room')}>{t('toRoom')}</Btn>{online && mine.length > 0 && !alone && <Btn className="btn-fire" onClick={() => { app.patch({ again: r.players.length - gone.length }); app.go('room'); }}>{t('rematch')}</Btn>}</>}
      {again && own.kind === 'local' && <Btn autoFocus className="btn-fire btn-next" onClick={() => again(won)}>{hunt ? t('huntNext') : !stage ? t('nextMatch') : won ? `${t('toStage')} ${stage + 1}` : `${t('retryStage')} ${stage}`}</Btn>}
    </footer></div>;
}
