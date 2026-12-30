import './Skills.css';
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ITEM_IDS, ITEMS, LOADOUT_SIZE, type ItemId, type SkillGroup } from '@tl/shared';
import { click } from '../game/sound';
import { useT } from '../i18n';
import { usePrefs } from '../store';
import { Icon, ItemPic } from './bits';

const GROUPS: { id: SkillGroup; key: 'skAttack' | 'skDefence' | 'skTactic' }[] = [{ id: 'attack', key: 'skAttack' }, { id: 'defence', key: 'skDefence' }, { id: 'tactic', key: 'skTactic' }];
const k = (c: string) => ({ '--k': c }) as CSSProperties;

/** All nine in their three groups, each with what it does and how often. */
export function SkillGroups({ pick }: { pick: (id: ItemId) => void }) {
  const { t, l } = useT(), own = usePrefs((s) => s.loadout);
  return <div className="sk-groups">{GROUPS.map((g) => <section key={g.id} data-group={g.id}><h3>{t(g.key)}</h3>{ITEM_IDS.filter((i) => ITEMS[i].group === g.id).map((i) => { const d = ITEMS[i], at = own.indexOf(i); return <button key={i} type="button" className="sk-card" aria-pressed={at >= 0} aria-label={l(d.name)} style={k(d.color)} onClick={() => { click(); pick(i); }}>
    <ItemPic id={i} /><span><b>{l(d.name)}</b><small>{l(d.desc)}</small></span><em className="num">{at >= 0 ? <Icon n="check" /> : `x${d.uses}`}</em></button>; })}</section>)}</div>;
}
/** Two places on the home screen; a tap on one opens the nine, a tap there fills it. */
export function SkillSlots() {
  const { t, l } = useT(), own = usePrefs((s) => s.loadout), [slot, open] = useState(-1);
  const pick = (id: ItemId) => { const a = [...own], was = a.indexOf(id), at = Math.min(slot, a.length); if (was >= 0 && a[at]) [a[was], a[at]] = [a[at], a[was]]; else if (was < 0) a[at] = id; usePrefs.getState().set({ loadout: a.slice(0, LOADOUT_SIZE) }); open(-1); };
  useEffect(() => { if (slot < 0) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); open(-1); } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true); }, [slot]);
  return <><div className="sk-slots">{Array.from({ length: LOADOUT_SIZE }, (_, i) => { const id = own[i], d = id && ITEMS[id]; return <button key={i} type="button" className="sk-slot" aria-haspopup="dialog" aria-label={`Skill ${i + 1}: ${d ? l(d.name) : t('skEmpty')}`} style={k(d ? d.color : '#93a5ba')} onClick={() => { click(); open(i); }}>
    {d ? <ItemPic id={id} /> : <i className="sk-plus" />}<span><b>{d ? l(d.name) : t('skEmpty')}</b>{d && <small>{l(d.desc)}</small>}</span><em>{t('skChange')}</em></button>; })}</div>
    {slot >= 0 && createPortal(<div className="sk-veil" onClick={(e) => { if (e.target === e.currentTarget) open(-1); }}><div className="sk-sheet" role="dialog" aria-modal="true" aria-label={t('pickPerks')}><header><h2>{t('skFor').replace('{n}', `${slot + 1}`)}</h2><button type="button" className="sk-shut" autoFocus aria-label={t('close')} onClick={() => { click(); open(-1); }}><svg viewBox="0 0 16 16" aria-hidden><path d="M3 3l10 10M13 3 3 13" /></svg></button></header><div data-scroll className="sk-scroll"><SkillGroups pick={pick} /></div></div></div>, document.body)}</>;
}
