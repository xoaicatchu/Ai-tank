import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-700.css';
import '@fontsource/saira-condensed/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-800.css';
import '@fontsource/saira-condensed/latin-800.css';
import './styles.css';
import './hud.css';
import { App } from './App';
import { loadArt, warmUp } from './game/art';
import { initSound } from './game/sound';
import { host, outer } from './host';
import { usePrefs } from './store';
import { KeyArt, loadMenu, pic } from './ui/Stage';

initSound(); host?.up();
// iOS Safari ignores user-scalable=no, so page gestures are blocked here
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }, { passive: false });
const root = createRoot(document.getElementById('root')!);
const Boot = ({ part, failed }: { part: number; failed?: boolean }) => <div className="boot"><KeyArt className="boot-art" /><i aria-hidden /><h1 className="logo" aria-label="Tank Legends"><img src={pic('ui-logo')} alt="Tank Legends" /></h1>
  {failed ? <button type="button" className="btn btn-fire" onClick={() => outer.location.reload()}>Tải lại</button> : <div className="boot-bar" role="progressbar" aria-valuenow={Math.round(part * 100)}><i style={{ width: `${part * 100}%` }} /><b className="num">{Math.round(part * 100)}%</b></div>}</div>;
root.render(<Boot part={0} />);
Promise.all([loadArt(usePrefs.getState().tank, (part) => root.render(<Boot part={part} />)), loadMenu()]).then(() => { root.render(<App />); setTimeout(() => void warmUp(), 2500); }, () => root.render(<Boot part={0} failed />));
