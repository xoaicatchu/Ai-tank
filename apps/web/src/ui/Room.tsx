import { outer } from '../host';
import { MAPS, MODE_SLOTS, rankName, TEAM_COLORS } from '@tl/shared';
import { useEffect, useState, type CSSProperties } from 'react';
import { useT } from '../i18n';
import { rooms } from '../net/client';
import { myLoadout, useApp } from '../store';
import { Btn, Choice, Icon, MapWall, TankPic } from './bits';
import { Chat } from './Hud';
import { MapPic, RoomForm } from './Menus';
import { Backdrop } from './Stage';

export function Room() {
  const { room: r, userId, go, say, again, patch } = useApp(), { t, l } = useT(), [tab, setTab] = useState(false);
  useEffect(() => { if (!r) go('home'); }, [r]); // eslint-disable-line
  useEffect(() => { void rooms.update({ op: 'loadout', loadout: myLoadout() }); }, []);
  if (!r) return null;
  const host = r.hostId === userId, me = r.players.find((p) => p.id === userId), slots = MODE_SLOTS[r.settings.mode], teams = r.settings.mode === 'ffa' ? null : [0, 1];
  const link = `${outer.location.origin}/?room=${r.code}`;
  const share = async () => { try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Tank Legends', url: link }); else { await navigator.clipboard.writeText(link); say(t('copied')); } } catch { say(link); } };
  const Seat = (p: (typeof r.players)[number]) => { const set = p.ready || p.bot || p.id === r.hostId; return <li key={p.id} className={`seat cut ${p.id === userId ? 'me' : ''}`} style={{ '--t': TEAM_COLORS[p.team % 8] } as CSSProperties}><TankPic type={p.type} paint={p.paint} w={92} className="seat-tank" /><div><b>{p.id === r.hostId && <Icon n="crown" />}<span>{p.name}</span></b><small className="num">{p.bot ? `Bot, ${t(p.bot as 'easy')}` : p.connected ? `${l(rankName(p.elo))}, ${p.elo}` : t('left')}</small></div>
    {set && <em><Icon n="check" />{t('ready')}</em>}
    {host && p.id !== userId && <span className="seat-ops">{!p.bot && <Btn className="btn-sq" title={t('makeHost')} aria-label={t('makeHost')} onClick={() => void rooms.update({ op: 'host', playerId: p.id })}><Icon n="crown" /></Btn>}<Btn className="btn-sq btn-danger" title={t('kick')} aria-label={t('kick')} onClick={() => void rooms.update({ op: 'kick', playerId: p.id })}><Icon n="close" /></Btn></span>}</li>; };
  const open = slots - r.players.length, map = r.settings.map;
  return <>{map !== 'RANDOM' ? <MapWall id={map} /> : <Backdrop dim />}<div className="screen room">
    <header className="head"><Btn className="btn-back" aria-label={t('leave')} title={t('leave')} onClick={() => void rooms.leave().then(() => go('home'))}><Icon n="back" /></Btn><div className="code" title={t('codeHint')}><small>{t('roomCode')}</small><span data-testid="code">{r.code}</span>{r.hasPassword && <Icon n="lock" />}</div><Btn onClick={() => void share()}><Icon n="link" />{t('copyLink')}</Btn><i className="head-line" aria-hidden /><Btn className="btn-ghost" onClick={() => go('garage')}><Icon n="tank" />{t('garage')}</Btn><Btn className={tab ? 'btn-on' : 'btn-ghost'} onClick={() => setTab(!tab)} aria-pressed={tab}><Icon n="gear" />{t('settings')}</Btn></header>
    <div className="lobby"><div data-scroll className="lobby-main">
      {tab ? <RoomForm s={r.settings} disabled={!host} set={(settings) => void rooms.update({ op: 'settings', settings })} /> : <>
        <div className="lobby-map">{map === 'RANDOM' ? <Icon n="dice" className="dice" /> : <MapPic id={map} w={440} />}<b>{map === 'RANDOM' ? t('random') : l(MAPS[map].name)}</b><span>{r.settings.mode === 'ffa' ? 'FFA' : r.settings.mode}</span><span>{r.settings.turnSeconds}s</span></div>
        {teams ? <div className="versus">{teams.map((k) => { const ps = r.players.filter((p) => p.team === k), free = slots / 2 - ps.length; return <section key={k} style={{ '--t': TEAM_COLORS[k] } as CSSProperties}><h2>{t('team')} {k + 1}{me && me.team !== k && free > 0 && <Btn className="btn-ghost btn-s" onClick={() => void rooms.update({ op: 'team', team: k })}>{t('enter')}</Btn>}</h2><ul>{ps.map(Seat)}{Array.from({ length: Math.max(0, free) }, (_, i) => <li key={i} className="seat empty-seat cut">{t('waiting')}</li>)}</ul></section>; })}<i className="vs" aria-hidden>VS</i></div>
          : <ul className="free-for-all">{r.players.map(Seat)}</ul>}
        {host && open > 0 && <div className="add-bot"><span>{t('addBot')}</span><Choice value="" onChange={(v) => void rooms.update({ op: 'addBot', level: v as 'easy' })} options={(['easy', 'normal', 'hard', 'expert'] as const).map((k) => [k as string, t(k)])} /></div>}
        <p className="watchers">{t('spectators')}: {r.spectators.map((s) => s.name).join(', ') || 0} {me ? <button type="button" onClick={() => void rooms.update({ op: 'spectate', on: true })}>{t('spectate')}</button> : open > 0 && <button type="button" onClick={() => void rooms.update({ op: 'spectate', on: false })}>{t('play')}</button>}</p></>}</div>
      <aside><div className="lobby-chat"><Chat inRoom /></div>{me && (host && again ? <Btn className="btn-xl btn-on wait-again" onClick={() => { patch({ again: 0 }); void rooms.ready(false); }}>{t('waitAgain')}</Btn> : host ? <Btn className="btn-fire btn-xl" disabled={r.inMatch} onClick={() => void rooms.start()}>{t('start')}</Btn> : <Btn className={`btn-xl ${me.ready ? 'btn-on' : 'btn-fire'}`} onClick={() => void rooms.ready(!me.ready)}>{t(me.ready ? 'unready' : 'ready')}</Btn>)}</aside></div></div></>;
}
