/** Things that stand on one map only travel with it, so that the others do not get heavier. */
const MAP_OF: Record<string, string> = Object.fromEntries(Object.entries({
  jungle: 'jungletree fern idol bloom mossrock river', coral: 'palm coral boat beachrock casks lagoon', sakura: 'sakura lantern torii bamboo azalea pond', neon: 'neonsign vending aerial cooler tank electric',
}).flatMap(([m, list]) => list.split(' ').map((n) => [n, m])));
/** Which pack of the offline page a picture travels in; null = a file of its own, because the page's style or an <img> names it. Also read by scripts/offline.mjs. */
export function packOf(name: string): string | null {
  const own = MAP_OF[/^prop-([a-z]+)-/.exec(name)?.[1] ?? '']; if (own) return own;
  const m = /^(?:sky|land|cap)-([A-Z]+)_?/.exec(name) ?? /^tile-([A-Z]+)_/.exec(name);
  if (m) return ({ DESTROYED: 'city' } as Record<string, string>)[m[1]] ?? m[1].toLowerCase();
  const h = /^hero-([A-Z]+)-/.exec(name); if (h) return `hero-${h[1].toLowerCase()}`;
  const k = /^(tank|prop|cloud|tile|fx|shell|gear|map)-/.exec(name)?.[1];
  return !k ? null : ['tank', 'map'].includes(k) ? k : k === 'prop' || k === 'cloud' || k === 'tile' ? 'props' : 'fx';
}
