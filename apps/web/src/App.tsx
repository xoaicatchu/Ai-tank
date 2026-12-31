import { useCallback, useEffect, useRef, useState } from 'react';
import { MAPS, type MapId } from '@tl/shared';
import { loadBattle } from './game/art';
import { battle, startBattle, stopBattle } from './game/BattleScene';
import { resume, type Session } from './game/session';
import { music } from './game/sound';
import { useT } from './i18n';
import { outer } from './host';
import { connect, OFFLINE_BUILD, rooms, serverNow, setOnMatch } from './net/client';
import { useApp, useHud } from './store';
import { Garage } from './ui/Garage';
import { Hud } from './ui/Hud';
import { Account, Arsenal, Create, History, Home, Join, Leaderboard, Queue, Settings, Solo } from './ui/Menus';
import { Result } from './ui/Result';
import { Quests } from './ui/Upgrade';
import { Room } from './ui/Room';
import { Backdrop } from './ui/Stage';

type Make = (won?: boolean) => Session;

export function App() {
  const { screen, notice, go } = useApp(), { t, lang } = useT(), room = useApp((s) => s.room), online = useApp((s) => s.online), queued = useApp((s) => !!s.queue);
  const [game, setGame] = useState<{ session: Session; make: Make | null; key: number } | null>(null);
  const enter = useCallback((session: Session, make: Make | null) => { useHud.setState({ result: null }); /* or the new battle would open with the result of the last one */ setGame({ session, make, key: Date.now() }); }, []);
  const play = useCallback((make: Make, won?: boolean) => { enter(make(won), make); useApp.getState().go('battle'); }, []);
  useEffect(() => {
    setOnMatch((session) => { enter(session, null); useApp.getState().go('battle'); });
    // read-only numbers for the end-to-end tests and for profiling
    try { if (localStorage.getItem('tl-debug')) (window as unknown as { __tl: unknown }).__tl = () => battle()?.probe(); } catch { /* storage can be blocked in an embedded page */ }
    void connect(); music('menu');
    const code = new URLSearchParams(outer.location.search).get('room'), old = code ? null : resume();
    if (old) { enter(old.session, old.make); useApp.getState().go('battle'); }
    if (code) { useApp.getState().patch({ joinCode: code.toUpperCase().slice(0, 5) }); outer.history.replaceState(null, '', '/'); useApp.getState().go('join'); }
  }, []);
  // Esc leaves a page of the menu, as in every game on a computer
  useEffect(() => { const f = (e: KeyboardEvent) => { const s = useApp.getState().screen; if (e.code === 'Escape' && !['home', 'battle', 'room', 'queue'].includes(s)) useApp.getState().go('home'); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  // an invite link joins by itself as soon as the connection is up
  const auto = useRef(false);
  useEffect(() => { const c = useApp.getState().joinCode; if (online && c.length === 5 && !auto.current) { auto.current = true; if (room?.code !== c) void rooms.join(c); } }, [online, room]);
  // one press for another round: a guest is ready at once, the host starts as soon as everybody is back and ready
  const again = useApp((s) => s.again);
  useEffect(() => {
    if (!again) return; const { userId, patch } = useApp.getState(), me = room?.players.find((p) => p.id === userId);
    if (!room || !me || room.inMatch || room.ranked) { patch({ again: 0 }); return; }
    if (room.hostId !== userId) { patch({ again: 0 }); if (!me.ready) void rooms.ready(true); return; }
    if (online && !me.ready) void rooms.ready(true); // nobody waits for the host's own mark, but it tells the others
    if (online && room.players.length >= again && room.players.every((p) => p === me || p.bot || (p.ready && p.connected))) { patch({ again: 0 }); void rooms.start(); }
  }, [again, room, online]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { if (screen !== 'battle' && game) setGame(null); }, [screen, game]);
  return <>
    {screen === 'battle' && game ? <Battle key={game.key} session={game.session} play={(s) => enter(s, game.make)} again={game.make ? (won) => play(game.make!, won) : undefined} />
      : screen === 'garage' ? <Garage /> : screen === 'arsenal' ? <Arsenal /> : screen === 'quests' ? <Quests /> : screen === 'solo' ? <Solo play={play} /> : screen === 'create' ? <Create /> : screen === 'join' ? <Join /> : screen === 'queue' ? <Queue /> : screen === 'room' && room ? <Room /> : screen === 'leaderboard' ? <Leaderboard /> : screen === 'history' ? <History play={play} /> : screen === 'settings' ? <Settings /> : screen === 'account' ? <Account /> : <Home play={play} />}
    {room && !['room', 'battle'].includes(screen) && <button type="button" className="btn btn-fire to-room" onClick={() => go('room')}>{t('toRoom')} {room.code}</button>}
    {!online && !OFFLINE_BUILD && (room || queued) && <div role="status" className="notice net-lost cut panel">{t('reconnecting')}</div>}
    {screen === 'battle' && online && <Away />}
    {notice && <div role="status" className="notice cut panel">{notice}</div>}
  </>;
}
/** Who dropped out of the running match, with the seconds the server still waits. */
function Away() {
  const away = useApp((s) => s.away), tanks = useHud((s) => s.tanks), kind = useHud((s) => s.kind), me = useApp((s) => s.userId), [, tick] = useState(0), { t } = useT(), list = Object.entries(away).filter(([id]) => id !== me);
  useEffect(() => { if (!list.length) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i); }, [list.length]);
  return kind === 'online' && list.length ? <div role="status" className="notice net-lost cut panel num">{list.map(([id, until]) => <div key={id}>{tanks.find((k) => k.id === id)?.name} {t('awayWait').replace('{n}', `${Math.max(0, Math.ceil((until - serverNow()) / 1000))}`)}</div>)}</div> : null;
}
function Battle({ session, play, again }: { session: Session; play: (s: Session) => void; again?: (won: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null), ready = useHud((s) => s.ready), result = useHud((s) => s.result), [failed, setFailed] = useState(false), { t } = useT();
  useEffect(() => { let on = true; const fonts = Promise.all([document.fonts.load('800 20px "Saira Condensed"'), document.fonts.load('600 20px "Be Vietnam Pro"')]).catch(() => {}); if (failed) return; void Promise.all([loadBattle(session.snapshot().config.map, session.snapshot().tanks.map((s) => s.type)), fonts]).then(() => { if (on) startBattle(ref.current!, session, () => {}); }, () => { if (on) setFailed(true); }); return () => { on = false; stopBattle(); }; }, [session, failed]);
  return <div className="battle absolute inset-0"><div ref={ref} className="absolute inset-0" />{ready ? <Hud /> : <Loading map={session.snapshot().config.map} failed={failed} retry={() => setFailed(false)} />}{result && <Result session={session} play={play} again={again} />}</div>;
}
/** Between the menu and the battle: the name of the place, big, over the dark key art. */
function Loading({ map, failed, retry }: { map: MapId; failed: boolean; retry: () => void }) {
  const { t, l } = useT();
  return <><Backdrop dim /><div className="loading"><p>{t('loading')}</p><h2>{l(MAPS[map].name)}</h2><span>{l(MAPS[map].desc)}</span>{failed ? <button type="button" className="btn btn-fire" onClick={retry}>{t('retry')}</button> : <i className="sweep-bar" />}</div></>;
}
