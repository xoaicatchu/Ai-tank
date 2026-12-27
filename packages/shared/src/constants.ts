export const ENGINE_VERSION = '1.1.0';

export type Lang = 'vi' | 'en';
export type LText = Record<Lang, string>;

/** Fixed simulation steps (seconds). Rendering never influences these. */
export const PROJECTILE_DT = 1 / 120;
export const BODY_DT = 1 / 60;

export const GRAVITY = 400; // px/s²
export const MAX_SPEED = 960; // muzzle speed at 100% power
export const WIND_ACCEL = 5; // px/s² per wind unit, scaled by weapon.windFactor
export const MAX_WIND = 15;
export const WIND_DRIFT = 1.2; // most the wind can change from one round to the next
export const MAX_PROJECTILE_LIFE = 14; // s
export const WORLD_HEIGHT = 1300;
export const OUT_OF_BOUNDS = 700;

export const TURN_SECONDS = 25;
export const MAX_ROUNDS = 40;
export const RECONNECT_SECONDS = 60;
export const TURN_GAP_MS = 900;

export const FUEL_PER_TURN = 100;
export const TANK_HIT_RADIUS = 21;
export const TANK_CENTER_Y = 15; // hit circle centre above the ground contact point
export const PIVOT_Y = 24;
export const BARREL_LENGTH = 34;
export const TANK_HALF_WIDTH = 16;

/** Tanks thrown past the border by more than this keep falling into the hazard */
export const EDGE = 60;

export const worldWidthFor = (players: number) => Math.min(3100, 1900 + Math.max(0, players - 2) * 200);
