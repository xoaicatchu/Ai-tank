import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { click } from '../game/sound';
import { host, outer } from '../host';
import { useT, type Key } from '../i18n';
import { OFFLINE_BUILD } from '../net/client';
import { useApp } from '../store';
import { Btn, Icon } from './bits';
import './Install.css';

/** Chrome's own offer to install, kept from the moment the page opens until the button is pressed. */
type Offer = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let offer: Offer | null = null; const heard = new Set<() => void>(), tell = () => heard.forEach((f) => f());
if (typeof window !== 'undefined' && !OFFLINE_BUILD) {
  offer = (host?.offer as Offer | null | undefined) ?? null; // it can come before the game has started
  outer.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as Offer; tell(); });
  outer.addEventListener('appinstalled', () => { offer = null; tell(); });
}
const nav = () => outer.navigator as Navigator & { standalone?: boolean };
const opened = () => !!nav().standalone || ['standalone', 'fullscreen', 'minimal-ui'].some((m) => outer.matchMedia(`(display-mode: ${m})`).matches && !outer.document.fullscreenElement);
/** iPads call themselves Macs, but no Mac has a touch screen. */
const apple = () => /iPhone|iPad|iPod/.test(nav().userAgent) || (/Macintosh/.test(nav().userAgent) && nav().maxTouchPoints > 1);
const phone = () => apple() || /Android/.test(nav().userAgent);
/** Browsers inside other apps, such as Zalo or Facebook, cannot add anything to the home screen. */
const inside = () => /FBAN|FBAV|Instagram|Zalo|Line\/|MicroMessenger|; wv\)/i.test(nav().userAgent) || (apple() && !/Safari\//.test(nav().userAgent));

/** Whether there is anything to offer here, and what pressing the button does. */
function useInstall() {
  const [, up] = useState(0), [open, setOpen] = useState(false);
  useEffect(() => { const f = () => up((n) => n + 1); heard.add(f); return () => { heard.delete(f); }; }, []);
  const can = !OFFLINE_BUILD && !opened() && (!!offer || phone());
  const run = () => { click(); if (!offer) return setOpen(true); const o = offer; void o.prompt().then(() => o.userChoice).then((c) => { if (c.outcome === 'accepted') offer = null; tell(); }).catch(() => setOpen(true)); };
  return { can, run, open, shut: () => setOpen(false) };
}
function Steps({ shut }: { shut: () => void }) {
  const { t } = useT(), user = useApp((s) => s.username), go = useApp((s) => s.go);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [shut]);
  const steps: Key[] = [...(inside() ? [apple() ? 'addSafari' as const : 'addChrome' as const] : []), ...(apple() ? (['addIos1', 'addIos2', 'addIos3'] as const) : (['addAnd1', 'addAnd2'] as const))];
  return createPortal(<div className="sk-veil" onClick={(e) => { if (e.target === e.currentTarget) shut(); }}><div className="sk-sheet add-sheet" role="dialog" aria-modal aria-label={t('addHome')}>
    <header><h2>{t('addHome')}</h2><button type="button" autoFocus className="sk-shut" aria-label={t('close')} onClick={shut}><svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3L3 13" /></svg></button></header>
    <ol>{steps.map((k) => <li key={k}>{t(k)}</li>)}</ol>
    {/* a page on the home screen of an iPhone starts with an empty memory */ apple() && !user && <p>{t('addLogin')}<Btn onClick={() => { shut(); go('account'); }}>{t('register')}</Btn></p>}
    {apple() && user && <p>{t('addLogged')}</p>}
  </div></div>, document.body);
}
/** `row`: the wide one in the settings; the other is the small one on the home screen. */
export function Install({ row }: { row?: boolean }) {
  const { t } = useT(), { can, run, open, shut } = useInstall();
  if (!can) return null;
  return <>{row ? <Btn className="btn-ghost" onClick={run}><Icon n="down" />{t('addHome')}</Btn> : <button type="button" className="add-home" aria-label={t('addHome')} onClick={run}><Icon n="down" /><span>{t('addHome')}</span></button>}{open && <Steps shut={shut} />}</>;
}
