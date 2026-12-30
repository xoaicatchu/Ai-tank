import { memo, useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as PE, type ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ITEM_PATHS } from '@tl/assets';
import { FLY_COOLDOWN, HP_NOTCH, ITEMS, MAPS, MAX_WIND, TANKS, WEAPONS, type ItemId, type StatusKind } from '@tl/shared';
import { along, battle, CHARGE_SECONDS } from '../game/BattleScene';
import { teamColor } from '../game/hudInk';
import { click } from '../game/sound';
import { news, useT } from '../i18n';
import { rooms } from '../net/client';
import { useApp, useHud, usePrefs, type HudTank } from '../store';
import { Btn, Icon, ItemIcon, TankPic } from './bits';
import { Deck } from './deck/Deck';
import { Cap, css, Key, usePick, type Vars } from './deck/shared';
import { SettingsBody } from './Menus';
import { MiniMap } from './MiniMap';
import { Thumbs } from './Thumbs';

/** Upright phone or tablet, phone held sideways, or a roomy screen. Follows the device when it is turned in the middle of a battle. */
const shape = () => { const w = window.innerWidth, h = window.innerHeight; return h >= w ? (w < 600 ? 'tall-s' : 'tall') : h <= 520 ? 'low' : 'wide'; };
const watchSize = (f: () => void) => { const m = matchMedia('(orientation: portrait)'); window.addEventListener('resize', f); m.addEventListener('change', f); return () => { window.removeEventListener('resize', f); m.removeEventListener('change', f); }; };
const useShape = () => useSyncExternalStore(watchSize, shape);
/** Played with the thumbs: a stick on the left, everything that shoots around the fire button on the right. */
const thumbs = () => shape() !== 'wide' || matchMedia('(pointer: coarse)').matches;
const useThumbs = () => useSyncExternalStore(watchSize, thumbs);

/** what the signs beside the health bar are painted with */
const TINT: Partial<Record<StatusKind, string>> = { cloak: 'text-[#c4b5fd]', double: 'text-[#f87171]', power: 'text-[#ff9a5c]', ignite: 'text-[#fbbf24]', thorns: 'text-[#5eead4]' };
function Status({ t }: { t: HudTank }) {
  const { t: tr } = useT();
  return <span className="side-status">{t.shield > 0 && <span className="num side-shield" title={tr('shield')}><ItemIcon id="SHIELD" />{t.shield}</span>}{t.statuses.map((s) => s.kind === 'frozen' ? <Icon key="f" n="frozen" className="text-[#8be4fb]" /> : s.kind === 'emp' ? <Icon key="e" n="emp" className="text-[#7dd3fc]" /> : <ItemIcon key={s.kind} id={s.kind.toUpperCase() as ItemId} className={TINT[s.kind]} />)}</span>;
}
/** light, body and shade of the health bar */
const hpInk = (q: number): Vars => (q > 0.5 ? { '--k0': '#c9ff9a', '--k': '#4fd13f', '--k1': '#157a2c' } : q > 0.25 ? { '--k0': '#fff0a8', '--k': '#ffab1f', '--k1': '#a5520a' } : { '--k0': '#ffb7a8', '--k': '#f7303c', '--k1': '#8a0a1c' });
/** Steel portrait frame with cut corners and an inner line in the team colour; lit up on the tank's turn. */
const Face = ({ t, right, turn }: { t: HudTank; right?: boolean; turn: boolean }) => { const s = useShape(); return <div className={`side-face ${turn ? 'on' : ''}`}>
  <svg viewBox="0 0 84 68" aria-hidden style={right ? { scale: '-1 1' } : undefined}><path className="f0" d="M19 2h59q4 0 4 4v39q0 2-1.4 3.4L64.4 64.6Q63 66 61 66H6q-4 0-4-4V20q0-2 1.4-3.4L15.6 3.4Q17 2 19 2Z" /><path className="f1" d="M19.8 4.5H77q2.5 0 2.5 2.5v37.5q0 1.5-1 2.5L63 62.5q-1 1-2.5 1H7q-2.5 0-2.5-2.5V21q0-1.5 1-2.5l12-13q1-1 2.3-1Z" /><path className="f2" d="M21.5 8.5H74q1.5 0 1.5 1.5v33.5q0 1-.7 1.7L61.5 58.8q-.7.7-1.7.7H10q-1.5 0-1.5-1.5V22.3q0-1 .7-1.7L19.8 9.2q.7-.7 1.7-.7Z" /></svg>
  <TankPic type={t.type} paint={t.paint} w={s === 'tall-s' ? 37 : s === 'low' ? 45 : 61} flip={right} /></div>; };
/** One side of the duel: portrait at the edge of the screen, a long bar that empties away from it, and the numbers. */
const Side = memo(function Side({ t, right, turn }: { t: HudTank; right?: boolean; turn: boolean }) {
  const q = t.hp / t.maxHp, { t: tr } = useT();
  return <div className={`side ${right ? 'side-r' : ''} ${t.boss ? 'side-boss' : ''} ${t.alive ? '' : 'opacity-50 grayscale'}`} style={css({ '--t': teamColor(t.team) })}>
    <Face t={t} right={right} turn={turn} />
    <div className="side-main">
      <div className="side-name">{t.boss && <Icon n="crown" className="side-crown" />}<b className="truncate">{t.boss ? t.name.replace(/^(Trùm|Boss) /, '') : t.name}</b>{t.level !== undefined && <em className="side-lv num">{t.level}</em>}<Status t={t} />{!t.connected && <span className="side-lost">{tr('left')}</span>}</div>
      <div className={`life ${q > 0 && q <= 0.25 ? 'life-low' : ''}`} role="meter" aria-label={`${tr('hp')} ${t.name}`} aria-valuenow={t.hp} aria-valuemin={0} aria-valuemax={t.maxHp} style={css({ ...hpInk(q), '--n': `${(HP_NOTCH / t.maxHp) * 100}%` })}>
        <div className="life-tube"><i className="lost" style={{ width: `${q * 100}%` }} /><i className="now" style={{ width: `${q * 100}%` }} />{t.shield > 0 && <i className="guard" style={{ width: `${Math.min(1, t.shield / t.maxHp) * 100}%` }} />}<u /></div>
        <span className="num">{t.hp}<small>/{t.maxHp}</small></span>
      </div>
    </div>
  </div>;
});
/** The rest of a team, or the other rivals: name and a thin bar each. */
const Mates = memo(function Mates({ list, right, current }: { list: HudTank[]; right?: boolean; current: string | null }) {
  return list.length ? <div className={`mates ${right ? 'mates-r' : ''}`}>{list.map((k) => <div key={k.id} className={`mate ${k.alive ? '' : 'opacity-40 grayscale'} ${k.id === current ? 'on' : ''}`} style={css({ '--t': teamColor(k.team), ...hpInk(k.hp / k.maxHp) })}><span className="truncate">{k.name}</span><span className="mate-bar"><i style={{ width: `${(k.hp / k.maxHp) * 100}%` }} /></span></div>)}</div> : null;
});

/** Half of the wind instrument: five chevrons that light up towards the side the wind blows to, with its strength next to the clock. */
function Vane({ side, wind, word, known }: { side: -1 | 1; wind: number; word: string; known: boolean }) {
  const a = Math.abs(wind), on = a > 0.04 && Math.sign(wind) === side, lead = on || (a <= 0.04 && side === 1);
  return <div className={`vane ${side < 0 ? 'vane-l' : 'vane-r'} ${on ? 'on' : ''}`} style={css({ '--w': a > 3.5 ? '#ff5a4a' : a > 1.8 ? '#ffc53d' : '#7ee85c' })}>
    {lead ? <b className="num">{known ? a.toFixed(1) : '--'}</b> : <span>{word}</span>}
    <svg viewBox="0 0 70 24" aria-hidden>{Array.from({ length: MAX_WIND }, (_, i) => <path key={i} d={`M${1 + i * 13.5} 2h6l9 10-9 10h-6l9-10Z`} className={on && a > i ? 'lit' : ''} style={on && a > i ? css({ '--o': 0.35 + 0.65 * Math.min(1, a - i), animationDelay: `${i * 0.13}s` }) : undefined} />)}</svg>
  </div>;
}
const RING = 2 * Math.PI * 33;
function Clock() {
  const { left, endsAt, turn } = usePick((s) => ({ left: s.left, endsAt: s.endsAt, turn: s.config?.turnSeconds ?? 0 })), low = left <= 5 && !!endsAt, part = turn ? (endsAt ? Math.min(1, left / turn) : 0) : 1;
  return <div className={`clock-c ${low ? 'low' : ''}`}>
    <svg viewBox="0 0 84 84" aria-hidden><circle cx="42" cy="42" r="40" className="c0" /><circle cx="42" cy="42" r="38.7" className="c1" /><circle cx="42" cy="42" r="33" className="c2" /><circle cx="42" cy="42" r="33" className="c3" strokeDasharray={RING} strokeDashoffset={RING * (1 - part)} /><circle cx="42" cy="42" r="33" className="c4" strokeDasharray={`1.3 ${RING / 24 - 1.3}`} /><circle cx="42" cy="42" r="27.5" className="c5" /></svg>
    <span className="num">{turn ? (endsAt ? Math.ceil(left) : '--') : '\u221e'}</span></div>;
}
const TopCenter = memo(function TopCenter() {
  // the wind is drawn when the first turn starts; until then there is nothing true to show
  const { stage, shots, round, current, tanks, wind, known, myTurn, alone } = usePick((s) => ({ stage: s.config?.stage, shots: s.config?.hunt?.shots, round: s.round, known: s.turnId > 0, current: s.current, tanks: s.tanks, wind: s.wind, myTurn: s.myTurn, alone: s.mine.length === 1 })), { t } = useT(), cur = tanks.find((k) => k.id === current);
  return <div className="hud-tc">
    <div className="clock"><div className="wind" role="img" aria-label={`${t('wind')} ${known ? wind : '--'}`}><Vane side={-1} wind={wind} known={known} word={t('wind')} /><Vane side={1} wind={wind} known={known} word={t('wind')} /></div><Clock /></div>
    <div className={`whose ${myTurn ? 'on' : ''}`} style={css({ '--t': cur ? teamColor(cur.team) : '#8fa3c2' })}><span>{stage && <>{t('stage')} <b className="num">{stage}</b>, </>}{shots ? <>{t('shotN')} <b className="num">{Math.min(round, shots)}/{shots}</b></> : <>{t('round')} <b className="num">{round}</b></>}</span>{cur && <strong className="truncate">{myTurn && alone ? t('yourTurn') : cur.name}</strong>}</div>
  </div>;
});

/** On an upright screen the rival is often outside the picture: an arrow at the edge says where and how far. A tap goes there. */
function Edge() {
  const [e, set] = useState<ReturnType<NonNullable<ReturnType<typeof battle>>['edge']>>(null), { t } = useT();
  useEffect(() => {
    let at = 0; const f = () => { const now = performance.now(); if (now - at < 120) return; at = now; const n = battle()?.edge() ?? null; set((o) => (JSON.stringify(o) === JSON.stringify(n) ? o : n)); };
    along.add(f); return () => { along.delete(f); };
  }, []);
  return e && <button type="button" className={`edge ${e.right ? 'edge-r' : ''}`} aria-label={`${t('distance')} ${e.far.toFixed(1)}`} style={css({ '--t': teamColor(e.team), top: `${e.y}px` })} onClick={() => { click(); battle()?.lookAt(e.at.x, e.at.y - 30); }}><span><svg viewBox="0 0 24 24" aria-hidden><path d="M8 2 21 12 8 22l3-10L8 2Z" /></svg><b className="num">{e.far.toFixed(1)}</b></span></button>;
}

export function Hud() {
  // only what this frame around the parts shows: angle, fuel, force and the clock change up to sixty times a second and belong to the parts that draw them
  const h = usePick((s) => ({ ready: s.ready, config: s.config, mine: s.mine, kind: s.kind, tanks: s.tanks, current: s.current, self: s.self, myTurn: s.myTurn, flying: s.flying, teleporting: s.teleporting, placing: s.placing, free: s.free, menu: s.menu, guide: s.guide, banner: s.banner, fast: s.fast, over: !!s.result })), { t } = useT(), p = usePrefs(useShallow((s) => ({ muted: s.muted, set: s.set }))), app = useApp(useShallow((s) => ({ ping: s.ping, online: s.online, room: s.room, go: s.go }))), scene = battle(), form = useShape(), tall = form.startsWith('tall'), touch = useThumbs();
  const self = h.tanks.find((k) => k.id === h.self) ?? h.tanks[0];
  if (!h.ready || !self) return null;
  // two people on one screen keep their sides; otherwise you are always on the left
  const left = h.kind === 'local' && h.mine.length > 1 ? h.tanks[0] : self;
  const mates = h.tanks.filter((k) => k.id !== left.id && k.team === left.team), foes = h.tanks.filter((k) => k.team !== left.team).sort((a, b) => +b.alive - +a.alive);
  // opposite you stands the rival whose turn it is, otherwise the first one still in the fight
  const rival = foes.find((k) => k.boss && k.alive) ?? foes.find((k) => k.id === h.current && k.alive) ?? foes[0], rest = h.tanks.filter((k) => k.team !== left.team && k !== rival);
  const watch = !h.mine.length, dock = h.myTurn ? 'dock' : 'dock wait';
  // upright, both leave the thumb rows: one stands beside the mini map, the other shares the line of the fuel gauge
  const home = h.free && <Cap label={t('recenter')} className="lit back" onClick={() => scene?.recenter()}><Icon n="target" /><Key k="C" /></Cap>;
  return <div className={`hud ${touch ? 'touch' : ''}`}>
    <div className="hud-tl"><Side t={left} turn={h.current === left.id} /><Mates list={mates} current={h.current} /><div className="under">{form !== 'low' && <MiniMap />}{!watch && home}
      {h.config?.mode === 'practice' && <Practice />}
      {h.kind === 'online' && <Chat />}</div></div>
    <TopCenter />
    <div className="hud-tr">
      {rival && <Side t={rival} right turn={h.current === rival.id} />}
      <div className="tools"><Mates list={rest} right current={h.current} /><div className="caps">
        {h.kind === 'online' && app.online && <span className="num ping" style={{ color: app.ping > 200 ? '#ff6a70' : app.ping > 90 ? '#ffc24a' : '#6fe58c' }}>{`${app.ping} ms`}</span>}
        {!touch && !watch && <Cap label={t('help')} onClick={() => scene?.guide(!h.guide)}><b>?</b><Key k="H" /></Cap>}{!touch && <Cap label={t('sound')} onClick={() => p.set({ muted: !p.muted })}><Icon n={p.muted ? 'soundOff' : 'soundOn'} /></Cap>}
        <Cap label={t('settings')} onClick={() => useHud.setState({ menu: true })}><Icon n="gear" /></Cap></div>
      </div>
    </div>
    {tall && <Edge />}
    {h.banner?.boss && <div key={h.banner.key} className="boss-in" role="status"><b><Icon n="crown" />{h.banner.text}<Icon n="crown" /></b><span>{h.banner.sub}</span></div>}
    {h.banner && !h.banner.boss && <div key={h.banner.key} className="banner"><b>{h.banner.text}</b>{h.banner.sub && <span>{h.banner.sub}</span>}</div>}
    {touch && (h.teleporting || h.placing) && <div className="tip"><div className="tip-in">{t(h.placing ? 'placeTarget' : 'pickSpot')}</div><Cap label={t('cancel')} className="wide" onClick={() => useHud.setState({ teleporting: false, placing: false })}>{t('cancel')}</Cap></div>}

    {!watch && touch && <Thumbs self={self} dock={dock} />}
    {!watch && !touch && <Deck self={self} dock={dock} />}
    {h.kind === 'local' && !h.over && !!h.current && !h.mine.includes(h.current) && <div className="hurry"><Cap label={t('fast')} aria-pressed={h.fast} className={`wide fast ${h.fast ? 'lit' : ''}`} onClick={() => scene?.toggleFast()}><Icon n="skip" />{t('fast')} x2<Key k={t('space')} /></Cap></div>}
    {h.kind === 'replay' && <div className="hud-bc !w-auto"><Btn className="btn-fire" onClick={() => { if (!scene?.closeReplay()) app.go(app.room ? 'room' : 'home'); }}><Icon n="close" />{t('close')}</Btn></div>}
    {watch && h.kind === 'online' && <div className="hud-bc !w-auto"><div className="read">{t('spectators')}</div></div>}
    {h.menu && <Menu />}
  </div>;
}

function Practice() {
  const { wind, gravity, config } = usePick((s) => ({ wind: s.wind, gravity: s.gravity, config: s.config })), { t } = useT(), [open, set] = useState(shape() === 'wide');
  return <div className="lab" data-hit><button type="button" onClick={() => set(!open)}>{t('practice')}<Icon n={open ? 'up' : 'down'} /></button>
    {open && <><label>{t('wind')}<span className="num">{wind.toFixed(1)}</span><input type="range" min={-MAX_WIND} max={MAX_WIND} step={0.1} value={wind} onChange={(e) => battle()?.practice({ wind: +e.target.value })} /></label>
      <label>{t('gravity')}<span className="num">{(gravity || MAPS[config!.map].gravity).toFixed(2)}</span><input type="range" min={0.2} max={2} step={0.05} value={gravity} onChange={(e) => battle()?.practice({ gravity: +e.target.value })} /></label>
      <Cap label={t('place')} className="wide" onClick={() => useHud.setState((s) => ({ placing: !s.placing }))}><Icon n="target" />{t('place')}</Cap></>}</div>;
}
export function Chat({ inRoom }: { inRoom?: boolean }) {
  const chat = useApp((s) => s.chat), opened = useHud((s) => s.chatOpen), open = inRoom || opened, { t, lang } = useT(), [v, set] = useState(''), box = useRef<HTMLDivElement>(null), [, tick] = useState(0);
  useEffect(() => { box.current?.scrollTo(0, 1e6); const i = setTimeout(() => tick((n) => n + 1), 6100); return () => clearTimeout(i); }, [chat.length, open]);
  const list = open ? chat : chat.filter((m) => Date.now() - m.at < 6000).slice(-2);
  return <div className={inRoom ? 'flex h-full flex-col' : 'w-[220px]'} data-hit={open || undefined}>
    {!inRoom && <Cap label={t('chat')} className="mb-1" onClick={() => useHud.setState({ chatOpen: !open })}><Icon n="chat" /></Cap>}
    {(open || list.length > 0) && <div ref={box} data-scroll className={`${open ? 'panel' : ''} ${inRoom ? 'min-h-0 flex-1' : 'max-h-[104px]'} cut overflow-y-auto px-3 py-1.5 text-sm leading-snug`}>{list.map((m) => <p key={m.id} className="[text-shadow:0_1px_2px_#000]">{m.system ? <i className="text-steel">{news(m.text, lang)}</i> : <><b className="text-amber">{m.name}: </b>{m.text}</>}</p>)}</div>}
    {open && <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); if (v.trim()) void rooms.chat(v); set(''); if (!inRoom) useHud.setState({ chatOpen: false }); }}><input className="field cut !min-h-9 !text-base" autoFocus={!inRoom} maxLength={160} value={v} placeholder={t('chat')} aria-label={t('chat')} onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && useHud.setState({ chatOpen: false })} /><Btn type="submit" className="!min-h-9 !px-3">{t('send')}</Btn></form>}
  </div>;
}
function Menu() {
  const { t } = useT(), app = useApp(), h = usePick((s) => ({ myTurn: s.myTurn, config: s.config, kind: s.kind, plays: s.mine.length > 0 })), [sure, ask] = useState(false);
  const real = h.plays && h.kind !== 'replay' && h.config?.mode !== 'practice', out = () => { if (h.kind === 'online') void (real ? rooms.forfeit() : rooms.leave()); app.go('home'); };
  return <div className="inset-0 z-30 grid place-items-center bg-[#050a15b3]" data-hit><div className="cut panel flex max-h-[94dvh] w-[min(600px,92vw)] flex-col p-4" style={{ ['--c' as string]: '18px' }}>
    <h2 className="stencil mb-2 text-2xl">{t('settings')}</h2><div data-scroll className="min-h-0 overflow-y-auto pr-2"><SettingsBody /></div>
    {sure ? <div className="quit cut" role="alertdialog" aria-label={t('surrender')}><p>{t(h.kind !== 'online' ? 'quitLocal' : h.config?.ranked ? 'quitRanked' : 'quitOnline')}</p><Btn className="btn-danger" onClick={out}>{t('surrender')}</Btn><Btn autoFocus className="btn-fire" onClick={() => ask(false)}>{t('stay')}</Btn></div>
      : <div className="mt-3 flex flex-wrap gap-2"><Btn className="btn-danger" onClick={() => (real ? ask(true) : out())}>{t('surrender')}</Btn><Btn className="btn-fire flex-1" onClick={() => useHud.setState({ menu: false })}>{t('resume')}</Btn>{h.myTurn && h.config?.mode !== 'practice' && <Btn onClick={() => { battle()?.skip(); useHud.setState({ menu: false }); }}><Icon n="skip" />{t('skip')}</Btn>}</div>}
  </div></div>;
}
