import './Guide.css';
import { memo, useSyncExternalStore, type ReactNode } from 'react';
import { battle } from '../../game/BattleScene';
import { click } from '../../game/sound';
import { useT } from '../../i18n';
import { usePrefs } from '../../store';
import { css, usePick } from './shared';

/** the same measure as in Deck.tsx: the guide grows and shrinks with the console */
const scale = () => Math.max(0.72, Math.min(1.38, innerWidth / 1366, innerHeight / 768));
const watch = (f: () => void) => { addEventListener('resize', f); return () => removeEventListener('resize', f); };

const K = ({ children, down }: { children: ReactNode; down?: boolean }) => <kbd className={`dk-kbd ${down ? 'down' : ''}`}>{children}</kbd>;
const TURN = { up: 0, right: 90, down: 180, left: 270 };
const Arrow = ({ to }: { to: keyof typeof TURN }) => <K><svg viewBox="0 0 12 12" aria-hidden className="dk-guide-arrow" style={{ rotate: `${TURN[to]}deg` }}><path d="M6 1.500 10.500 6.500H7.400V10.500H4.600V6.500H1.500Z" /></svg></K>;
/** Which part of the mouse to use is gold; the small arrows say that it is moved or turned. */
const Mouse = ({ use }: { use: 'left' | 'right' | 'wheel' }) => <svg viewBox="0 0 44 36" aria-hidden className="dk-guide-mouse">
  <rect x="11" y="2" width="22" height="32" rx="11" className="body" />
  {use !== 'wheel' && <path className="lit" d="M22 2v13H11v-2A11 11 0 0 1 22 2Z" transform={use === 'right' ? 'matrix(-1 0 0 1 44 0)' : undefined} />}
  <path className="ln" d={use === 'wheel' ? 'M11 18h22' : 'M22 2v13M11 15h22'} />{use === 'wheel' && <rect x="19" y="5.500" width="6" height="10" rx="3" className="lit" />}
  {use === 'right' && <path className="to" d="M6.500 14 1.500 19l5 5ZM37.500 14l5 5-5 5Z" />}{use === 'wheel' && <path className="to" d="M39 8.500l4 6h-8ZM39 27.500l-4-6h8Z" />}
</svg>;
const Ruler = () => <svg viewBox="0 0 64 30" aria-hidden className="dk-guide-ruler"><rect x="2" y="7" width="60" height="16" rx="3" className="body" /><path className="lit" d="M5 8.250h35v13.500H5a1.750 1.750 0 0 1-1.750-1.750V10A1.750 1.750 0 0 1 5 8.250Z" /><path className="ln" d="M11.500 16v5.750M21 16v5.750M30.500 16v5.750" /><path className="ln off" d="M49.500 16v5.750M56 16v5.750" /><rect x="37.500" y="2" width="5" height="26" rx="1.500" className="needle" /></svg>;

/** What mouse and keys do. Four steps stand above the console until two shots were fired; H or the question mark shows every key at any time. The keys are those of BattleScene.kd. */
export const Guide = memo(function Guide() {
  const { guide, myTurn } = usePick((s) => ({ guide: s.guide, myTurn: s.myTurn })), shots = usePrefs((s) => s.deskShots), { l, t } = useT(), k = css({ '--dk-k': useSyncExternalStore(watch, scale) });
  const close = () => { click(); battle()?.guide(false); usePrefs.getState().set({ deskShots: 2 }); }, space = t('space');
  if (guide) {
    const parts: [string, [ReactNode, string][]][] = [
      [l({ vi: 'Lái và ngắm', en: 'Drive and aim' }), [
        [<><K>A</K><K>D</K></>, l({ vi: 'Giữ để chạy sang trái, sang phải', en: 'Hold to drive left or right' })],
        [<K>X</K>, l({ vi: 'Quay đầu xe tại chỗ', en: 'Turn the tank around' })],
        [<Mouse use="left" />, l({ vi: 'Bấm hoặc kéo trên cảnh, nòng chỉ theo', en: 'Click or drag on the field to point the gun' })],
        [<><K>W</K><K>S</K></>, l({ vi: 'Nâng, hạ nòng 1°', en: 'Gun up or down by 1°' })],
        [<K>Shift</K>, l({ vi: 'Giữ kèm W\u00a0S\u00a0−\u00a0+ để chỉnh từng 0,1', en: 'Hold with W\u00a0S\u00a0−\u00a0+ for steps of 0.1' })],
        [<span className="dk-guide-pad"><Arrow to="up" /><Arrow to="left" /><Arrow to="down" /><Arrow to="right" /></span>, l({ vi: 'Dùng thay cho W A S D', en: 'Same as W A S D' })],
      ]],
      [l({ vi: 'Bắn', en: 'Fire' }), [
        [<Ruler />, l({ vi: 'Bấm lên thước để chọn lực', en: 'Click the ruler to set the force' })],
        [<><K>−</K><K>+</K></>, l({ vi: 'Giảm, tăng lực', en: 'Less or more force' })],
        [<K>{space}</K>, l({ vi: 'Bấm: bắn với lực đang chọn', en: 'Tap: fire with the force you set' })],
        [<K down>{space}</K>, l({ vi: 'Giữ: lực chạy, thả ra là bắn', en: 'Hold: the force runs, let go to fire' })],
        [<K>Esc</K>, l({ vi: 'Đang giữ mà đổi ý thì huỷ phát bắn', en: 'Take the shot back while holding' })],
        [<K>R</K>, l({ vi: 'Xem chỗ rơi của phát trước', en: 'See where the last shot landed' })],
      ]],
      [l({ vi: 'Đạn, skill, nhìn', en: 'Shells, skills, view' }), [
        [<><K>Q</K><K>E</K></>, l({ vi: 'Đổi đạn', en: 'Change shell' })],
        [<><K>1</K><K>2</K></>, l({ vi: 'Dùng skill', en: 'Use a skill' })],
        [<K>F</K>, l({ vi: 'Bay: bắn xong, xe tới chỗ rơi', en: 'Fly: your shot carries the tank' })],
        [<Mouse use="right" />, l({ vi: 'Kéo chuột phải để nhìn quanh', en: 'Drag with the right button to look around' })],
        [<Mouse use="wheel" />, l({ vi: 'Lăn trên cảnh để phóng to, thu nhỏ', en: 'Scroll on the field to zoom' })],
        [<K>C</K>, l({ vi: 'Đưa màn hình về xe', en: 'Back to your tank' })],
      ]],
    ];
    return <div className="dk-guide full" style={k} role="dialog" aria-label={l({ vi: 'Bảng phím', en: 'Controls' })} data-hit>
      <div className="dk-guide-cols">{parts.map(([name, rows]) => <section key={name}><h3>{name}</h3><dl>{rows.map(([sign, text]) => <div key={text}><dt>{sign}</dt><dd>{text}</dd></div>)}</dl></section>)}</div>
      <footer><button type="button" className="dk-btn wide lit" onClick={close}>{t('gOk')}</button><span><K>H</K>{l({ vi: 'mở lại bất cứ lúc nào', en: 'opens this at any time' })}</span></footer>
    </div>;
  }
  if (shots >= 2 || !myTurn) return null;
  const steps: [string, ReactNode, string, string][] = [
    ['drive', <><K>A</K><K>D</K></>, l({ vi: 'Lái xe', en: 'Drive' }), l({ vi: 'Giữ để chạy', en: 'Hold to move' })],
    ['aim', <Mouse use="left" />, l({ vi: 'Ngắm', en: 'Aim' }), l({ vi: 'Bấm trên cảnh', en: 'Click the field' })],
    ['force', <Ruler />, l({ vi: 'Chọn lực', en: 'Set the force' }), l({ vi: 'Bấm lên thước', en: 'Click the ruler' })],
    ['fire', <K>{space}</K>, l({ vi: 'Bắn', en: 'Fire' }), l({ vi: 'Hoặc bấm nút cam', en: 'Or the orange button' })],
  ];
  return <div className="dk-guide strip" style={k} data-hit>
    <ol>{steps.map(([id, sign, name, how]) => <li key={id} className={id}><span>{sign}</span><p><b>{name}</b><small>{how}</small></p></li>)}</ol>
    <button type="button" className="dk-btn wide" onClick={() => { click(); battle()?.guide(true); }}><K>H</K>{l({ vi: 'Đủ phím', en: 'All keys' })}</button>
    <button type="button" className="dk-btn shut" aria-label={t('gOk')} title={t('gOk')} onClick={close}><svg viewBox="0 0 16 16" aria-hidden><path d="M3 3l10 10M13 3 3 13" /></svg></button>
  </div>;
});
