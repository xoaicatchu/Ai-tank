/** The page around the game on a phone (apps/web/turn.js), which shows it sideways; nothing on a computer, a tablet and in the build with a server of its own. */
export interface Host { offer: Event | null; readonly turned: boolean; free: boolean; up: () => void }
type Outer = Window & typeof globalThis & { tlHost?: Host };
/** The window with the address, the history and the full screen. */
export const outer: Outer = (() => { try { if ((window.parent as Outer).tlHost) return window.parent as Outer; } catch { /* a foreign page around the game */ } return window as Outer; })();
export const host = outer === window ? undefined : outer.tlHost;
type Doc = Document & { webkitExitFullscreen?: () => void }; type El = HTMLElement & { webkitRequestFullscreen?: () => void };
/** iPhones have no full screen for pages. */
export const canFull = () => outer.document.fullscreenEnabled || 'webkitExitFullscreen' in outer.document;
/** A phone in full screen can really be locked sideways, where the browser knows how to. */
export const toggleFull = () => {
  const d = outer.document as Doc, e = d.documentElement as El; if (d.fullscreenElement) return void d.exitFullscreen();
  if (!e.requestFullscreen) return e.webkitRequestFullscreen?.();
  void e.requestFullscreen().then(() => { if (host && !host.free) return (outer.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'); }).catch(() => {});
};
