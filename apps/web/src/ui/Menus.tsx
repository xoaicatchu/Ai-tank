import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { isBoss, LOADOUT_SIZE, MAP_IDS, MAPS, MODE_SLOTS, MODES, rankName, STAGE_OF, stageLevel, TANK_IDS, tankCost, tankLevel, TANKS, upCost, UP_MAX, WEAPON_IDS, WEAPONS, type GameMode, type ItemId, type MapId, type TankTypeId } from '@tl/shared';
import type { MatchResult, RoomSettings } from '@tl/protocol';
import { paintMap } from '../game/art';
import { duels, FFA_LOCAL, hunts, otherTank, practice, ReplaySession, stageMap, stageRun, type Session } from '../game/session';
import { click } from '../game/sound';
import { myTanks, owns, upOf } from '../growth';
import { errText, useT, type Key } from '../i18n';
import { account, askCode, api, fetchReplay, logout, OFFLINE_BUILD, queue, rooms, type Me } from '../net/client';
import { useApp, usePrefs } from '../store';
import { Btn, Choice, Icon, Page, Paint, Row, TankPic, Toggle, useMap, useScene, WeaponPic, type IconName } from './bits';
import { grownDamage, salvo } from './deck/shared';
import { Install } from './Install';
import { Rail } from './Rail';
import { SkillGroups, SkillSlots } from './Skills';
import { Coin, Coins, ShellUp, useDoubles, useWaiting, RoadBar } from './Upgrade';
import { Backdrop, pic, RankBadge, rankPart } from './Stage';


export type Play = (make: (won?: boolean) => Session) => void;
const pickMap = (m: MapId | 'RANDOM'): MapId => (m === 'RANDOM' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : m);
type SoloKind = 'ai' | 'local' | 'practice';
/** Which way of playing alone the next visit to the solo screen starts with. */
let soloKind: SoloKind = 'ai';

/** One way to play: a picture, a name, a short promise. */
const ModeCard = ({ art, name, sub, icon, coin, onClick, slim }: { slim?: boolean; coin?: boolean; art: string; name: string; sub: string; icon?: IconName; onClick: () => void }) => <button type="button" className={`mode ${slim ? 'mode-slim' : ''}`} aria-label={name} onClick={() => { click(); onClick(); }}><span><img src={pic(`ui-mode-${art}`)} alt="" draggable={false} /><i /><b>{icon && <Icon n={icon} />}{coin && <Coin />}{name}</b><small>{sub}</small></span></button>;

/** The name is kept with Enter or on leaving the field; left empty, or with Esc, the old one stays. */
function NameInput() {
  const name = usePrefs((s) => s.name), set = usePrefs((s) => s.set), { t } = useT(), [draft, edit] = useState<string | null>(null), drop = useRef(false);
  const done = () => { const v = draft?.trim(); edit(null); if (drop.current) { drop.current = false; return; } if (!v || v === name) return; set({ name: v }); if (!OFFLINE_BUILD) void api('/me', { method: 'PATCH', body: { name: v } }).catch(() => {}); };
  return <input aria-label={t('name')} value={draft ?? name} maxLength={18} enterKeyHint="done" onChange={(e) => edit(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') drop.current = true; if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }} />;
}
export function PlayerCard() {
  const { go, online, elo, username } = useApp(), word = useSaved(), { t, l } = useT(), p = usePrefs(), r = rankPart(elo), d = TANKS[p.tank];
  const full = () => { const doc = document, e = document.documentElement; if (doc.fullscreenElement) void doc.exitFullscreen(); else void e.requestFullscreen?.()?.catch(() => {}); };
  return <div className="who"><div className="who-card panel cut">{OFFLINE_BUILD ? <span className="who-tank"><TankPic type={p.tank} paint={p.paints[p.tank]} w={62} /></span> : <RankBadge elo={elo} className="who-rank" />}
    <div className="who-main"><label><NameInput /><Icon n="pen" /></label>
      {OFFLINE_BUILD ? <p>{d.name}<span>{t('level')} {tankLevel(p.ups[p.tank])}</span></p> : <><p>{l(rankName(elo))}<b className="num">{elo}</b><span>Elo</span></p><div className="who-bar" title={r.left ? `${r.left} ${t('toNext')} ${l(rankName(r.next))}` : t('topRank')}><i style={{ width: `${r.part * 100}%` }} /></div></>}</div>
    {!OFFLINE_BUILD && <u className={online ? 'on' : ''} />}</div>
    {!OFFLINE_BUILD && <button type="button" className={`who-acc ${username ? '' : 'new'}`} onClick={() => { click(); go('account'); }}><Icon n={username ? 'check' : 'lock'} /><span><b>{!username ? t('accNew') : username === p.name ? t('account') : username}</b><small>{username ? word : t('accWhy')}</small></span></button>}
    <Btn className="btn-sq btn-full" aria-label={t('fullscreen')} title={t('fullscreen')} onClick={full}><Icon n="full" /></Btn><Btn className="btn-sq" aria-label={t('settings')} title={t('settings')} onClick={() => go('settings')}><Icon n="gear" /></Btn></div>;
}

/** With two chosen already, a third one takes the place of the older of them. */
const togglePerk = (id: ItemId) => { const { loadout: a, set } = usePrefs.getState(); set({ loadout: a.includes(id) ? a.filter((x) => x !== id) : [...a, id].slice(-LOADOUT_SIZE) }); };
/** First thing on the home screen: the tank and the two skills of the next battle. */
function Setup() {
  const p = usePrefs(), { t, l, lang } = useT(), go = useApp((s) => s.go), d = TANKS[p.tank], full = p.loadout.length === LOADOUT_SIZE;
  return <section className="setup">
    <div className="set-tanks"><h2>{t('pickTank')}<span>{d.name}, {l(d.role)}</span></h2><Rail at={p.tank} role="radiogroup" aria-label={t('pickTank')}>{TANK_IDS.map((id) => <button key={id} type="button" role="radio" aria-checked={id === p.tank} aria-label={owns(id, p.ups) ? TANKS[id].name : `${TANKS[id].name}, ${TANKS[id].price} ${t('coins')}`} className={owns(id, p.ups) ? '' : 'shut'} onClick={() => { click(); if (owns(id, p.ups)) p.set({ tank: id }); else { useApp.getState().patch({ look: id }); go('garage'); } }}><TankPic type={id} paint={p.paints[id]} w={64} />{owns(id, p.ups) ? <b>{TANKS[id].name}</b> : <b className="num price"><Coin />{TANKS[id].price!.toLocaleString(lang === 'vi' ? 'de-DE' : 'en-US')}</b>}{p.ups[id] && <em className="num">{tankLevel(p.ups[id])}</em>}</button>)}</Rail></div>
    <div className="set-skills"><h2>{t('pickPerks')}<span className={`num ${full ? 'ok' : ''}`}>{p.loadout.length}/{LOADOUT_SIZE}</span></h2><SkillSlots /></div>
  </section>;
}

export function Home({ play }: { play: Play }) {
  const { go, online } = useApp(), { t, l } = useT(), p = usePrefs();
  const need = (f: () => void) => () => (online ? f() : useApp.getState().say(errText('OFFLINE')));
  const solo = (k: SoloKind) => () => { soloKind = k; go('solo'); };
  const lv = tankLevel(p.ups[p.tank]), can = (n: number) => n < UP_MAX && p.coins >= upCost(n), gifts = useWaiting();
  const nav: [IconName, Key & ('garage' | 'arsenal' | 'quests' | 'leaderboard' | 'history'), string, number?][] = [['tank', 'garage', '', +(lv < UP_MAX && p.coins >= tankCost(lv))], ['shell', 'arsenal', '', TANKS[p.tank].shells.filter((s) => can(p.shells[s] ?? 0)).length], ['target', 'quests', '', gifts]];
  if (!OFFLINE_BUILD) nav.push(['cup', 'leaderboard', t('leaderboardSub')]);
  return <><Backdrop /><div className="screen home">
    <header><h1 className="logo" aria-label="Tank Legends"><img src={pic('ui-logo')} alt="" draggable={false} /></h1><nav className="home-nav">{nav.map(([i, k, sub, dot]) => <button key={k} type="button" aria-label={t(k)} onClick={() => { click(); go(k); }}><span className="nav-ic"><Icon n={i} />{!!dot && <i className="dot num">{dot}</i>}</span><span><b>{t(k)}</b><small>{sub}</small></span></button>)}<Coins /></nav><PlayerCard /></header>
    <Setup />
    <Install />
    {!online && !OFFLINE_BUILD && <p className="home-off" role="status"><i />{t('offline')}</p>}
    <div className="home-foot"><div className="modes">{OFFLINE_BUILD ? <><Hunt play={play} /><ModeCard art="solo" name={t('solo')} sub={t('soloSub')} onClick={solo('ai')} /><ModeCard art="local" name={t('local')} sub={t('localSub')} onClick={solo('local')} /><ModeCard art="practice" name={t('practice')} sub={t('practiceSub')} onClick={solo('practice')} /></>
      : <><ModeCard art="ranked" icon="crown" name={t('duel')} sub={t('duelSub')} onClick={need(() => void queue.join('1v1', true))} /><Hunt play={play} /><ModeCard art="solo" name={t('solo')} sub={t('soloSub')} onClick={solo('ai')} /><ModeCard slim icon="users" art="create" name={t('create')} sub={t('createSub')} onClick={need(() => go('create'))} /><ModeCard slim icon="link" art="join" name={t('join')} sub={t('joinSub')} onClick={need(() => go('join'))} /></>}</div>
      <PlayBtn name={t('playNow')} sub={`${isBoss(p.stage) ? `${t('boss')}! ` : ''}${t('stage')} ${p.stage}, ${l(MAPS[stageMap(p.stage)].name)}, ${t('stageLevel')} ${t(stageLevel(p.stage)).toLowerCase()}`} road={p.stage} onClick={() => play(stageRun('1v1'))} /></div>
  </div></>;
}
/** Coins without a rival: always at hand, also without a server. */
function Hunt({ play }: { play: Play }) { const { t } = useT(), n = useDoubles(); return <ModeCard art="hunt" coin name={t('hunt')} sub={n ? t('huntDouble').replace('{n}', `${n}`) : t('huntSub')} onClick={() => play(hunts())} />; }
/** The one thing to press. */
const PlayBtn = ({ name, sub, onClick, small, road }: { name: string; sub?: string; onClick: () => void; small?: boolean; /** the stage, to show how far the next boss is */ road?: number }) => <button type="button" className={`go ${small ? 'go-s' : ''}`} aria-label={name} onClick={() => { click(); onClick(); }}><span><b>{name}</b>{sub && <small>{sub}</small>}{road && <RoadBar stage={road} />}</span></button>;

/** How far to look along the scenery so that a narrow card shows the landmark: castle, arch, ship, lava fall, leaning tower, dome, temple, lighthouse, pagoda, needle. */
const SIGHT: Record<MapId, number> = { GREEN_VALLEY: 0.27, DESERT_WAR: 0.48, FROZEN_MOUNTAIN: 0.085, VOLCANO_ISLAND: 0.18, DESTROYED_CITY: 0.54, MOON_BASE: 0.15, JUNGLE_TEMPLE: 0.24, CORAL_BAY: 0.23, SAKURA_HILL: 0.25, NEON_CITY: 0.26 };
/** `tall`: a card held upright. The chosen one is put together from the full scenery, because the small finished picture would have to be enlarged there. */
export const MapPic = ({ id, w, tall, big }: { id: MapId; w: number; tall?: boolean; big?: boolean }) => { const ok = useMap(id), full = useScene(id, !!big), h = w * (tall ? 1.5 : 0.6); return <Paint w={w} h={h} className={`map-pic ${ok ? 'on' : ''}`} deps={[id, w, h, ok, full]} draw={(c) => { if (!ok) return; c.imageSmoothingQuality = 'high'; const k = full ? Math.max(1, 900 / w) : 1; c.scale(1 / k, 1 / k); paintMap(c, id, w * k, h * k, full ? SIGHT[id] : id === 'VOLCANO_ISLAND' ? 0.32 : 0.1); }} />; };
/** The battlefields and "any of them". Wide screens: two rows, the chosen one opens; a phone held sideways: one strip to push along and tap. Upright: big pictures to swipe, the one in the middle is chosen. */
export function MapPicker({ value, onChange, disabled }: { value: MapId | 'RANDOM'; onChange: (m: MapId | 'RANDOM') => void; disabled?: boolean }) {
  const { t, l } = useT(), pick = (m: MapId | 'RANDOM') => () => { click(); onChange(m); }, all = [...MAP_IDS, 'RANDOM'] as const;
  const box = useRef<HTMLDivElement>(null), hand = useRef({ on: false, down: false, timer: 0 }), shown = useRef(false);
  const middle = (e: HTMLElement) => e.offsetLeft + e.offsetWidth / 2 - box.current!.clientWidth / 2;
  useEffect(() => {
    const centre = (behavior: ScrollBehavior) => { const e = box.current?.querySelector<HTMLElement>('[aria-checked="true"]'); if (e) box.current!.scrollTo({ left: middle(e), behavior }); }, turned = () => centre('instant');
    centre(shown.current && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant'); shown.current = true;
    addEventListener('resize', turned); return () => removeEventListener('resize', turned);
  }, [value]); // eslint-disable-line
  useEffect(() => () => clearTimeout(hand.current.timer), []);
  // only a swipe by hand chooses; scrolling from code must not
  const settle = () => { const h = hand.current; clearTimeout(h.timer); if (!h.on || disabled || innerWidth > innerHeight) return; h.timer = window.setTimeout(() => { const b = box.current; if (!b) return; if (h.down) return settle(); h.on = false; const d = (Array.from(b.children) as HTMLElement[]).map((e) => Math.abs(middle(e) - b.scrollLeft)), m = all[d.indexOf(Math.min(...d))]; if (m !== value) pick(m)(); }, 120); };
  const touch = (down: boolean) => () => { hand.current.down = down; if (down) hand.current.on = true; else settle(); };
  return <div className="maps-wrap"><div ref={box} data-scroll="x" className="maps" role="radiogroup" aria-label={t('map')} onScroll={settle} onTouchStart={touch(true)} onTouchEnd={touch(false)} onTouchCancel={touch(false)} onWheel={() => { hand.current.on = true; }}>{MAP_IDS.map((m) => { const d = MAPS[m]; return <button key={m} type="button" role="radio" aria-checked={value === m} aria-label={l(d.name)} disabled={disabled && value !== m} className="map" onClick={disabled ? undefined : pick(m)}><MapPic id={m} tall={innerHeight > innerWidth} big={innerHeight > innerWidth && value === m} w={innerHeight > innerWidth ? (innerWidth < 520 ? 290 : 400) : innerHeight < 520 ? 270 : 440} /><span><b>{l(d.name)}</b><small>{l(d.desc)}</small><em><Icon n="wind" />{d.maxWind ? `${t('strongWind')} ${d.maxWind}` : t('noWindMap')}<Icon n="down" />{t('gravity')} {d.gravity}</em></span></button>; })}
    <button type="button" role="radio" aria-checked={value === 'RANDOM'} aria-label={t('random')} disabled={disabled && value !== 'RANDOM'} className="map map-any" onClick={disabled ? undefined : pick('RANDOM')}><span className="any-pics" aria-hidden>{(['DESERT_WAR', 'FROZEN_MOUNTAIN', 'VOLCANO_ISLAND'] as const).map((m) => <i key={m}><MapPic id={m} tall w={180} /></i>)}</span><Icon n="dice" className="dice" /><span><b>{t('random')}</b><small>{t('randomSub')}</small></span></button></div><p className="dots" aria-hidden>{all.map((m) => <i key={m} className={m === value ? 'on' : ''} />)}</p></div>;
}
const modeName = (m: string) => (m === 'ffa' ? 'FFA' : m);
/** `run`: the saved run of stages, which gets harder without an end; the others start at that difficulty and also climb with every win. */
type Start = 'run' | 'easy' | 'normal' | 'hard' | 'expert';
const LEVELS = ['easy', 'normal', 'hard', 'expert'] as const;

/** Picks the tank of one of two players on the same device. */
const TankRow = ({ name, value, onChange }: { name: string; value: TankTypeId; onChange: (t: TankTypeId) => void }) => { const paints = usePrefs((s) => s.paints), ups = usePrefs((s) => s.ups), { l } = useT(); return <div className="panel cut opt"><h3>{name}<span>{TANKS[value].name}, {l(TANKS[value].role)}</span></h3><Rail at={value} className="tank-row" role="radiogroup" aria-label={name}>{myTanks(ups).map((id) => <button key={id} type="button" role="radio" aria-checked={id === value} aria-label={TANKS[id].name} onClick={() => { click(); onChange(id); }}><TankPic type={id} paint={paints[id]} w={52} /></button>)}</Rail></div>; };

export function Solo({ play }: { play: Play }) {
  const { t } = useT(), [kind] = useState<SoloKind>(() => { const k = soloKind; soloKind = 'ai'; return k; }), [lv, setLv] = useState<Start>('run'), [mode, setMode] = useState<Exclude<GameMode, 'practice'>>('1v1'), [map, setMap] = useState<MapId | 'RANDOM'>('GREEN_VALLEY'), n = mode === 'ffa' ? FFA_LOCAL : MODE_SLOTS[mode], p = usePrefs(), [second, setSecond] = useState(otherTank);
  const drill = () => play(() => { const m = pickMap(map); return practice(m, MAPS[m].gravity); }), two = () => play(duels(pickMap(map), second)), ai = () => play(stageRun(mode, map === 'RANDOM' ? undefined : map, lv === 'run' ? undefined : STAGE_OF[lv]));
  return <Page title={t(kind === 'ai' ? 'solo' : kind)} wide map={map} foot={<footer className="page-foot">{kind === 'ai' && <div className="foot-more"><Btn className="btn-ghost" onClick={drill}><Icon n="target" />{t('practice')}</Btn><Btn className="btn-ghost" onClick={two}><Icon n="tank" />{t('local')}</Btn></div>}<PlayBtn small name={t('start')} onClick={kind === 'ai' ? ai : kind === 'local' ? two : drill} /></footer>}>
    <h2 className="sub-title">{t('mapsTitle')}</h2><MapPicker value={map} onChange={setMap} />
    {kind === 'ai' && <div className="opts"><div className="panel cut opt"><h3>{t('difficulty')}</h3><div className="levels" role="radiogroup" aria-label={t('difficulty')}><button type="button" role="radio" aria-label={`${t('runOn')}, ${t('stage')} ${p.stage}`} aria-checked={lv === 'run'} onClick={() => { click(); setLv('run'); }}>{t('stage')} {p.stage}</button>{LEVELS.map((k, i) => <button key={k} type="button" role="radio" aria-checked={lv === k} onClick={() => { click(); setLv(k); }}><i>{LEVELS.map((_, j) => <u key={j} className={j <= i ? 'on' : ''} />)}</i>{t(k)}</button>)}</div></div>
      <div className="panel cut opt"><h3>{t('mode')}<span>{mode === 'ffa' ? `${n - 1} ${t('enemies')}` : `${n / 2} ${t(n === 2 ? 'enemy1' : 'enemies')}${n > 2 ? `, ${n / 2 - 1} ${t(n === 4 ? 'ally1' : 'allies')}` : ''}`}</span></h3><Choice value={mode} onChange={setMode} options={MODES.map((m) => [m, modeName(m)])} /></div></div>}
    {kind === 'local' && <div className="opts"><TankRow name={p.name} value={p.tank} onChange={(tank) => p.set({ tank })} /><TankRow name={t('second')} value={second} onChange={setSecond} /></div>}
  </Page>;
}

export function Arsenal() {
  const { t, l } = useT(), p = usePrefs(), boom = (w: (typeof WEAPONS)[keyof typeof WEAPONS]) => Math.max(0, ...[...w.impact, ...w.impact.flatMap((i) => ('childImpact' in i ? i.childImpact : []))].map((i) => (i.type === 'explode' || i.type === 'storm' ? i.radius : 0)));
  return <Page title={t('arsenal')} wide head={<Coins />}><h2 className="sub-title">{t('loadout')}<span className="num">{t('loadoutHint')}, {p.loadout.length}/{LOADOUT_SIZE}</span></h2>
    <SkillGroups pick={togglePerk} />
    <h2 className="sub-title">{t('allShells')}<span>{t('flyNote')}</span></h2>
    <ul className="ammo">{[...TANKS[p.tank].shells, ...WEAPON_IDS.filter((x) => !TANKS[p.tank].shells.includes(x))].map((id) => { const w = WEAPONS[id], dmg = grownDamage(id, p.tank, upOf(p.tank, p.ups).lv, p.shells[id] ?? 0); return <li key={id} className="panel cut" style={{ '--k': w.colors[1] } as CSSProperties}><div className="ammo-pic"><WeaponPic id={id} /></div><div className="ammo-text"><b>{l(w.name)}</b><p>{l(w.desc)}</p><p className="ammo-by">{TANK_IDS.filter((k) => TANKS[k].shells.includes(id)).map((k) => <span key={k}>{TANKS[k].name}</span>)}</p></div>
      <dl className="num"><div><dt>{t('damage')}</dt><dd>{dmg} {salvo(id, dmg)}</dd></div><div><dt>{t('radius')}</dt><dd>{boom(w)}</dd></div><div><dt>{t('ammo')}</dt><dd>{w.ammo < 0 ? '∞' : w.ammo}</dd></div></dl><ShellUp id={id} tank={p.tank} /></li>; })}</ul></Page>;
}

export function Create() {
  const { t } = useT(), [s, set] = useState<RoomSettings>({ mode: '1v1', map: 'RANDOM', turnSeconds: 25, items: true, friendlyFire: true, crates: true }), [pw, setPw] = useState(''), [pub, setPub] = useState(false);
  return <Page title={t('create')} wide map={s.map} foot={<footer className="page-foot"><label className="foot-field"><span>{t('password')} ({t('optional')})</span><input className="field cut" value={pw} maxLength={32} onChange={(e) => setPw(e.target.value)} /></label><Toggle on={pub} label={t('publicRoom')} onChange={setPub} /><i className="grow" /><PlayBtn small name={t('create')} onClick={() => void rooms.create(s, pw, pub)} /></footer>}><RoomForm s={s} set={(o) => set({ ...s, ...o })} /></Page>;
}
export function RoomForm({ s, set, disabled }: { s: RoomSettings; set: (o: Partial<RoomSettings>) => void; disabled?: boolean }) {
  const { t } = useT();
  return <><MapPicker value={s.map} disabled={disabled} onChange={(map) => set({ map })} /><div className="opts opts-line"><div className="panel cut opt"><h3>{t('mode')}</h3><Choice disabled={disabled} value={s.mode} onChange={(mode) => set({ mode })} options={MODES.map((m) => [m, modeName(m)])} /></div><div className="panel cut opt"><h3>{t('turnTime')}</h3><Choice disabled={disabled} value={s.turnSeconds} onChange={(turnSeconds) => set({ turnSeconds })} options={[15, 25, 40, 60].map((n) => [n, `${n}s`])} /></div></div>
    <div className="panel cut opt rules"><h3>{t('options')}</h3><Toggle disabled={disabled} on={s.items} label={t('itemsOn')} onChange={(items) => set({ items })} /><Toggle disabled={disabled} on={s.friendlyFire} label={t('ff')} onChange={(friendlyFire) => set({ friendlyFire })} /><Toggle disabled={disabled} on={s.crates} label={t('crates')} onChange={(crates) => set({ crates })} /></div></>;
}
export function Join() {
  const { t, l } = useT(), preset = useApp((s) => s.joinCode), [code, set] = useState(preset), [pw, setPw] = useState(''), [list, setList] = useState<Awaited<ReturnType<typeof rooms.list>>>([]);
  useEffect(() => { const f = () => void rooms.list().then(setList).catch(() => {}); f(); const i = setInterval(f, 4000); return () => clearInterval(i); }, []);
  return <Page title={t('join')} wide map="RANDOM"><div className="join"><form className="panel cut join-code" onSubmit={(e) => { e.preventDefault(); void rooms.join(code, pw); }}><label>{t('roomCode')}<span className="code-in"><input autoFocus value={code} maxLength={5} autoCapitalize="characters" autoComplete="off" onChange={(e) => set(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /><span aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i === Math.min(code.length, 4) ? 'at' : ''}>{code[i]}</i>)}</span></span></label>
    <label>{t('password')} ({t('optional')})<input className="field cut" value={pw} onChange={(e) => setPw(e.target.value)} /></label><div className="join-go"><Btn type="button" disabled={code.length !== 5} onClick={() => void rooms.join(code, pw, true)}>{t('spectate')}</Btn><Btn type="submit" className="btn-fire" disabled={code.length !== 5}>{t('play')}</Btn></div></form>
    <section className="join-list"><h2 className="sub-title">{t('openRooms')}<span className="num">{list.length}</span></h2>{list.length ? <ul>{list.map((r) => <li key={r.code} className="panel cut">{r.map in MAPS ? <span className="thumb"><MapPic id={r.map as MapId} w={120} /></span> : <span className="thumb any"><Icon n="dice" /></span>}<div><b>{r.host}</b><p>{r.map in MAPS ? l(MAPS[r.map as MapId].name) : t('random')}, {modeName(r.mode)}</p></div><strong>{r.code}</strong><span className="num seats">{r.players}/{r.slots}</span><Btn onClick={() => void rooms.join(r.code)}>{t('enter')}</Btn></li>)}</ul> : <div className="empty panel cut"><Icon n="target" />{t('noRooms')}<Btn onClick={() => useApp.getState().go('create')}><Icon n="users" />{t('create')}</Btn></div>}</section></div></Page>;
}
export function Queue() {
  const { t } = useT(), q = useApp((s) => s.queue), go = useApp((s) => s.go), [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i); }, []);
  const s = q ? Math.floor((Date.now() - q.since) / 1000) : 0, others = (q?.size ?? 1) - 1; // the server counts you too
  return <><Backdrop /><div className="screen queue"><div className="radar" role="status"><i aria-hidden /><i aria-hidden /><i aria-hidden /><u aria-hidden /><div><h1>{t('searching')}</h1><p className="num big">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</p>{others > 0 && <p className="num">{others} {t('inQueue')}</p>}</div></div>{s >= 12 && !others && <p className="queue-tip">{t('queueTip')}</p>}<div className="queue-go">{s >= 12 && <Btn className="btn-fire" onClick={() => { void queue.leave(); go('create'); }}><Icon n="users" />{t('create')}</Btn>}<Btn className="btn-danger" onClick={() => { void queue.leave(); go('home'); }}>{t('cancel')}</Btn><Btn className="btn-ghost" onClick={() => { void queue.leave(); go('solo'); }}>{t('solo')}</Btn></div></div></>;
}
export function Leaderboard() {
  const { t, l } = useT(), [rows, set] = useState<Me[] | null>(null), me = useApp((s) => s.userId);
  useEffect(() => { void api<Me[]>('/leaderboard').then(set).catch(() => set([])); }, []);
  const best = rows?.slice(0, 3) ?? [], rest = rows?.slice(3) ?? [], pct = (r: Me) => (r.games ? Math.round((r.wins / r.games) * 100) : 0);
  return <Page title={t('leaderboard')} head={<Btn className="btn-ghost" onClick={() => useApp.getState().go('history')}><Icon n="clock" />{t('history')}</Btn>}>{rows && !rows.length ? <p className="empty"><Icon n="trophy" />{t('empty')}</p> : <><ol className="podium">{best.map((r, i) => <li key={r.id} data-place={i + 1} className={`panel cut ${r.id === me ? 'mine' : ''}`}><span className="stencil">{i + 1}</span><RankBadge elo={r.elo} /><b>{r.name}</b><small>{l(rankName(r.elo))}</small><strong className="num">{r.elo}</strong><small className="num">{r.wins}/{r.games} {t('wins').toLowerCase()}</small></li>)}</ol>
    <ol className="list" start={4}>{rest.map((r, i) => <li key={r.id} className={r.id === me ? 'mine' : ''}><span className="num stencil place">{i + 4}</span><RankBadge elo={r.elo} className="mini-rank" /><b className="grow">{r.name}</b><small>{l(rankName(r.elo))}</small><span className="num dimmed">{r.wins}/{r.games}</span><span className="num dimmed pct">{pct(r)}%</span><b className="num elo">{r.elo}</b></li>)}</ol></>}</Page>;
}
interface Hist { id: string; map: MapId; mode: string; ranked: boolean; at: string; won: boolean; eloDelta: number; damage: number; kills: number; hasReplay: boolean; players: MatchResult['players'] }
export function History({ play }: { play: Play }) {
  const { t, l, lang } = useT(), [rows, set] = useState<Hist[] | null>(null), say = useApp((s) => s.say);
  useEffect(() => { void api<Hist[]>('/history').then(set).catch(() => set([])); }, []);
  return <Page title={t('history')} back="leaderboard">{rows && !rows.length ? <p className="empty"><Icon n="clock" />{t('empty')}</p> : <ul className="past">{rows?.map((r) => ({ ...r, end: r.won ? 'won' : r.players.some((p) => p.won) ? 'lost' : 'even' })).map((r) => <li key={r.id} className={`panel cut ${r.end}`}><span className="thumb"><MapPic id={r.map} w={140} /></span><div className="grow"><b>{t(r.end === 'won' ? 'victory' : r.end === 'lost' ? 'defeat' : 'draw')}</b><p>{l(MAPS[r.map].name)}, {modeName(r.mode)}</p><small className="num">{new Date(r.at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</small></div><dl className="num"><div><dt>{t('damage')}</dt><dd>{r.damage}</dd></div><div><dt>{t('kills')}</dt><dd>{r.kills}</dd></div>{r.ranked && <div><dt>Elo</dt><dd className={r.eloDelta >= 0 ? 'text-ok' : 'text-alarm'}>{r.eloDelta >= 0 ? '+' : ''}{r.eloDelta}</dd></div>}</dl>{r.hasReplay && <Btn onClick={() => void fetchReplay(r.id).then((d) => play(() => new ReplaySession(d))).catch((e) => say(errText(e.message)))}>{t('replay')}</Btn>}</li>)}</ul>}</Page>;
}

export function SettingsBody() {
  const p = usePrefs(), { t } = useT();
  const vol = (k: 'music' | 'sfx' | 'ambient') => <Row label={t(k)}><div className="vol"><input type="range" min={0} max={1} step={0.05} value={p[k]} aria-label={t(k)} style={{ '--v': `${p[k] * 100}%` } as CSSProperties} onChange={(e) => p.set({ [k]: +e.target.value })} /><b className="num">{Math.round(p[k] * 100)}</b></div></Row>;
  const full = () => { const d = document as Document & { webkitExitFullscreen?: () => void }, e = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }; if (document.fullscreenElement) void d.exitFullscreen(); else void (e.requestFullscreen?.() ?? e.webkitRequestFullscreen?.()); };
  return <div className="set"><Row label={t('lang')}><Choice value={p.lang} onChange={(lang) => p.set({ lang })} options={[['vi', 'Tiếng Việt'], ['en', 'English']]} /></Row>{vol('music')}{vol('sfx')}{vol('ambient')}
    <div className="set-more"><Toggle on={p.reduceShake} label={t('reduceShake')} onChange={(v) => p.set({ reduceShake: v })} /><Toggle on={p.reduceFlash} label={t('reduceFlash')} onChange={(v) => p.set({ reduceFlash: v })} />{/* iPhones have no full screen for pages */(document.fullscreenEnabled || 'webkitExitFullscreen' in document) && <Btn className="btn-ghost" onClick={full}><Icon n="full" />{t('fullscreen')}</Btn>}<Install row /></div></div>;
}
/** What the account does for the player right now, in one line. */
const useSaved = () => { const { t } = useT(), s = useApp((a) => a.saved), on = useApp((a) => a.online); return t(s === 'yes' ? 'accSaved' : s === 'wait' ? 'accSaving' : on ? 'accFailed' : 'accOffline'); };
function AccountBox() {
  const { t } = useT(), go = useApp((s) => s.go), user = useApp((s) => s.username), say = useApp((s) => s.say), word = useSaved(), [busy, set] = useState(false);
  const out = async () => { set(true); if (!(await logout())) say(t('accKeep')); set(false); };
  return <section className="panel cut opt acct"><h3>{t('account')}<span>{user ?? t('guest')}</span></h3>{user ? <><p>{word}</p><Btn disabled={busy} onClick={() => void out()}>{t('logout')}</Btn></> : <><p>{t('guestNote')}</p><Btn className="btn-fire" onClick={() => go('account')}>{t('register')}</Btn></>}</section>;
}
export function Settings() {
  const { t } = useT();
  return <Page title={t('settings')}><section className="panel cut opt"><SettingsBody /></section>{!OFFLINE_BUILD && <AccountBox />}</Page>;
}
const NAME = /^[a-z0-9_.-]{3,24}$/, MAIL = /^[a-z0-9][a-z0-9._%+-]*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/;
/** What the server says about an account; anything else means that it could not be reached. */
const SAID = ['NAME_TAKEN', 'EMAIL_TAKEN', 'BAD_LOGIN', 'BAD_CODE', 'RATE_LIMITED', 'INVALID', 'MAIL_WAIT', 'MAIL_LIMIT', 'MAIL_FULL', 'MAIL_OFF', 'MAIL_ADDRESS', 'MAIL_FAILED', 'ACCOUNT_LIMIT'];
/** Registering, in two steps with a code by email, or logging in, and what comes along. */
export function Account() {
  const { t, lang } = useT(), { online, username, go, say } = useApp(), p = usePrefs(), [kind, setKind] = useState<'register' | 'login'>('register'), [u, setU] = useState(''), [m, setM] = useState(''), [w, setW] = useState(''), [show, see] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const [sent, setSent] = useState(''), [code, setCode] = useState(''), [wait, setWait] = useState(0), fresh = kind === 'register', step2 = fresh && !!sent;
  useEffect(() => { if (wait <= 0) return; const i = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(i); }, [wait]);
  const name = u.trim().toLowerCase(), mail = m.trim().toLowerCase(), own = myTanks(p.ups).length;
  const rule = !NAME.test(name) ? t('accNameRule') : fresh && !MAIL.test(mail) ? t('accMailRule') : w.length < 8 ? t('accPassRule') : '';
  const work = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); setBad(''); try { await f(); } catch (e) { const s = (e as Error).message; setBad(errText(SAID.includes(s) ? s : 'OFFLINE')); if (s === 'NAME_TAKEN' || s === 'EMAIL_TAKEN') setSent(''); } finally { setBusy(false); } };
  const send = () => work(async () => { setWait(await askCode(name, mail)); setCode(''); setSent(mail); });
  const enter = () => work(async () => { await account(kind, name, w, fresh ? { email: mail, code } : undefined); setW(''); say(t(fresh ? 'accDone' : 'accWelcome')); go('home'); });
  const run = () => { const no = rule || (step2 && !/^\d{6}$/.test(code) ? t('accCodeRule') : ''); if (no) setBad(no); else void (fresh && !step2 ? send() : enter()); };
  if (username) return <Page title={t('account')}><div className="acc"><AccountBox /></div></Page>;
  return <Page title={t('account')}><div className="acc">
    <form className="panel cut acc-form" noValidate onSubmit={(e) => { e.preventDefault(); run(); }}>
      {step2 ? <>
        <p className="acc-sent">{t('accSent')} <b>{sent}</b><small>{t('accSpam')}</small></p>
        <label>{t('accCode')}<input className="field cut acc-code num" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setBad(''); }} /></label>
      </> : <>
        <Choice value={kind} onChange={(k) => { setKind(k); setBad(''); }} options={[['register', t('accNew')], ['login', t('login')]]} />
        <label>{t('username')}<input className="field cut" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={24} value={u} onChange={(e) => { setU(e.target.value); setBad(''); }} /></label>
        {fresh && <label>{t('email')}<input className="field cut" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={100} value={m} onChange={(e) => { setM(e.target.value); setBad(''); }} /></label>}
        <label>{t('password')}<span className="acc-pass"><input className="field cut" type={show ? 'text' : 'password'} maxLength={128} autoComplete={fresh ? 'new-password' : 'current-password'} value={w} onChange={(e) => { setW(e.target.value); setBad(''); }} /><button type="button" onClick={() => see(!show)}>{t(show ? 'hide' : 'show')}</button></span></label>
      </>}
      <p role="alert" className="acc-bad">{bad}</p>
      <Btn type="submit" className="btn-fire" disabled={busy || !online}>{t(busy ? (fresh && !step2 ? 'accSending' : 'accWait') : step2 ? 'accCreate' : fresh ? 'accSend' : 'login')}</Btn>
      {step2 ? <div className="acc-more"><button type="button" disabled={busy || wait > 0} onClick={() => void send()}>{wait > 0 ? t('accAgainIn').replace('{n}', String(wait)) : t('accAgain')}</button><button type="button" disabled={busy} onClick={() => { setSent(''); setBad(''); }}>{t('accEdit')}</button></div>
        : <small>{!online ? t('accOffline') : t(fresh ? 'accWhyMail' : 'accMerge')}</small>}
    </form>
    <section className="acc-what"><h2>{t(kind === 'register' ? 'accWhat' : 'accBring')}</h2><ul><li><Coin /><b className="num">{p.coins.toLocaleString(lang === 'vi' ? 'de-DE' : 'en-US')}</b>{t('coins')}</li><li><Icon n="tank" /><b className="num">{own}/{TANK_IDS.length}</b>{t('accTanks')}</li><li><Icon n="target" /><b className="num">{p.stage}</b>{t('accStage')}</li></ul><p>{t('accNote')}</p></section>
  </div></Page>;
}
