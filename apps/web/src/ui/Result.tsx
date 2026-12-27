import { WEAPONS } from '@tl/shared';
import { fetchReplay, queue, rooms } from '../net/client';
import { ReplaySession, type LocalSession, type Session } from '../game/session';
import { errText, useT } from '../i18n';
import { useApp, useHud } from '../store';
import { Btn, Icon, ShellPic, TankPic } from './bits';

export function Result({ session, play, again }: { session: Session; play: (s: Session) => void; again?: () => void }) {
  const { result: r, mine, team, eloDelta, config } = useHud(), app = useApp(), { t, l } = useT();
  if (!r) return null;
  const single = team !== null, won = single && r.winner === team, head = r.winner === null ? t('draw') : !single ? r.players.find((p) => p.won)?.name ?? t('finished') : won ? t('victory') : t('defeat');
  const xp = r.players.find((p) => mine.includes(p.id))?.xp, online = session.kind === 'online';
  const watch = async () => { try { play(new ReplaySession(session.kind === 'local' ? structuredClone((session as LocalSession).replay()) : session.kind === 'replay' ? (session as ReplaySession).data : await fetchReplay(session.matchId))); } catch (e) { app.say(errText((e as Error).message)); } };
  return <div className="absolute inset-0 z-40 grid place-items-center bg-[#050a15a6] p-3"><div className="cut panel flex max-h-full w-[min(920px,96vw)] flex-col" style={{ ['--c' as string]: '20px' }}>
    <div className={`flex items-center justify-between gap-4 px-6 py-2 sm:py-4 ${won || !single ? 'bg-[linear-gradient(90deg,#b45309,#ffb020)] text-[#2a1502]' : r.winner === null ? 'bg-[#3a4a68]' : 'bg-[linear-gradient(90deg,#4a0f1a,#8f2234)]'}`}><h2 className="stencil text-3xl leading-none sm:text-5xl">{head}</h2>{xp !== undefined && <span className="num text-lg font-bold sm:text-2xl">+{xp} {t('xp')}</span>}</div>
    <div data-scroll className="min-h-0 overflow-auto px-3 py-2"><table className="num w-full border-separate border-spacing-y-1 text-sm sm:text-base"><thead><tr className="text-left text-sm text-steel">{[t('player'), t('damage'), t('shots'), t('hits'), t('accuracy'), t('kills'), t('favorite'), ...(config?.ranked ? [t('elo')] : [])].map((c, i) => <th key={i} className="px-2 font-semibold">{c}</th>)}</tr></thead>
      <tbody>{[...r.players].sort((a, b) => +b.won - +a.won || b.damage - a.damage).map((p) => { const d = eloDelta[p.id]; const tank = useHud.getState().tanks.find((k) => k.id === p.id); return <tr key={p.id} className={mine.includes(p.id) ? 'bg-[#ffc94d2e]' : 'bg-[#ffffff0f]'}><td className="flex items-center gap-2 px-2 py-0.5 font-bold"><TankPic type={p.type} paint={tank?.paint ?? '#7a8594'} w={42} /><span className="max-w-[150px] truncate">{p.name}</span>{p.mvp && <span className="flex items-center gap-1 text-sm text-amber"><Icon n="crown" className="h-4 w-4 fill-current" />MVP</span>}</td><td className="px-2 font-bold">{p.damage}</td><td className="px-2">{p.shots}</td><td className="px-2">{p.hits}</td><td className="px-2">{p.accuracy}%</td><td className="px-2">{p.kills}</td><td className="px-2">{p.favorite ? <span className="flex items-center gap-1" title={l(WEAPONS[p.favorite].name)}><ShellPic id={p.favorite} w={32} /></span> : '0'}</td>{config?.ranked && <td className="px-2 font-bold">{d ? <>{d.before + d.delta} <span className={d.delta >= 0 ? 'text-ok' : 'text-alarm'}>{d.delta >= 0 ? '+' : ''}{d.delta}</span></> : ''}</td>}</tr>; })}</tbody></table></div>
    <div className="flex flex-wrap justify-end gap-2 px-4 pb-3 pt-1">
      <Btn className="btn-ghost" onClick={() => { if (online) void rooms.leave(); app.go('home'); }}>{t('home')}</Btn>
      <Btn onClick={() => void watch()}>{t('replay')}</Btn>
      {online && config?.ranked && <Btn className="btn-fire" onClick={async () => { await rooms.leave(); void queue.join('1v1', true); }}>{t('next')}</Btn>}
      {app.room && !app.room.ranked && <Btn className="btn-fire" onClick={() => app.go('room')}>{t('toRoom')}</Btn>}
      {again && session.kind !== 'online' && <Btn className="btn-fire" onClick={again}>{t('again')}</Btn>}
    </div></div></div>;
}
