import { MAPS, MODE_SLOTS, rankName, TEAM_COLORS } from '@tl/shared';
import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import { rooms } from '../net/client';
import { myLoadout, useApp } from '../store';
import { Btn, Choice, Icon, MapWall, TankPic } from './bits';
import { Chat } from './Hud';
import { RoomForm } from './Menus';

export function Room() {
  const { room: r, userId, go, say } = useApp(), { t, l } = useT(), [tab, setTab] = useState(false);
  useEffect(() => { if (!r) go('home'); }, [r]); // eslint-disable-line
  useEffect(() => { void rooms.update({ op: 'loadout', loadout: myLoadout() }); }, []);
  if (!r) return null;
  const host = r.hostId === userId, me = r.players.find((p) => p.id === userId), slots = MODE_SLOTS[r.settings.mode], teams = r.settings.mode === 'ffa' ? null : [0, 1];
  const link = `${location.origin}/?room=${r.code}`;
  const share = async () => { try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Tank Legends', url: link }); else { await navigator.clipboard.writeText(link); say(t('copied')); } } catch { say(link); } };
  const Seat = (p: (typeof r.players)[number]) => <li key={p.id} className="cut plate flex items-center gap-2 px-2 py-1" style={{ boxShadow: `inset 4px 0 0 ${TEAM_COLORS[p.team % 8]}` }}><TankPic type={p.type} paint={p.paint} w={58} /><div className="min-w-0 flex-1 leading-tight"><b className="flex items-center gap-1 truncate">{p.id === r.hostId && <Icon n="crown" className="h-4 w-4 flex-none fill-amber" />}<span className="truncate">{p.name}</span></b><span className="num text-sm text-steel">{p.bot ? `Bot, ${t(p.bot as 'easy')}` : p.connected ? `${l(rankName(p.elo))}, ${p.elo}` : t('left')}</span></div>
    {(p.ready || p.bot || p.id === r.hostId) && <span className="text-sm font-bold text-ok">{t('ready')}</span>}
    {host && p.id !== userId && <span className="flex gap-1">{!p.bot && <Btn className="!min-h-8 !px-2" title={t('makeHost')} aria-label={t('makeHost')} onClick={() => void rooms.update({ op: 'host', playerId: p.id })}><Icon n="crown" /></Btn>}<Btn className="btn-danger !min-h-8 !px-2" title={t('kick')} aria-label={t('kick')} onClick={() => void rooms.update({ op: 'kick', playerId: p.id })}><Icon n="close" /></Btn></span>}</li>;
  const open = slots - r.players.length;
  return <>{r.settings.map !== 'RANDOM' && <MapWall id={r.settings.map} />}<div className={`screen flex flex-col gap-2 ${r.settings.map === 'RANDOM' ? 'bg-[radial-gradient(120%_90%_at_70%_0%,#58b0f3_0%,#2a78c8_65%)]' : ''}`}>
    <header className="flex flex-wrap items-center gap-2 sm:gap-4"><Btn className="btn-ghost" onClick={() => void rooms.leave().then(() => go('home'))}><Icon n="back" />{t('leave')}</Btn><div className="leading-none"><span className="text-sm font-semibold text-steel">{t('roomCode')}</span> <span data-testid="code" className="stencil text-2xl tracking-widest text-amber sm:text-4xl">{r.code}</span></div>{r.hasPassword && <Icon n="lock" />}<Btn onClick={() => void share()}>{t('copyLink')}</Btn><Btn className="btn-ghost" onClick={() => go('garage')}>{t('garage')}</Btn><Btn className="btn-ghost ml-auto" onClick={() => setTab(!tab)} aria-pressed={tab}>{t('settings')}</Btn></header>
    <div className="grid min-h-0 flex-1 gap-3 grid-cols-[1fr_230px] sm:grid-cols-[1fr_300px]"><div data-scroll className="min-h-0 overflow-y-auto">
      {tab ? <RoomForm s={r.settings} disabled={!host} set={(settings) => void rooms.update({ op: 'settings', settings })} /> : teams ? <div className="grid gap-3 md:grid-cols-2">{teams.map((k) => { const ps = r.players.filter((p) => p.team === k), free = slots / 2 - ps.length; return <section key={k}><h2 className="mb-1 flex items-center justify-between text-lg font-bold" style={{ borderLeft: `8px solid ${TEAM_COLORS[k]}`, borderRadius: 6, paddingLeft: 8 }}>{t('team')} {k + 1}{me && me.team !== k && free > 0 && <Btn className="btn-ghost !min-h-8 !text-sm text-chalk" onClick={() => void rooms.update({ op: 'team', team: k })}>{t('enter')}</Btn>}</h2><ul className="grid gap-1.5">{ps.map(Seat)}{Array.from({ length: Math.max(0, free) }, (_, i) => <li key={i} className="cut grid h-[46px] place-items-center bg-[#0f3a6e4d] text-sm font-semibold text-steel" style={{ boxShadow: 'inset 0 0 0 1px #4f8fd0' }}>{t('waiting')}</li>)}</ul></section>; })}</div>
        : <ul className="grid gap-1.5 md:grid-cols-2">{r.players.map(Seat)}</ul>}
      {!tab && host && open > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><span className="font-semibold text-steel">{t('addBot')}</span><Choice value="" onChange={(v) => void rooms.update({ op: 'addBot', level: v as 'easy' })} options={(['easy', 'normal', 'hard', 'expert'] as const).map((k) => [k as string, t(k)])} /></div>}
      {!tab && <p className="mt-3 font-semibold">{r.settings.map === 'RANDOM' ? `${t('map')}: ${t('random')}` : l(MAPS[r.settings.map].name)}, {r.settings.mode === 'ffa' ? 'FFA' : r.settings.mode}, {r.settings.turnSeconds}s</p>}
      {!tab && <p className="mt-1 text-sm text-steel">{t('spectators')}: {r.spectators.map((s) => s.name).join(', ') || 0} {me ? <button type="button" className="ml-2 underline" onClick={() => void rooms.update({ op: 'spectate', on: true })}>{t('spectate')}</button> : open > 0 && <button type="button" className="ml-2 underline" onClick={() => void rooms.update({ op: 'spectate', on: false })}>{t('play')}</button>}</p>}</div>
      <aside className="flex min-h-0 flex-col gap-2"><div className="min-h-0 flex-1"><Chat inRoom /></div>{me && (host ? <Btn className="btn-fire !min-h-[46px] !text-xl sm:!min-h-[56px] sm:!text-2xl" disabled={r.inMatch} onClick={() => void rooms.start()}>{t('start')}</Btn> : <Btn className={`!min-h-[46px] !text-lg sm:!min-h-[56px] sm:!text-xl ${me.ready ? 'btn-on' : 'btn-fire'}`} onClick={() => void rooms.ready(!me.ready)}>{t(me.ready ? 'unready' : 'ready')}</Btn>)}</aside></div></div></>;
}
