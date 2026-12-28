export const ENGINE_VERSION = '1.4.0';

export type Lang = 'vi' | 'en';
export type LText = Record<Lang, string>;

/** Fixed simulation steps (seconds). Rendering never influences these. */
export const PROJECTILE_DT = 1 / 120;
export const BODY_DT = 1 / 60;

export const GRAVITY = 400; // px/s²
export const MAX_SPEED = 1350; // muzzle speed at 100% power
/**
 * 1/s. Gravity, muzzle speed and linear drag are fitted to the classic 30 degree power table
 * (distance 5, 10, 15, 20 needs 32.3, 47.5, 60.3, 72.1 power); a test keeps it that way.
 */
export const AIR_DRAG = 0.31;
/** One step of the distance ruler, in px. Ten of them make one classic screen. */
export const DISTANCE_UNIT = 67;
// Tuned so that one unit of wind is worth one degree at a 30 degree shot, the rule artillery players know by heart
export const WIND_ACCEL = 12; // px/s² per wind unit, scaled by weapon.windFactor
export const MAX_WIND = 5;
export const WIND_DRIFT = 0.6; // most the wind can change from one round to the next
export const MAX_PROJECTILE_LIFE = 14; // s
export const WORLD_HEIGHT = 1300;
export const OUT_OF_BOUNDS = 700;

/** Own turns to wait before the glider can be used again */
export const FLY_COOLDOWN = 2;

/** The supply plane comes back every this many rounds */
export const SUPPLY_EVERY = 2;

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
