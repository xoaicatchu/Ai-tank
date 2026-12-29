import type { GameEvent, MatchSnapshot, TankState } from '@tl/protocol';

const cloaked = (t?: TankState) => !!t?.alive && t.statuses.some((s) => s.kind === 'cloak');
const secretItems = (t: TankState): TankState => ({ ...t, items: {}, hasSkill: false, ammo: {} as TankState['ammo'], last: null });

/**
 * Removes what a viewer may not know: positions of cloaked enemies and the
 * contents of enemy inventories. `team` null = spectator.
 */
export function redactEvent(e: GameEvent, team: number | null, tanks: TankState[]): GameEvent | null {
  const id = 'tankId' in e ? e.tankId : e.type === 'projectile:spawn' ? e.owner : undefined;
  if (!id) return e;
  const t = tanks.find((x) => x.id === id);
  if (!t || t.team === team) return e;
  if (e.type === 'crate:pickup') return { ...e, weapons: undefined };
  if (e.type === 'item:use' && e.ammo) e = { ...e, ammo: undefined };
  if (!cloaked(t)) return e;
  switch (e.type) {
    case 'tank:move': case 'tank:aim': case 'tank:motion': return null;
    case 'item:use': return { ...e, x: undefined, y: undefined, tilt: undefined };
    case 'projectile:spawn': {
      // hide the muzzle: show only the second part of the flight
      const cut = Math.floor((e.path.length / 2) * 0.4);
      return { ...e, path: e.path.slice(cut * 2), at: Math.round(e.at + cut * e.dt * 1000), trimmed: true };
    }
    default: return e;
  }
}

export function redactSnapshot(s: MatchSnapshot, team: number | null): MatchSnapshot {
  return {
    ...s,
    tanks: s.tanks.map((t) => {
      if (t.team === team) return t;
      const pub = secretItems(t);
      return cloaked(t) ? { ...pub, x: -9999, y: -9999, tilt: 0, hidden: true } : pub;
    }),
  };
}
