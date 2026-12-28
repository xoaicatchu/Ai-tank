import { useEffect, useState } from 'react';
import { ITEM_IDS, ITEMS, LOADOUT_SIZE, MAP_IDS, MAPS, MODES, PAINTS, rankName, TANK_IDS, TANKS, WEAPON_IDS, WEAPONS, type BotLevel, type GameMode, type MapId } from '@tl/shared';
import type { MatchResult, RoomSettings } from '@tl/protocol';
import { paintMap } from '../game/art';
import { hotseat, practice, ReplaySession, vsAi, type Session } from '../game/session';
import { errText, useT, type Key } from '../i18n';
import { account, api, fetchReplay, logout, OFFLINE_BUILD, queue, rooms, type Me } from '../net/client';
import { useApp, usePrefs, type Quality } from '../store';
import { Btn, Choice, Icon, ItemIcon, Page, Paint, Row, ShellPic, SkillIcon, TankPic, Toggle, useMap } from './bits';
import { MenuScene } from './Garage';

export type Play = (make: () => Session) => void;
const pickMap = (m: MapId | 'RANDOM'): MapId => (m === 'RANDOM' ? MAP_IDS[Math.floor(Math.random() * MAP_IDS.length)] : m);

export function Home() {
  const { go, online, elo } = useApp(), { t, l } = useT(), p = usePrefs();
  const need = (f: () => void) => () => (online ? f() : useApp.getState().say(errText('OFFLINE')));
  return <><MenuScene center={0.56} /><div className="screen flex flex-col justify-between">
    <header className="flex items-start justify-between gap-4"><h1 className="stencil leading-[.86] title"><span className="block text-4xl text-chalk sm:text-6xl">Tank</span><span className="block text-4xl text-amber sm:text-6xl">Legends</span></h1>
      <div className="cut panel flex items-center gap-3 px-3 py-1.5"><div className="text-right leading-tight"><input aria-label={t('name')} className="w-[150px] bg-transparent text-right text-base font-bold" value={p.name} maxLength={18} onChange={(e) => p.set({ name: e.target.value })} onBlur={() => { if (p.name.trim()) void api('/me', { method: 'PATCH', body: { name: p.name.trim() } }).catch(() => {}); }} /><div className="num text-sm text-steel">{l(rankName(elo))}, <b className="text-amber">{elo}</b> Elo</div></div><Btn className="!px-2.5" aria-label={t('settings')} title={t('settings')} onClick={() => go('settings')}><Icon n="gear" /></Btn></div></header>
    <div className="flex items-end justify-between gap-4">
      <nav className="grid w-[min(400px,40vw)] grid-cols-2 gap-2">
        {OFFLINE_BUILD ? <Btn className="btn-fire col-span-2 !min-h-[54px] !text-xl sm:!min-h-[64px] sm:!text-2xl" onClick={() => go('solo')}>{t('solo')}</Btn> : <><Btn className="btn-fire col-span-2 !min-h-[54px] !text-xl sm:!min-h-[64px] sm:!text-2xl" onClick={need(() => void queue.join('1v1', false))}>{t('quick')}</Btn>
        <Btn onClick={need(() => void queue.join('1v1', true))}><Icon n="crown" />{t('ranked')}</Btn><Btn onClick={() => go('solo')}>{t('solo')}</Btn>
        <Btn onClick={need(() => go('create'))}>{t('create')}</Btn><Btn onClick={need(() => go('join'))}>{t('join')}</Btn></>}</nav>
      <nav className="grid w-[min(210px,26vw)] gap-2">{(OFFLINE_BUILD ? (['garage', 'arsenal'] as const) : (['garage', 'arsenal', 'leaderboard', 'history'] as const)).map((k) => <Btn key={k} className="btn-ghost !justify-start" onClick={() => go(k)}>{t(k)}</Btn>)}</nav></div>
    {!online && !OFFLINE_BUILD && <p className="pointer-events-none absolute left-1/2 top-[calc(12px+var(--st))] max-w-[34vw] -translate-x-1/2 text-center text-sm font-semibold text-amber [text-shadow:0_1px_2px_#070d1a]" role="status">{t('offline')}</p>}
  </div></>;
}

const MapPic = ({ id, w }: { id: MapId; w: number }) => { const ok = useMap(id); return <Paint w={w} h={w * 0.56} deps={[id, w, ok]} draw={(c) => { if (!ok) return; c.imageSmoothingQuality = 'high'; paintMap(c, id, w, w * 0.56, id === 'VOLCANO_ISLAND' ? 0.32 : 0.1); }} />; };
export function MapPicker({ value, onChange, disabled, random = true }: { value: MapId | 'RANDOM'; onChange: (m: MapId | 'RANDOM') => void; disabled?: boolean; random?: boolean }) {
  const { t, l } = useT();
  return <div className="grid grid-cols-6 gap-1.5 sm:gap-2" role="radiogroup" aria-label={t('map')}>{MAP_IDS.map((m) => <button key={m} type="button" role="radio" aria-checked={value === m} disabled={disabled} title={l(MAPS[m].desc)} className={`cut relative text-left ${value === m ? 'bg-amber p-[3px]' : 'bg-seam p-px'} ${disabled && value !== m ? 'opacity-40' : ''}`} onClick={() => onChange(random && value === m ? 'RANDOM' : m)}><div className="cut overflow-hidden bg-hull [&_canvas]:!h-auto [&_canvas]:!w-full"><MapPic id={m} w={220} /><div className={`truncate px-2 py-0.5 text-xs font-bold sm:text-sm ${value === m ? 'text-amber' : ''}`}>{l(MAPS[m].name)}</div></div></button>)}{random && value === 'RANDOM' && <p className="col-span-full text-sm font-semibold text-amber">{t('map')}: {t('random')}</p>}</div>;
}

export function Solo({ play }: { play: Play }) {
  const { t } = useT(), [lv, setLv] = useState<BotLevel>('normal'), [mode, setMode] = useState<Exclude<GameMode, 'practice'>>('1v1'), [map, setMap] = useState<MapId | 'RANDOM'>('GREEN_VALLEY');
  return <Page title={t('solo')} wide map={map}><MapPicker value={map} onChange={setMap} /><div className="mt-3 grid gap-x-8 md:grid-cols-[1fr_auto]"><div><Row label={t('difficulty')}><Choice value={lv} onChange={setLv} options={(['easy', 'normal', 'hard', 'expert'] as const).map((k) => [k as BotLevel, t(k)])} /></Row><Row label={t('mode')}><Choice value={mode} onChange={setMode} options={MODES.map((m) => [m, m === 'ffa' ? 'FFA' : m])} /></Row></div>
    <div className="flex flex-wrap content-end items-end justify-end gap-2 pt-2"><Btn onClick={() => play(() => practice(pickMap(map), MAPS[pickMap(map)].gravity))}>{t('practice')}</Btn><Btn onClick={() => play(() => hotseat(pickMap(map)))}>{t('local')}</Btn><Btn className="btn-fire !min-h-[52px] !px-8 !text-xl" onClick={() => play(() => vsAi(mode, pickMap(map), lv))}>{t('start')}</Btn></div></div></Page>;
}

export function Garage() {
  const p = usePrefs(), { go } = useApp(), { t, l } = useT(), d = TANKS[p.tank];
  const Bar = ({ k, v }: { k: string; v: number }) => <div className="grid grid-cols-[72px_1fr] items-center gap-2 text-sm"><span className="text-steel">{k}</span><div className="bar" style={{ ['--k' as string]: '#3fd6f5' }}><i style={{ width: `${v * 100}%` }} /></div></div>;
  return <><MenuScene center={0.36} scale={0.92} /><div className="screen flex justify-between"><div className="flex w-[48%] flex-col justify-between"><div className="flex items-center gap-3"><Btn className="btn-ghost" onClick={() => go('home')}><Icon n="back" />{t('back')}</Btn><h1 className="stencil cut panel px-3 py-1 text-2xl sm:text-3xl">{t('garage')}</h1></div>
    <div className="flex flex-wrap gap-1 sm:gap-1.5" role="radiogroup" aria-label={t('paint')}>{PAINTS.map((c) => <button key={c} type="button" role="radio" aria-label={c} aria-checked={p.paints[p.tank] === c} className="h-7 w-7 rounded-full sm:h-9 sm:w-9" style={{ background: c, boxShadow: p.paints[p.tank] === c ? 'inset 0 0 0 4px #fff' : 'inset 0 0 0 2px #0008', }} onClick={() => p.set({ paints: { ...p.paints, [p.tank]: c } })} />)}</div></div>
    <div data-scroll className="cut panel flex w-[min(390px,42vw)] flex-col gap-2 overflow-y-auto p-3"><div className="grid grid-cols-3 gap-1.5">{TANK_IDS.map((id) => <button key={id} type="button" aria-pressed={p.tank === id} className={`btn flex-col !gap-0 !px-1 !py-1 ${p.tank === id ? 'btn-on' : 'btn-ghost'}`} onClick={() => p.set({ tank: id })}><TankPic type={id} paint={p.paints[id]} w={window.innerHeight < 520 ? 58 : 76} /><span className="text-sm leading-tight">{TANKS[id].name}</span></button>)}</div>
      <div><h2 className="stencil text-2xl leading-none">{d.name} <span className="font-sans text-base font-semibold text-amber">{l(d.role)}</span></h2><p className="text-sm text-steel">{l(d.desc)}</p></div>
      <div className="grid gap-1"><Bar k={`${t('hp')} ${d.hp}`} v={d.hp / 1300} /><Bar k={`${t('armor')} ${Math.round(d.armor * 100)}%`} v={d.armor / 0.18} /><Bar k={t('speed')} v={d.speed / 135} /></div>
      <div><h3 className="text-sm font-bold text-steel">{t('shells')}</h3><ul className="mt-1 grid grid-cols-6 gap-1">{d.shells.map((id) => <li key={id} title={`${l(WEAPONS[id].name)}. ${l(WEAPONS[id].desc)}`} className="cut relative grid h-11 place-items-center bg-[#070d1a]"><ShellPic id={id} w={44} /><span className="num absolute bottom-0 right-1 text-xs font-bold">{WEAPONS[id].ammo < 0 ? '∞' : `x${WEAPONS[id].ammo}`}</span></li>)}</ul></div>
      <div className="cut flex gap-3 bg-[#070d1a] p-2"><span className="text-volt"><SkillIcon id={d.skill.id} className="h-8 w-8 fill-current" /></span><div className="text-sm"><b>{l(d.skill.name)}</b><p className="text-steel">{l(d.skill.desc)} {t('cooldown')} {d.skill.cooldown} {t('rounds')}.</p></div></div></div></div></>;
}

export function Arsenal() {
  const { t, l } = useT(), p = usePrefs(), boom = (w: (typeof WEAPONS)[keyof typeof WEAPONS]) => Math.max(0, ...[...w.impact, ...w.impact.flatMap((i) => ('childImpact' in i ? i.childImpact : []))].map((i) => (i.type === 'explode' || i.type === 'storm' ? i.radius : 0)));
  return <Page title={t('arsenal')} wide><section className="mb-3"><h2 className="text-lg font-bold">{t('loadout')} <span className="num text-sm font-semibold text-steel">{t('loadoutHint')}, {p.loadout.length}/{LOADOUT_SIZE}</span></h2><div className="mt-1 grid grid-cols-2 gap-1.5 lg:grid-cols-4">{ITEM_IDS.map((i) => { const on = p.loadout.includes(i); return <button key={i} type="button" aria-pressed={on} disabled={!on && p.loadout.length >= LOADOUT_SIZE} className={`btn !justify-start text-left ${on ? 'btn-on' : 'btn-ghost'}`} onClick={() => p.set({ loadout: on ? p.loadout.filter((x) => x !== i) : [...p.loadout, i] })}><span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-ink" style={{ color: ITEMS[i].color }}><ItemIcon id={i} /></span><span className="leading-tight">{l(ITEMS[i].name)}<span className="block text-xs font-medium opacity-80">{l(ITEMS[i].desc)}</span></span></button>; })}</div></section>
    <ul className="grid gap-1.5 md:grid-cols-2">{WEAPON_IDS.map((id) => { const w = WEAPONS[id]; return <li key={id} className="cut panel flex items-center gap-3 px-2 py-1.5"><div className="grid h-14 w-16 flex-none place-items-center" style={{ background: `radial-gradient(circle, ${w.colors[1]}66, transparent 70%)` }}><ShellPic id={id} w={58} /></div><div className="min-w-0 flex-1"><b>{l(w.name)}</b><p className="text-sm leading-snug text-steel">{l(w.desc)}</p><p className="text-xs font-semibold text-volt">{t('usedBy')}: {TANK_IDS.filter((k) => TANKS[k].shells.includes(id)).map((k) => TANKS[k].name).join(', ')}</p></div><dl className="num grid flex-none grid-cols-[auto_auto] gap-x-2 text-sm"><dt className="text-steel">{t('damage')}</dt><dd className="text-right font-bold">{w.damage}{w.count ? ` x${w.count}` : w.behavior.type === 'cluster' ? ' x7' : id === 'AIR_STRIKE' ? ' x8' : id === 'METEOR' ? ' x6' : ''}</dd><dt className="text-steel">{t('radius')}</dt><dd className="text-right font-bold">{boom(w)}</dd><dt className="text-steel">{t('ammo')}</dt><dd className="text-right font-bold">{w.ammo < 0 ? '∞' : w.ammo}</dd></dl></li>; })}</ul></Page>;
}

export function Create() {
  const { t } = useT(), [s, set] = useState<RoomSettings>({ mode: '1v1', map: 'RANDOM', turnSeconds: 25, items: true, friendlyFire: true, crates: true }), [pw, setPw] = useState(''), [pub, setPub] = useState(false);
  return <Page title={t('create')} wide map={s.map}><RoomForm s={s} set={(o) => set({ ...s, ...o })} /><div className="mt-2 grid items-end gap-3 min-[640px]:grid-cols-[1fr_auto_auto]"><label className="font-semibold text-steel">{t('password')} ({t('optional')})<input className="field cut mt-1" value={pw} maxLength={32} onChange={(e) => setPw(e.target.value)} /></label><Toggle on={pub} label={t('publicRoom')} onChange={setPub} /><Btn className="btn-fire !min-h-[52px] !px-8 !text-xl" onClick={() => void rooms.create(s, pw, pub)}>{t('create')}</Btn></div></Page>;
}
export function RoomForm({ s, set, disabled }: { s: RoomSettings; set: (o: Partial<RoomSettings>) => void; disabled?: boolean }) {
  const { t } = useT();
  return <><MapPicker value={s.map} disabled={disabled} onChange={(map) => set({ map })} /><div className="mt-2 grid gap-x-8 md:grid-cols-2"><Row label={t('mode')}><Choice disabled={disabled} value={s.mode} onChange={(mode) => set({ mode })} options={MODES.map((m) => [m, m === 'ffa' ? 'FFA' : m])} /></Row><Row label={t('turnTime')}><Choice disabled={disabled} value={s.turnSeconds} onChange={(turnSeconds) => set({ turnSeconds })} options={[15, 25, 40, 60].map((n) => [n, `${n}s`])} /></Row></div><div className="flex flex-wrap gap-x-8"><Toggle disabled={disabled} on={s.items} label={t('itemsOn')} onChange={(items) => set({ items })} /><Toggle disabled={disabled} on={s.friendlyFire} label={t('ff')} onChange={(friendlyFire) => set({ friendlyFire })} /><Toggle disabled={disabled} on={s.crates} label={t('crates')} onChange={(crates) => set({ crates })} /></div></>;
}
export function Join() {
  const { t } = useT(), preset = useApp((s) => s.joinCode), [code, set] = useState(preset), [pw, setPw] = useState(''), [list, setList] = useState<Awaited<ReturnType<typeof rooms.list>>>([]);
  useEffect(() => { const f = () => void rooms.list().then(setList).catch(() => {}); f(); const i = setInterval(f, 4000); return () => clearInterval(i); }, []);
  return <Page title={t('join')}><form className="grid items-end gap-3 min-[640px]:grid-cols-[1fr_1fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); void rooms.join(code, pw); }}><label className="font-semibold text-steel">{t('roomCode')}<input autoFocus className="field cut stencil mt-1 !text-2xl uppercase tracking-widest" value={code} maxLength={5} autoCapitalize="characters" autoComplete="off" onChange={(e) => set(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label><label className="font-semibold text-steel">{t('password')} ({t('optional')})<input className="field cut mt-1" value={pw} onChange={(e) => setPw(e.target.value)} /></label><Btn type="button" disabled={code.length !== 5} onClick={() => void rooms.join(code, pw, true)}>{t('spectate')}</Btn><Btn type="submit" className="btn-fire" disabled={code.length !== 5}>{t('play')}</Btn></form>
    <h2 className="mb-1 mt-4 text-lg font-bold">{t('openRooms')}</h2>{list.length ? <ul className="grid gap-1.5">{list.map((r) => <li key={r.code} className="cut panel flex items-center gap-4 px-3 py-1.5"><b className="stencil text-lg text-amber">{r.code}</b><span className="flex-1 truncate">{r.host}</span><span>{r.mode === 'ffa' ? 'FFA' : r.mode}</span><span className="num">{r.players}/{r.slots}</span><Btn onClick={() => void rooms.join(r.code)}>{t('enter')}</Btn></li>)}</ul> : <p className="text-steel">{t('noRooms')}</p>}</Page>;
}
export function Queue() {
  const { t } = useT(), q = useApp((s) => s.queue), go = useApp((s) => s.go), [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i); }, []);
  const s = q ? Math.floor((Date.now() - q.since) / 1000) : 0;
  return <><MenuScene center={0.5} /><div className="screen grid content-between justify-items-center text-center"><div className="cut panel px-8 py-3" role="status"><h1 className="stencil text-2xl sm:text-3xl">{t('searching')}</h1><p className="num stencil text-3xl text-amber">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</p><p className="num text-steel">{q?.size ?? 1} {t('inQueue')}{q?.ranked ? `, ${t('ranked')}` : ''}</p></div><div className="flex gap-2"><Btn onClick={() => { void queue.leave(); go('home'); }}>{t('cancel')}</Btn><Btn onClick={() => { void queue.leave(); go('solo'); }}>{t('solo')}</Btn></div></div></>;
}
export function Leaderboard() {
  const { t, l } = useT(), [rows, set] = useState<Me[] | null>(null), me = useApp((s) => s.userId);
  useEffect(() => { void api<Me[]>('/leaderboard').then(set).catch(() => set([])); }, []);
  return <Page title={t('leaderboard')}>{rows && !rows.length ? <p className="text-steel">{t('empty')}</p> : <ol className="grid gap-1">{rows?.map((r, i) => <li key={r.id} className={`cut flex items-center gap-4 px-4 py-2 ${r.id === me ? 'bg-[#ffc94d2e]' : 'panel'}`}><span className={`num stencil w-10 text-2xl ${i < 3 ? 'text-amber' : 'text-steel'}`}>{i + 1}</span><b className="flex-1 truncate">{r.name}</b><span className="hidden text-steel sm:block">{l(rankName(r.elo))}</span><span className="num text-steel">{r.wins}/{r.games}</span><b className="num w-14 text-right text-lg">{r.elo}</b></li>)}</ol>}</Page>;
}
interface Hist { id: string; map: MapId; mode: string; ranked: boolean; at: string; won: boolean; eloDelta: number; damage: number; kills: number; hasReplay: boolean; players: MatchResult['players'] }
export function History({ play }: { play: Play }) {
  const { t, l, lang } = useT(), [rows, set] = useState<Hist[] | null>(null), say = useApp((s) => s.say);
  useEffect(() => { void api<Hist[]>('/history').then(set).catch(() => set([])); }, []);
  return <Page title={t('history')}>{rows && !rows.length ? <p className="text-steel">{t('empty')}</p> : <ul className="grid gap-1.5">{rows?.map((r) => <li key={r.id} className="cut panel flex items-center gap-4 px-3 py-1.5" style={{ borderLeft: `5px solid ${r.won ? '#ffb020' : '#8f2234'}` }}><b className={`w-24 ${r.won ? 'text-amber' : 'text-[#ff8a98]'}`}>{t(r.won ? 'victory' : 'defeat')}</b><div className="min-w-0 flex-1"><p className="truncate font-semibold">{l(MAPS[r.map].name)}, {r.mode === 'ffa' ? 'FFA' : r.mode}</p><p className="num truncate text-sm text-steel">{new Date(r.at).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}, {t('damage')} {r.damage}, {t('kills')} {r.kills}</p></div>{r.ranked && <b className={`num ${r.eloDelta >= 0 ? 'text-ok' : 'text-alarm'}`}>{r.eloDelta >= 0 ? '+' : ''}{r.eloDelta}</b>}{r.hasReplay && <Btn onClick={() => void fetchReplay(r.id).then((d) => play(() => new ReplaySession(d))).catch((e) => say(errText(e.message)))}>{t('replay')}</Btn>}</li>)}</ul>}</Page>;
}

export function SettingsBody() {
  const p = usePrefs(), { t } = useT();
  const vol = (k: 'music' | 'sfx' | 'ambient') => <Row label={t(k)}><input type="range" min={0} max={1} step={0.05} value={p[k]} aria-label={t(k)} onChange={(e) => p.set({ [k]: +e.target.value })} /></Row>;
  const full = () => { const d = document as Document & { webkitExitFullscreen?: () => void }, e = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }; if (document.fullscreenElement) void d.exitFullscreen(); else void (e.requestFullscreen?.() ?? e.webkitRequestFullscreen?.()); };
  return <div><Row label={t('lang')}><Choice value={p.lang} onChange={(lang) => p.set({ lang })} options={[['vi', 'Tiếng Việt'], ['en', 'English']]} /></Row>{vol('music')}{vol('sfx')}{vol('ambient')}
    <Row label={t('quality')}><Choice<Quality> value={p.quality} onChange={(quality) => p.set({ quality })} options={(['auto', 'low', 'medium', 'high', 'ultra'] as const).map((q) => [q, t(q as Key)])} /></Row>
    <div className="flex flex-wrap gap-x-8"><Toggle on={p.reduceShake} label={t('reduceShake')} onChange={(v) => p.set({ reduceShake: v })} /><Toggle on={p.reduceFlash} label={t('reduceFlash')} onChange={(v) => p.set({ reduceFlash: v })} /><Btn className="btn-ghost" onClick={full}><Icon n="full" />{t('fullscreen')}</Btn></div></div>;
}
export function Settings() {
  const { t } = useT(), [u, setU] = useState(''), [w, setW] = useState(''), [me, setMe] = useState<Me | null>(null), say = useApp((s) => s.say), online = useApp((s) => s.online), id = useApp((s) => s.userId);
  useEffect(() => { void api<Me>('/me').then(setMe).catch(() => setMe(null)); }, [online, id]);
  const run = (k: 'login' | 'register') => void account(k, u, w).then(() => { setW(''); }).catch((e) => say(errText(e.message)));
  return <Page title={t('settings')}><SettingsBody />{!OFFLINE_BUILD && <section className="mt-3 border-t border-seam pt-3"><h2 className="text-lg font-bold">{t('account')}: {me?.username ?? t('guest')}</h2>{me?.username ? <Btn className="mt-2" onClick={logout}>{t('logout')}</Btn> : <><p className="mb-2 text-sm text-steel">{t('guestNote')}</p><form className="grid items-end gap-2 min-[640px]:grid-cols-[1fr_1fr_auto_auto]" onSubmit={(e) => { e.preventDefault(); run('register'); }}><input className="field cut" placeholder={t('username')} aria-label={t('username')} autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} /><input className="field cut" type="password" placeholder={t('password')} aria-label={t('password')} autoComplete="current-password" value={w} onChange={(e) => setW(e.target.value)} /><Btn type="submit" disabled={u.length < 3 || w.length < 8}>{t('register')}</Btn><Btn type="button" className="btn-ghost" disabled={u.length < 3 || w.length < 8} onClick={() => run('login')}>{t('login')}</Btn></form></>}</section>}</Page>;
}
