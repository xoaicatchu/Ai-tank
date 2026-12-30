/** Rendered icons: `icon-i-<ITEM_ID>`, `icon-t-<TANK>` (what only that tank has), `icon-n-<TALENT>`, `icon-fly`. For <img>, so the browser fetches only what a screen shows. Shells are drawn in shells.tsx. */
const urls = Object.fromEntries(Object.entries(import.meta.glob('../art/icon-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>).map(([p, u]) => [p.slice(p.lastIndexOf('/') + 1, -5), u]));
export const iconUrl = (name: string): string | undefined => urls[name];
