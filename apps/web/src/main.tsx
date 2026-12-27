import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/vietnamese-600.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/vietnamese-700.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/vietnamese-800.css';
import '@fontsource/baloo-2/latin-800.css';
import './styles.css';
import { App } from './App';
import { initSound } from './game/sound';

initSound();
// iOS Safari ignores user-scalable=no, so page gestures are blocked here
for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, (ev) => ev.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('[data-scroll]')) e.preventDefault(); }, { passive: false });
createRoot(document.getElementById('root')!).render(<App />);
