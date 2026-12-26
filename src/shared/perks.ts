// Perk definitions and the small stat changes they make. Shared by the client, the server and the tests.
// Each perk boosts one area by a modest amount and leaves the others alone, so no perk is a clear winner.
import {
  ARROW_RADIUS,
  FULL_DRAW_MS,
  HIT_RADIUS_BONUS,
  MAX_HP,
  PLAYER_RADIUS,
  RESPAWN_MS,
  arrowRangeForCharge,
} from "./constants";

export interface PerkDef {
  key: string;
  /** Full name shown on the pick screen, the HUD and the scoreboards. */
  name: string;
  /** Short name for the compact leaderboard rows. */
  short: string;
  /** One short line that explains the perk. */
  blurb: string;
  /** Accent colour used by the UI. */
  color: string;
  /** Move speed multiplier. */
  speed: number;
  /** Bow draw time multiplier (smaller is faster). */
  draw: number;
  /** Arrow range multiplier. */
  range: number;
  /** Extra max HP on top of MAX_HP. */
  hpBonus: number;
  /** Respawn time multiplier (smaller is faster). */
  respawn: number;
  /** Extra arrow hit radius in world units. */
  hitBonus: number;
}

export const PERKS: PerkDef[] = [
  {
    key: "swift",
    name: "Swift",
    short: "Swift",
    blurb: "Move 15% faster.",
    color: "#7FD8F5",
    speed: 1.15,
    draw: 1,
    range: 1,
    hpBonus: 0,
    respawn: 1,
    hitBonus: 0,
  },
  {
    key: "quickdraw",
    name: "Quick Draw",
    short: "Quick Draw",
    blurb: "Draw the bow 20% faster.",
    color: "#FFD34E",
    speed: 1,
    draw: 0.8,
    range: 1,
    hpBonus: 0,
    respawn: 1,
    hitBonus: 0,
  },
  {
    key: "longshot",
    name: "Long Shot",
    short: "Long Shot",
    blurb: "Arrows fly 25% farther.",
    color: "#A6E36B",
    speed: 1,
    draw: 1,
    range: 1.25,
    hpBonus: 0,
    respawn: 1,
    hitBonus: 0,
  },
  {
    key: "sturdy",
    name: "Sturdy",
    short: "Sturdy",
    blurb: "Start with 20 extra HP.",
    color: "#FFA47D",
    speed: 1,
    draw: 1,
    range: 1,
    hpBonus: 20,
    respawn: 1,
    hitBonus: 0,
  },
  {
    key: "secondwind",
    name: "Second Wind",
    short: "2nd Wind",
    blurb: "Respawn 40% faster.",
    color: "#F5A6E3",
    speed: 1,
    draw: 1,
    range: 1,
    hpBonus: 0,
    respawn: 0.6,
    hitBonus: 0,
  },
  {
    key: "widetip",
    name: "Wide Tip",
    short: "Wide Tip",
    blurb: "Arrows are easier to hit with.",
    color: "#C9AEFF",
    speed: 1,
    draw: 1,
    range: 1,
    hpBonus: 0,
    respawn: 1,
    hitBonus: 8,
  },
];

export const PERK_COUNT = PERKS.length;

/** Accept a perk index or key and return a valid index. Bad input falls back to 0. */
export function wrapPerk(raw: unknown): number {
  if (typeof raw === "string") {
    const byKey = PERKS.findIndex((p) => p.key === raw.toLowerCase());
    if (byKey >= 0) return byKey;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return ((Math.floor(n) % PERK_COUNT) + PERK_COUNT) % PERK_COUNT;
}

export function perkOf(index: number): PerkDef {
  return PERKS[wrapPerk(index)];
}

/** Move speed multiplier for a perk. */
export function moveSpeedFor(perk: number): number {
  return perkOf(perk).speed;
}

/** Time in ms to reach a full draw with a perk. */
export function drawMsFor(perk: number): number {
  return FULL_DRAW_MS * perkOf(perk).draw;
}

/** Max HP (and respawn HP) for a perk. */
export function maxHpFor(perk: number): number {
  return MAX_HP + perkOf(perk).hpBonus;
}

/** Arrow range for a draw charge and a perk. */
export function arrowRangeFor(perk: number, charge: number): number {
  return arrowRangeForCharge(charge) * perkOf(perk).range;
}

/** Respawn time in ms for a perk. */
export function respawnMsFor(perk: number): number {
  return RESPAWN_MS * perkOf(perk).respawn;
}

/** Distance from an archer's centre at which an arrow from this perk hits. */
export function hitRadiusFor(perk: number): number {
  return PLAYER_RADIUS + ARROW_RADIUS + HIT_RADIUS_BONUS + perkOf(perk).hitBonus;
}
