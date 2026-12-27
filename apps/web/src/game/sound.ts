import { SoundKit } from '@tl/assets';
import { usePrefs } from '../store';
let kit: SoundKit | null = null;
let wanted: 'menu' | 'battle' | null = null;
const volumes = () => { const p = usePrefs.getState(); kit?.volumes(p); };
/** Browsers only allow audio after a gesture, so the kit is created on the first one. */
export function initSound() {
  const go = () => {
    if (!kit) { try { kit = new SoundKit(); } catch { return; } volumes(); usePrefs.subscribe(volumes); if (wanted) kit.music(wanted); }
    kit.resume();
  };
  for (const e of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(e, go, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!kit) return; if (document.hidden) void kit.ctx.suspend(); else kit.resume(); });
}
export const sound = () => kit;
export const music = (n: 'menu' | 'battle' | null) => { wanted = n; kit?.music(n); };
export const click = () => kit?.sfx('click');
