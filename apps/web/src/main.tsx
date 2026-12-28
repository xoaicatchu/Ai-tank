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

initSound();
// iOS Safari ignores user-scalable=no, so page gestures are blocked here
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }, { passive: false });
const root = createRoot(document.getElementById('root')!);
const Boot = ({ part, failed }: { part: number; failed?: boolean }) => <div className="absolute inset-0 grid place-content-center justify-items-center gap-5 bg-[radial-gradient(90%_80%_at_50%_40%,#22355a,#0b1324_70%)]"><h1 className="stencil title text-center text-5xl leading-[.9] sm:text-7xl"><span className="block text-chalk">Tank</span><span className="block text-amber">Legends</span></h1>
  {failed ? <button type="button" className="btn btn-fire" onClick={() => location.reload()}>Tải lại</button> : <div className="bar w-[260px]" role="progressbar" aria-valuenow={Math.round(part * 100)} style={{ ['--k' as string]: '#ffc94d' }}><i style={{ width: `${part * 100}%` }} /></div>}</div>;
root.render(<Boot part={0} />);
loadArt((part) => root.render(<Boot part={part} />)).then(() => root.render(<App />), () => root.render(<Boot part={0} failed />));
