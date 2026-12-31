import type { GameEvent, MatchSnapshot, TankState } from '@tl/protocol';

/** Removes what a viewer may not know: what the other team carries. `team` null = spectator. */
export function redactEvent(e: GameEvent, team: number | null, tanks: TankState[]): GameEvent | null {
  return e.type === 'crate:pickup' && tanks.find((t) => t.id === e.tankId)?.team !== team ? { ...e, weapons: undefined } : e;
}
export function redactSnapshot(s: MatchSnapshot, team: number | null): MatchSnapshot {
  return { ...s, tanks: s.tanks.map((t) => (t.team === team ? t : { ...t, items: {}, ammo: {} as TankState['ammo'], last: null })) };
}
