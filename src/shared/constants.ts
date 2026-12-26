// Shared game rules. Used by the server simulation, the client and the tests.

export const WORLD_W = 1600;
export const WORLD_H = 1200;
export const TICK_MS = 1000 / 60;

// Movement
export const PLAYER_RADIUS = 20;
export const PLAYER_SPEED = 235; // world units per second
export const DRAW_SLOW = 0.62; // move speed factor while the bow is drawn
export const MAX_HP = 100;

// Bow
export const FULL_DRAW_MS = 850; // hold this long for a full draw
export const MIN_DRAW_CHARGE = 0.1; // smaller taps do not fire
export const MIN_DAMAGE = 14;
export const MAX_DAMAGE = 38; // 3 full-draw hits = 114 damage = knockout (Sturdy takes 4)
export const MIN_ARROW_SPEED = 1100; // world units per second
export const MAX_ARROW_SPEED = 2200; // base bow speed (about 2x the old arrow)
export const MIN_ARROW_RANGE = 800;
export const MAX_ARROW_RANGE = 1500;
export const ARROW_RADIUS = 6;
export const ARROW_COOLDOWN_MS = 460;
/** Extra hit radius on top of player + arrow size, so shots land when they look like they should. */
export const HIT_RADIUS_BONUS = 12;

// Player life cycle
export const HIT_FLASH_MS = 220;
export const SPAWN_ANIM_MS = 450;
export const STICK_MS = 3200; // an arrow stays in a wall this long
export const RESPAWN_MS = 3500;
export const SPAWN_PROTECT_MS = 1600;

// Round flow
export const ROUND_MS = 120_000;
export const INTERMISSION_MS = 8_000;

// Room population
export const TARGET_PARTICIPANTS = 6;
export const MIN_BOTS = 4;
export const MAX_BOTS = 6;
export const MAX_HUMANS = 8;
export const SKIN_COUNT = 8;
export const NAME_MAX = 14;
export const RECONNECT_SECONDS = 12;

export const BOT_NAMES = [
  "Milo",
  "Juniper",
  "Pip",
  "Skipper",
  "Nori",
  "Tilly",
  "Bixby",
  "Wren",
  "Coco",
  "Dewey",
  "Fern",
  "Gus",
  "Poppy",
  "Rolo",
  "Sage",
  "Tuck",
];

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Arrow damage for a draw charge in 0..1. A full draw gives 100 / 3 = 34. */
export function damageForCharge(charge: number): number {
  return Math.round(lerp(MIN_DAMAGE, MAX_DAMAGE, clamp(charge, 0, 1)));
}

export function arrowSpeedForCharge(charge: number): number {
  return lerp(MIN_ARROW_SPEED, MAX_ARROW_SPEED, clamp(charge, 0, 1));
}

export function arrowRangeForCharge(charge: number): number {
  return lerp(MIN_ARROW_RANGE, MAX_ARROW_RANGE, clamp(charge, 0, 1));
}

/** How many bots a room with `humans` real players should hold. */
export function desiredBotCount(humans: number): number {
  return clamp(TARGET_PARTICIPANTS - humans, MIN_BOTS, MAX_BOTS);
}
