import './Perks.css';
import { memo, useEffect, useRef, type ReactNode } from 'react';
import { ITEMS, TANKS, type ItemId } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { click, sound } from '../../game/sound';
import { useT } from '../../i18n';
import { useHud, type HudTank } from '../../store';
import { Icon, ItemIcon, SkillIcon } from '../bits';
import { complain, useNote } from './Note';
import { Pic, usePick } from './shared';
import { useTip } from './Tip';

/** Why a tile cannot be used now. `band` is the short word across the picture, `why` the whole sentence. */
interface Block { state: 'cool' | 'jam' | 'spent' | 'full' | 'used' | 'wait'; why: string; band?: string; /** turns left */ turns?: number }
interface Perk { kind?: string; name: string; text: string; k: string; /** armed, waiting for its target */ on?: boolean; block?: Block | null; count?: number; use: () => void; children: ReactNode }

/** A tile. A blocked one is aria-disabled and not disabled, so that a press still answers: it shakes and says why. */
function Sup({ kind = '', name, text, k, on, block, count = 0, use, children }: Perk) {
  const tip = useTip(), ref = useRef<HTMLButtonElement>(null);
  const press = () => {
    if (!block) { if (useNote.getState().place === 'perks') useNote.setState({ place: null }); click(); use(); return; }
    if (block.state === 'wait') return;
    complain('perks', block.why); sound()?.sfx('error');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ref.current?.animate([0, -4, 4, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 180);
  };
  return <button ref={ref} type="button" data-k={k} data-state={block?.state ?? 'ready'} className={`dk-sup sup ${kind} ${on ? 'on' : ''}`} aria-pressed={on} aria-disabled={!!block} aria-label={name} {...tip({ title: name, text, k, note: block?.why })} onMouseDown={(e) => e.preventDefault()} onClick={press}>
    <span className="dk-perks-art">{children}</span>
    <kbd className="dk-kbd">{k}</kbd>{count > 0 && <i className="dk-perks-n">×{count}</i>}
    {!!block?.turns && <span className="dk-perks-cd">{block.turns}</span>}{block?.state === 'jam' && <Icon n="lock" className="dk-perks-lock" />}{block?.band && <span className="dk-perks-band">{block.band}</span>}
    <b>{name}</b></button>;
}

/** The line above the tiles: why a press did nothing, or how to take an armed one back. */
const Line = memo(function Line({ armed }: { armed: string }) {
  const n = useNote(), { l } = useT();
  return <div className="dk-perks-line" aria-live="polite">{n.place === 'perks' ? <span key={n.key} className="why">{n.text}</span> : armed && <span><kbd className="dk-kbd">{armed}</kbd>{l({ vi: 'Bấm lại để tắt', en: 'Press again to cancel' })}</span>}</div>;
});

/** Fly, the tank's own skill and every carried item, always in sight: one press uses it. */
export const Perks = memo(function Perks({ self }: { self: HudTank }) {
  const { items, itemUsed, myTurn, mode, bag, flying, teleporting } = usePick((s) => ({ items: s.items, itemUsed: s.itemUsed, myTurn: s.myTurn, mode: s.config?.mode, bag: s.config?.items, flying: s.flying, teleporting: s.teleporting })), { l, t } = useT(), skill = TANKS[self.type].skill;
  const row = useRef<HTMLDivElement>(null), jam = self.statuses.some((s) => s.kind === 'emp'), own = bag ? (Object.keys(items) as ItemId[]) : [], first = self.hasSkill ? 2 : 1;
  // A key for a blocked tile gets the same answer as the mouse, and the battle does not see it: it would put its own message on top.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const h = useHud.getState(); if (!h.myTurn || h.menu || h.result || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      const k = e.code === 'KeyF' ? 'F' : e.code === 'KeyG' ? (row.current?.querySelector('[data-skill]') ? '1' : '') : /^Digit([1-9])$/.exec(e.code)?.[1], b = k && row.current?.querySelector<HTMLElement>(`[data-k="${k}"][aria-disabled="true"]`);
      if (b) { e.stopImmediatePropagation(); if (!e.repeat) b.click(); }
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, []);
  const wait: Block | null = myTurn ? null : { state: 'wait', why: l({ vi: 'Chưa tới lượt bạn', en: 'Not your turn' }) };
  const cool = (n: number): Block | null => (n > 0 ? { state: 'cool', turns: n, why: l({ vi: `Đang hồi, còn ${n} lượt`, en: `Ready in ${n} turn${n > 1 ? 's' : ''}` }) } : null);
  const jammed: Block | null = jam ? { state: 'jam', band: l({ vi: 'Bị nhiễu', en: 'Jammed' }), why: l({ vi: 'Skill đang bị nhiễu điện từ', en: 'Skill jammed by EMP' }) } : null;
  const item = (i: ItemId): Block | null =>
    !items[i] ? { state: 'spent', band: l({ vi: 'Hết', en: 'Empty' }), why: l({ vi: 'Đã dùng hết trong trận này', en: 'None left in this battle' }) }
    : itemUsed && mode !== 'practice' ? { state: 'used', band: l({ vi: 'Lượt sau', en: 'Next turn' }), why: l({ vi: 'Mỗi lượt 1 món', en: 'One item per turn' }) }
    : i === 'REPAIR' && self.hp >= self.maxHp ? { state: 'full', band: l({ vi: 'Đầy máu', en: 'Full HP' }), why: l({ vi: 'Máu đang đầy', en: 'Health is full' }) } : null;
  const tele = teleporting ? own.indexOf('TELEPORT') : -1;
  return <section className="dk-perks" aria-label={t('dkPerks')}>
    <Line armed={flying ? 'F' : tele >= 0 ? `${tele + first}` : ''} />
    <div ref={row} className={`dk-perks-row ${own.length + first > 3 ? 'many' : ''}`} data-hit>
      <Sup kind="dk-sup-fly" name={t('fly')} text={t('flyHint')} k="F" on={flying} block={cool(self.flyCd) ?? wait} use={() => battle()?.fly()}><Pic name="icon-fly"><Icon n="fly" className="ico" /></Pic></Sup>
      {self.hasSkill && <Sup name={l(skill.name)} text={l(skill.desc)} k="1" block={jammed ?? cool(self.skillCd) ?? wait} use={() => battle()?.skill()}><i data-skill hidden /><Pic name={`icon-s-${skill.id}`}><SkillIcon id={skill.id} className="ico" /></Pic></Sup>}
      {own.map((i, n) => <Sup key={i} name={l(ITEMS[i].name)} text={l(ITEMS[i].desc)} k={`${n + first}`} on={i === 'TELEPORT' ? teleporting : undefined} block={item(i) ?? wait} count={items[i]! < 90 ? items[i] : 0} use={() => battle()?.item(i)}><Pic name={`icon-i-${i}`}><ItemIcon id={i} className="ico" /></Pic></Sup>)}
    </div>
  </section>;
});
