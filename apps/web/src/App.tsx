import { useCallback, useEffect, useRef, useState } from 'react';
import { loadBattle } from './game/art';
import { battle, startBattle, stopBattle } from './game/BattleScene';
import type { Session } from './game/session';
import { music } from './game/sound';
import { useT } from './i18n';
import { connect, rooms, setOnMatch } from './net/client';
import { useApp, useHud } from './store';
import { MenuScene } from './ui/Garage';
import { Hud } from './ui/Hud';
import { Arsenal, Create, Garage, History, Home, Join, Leaderboard, Queue, Settings, Solo } from './ui/Menus';
import { Result } from './ui/Result';
import { Room } from './ui/Room';
import { Icon } from './ui/bits';

export function App() {
  const { screen, notice, go } = useApp(), { t, lang } = useT(), room = useApp((s) => s.room), online = useApp((s) => s.online);
  const [game, setGame] = useState<{ session: Session; make: (() => Session) | null; key: number } | null>(null);
  const play = useCallback((make: () => Session) => { setGame({ session: make(), make, key: Date.now() }); useApp.getState().go('battle'); }, []);
  useEffect(() => {
    setOnMatch((session) => { setGame({ session, make: null, key: Date.now() }); useApp.getState().go('battle'); });
    // read-only numbers for the end-to-end tests and for profiling
    try { if (localStorage.getItem('tl-debug')) (window as unknown as { __tl: unknown }).__tl = () => battle()?.probe(); } catch { /* storage can be blocked in an embedded page */ }
    void connect(); music('menu');
    const code = new URLSearchParams(location.search).get('room');
    if (code) { useApp.getState().patch({ joinCode: code.toUpperCase().slice(0, 5) }); history.replaceState(null, '', '/'); useApp.getState().go('join'); }
  }, []);
  // an invite link joins by itself as soon as the connection is up
  const auto = useRef(false);
  useEffect(() => { const c = useApp.getState().joinCode; if (online && c.length === 5 && !auto.current && !room) { auto.current = true; void rooms.join(c); } }, [online, room]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { if (screen !== 'battle' && game) setGame(null); }, [screen, game]);
  return <>
    {['arsenal', 'solo', 'create', 'join', 'leaderboard', 'history', 'settings'].includes(screen) && <MenuScene tank={false} />}
    {screen === 'battle' && game ? <Battle key={game.key} session={game.session} play={(s) => setGame({ session: s, make: game.make, key: Date.now() })} again={game.make ? () => play(game.make!) : undefined} />
      : screen === 'garage' ? <Garage /> : screen === 'arsenal' ? <Arsenal /> : screen === 'solo' ? <Solo play={play} /> : screen === 'create' ? <Create /> : screen === 'join' ? <Join /> : screen === 'queue' ? <Queue /> : screen === 'room' && room ? <Room /> : screen === 'leaderboard' ? <Leaderboard /> : screen === 'history' ? <History play={play} /> : screen === 'settings' ? <Settings /> : <Home />}
    {room && !['room', 'battle'].includes(screen) && <button type="button" className="btn btn-fire absolute left-1/2 top-[calc(10px+var(--st))] z-20 -translate-x-1/2" onClick={() => go('room')}>{t('toRoom')} {room.code}</button>}
    {notice && <div role="status" className="cut pointer-events-none absolute left-1/2 top-[17%] z-50 max-w-[80vw] -translate-x-1/2 panel px-5 py-2 text-center font-bold text-amber">{notice}</div>}
    <div className="rotate absolute inset-0 z-[60] flex-col items-center justify-center gap-4 bg-hull p-8 text-center text-xl font-bold"><Icon n="flip" className="h-16 w-16 fill-amber" />{t('rotate')}</div>
  </>;
}
function Battle({ session, play, again }: { session: Session; play: (s: Session) => void; again?: () => void }) {
  const ref = useRef<HTMLDivElement>(null), ready = useHud((s) => s.ready), result = useHud((s) => s.result), [failed, setFailed] = useState(false), { t } = useT();
  useEffect(() => { let on = true; const fonts = Promise.all([document.fonts.load('800 20px "Saira Condensed"'), document.fonts.load('600 20px "Be Vietnam Pro"')]).catch(() => {}); if (failed) return; void Promise.all([loadBattle(session.snapshot().config.map), fonts]).then(() => { if (on) startBattle(ref.current!, session, () => {}); }, () => { if (on) setFailed(true); }); return () => { on = false; stopBattle(); }; }, [session, failed]);
  return <div className="battle absolute inset-0"><div ref={ref} className="absolute inset-0" />{ready ? <Hud /> : <div className="stencil absolute inset-0 grid place-items-center text-2xl">{failed ? <button type="button" className="btn btn-fire" onClick={() => setFailed(false)}>{t('retry')}</button> : t('loading')}</div>}{result && <Result session={session} play={play} again={again} />}</div>;
}
