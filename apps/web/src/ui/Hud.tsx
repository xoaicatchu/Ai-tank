import { useEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { HP_NOTCH, ITEMS, MAPS, MAX_WIND, TANKS, TEAM_COLORS, WEAPON_IDS, WEAPONS, type ItemId } from '@tl/shared';
import { battle } from '../game/BattleScene';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { rooms } from '../net/client';
import { useApp, useHud, usePrefs, type HudTank } from '../store';
import { Btn, Icon, ItemIcon, ShellPic, SkillIcon, TankPic } from './bits';
import { SettingsBody } from './Menus';
import { MiniMap } from './MiniMap';

/** Key hint, only where there is a mouse and room for it. */
const Key = ({ k }: { k: string }) => <kbd className="key">{k}</kbd>;

const cap = (e: PE) => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* synthetic events */ } };
/** Press and hold button that survives multi-touch. */
function Hold({ down, up, className = '', children, label, disabled }: { down: () => void; up: () => void; className?: string; children: React.ReactNode; label: string; disabled?: boolean }) {
  const [on, set] = useState(false), pid = useRef<number | null>(null);
  const end = (e: PE) => { if (pid.current !== e.pointerId) return; pid.current = null; set(false); up(); };
  return <button type="button" aria-label={label} title={label} disabled={disabled} data-down={on} className={`btn ${className}`} onPointerDown={(e) => { if (disabled || pid.current !== null) return; e.preventDefault(); pid.current = e.pointerId; cap(e); set(true); down(); }} onPointerUp={end} onPointerCancel={end} onContextMenu={(e) => e.preventDefault()}>{children}</button>;
}
const small = () => window.innerHeight < 520;

function Status({ t }: { t: HudTank }) {
  const { t: tr } = useT();
  return <span className="flex gap-1">{t.shield > 0 && <span className="num flex items-center gap-0.5 text-xs font-bold text-volt" title={tr('shield')}><ItemIcon id="SHIELD" className="h-3.5 w-3.5 fill-current" />{t.shield}</span>}{t.statuses.map((s) => { const c = 'h-4 w-4 fill-current '; return s.kind === 'frozen' ? <Icon key="f" n="frozen" className={`${c}text-[#8be4fb]`} /> : s.kind === 'emp' ? <Icon key="e" n="emp" className={`${c}text-[#7dd3fc]`} /> : s.kind === 'cloak' ? <SkillIcon key="c" id="CLOAK" className={`${c}text-[#c4b5fd]`} /> : s.kind === 'double' ? <ItemIcon key="d" id="DOUBLE" className={`${c}text-[#f87171]`} /> : s.kind === 'vision' ? <ItemIcon key="v" id="VISION" className={`${c}text-volt`} /> : <SkillIcon key="b" id="OVERDRIVE" className={`${c}text-amber`} />; })}</span>;
}
function Card({ t, me, right }: { t: HudTank; me?: boolean; right?: boolean }) {
  const w = me ? (small() ? 58 : 74) : 46, q = t.hp / t.maxHp, { t: tr } = useT();
  return <div className={`cut panel flex items-center gap-2 px-2 py-1 ${right ? 'flex-row-reverse text-right' : ''} ${t.alive ? '' : 'opacity-45 grayscale'}`} style={{ borderColor: TEAM_COLORS[t.team % 8] }}>
    <TankPic type={t.type} paint={t.paint} w={w} flip={right} />
    <div className={me ? 'w-[128px] sm:w-[168px]' : 'w-[92px] sm:w-[124px]'}>
      <div className={`flex items-center justify-between gap-1 ${right ? 'flex-row-reverse' : ''}`}><b className="truncate text-sm leading-tight">{t.name}</b><Status t={t} /></div>
      <div className={`hp mt-1 ${me ? 'hp-me' : ''} ${q > 0 && q <= 0.25 ? 'hp-low' : ''}`} role="meter" aria-label={tr('hp')} aria-valuenow={t.hp} aria-valuemin={0} aria-valuemax={t.maxHp} style={{ ['--k' as string]: q > 0.5 ? '#35c46a' : q > 0.25 ? '#f59e0b' : '#e5314b', ['--n' as string]: `${(HP_NOTCH / t.maxHp) * 100}%` }}><i className="lost" style={{ width: `${q * 100}%` }} /><i style={{ width: `${q * 100}%` }} /><b className="num">{t.hp}</b></div>
      <div className={`num mt-0.5 flex justify-between text-xs font-semibold text-steel ${right ? 'flex-row-reverse' : ''}`}>{me ? <span className="flex items-center gap-0.5" title={tr('armor')}><ItemIcon id="SHIELD" className="h-3 w-3 fill-current" />{Math.round(TANKS[t.type].armor * 100)}%</span> : !t.connected ? <span className="text-alarm">{tr('left')}</span> : null}</div>
    </div>
  </div>;
}

/** Direction and strength at a glance: one still arrow that grows with the wind, and the number. */
function Wind() {
  const wind = useHud((s) => s.wind), { t } = useT(), a = Math.abs(wind), len = 30 + (a / MAX_WIND) * 62, col = a > 3.5 ? '#ff6b57' : a > 1.8 ? '#ffd23c' : '#8ff06a';
  return <div className="flex h-9 items-center gap-2 px-2" role="img" aria-label={`${t('wind')} ${wind}`}>
    <svg viewBox="0 0 100 30" className="h-7 w-[92px]" aria-hidden>{a > 0 ? <g transform={wind < 0 ? 'translate(100 0) scale(-1 1)' : undefined}><path d={`M${50 - len / 2} 11h${len - 17}V6q0-4 4-2l13 9q3 2 0 4l-13 9q-4 2-4-2v-5H${50 - len / 2}q-4 0-4-4t4-4Z`} fill={col} stroke="#0f3a6e" strokeWidth="3" strokeLinejoin="round" /></g> : <circle cx="50" cy="15" r="7" fill="#d3eaff" stroke="#0f3a6e" strokeWidth="3" />}</svg>
    <span className="num stencil w-9 text-right text-2xl leading-none">{a.toFixed(1)}</span>
  </div>;
}
function TopCenter() {
  const { round, left, current, tanks, endsAt, config, myTurn } = useHud(), { t } = useT(), cur = tanks.find((k) => k.id === current), low = left <= 5 && !!endsAt;
  return <div className="hud-tc flex flex-col items-center">
    <div className="cut panel flex items-stretch overflow-hidden" style={{ ['--c' as string]: '20px' }}>
      <div className="grid place-items-center px-3 text-center leading-none"><span className="text-xs font-semibold text-steel">{t('round')}</span><span className="num stencil text-lg">{round}</span></div>
      <Wind />
      <div className={`grid w-[58px] place-items-center ${low ? 'bg-[#e0394b]' : 'bg-[#0f3a6e]'}`}><span className={`num stencil text-2xl leading-none ${low ? 'pulse text-alarm' : 'text-amber'}`}>{config?.turnSeconds ? (endsAt ? Math.ceil(left) : '--') : '∞'}</span></div>
    </div>
    {cur && <div className={`cut mt-1 px-4 py-0.5 text-sm font-bold ${myTurn ? 'btn-fire border-2' : 'panel'}`}>{myTurn && useHud.getState().mine.length === 1 ? t('yourTurn') : `${t('turnOf')} ${cur.name}`}</div>}
  </div>;
}

function PowerBar() {
  const { power, last, myTurn, charging } = useHud(), { t } = useT(), ref = useRef<HTMLDivElement>(null), pid = useRef<number | null>(null);
  const set = (e: PE) => { const r = ref.current!.getBoundingClientRect(); battle()?.setPower(((e.clientX - r.left) / r.width) * 100); };
  return <div className="flex items-center gap-2">
    <div ref={ref} data-hit role="slider" aria-label={t('power')} aria-valuenow={power} aria-valuemin={0} aria-valuemax={100} tabIndex={0} className="power relative h-8 flex-1 touch-none overflow-hidden" style={{ cursor: 'ew-resize' }}
      onKeyDown={(e) => { if (e.code === 'PageUp') battle()?.setPower(power + 1); if (e.code === 'PageDown') battle()?.setPower(power - 1); }}
      onPointerDown={(e) => { if (!myTurn || charging) return; pid.current = e.pointerId; cap(e); usePrefs.getState().set({ fireMode: 'drag' }); set(e); }} onPointerMove={(e) => pid.current === e.pointerId && set(e)} onPointerUp={() => (pid.current = null)} onPointerCancel={() => (pid.current = null)}>
      <div className="absolute inset-0"><div className="h-full" style={{ width: '100%', clipPath: `inset(0 ${100 - power}% 0 0)`, background: 'linear-gradient(180deg,#ffffff66,transparent 40%,#0004), linear-gradient(90deg,#34d058 0%,#9be15d 25%,#ffd93b 48%,#ff9a1f 70%,#f3352f 95%)' }} /></div>
      {Array.from({ length: 19 }, (_, i) => (i + 1) * 5).map((v) => <span key={v} className="absolute bottom-0 w-px bg-white/60" style={{ left: `${v}%`, height: v % 25 === 0 ? '70%' : v % 10 === 0 ? '42%' : '24%' }} />)}
      {[25, 50, 75].map((v) => <span key={v} className="num absolute top-[3px] text-xs font-bold text-white/90 [text-shadow:0_1px_2px_#000]" style={{ left: `calc(${v}% + 4px)` }}>{v}</span>)}
      {last && <span className="absolute -top-0 bottom-0 w-[3px] bg-amber shadow-[0_0_0_1px_#5b2c0a]" title={t('lastShot')} style={{ left: `calc(${last.power}% - 1px)` }}><i className="absolute -left-[5px] top-0 border-x-[6px] border-t-[8px] border-x-transparent border-t-amber" /></span>}
      <span className="absolute bottom-0 top-0 w-[3px] bg-white" style={{ left: `calc(${power}% - 1px)` }} />
    </div>
    <span className="num stencil w-[58px] text-right text-xl leading-none">{power.toFixed(charging ? 0 : 1)}<span className="text-sm">%</span></span>
  </div>;
}
function Shells() {
  const { weapon, ammo, round, config, myTurn } = useHud(), { l, t } = useT(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current, on = b?.querySelector<HTMLElement>('[data-on="true"]'); if (!b || !on) return; const l = on.offsetLeft - b.offsetLeft; if (l < b.scrollLeft) b.scrollLeft = l - 6; else if (l + on.offsetWidth > b.scrollLeft + b.clientWidth) b.scrollLeft = l + on.offsetWidth - b.clientWidth + 6; }, [weapon]);
  return <div className="cut panel min-w-0"><div ref={box} data-scroll="x" data-hit className="shells flex gap-1 overflow-x-auto p-1" onWheel={(e) => { box.current!.scrollLeft += e.deltaY + e.deltaX; }}>{WEAPON_IDS.map((id, i) => { const w = WEAPONS[id], n = ammo[id] ?? w.ammo, lock = (w.unlockRound ?? 0) > round && config?.mode !== 'practice'; return <button key={id} type="button" data-on={id === weapon} disabled={n === 0 || lock} aria-pressed={id === weapon} aria-label={l(w.name)} title={`${l(w.name)}. ${l(w.desc)}`} className={`btn shell-btn ${id === weapon ? 'btn-on' : ''}`} onClick={() => { click(); if (myTurn) battle()?.select(id); }}><ShellPic id={id} w={small() ? 36 : 38} /><span className="num absolute bottom-0 right-1 text-xs font-bold">{lock ? `${t('round')} ${w.unlockRound}` : n < 0 ? '∞' : n}</span></button>; })}</div></div>;
}
/** Fly, the tank's own skill and every carried item, always in sight: one press uses it. */
function Support({ self }: { self: HudTank }) {
  const { items, itemUsed, myTurn, config, flying, teleporting } = useHud(), { l, t } = useT(), scene = battle(), skill = TANKS[self.type].skill;
  const jam = self.statuses.some((s) => s.kind === 'emp'), free = config?.mode === 'practice', own = config?.items ? (Object.keys(items) as ItemId[]) : [];
  return <div className={`support ${own.length > 4 ? 'many' : ''}`} data-hit>
    <button type="button" className={`sup sup-fly ${flying ? 'on' : ''}`} aria-pressed={flying} aria-label={t('fly')} title={t('flyHint')} disabled={!myTurn || self.flyCd > 0} onClick={() => { click(); scene?.fly(); }}><Icon n="fly" className="ico" /><b>{t('fly')}</b><i className="k">F</i>{self.flyCd > 0 && <span className="cd num">{self.flyCd}</span>}</button>
    <button type="button" className="sup" style={{ ['--k' as string]: '#7c4dff' }} title={`${l(skill.name)}: ${l(skill.desc)}`} aria-label={l(skill.name)} disabled={!myTurn || self.skillCd > 0 || jam} onClick={() => { click(); scene?.skill(); }}><SkillIcon id={skill.id} className="ico" /><b>{l(skill.name)}</b><i className="k">G</i>{(jam || self.skillCd > 0) && <span className="cd num">{jam ? <Icon n="lock" /> : self.skillCd}</span>}</button>
    {own.map((i, n) => <button key={i} type="button" className={`sup ${i === 'TELEPORT' && teleporting ? 'on' : ''}`} style={{ ['--k' as string]: ITEMS[i].color }} title={`${l(ITEMS[i].name)}: ${l(ITEMS[i].desc)}`} aria-label={l(ITEMS[i].name)} disabled={!myTurn || !items[i] || (itemUsed && !free)} onClick={() => { click(); scene?.item(i); }}><ItemIcon id={i} className="ico" /><b>{l(ITEMS[i].name)}</b><i className="k">{n + 1}</i>{items[i]! > 1 && items[i]! < 90 && <i className="n num">{items[i]}</i>}</button>)}
  </div>;
}

export function Hud() {
  const h = useHud(), { t, l } = useT(), p = usePrefs(), app = useApp(), scene = battle();
  const self = h.tanks.find((k) => k.id === h.self) ?? h.tanks[0];
  if (!h.ready || !self) return null;
  const others = h.tanks.filter((k) => k.id !== self.id).sort((a, b) => +(a.team === self.team) - +(b.team === self.team) || +b.alive - +a.alive);
  const watch = !h.mine.length, tiny = small() && h.tanks.length > 2, max = small() ? (tiny ? 1 : 2) : 4;
  const fuel = Math.max(0, h.fuel);
  return <div className="hud">
    <div className="hud-tl flex flex-col items-start gap-1.5"><Card t={self} me />{!small() && <MiniMap />}
      {h.config?.mode === 'practice' && <Practice />}
      {h.kind !== 'local' && h.config?.mode !== 'practice' && <Chat />}</div>
    <TopCenter />
    <div className="hud-tr flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-1.5">
        {h.kind === 'online' && <span className="num cut panel px-2 py-1 text-xs font-bold" style={{ color: app.ping > 200 ? '#f8485e' : app.ping > 90 ? '#ffb020' : '#4ade80' }}>{app.online ? `${app.ping} ms` : t('reconnecting')}</span>}
        <Btn className="!min-h-9 !px-2.5" aria-label={t('sound')} title={t('sound')} onClick={() => p.set({ muted: !p.muted })}><Icon n={p.muted ? 'soundOff' : 'soundOn'} /></Btn>
        <Btn className="!min-h-9 !px-2.5" aria-label={t('settings')} title={t('settings')} onClick={() => useHud.setState({ menu: true })}><Icon n="gear" /></Btn>
      </div>
      {others.slice(0, max).map((k) => <Card key={k.id} t={k} right />)}
      {tiny && <MiniMap />}
      {others.length > max && !tiny && <div className="cut panel flex gap-1.5 px-2 py-1">{others.slice(max).map((k) => <span key={k.id} title={k.name} className={`w-9 ${k.alive ? '' : 'opacity-30'}`}><span className="bar block !h-1.5" style={{ ['--k' as string]: TEAM_COLORS[k.team % 8] }}><i style={{ width: `${(k.hp / k.maxHp) * 100}%` }} /></span></span>)}</div>}
    </div>
    {h.banner && <div key={h.banner.key} className="banner stencil text-4xl text-amber title sm:text-6xl">{h.banner.text}{h.banner.sub && <div className="font-sans text-lg font-bold text-chalk [text-shadow:0_2px_4px_#000]">{h.banner.sub}</div>}</div>}
    {h.flying && h.myTurn && <div className="left-1/2 top-[22%] -translate-x-1/2"><div className="sup-tip">{t('flyHint')}</div></div>}
    {(h.teleporting || h.placing) && <div className="left-1/2 top-[22%] flex -translate-x-1/2 items-center gap-3"><div className="cut bg-[#6d28d9] px-4 py-2 font-bold">{t(h.placing ? 'placeTarget' : 'pickSpot')}</div><Btn onClick={() => useHud.setState({ teleporting: false, placing: false })}>{t('cancel')}</Btn></div>}

    {!watch && <>
      <div className={`hud-bl flex flex-col gap-1.5 dock ${h.myTurn || h.charging ? '' : 'away'}`}>
        <div className="flex gap-1.5"><Btn className="!min-h-9 !px-3" aria-label={t('flip')} title={t('flip')} disabled={!h.myTurn} onClick={() => scene?.flip()}><Icon n="flip" /><Key k="X" /></Btn>
          {h.free && <Btn className="!min-h-9 !px-3 btn-on" aria-label={t('recenter')} title={t('recenter')} onClick={() => scene?.recenter()}><Icon n="target" /><Key k="C" /></Btn>}</div>
        <div className="flex gap-1.5"><Hold label="←" className="pad" disabled={!h.myTurn} down={() => scene?.setMove(-1)} up={() => scene?.setMove(0)}><Icon n="left" className="h-8 w-8 fill-current" /><Key k="A" /></Hold><Hold label="→" className="pad" disabled={!h.myTurn} down={() => scene?.setMove(1)} up={() => scene?.setMove(0)}><Icon n="right" className="h-8 w-8 fill-current" /><Key k="D" /></Hold></div>
        <div className="cut panel flex items-center gap-2 px-2 py-1" title={t('fuel')}><ItemIcon id="FUEL" className="h-4 w-4 fill-amber" /><div className="bar flex-1" style={{ ['--k' as string]: fuel > 30 ? '#ffb020' : '#f8485e' }}><i style={{ width: `${Math.min(100, fuel)}%`, transition: 'none' }} /></div><span className="num w-7 text-right text-xs font-bold">{Math.round(fuel)}</span></div>
      </div>

      <div className={`hud-bc flex flex-col gap-1.5 dock ${h.myTurn || h.charging ? '' : 'away'}`}>
        <div className="flex items-end justify-between"><div className="cut panel flex items-baseline gap-2 px-3 py-0.5"><span className="text-sm font-semibold text-steel">{t('angle')}</span><span className="num stencil text-xl leading-none">{h.angle.toFixed(1)}°</span>{h.last && <span className="num hidden text-xs font-semibold text-amber sm:inline">{t('lastShot')} {h.last.angle.toFixed(1)}° / {h.last.power.toFixed(0)}%</span>}</div>
          <div className="cut panel max-w-[68%] truncate px-3 py-0.5 text-sm font-bold" title={l(WEAPONS[h.weapon].desc)}><span className="text-amber">{l(WEAPONS[h.weapon].name)}</span><span className="num ml-2 font-semibold text-steel">{t('damage')} <b className="text-chalk">{WEAPONS[h.weapon].damage}{WEAPONS[h.weapon].count ? ` x${WEAPONS[h.weapon].count}` : ''}</b></span><span className="ml-2 hidden font-medium text-steel xl:inline">{l(WEAPONS[h.weapon].desc)}</span></div></div>
        <div className="cut panel px-2 py-1"><PowerBar /></div>
        <Shells />
      </div>

      <div className={`hud-br flex flex-col items-end gap-2 dock ${h.myTurn || h.charging ? '' : 'away'}`}>
        <Support self={self} />
        <div className="flex items-end gap-1.5"><div className="flex flex-col gap-1.5">
          <Hold label={`${t('angle')} +`} className="!px-0 w-[50px] sm:w-[58px] h-[44px] sm:h-[52px]" disabled={!h.myTurn} down={() => scene?.holdAngle(1)} up={() => scene?.holdAngle(0)}><Icon n="up" /><Key k="W" /></Hold>
          <Hold label={`${t('angle')} -`} className="!px-0 w-[50px] sm:w-[58px] h-[44px] sm:h-[52px]" disabled={!h.myTurn} down={() => scene?.holdAngle(-1)} up={() => scene?.holdAngle(0)}><Icon n="down" /><Key k="S" /></Hold>
          <div className="flex gap-0.5">{[-0.1, 0.1].map((d) => <Hold key={d} label={`${d}°`} className="!min-h-7 !px-0 w-[24px] sm:w-[28px] !text-xs [--c:4px]" disabled={!h.myTurn} down={() => scene?.holdAngle(d)} up={() => scene?.holdAngle(0)}>{d > 0 ? '+.1' : '-.1'}</Hold>)}</div>
        </div>
        <div className="relative flex flex-col items-end gap-1.5">
          <Hold label={t('fire')} className={`btn-fire fire stencil ${h.myTurn ? 'live' : ''}`} disabled={!h.myTurn && !h.charging} down={() => (p.fireMode === 'hold' ? scene?.charge() : undefined)} up={() => (p.fireMode === 'hold' ? scene?.release() : scene?.fire())}>{t(h.flying ? 'fly' : 'fire')}<Key k={t('space')} /></Hold>
          <button type="button" className="cut panel px-2 py-0.5 text-xs font-bold text-chalk" onClick={() => { click(); p.set({ fireMode: p.fireMode === 'hold' ? 'drag' : 'hold' }); }}>{t(p.fireMode)}</button>
        </div></div>
      </div></>}
    {h.kind === 'replay' && <div className="hud-bc !w-auto"><Btn className="btn-fire" onClick={() => app.go(app.room ? 'room' : 'home')}><Icon n="close" />{t('close')}</Btn></div>}
    {watch && h.kind === 'online' && <div className="hud-bc !w-auto cut panel px-4 py-2 font-bold">{t('spectators')}</div>}
    {h.menu && <Menu />}
  </div>;
}

function Practice() {
  const { wind, gravity, config } = useHud(), { t } = useT(), [open, set] = useState(!small());
  return <div className="cut panel w-[212px] px-3 py-1.5 text-sm" data-hit><button type="button" className="flex w-full items-center justify-between font-bold" onClick={() => set(!open)}>{t('practice')}<Icon n={open ? 'up' : 'down'} className="h-3 w-3 fill-current" /></button>
    {open && <><label className="block pt-1 font-semibold text-steel">{t('wind')} <span className="num text-chalk">{wind.toFixed(1)}</span><input type="range" min={-MAX_WIND} max={MAX_WIND} step={0.1} value={wind} onChange={(e) => battle()?.practice({ wind: +e.target.value })} /></label>
      <label className="block font-semibold text-steel">{t('gravity')} <span className="num text-chalk">{(gravity || MAPS[config!.map].gravity).toFixed(2)}</span><input type="range" min={0.2} max={2} step={0.05} value={gravity} onChange={(e) => battle()?.practice({ gravity: +e.target.value })} /></label>
      <Btn className="w-full !min-h-9 !text-sm" onClick={() => useHud.setState({ placing: true })}><Icon n="target" />{t('place')}</Btn></>}</div>;
}
export function Chat({ inRoom }: { inRoom?: boolean }) {
  const chat = useApp((s) => s.chat), opened = useHud((s) => s.chatOpen), open = inRoom || opened, { t } = useT(), [v, set] = useState(''), box = useRef<HTMLDivElement>(null), [, tick] = useState(0);
  useEffect(() => { box.current?.scrollTo(0, 1e6); const i = setTimeout(() => tick((n) => n + 1), 6100); return () => clearTimeout(i); }, [chat.length, open]);
  const list = open ? chat : chat.filter((m) => Date.now() - m.at < 6000).slice(-2);
  return <div className={inRoom ? 'flex h-full flex-col' : 'w-[220px]'} data-hit={open || undefined}>
    {!inRoom && <Btn className="mb-1 !min-h-8 !px-2.5" aria-label={t('chat')} title={t('chat')} onClick={() => useHud.setState({ chatOpen: !open })}><Icon n="chat" /></Btn>}
    {(open || list.length > 0) && <div ref={box} data-scroll className={`${open ? 'panel' : ''} ${inRoom ? 'min-h-0 flex-1' : 'max-h-[104px]'} cut overflow-y-auto px-3 py-1.5 text-sm leading-snug`}>{list.map((m) => <p key={m.id} className="[text-shadow:0_1px_2px_#000]">{m.system ? <i className="text-steel">{m.text}</i> : <><b className="text-amber">{m.name}: </b>{m.text}</>}</p>)}</div>}
    {open && <form className="mt-1 flex gap-1" onSubmit={(e) => { e.preventDefault(); if (v.trim()) void rooms.chat(v); set(''); if (!inRoom) useHud.setState({ chatOpen: false }); }}><input className="field cut !min-h-9 !text-base" autoFocus={!inRoom} maxLength={160} value={v} placeholder={t('chat')} aria-label={t('chat')} onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && useHud.setState({ chatOpen: false })} /><Btn type="submit" className="!min-h-9 !px-3">{t('send')}</Btn></form>}
  </div>;
}
function Menu() {
  const { t } = useT(), app = useApp(), h = useHud();
  return <div className="inset-0 z-30 grid place-items-center bg-[#0f3a6e99]" data-hit><div className="cut panel flex max-h-[94dvh] w-[min(600px,92vw)] flex-col p-4" style={{ ['--c' as string]: '18px' }}>
    <h2 className="stencil mb-2 text-2xl">{t('settings')}</h2><div data-scroll className="min-h-0 overflow-y-auto pr-2"><SettingsBody /></div>
    <div className="mt-3 flex flex-wrap gap-2"><Btn className="btn-fire flex-1" onClick={() => useHud.setState({ menu: false })}>{t('resume')}</Btn>{h.myTurn && h.config?.mode !== 'practice' && <Btn onClick={() => { battle()?.skip(); useHud.setState({ menu: false }); }}><Icon n="skip" />{t('skip')}</Btn>}<Btn className="btn-danger" onClick={() => { if (h.kind === 'online') void rooms.leave(); app.go('home'); }}>{t('surrender')}</Btn></div>
  </div></div>;
}
