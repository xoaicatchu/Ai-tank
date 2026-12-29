import './Perks.css';
import { memo, useEffect, useRef, type ReactNode } from 'react';
import { FLY_COOLDOWN, ITEMS, TANKS, type ItemId } from '@tl/shared';
import { battle } from '../../game/BattleScene';
import { click, sound } from '../../game/sound';
import { useT } from '../../i18n';
import { useHud, type HudTank } from '../../store';
import { Icon, ItemIcon, SkillIcon } from '../bits';
import { complain, useNote } from './Note';
import { Pic, usePick } from './shared';
import { useTip } from './Tip';

/** Why a tile cannot be used now. `word` is the short one in the foot of the tile, `why` the whole sentence. */
export interface Block { state: 'cool' | 'jam' | 'spent' | 'full' | 'used' | 'far' | 'wait'; why: string; word?: string; /** turns left */ turns?: number; /** of how many */ of?: number }
export interface Perk { kind?: string; name: string; text: string; k: string; /** 52 x 56 without a name */ small?: boolean; /** armed, waiting for its target */ on?: boolean; block?: Block | null; count?: number; /** the mouse is on it, or has left */ over?: (on: boolean) => void; use: () => void; children: ReactNode }

/** The body of a tile, drawn at its real size: ink edge, two flat tones, a foot from `foot` down, a thin light inside. Top left and bottom right are cut, as on every tile of the console. */
export const Plate = memo(function Plate({ w, h, foot }: { w: number; h: number; foot: number }) {
  const shape = (i: number, c: number, r: number) => `M${i + c} ${i}H${w - i - r}Q${w - i} ${i} ${w - i} ${i + r}V${h - i - c}L${w - i - c} ${h - i}H${i + r}Q${i} ${h - i} ${i} ${h - i - r}V${i + c}Z`;
  const low = (y: number) => `M1.2 ${y}H${w - 1.2}V${h - 10.4}L${w - 10.4} ${h - 1.2}H6.9Q1.2 ${h - 1.2} 1.2 ${h - 6.9}Z`, half = Math.round((foot < h ? foot : h) / 2) + 4;
  return <svg className="dk-perks-plate" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
    <path className="face" d={shape(1.2, 9.2, 5.7)} /><path className="shade" d={low(half)} />{foot < h && <path className="foot" d={low(foot)} />}
    <path className="light" d={shape(3, 8.4, 4.2)} /><path className="edge" d={shape(1.2, 9.2, 5.7)} />
  </svg>;
});
/** Turns left, as a figure in a ring of as many parts as the whole wait. */
export const Ring = ({ n, of }: { n: number; of: number }) => {
  const all = Math.max(n, of), gap = all > 1 ? 13 : 0, c = 2 * Math.PI * 18;
  return <svg className="dk-perks-ring" viewBox="0 0 44 44" aria-hidden><circle cx="22" cy="22" r="18" className="bed" />
    {Array.from({ length: all }, (_, i) => <circle key={i} cx="22" cy="22" r="18" className={i < n ? 'left' : 'gone'} strokeDasharray={`${c * (1 / all - gap / 360)} ${c}`} transform={`rotate(${-90 + gap / 2 + (i * 360) / all} 22 22)`} />)}
    <text x="22" y="30.4">{n}</text></svg>;
};
export const clear = () => { if (useNote.getState().place === 'perks') useNote.setState({ place: null }); };

/** A tile. A blocked one is aria-disabled and not disabled, so that a press still answers: it shakes and says why. */
function Sup({ kind = '', name, text, k, small, on, block, count = 0, over, use, children }: Perk) {
  const tip = useTip(), ref = useRef<HTMLButtonElement>(null), word = block?.word;
  const press = () => {
    if (!block) { clear(); click(); use(); return; }
    if (block.state === 'wait') return;
    complain('perks', block.why); sound()?.sfx('error');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ref.current?.animate([0, -4, 4, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 180);
  };
  return <button ref={ref} type="button" data-k={k} data-state={block?.state ?? 'ready'} className={`dk-sup sup ${kind} ${on ? 'on' : ''}`} aria-pressed={on} aria-disabled={!!block} aria-label={name} {...tip({ title: name, text, k, why: block?.why })} onMouseEnter={() => over?.(true)} onMouseLeave={() => over?.(false)} onMouseDown={(e) => e.preventDefault()} onClick={press}>
    <Plate w={small ? 52 : 72} h={small ? 56 : 120} foot={small ? (word && !block?.turns ? 37 : 56) : word ? 74 : 90} />
    <span className="dk-perks-art">{block?.turns ? <Ring n={block.turns} of={block.of ?? block.turns} /> : block?.state === 'jam' ? <Icon n="lock" className="dk-perks-lock" /> : children}</span>
    <kbd className="dk-kbd">{k}</kbd>{count > 0 && <i className="dk-perks-n"><small>×</small>{count}</i>}
    <span className="dk-perks-foot">{word && <em>{word}</em>}<b className={name.length > 9 ? 'long' : ''}>{name}</b></span></button>;
}

/** The line above the tiles: why a press did nothing, or how to take an armed one back. The same plate as the line over the force ruler. */
const Line = memo(function Line({ armed }: { armed: string }) {
  const n = useNote(), { l } = useT();
  return <div className="dk-perks-line" aria-live="polite">{n.place === 'perks' ? <p key={n.key} className="why"><svg viewBox="0 0 16 16" aria-hidden><circle cx="8" cy="8" r="7" /><path d="M8 4.3v4.2M8 11.4v.1" /></svg>{n.text}</p> : armed && <p key="on"><kbd className="dk-kbd">{armed}</kbd>{l({ vi: 'Bấm lại để tắt', en: 'Press again to cancel' })}</p>}</div>;
});

/** Fly, the tank's own skill and every carried item with what keeps each from being used, for the tiles here and those of the thumb controls. */
export function usePerks(self: HudTank) {
  const { items, itemUsed, myTurn, mode, bag, flying, teleporting, far } = usePick((s) => ({ far: s.far, items: s.items, itemUsed: s.itemUsed, myTurn: s.myTurn, mode: s.config?.mode, bag: s.config?.items, flying: s.flying, teleporting: s.teleporting })), { l, t } = useT(), skill = TANKS[self.type].skill;
  const jam = self.statuses.some((s) => s.kind === 'emp'), own = bag ? (Object.keys(items) as ItemId[]) : [], first = self.hasSkill ? 2 : 1;
  const wait: Block | null = myTurn ? null : { state: 'wait', why: l({ vi: 'Chưa tới lượt bạn', en: 'Not your turn' }) };
  const cool = (n: number, of: number): Block | null => (n > 0 ? { state: 'cool', turns: n, of, word: l({ vi: 'lượt nữa', en: n > 1 ? 'turns left' : 'turn left' }), why: l({ vi: `Đang hồi, còn ${n} lượt`, en: `Ready in ${n} turn${n > 1 ? 's' : ''}` }) } : null);
  const jammed: Block | null = jam ? { state: 'jam', word: l({ vi: 'Bị nhiễu', en: 'Jammed' }), why: l({ vi: 'Skill đang bị nhiễu điện từ', en: 'Skill jammed by EMP' }) } : null;
  const item = (i: ItemId): Block | null =>
    !items[i] ? { state: 'spent', word: l({ vi: 'Hết', en: 'Empty' }), why: l({ vi: 'Đã dùng hết trong trận này', en: 'None left in this battle' }) }
    : itemUsed && mode !== 'practice' ? { state: 'used', word: l({ vi: 'Lượt sau', en: 'Next turn' }), why: l({ vi: 'Mỗi lượt 1 món', en: 'One item per turn' }) }
    : i === 'REPAIR' && self.hp >= self.maxHp ? { state: 'full', word: l({ vi: 'Đầy máu', en: 'Full HP' }), why: l({ vi: 'Máu đang đầy', en: 'Health is full' }) } : null;
  const list: (Perk & { id: string })[] = [
    { id: 'FLY', kind: 'dk-sup-fly', name: t('fly'), text: t('flyHint'), k: 'F', on: flying, block: cool(self.flyCd, FLY_COOLDOWN) ?? wait, use: () => battle()?.fly(), children: <Pic name="icon-fly"><Icon n="fly" className="ico" /></Pic> },
    ...(self.hasSkill ? [{ id: 'SKILL', name: l(skill.name), text: l(skill.desc), k: '1', block: jammed ?? cool(self.skillCd, skill.cooldown) ?? wait ?? (far ? { state: 'far' as const, word: l({ vi: 'Ngoài tầm', en: 'Too far' }), why: l({ vi: 'Địch ngoài tầm', en: 'Enemy out of range' }) } : null), over: (on: boolean) => battle()?.showReach(on), use: () => battle()?.skill(), children: <><i data-skill hidden /><Pic name={`icon-s-${skill.id}`}><SkillIcon id={skill.id} className="ico" /></Pic></> }] : []),
    ...own.map((i, n) => ({ id: i, name: l(ITEMS[i].name), text: l(ITEMS[i].desc), k: `${n + first}`, on: i === 'TELEPORT' ? teleporting : undefined, block: item(i) ?? wait, count: items[i]! < 90 ? items[i] : 0, use: () => battle()?.item(i), children: <Pic name={`icon-i-${i}`}><ItemIcon id={i} className="ico" /></Pic> })),
  ];
  const tele = teleporting ? own.indexOf('TELEPORT') : -1;
  return { list, armed: flying ? 'F' : tele >= 0 ? `${tele + first}` : '' };
}
/** The tiles of the console, always in sight: one press uses one. */
export const Perks = memo(function Perks({ self }: { self: HudTank }) {
  const { t } = useT(), { list, armed } = usePerks(self), many = list.length > 3, row = useRef<HTMLDivElement>(null);
  // A key for a blocked tile gets the same answer as the mouse, and the battle does not see it: it would put its own message on top.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const h = useHud.getState(); if (!h.myTurn || h.menu || h.result || (e.target as HTMLElement)?.closest?.('input,textarea,select')) return;
      const k = e.code === 'KeyF' ? 'F' : e.code === 'KeyG' ? (row.current?.querySelector('[data-skill]') ? '1' : '') : /^Digit([1-9])$/.exec(e.code)?.[1], b = k && row.current?.querySelector<HTMLElement>(`[data-k="${k}"]`); if (!b) return;
      if (b.ariaDisabled !== 'true') clear(); // it works now, so the old complaint goes
      else { e.stopImmediatePropagation(); if (!e.repeat) b.click(); }
    };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, []);
  return <section className="dk-perks" aria-label={t('dkPerks')}>
    <Line armed={armed} />
    <div ref={row} className={`dk-perks-row ${many ? 'many' : ''}`} data-hit>{list.map(({ id, ...p }) => <Sup key={id} small={many} {...p} />)}</div>
  </section>;
});
