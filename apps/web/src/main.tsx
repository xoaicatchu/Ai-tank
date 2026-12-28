import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-600.css';
import '@fontsource/saira-condensed/latin-600.css';
import '@fontsource/saira-condensed/vietnamese-700.css';
import '@fontsource/saira-condensed/latin-700.css';
import '@fontsource/saira-condensed/vietnamese-800.css';
import '@fontsource/saira-condensed/latin-800.css';
import './styles.css';
import './hud.css';
import { App } from './App';
import { loadArt } from './game/art';
import { initSound } from './game/sound';
import { loadMenu, pic } from './ui/Stage';

initSound();
// iOS Safari ignores user-scalable=no, so page gestures are blocked here
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }, { passive: false });
const root = createRoot(document.getElementById('root')!);
const Boot = ({ part, failed }: { part: number; failed?: boolean }) => <div className="boot"><img className="boot-art" src={pic('key-home')} alt="" aria-hidden /><i aria-hidden /><h1 className="logo" aria-label="Tank Legends"><img src={pic('ui-logo')} alt="Tank Legends" /></h1>
  {failed ? <button type="button" className="btn btn-fire" onClick={() => location.reload()}>Tải lại</button> : <div className="boot-bar" role="progressbar" aria-valuenow={Math.round(part * 100)}><i style={{ width: `${part * 100}%` }} /><b className="num">{Math.round(part * 100)}%</b></div>}</div>;
root.render(<Boot part={0} />);
Promise.all([loadArt((part) => root.render(<Boot part={part} />)), loadMenu()]).then(() => root.render(<App />), () => root.render(<Boot part={0} failed />));
