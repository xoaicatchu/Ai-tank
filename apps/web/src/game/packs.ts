/** Which pack of the offline page a picture travels in; null = a file of its own, because the page's style or an <img> names it. Also read by scripts/offline.mjs. */
export function packOf(name: string): string | null {
  const m = /^(?:sky|land|cap)-([A-Z]+)_?/.exec(name) ?? /^tile-([A-Z]+)_/.exec(name);
  if (m) return ({ DESTROYED: 'city' } as Record<string, string>)[m[1]] ?? m[1].toLowerCase();
  const h = /^hero-([A-Z]+)-/.exec(name); if (h) return `hero-${h[1].toLowerCase()}`;
  const k = /^(tank|prop|cloud|tile|fx|shell|gear|map)-/.exec(name)?.[1];
  return !k ? null : ['tank', 'map'].includes(k) ? k : k === 'prop' || k === 'cloud' || k === 'tile' ? 'props' : 'fx';
}
