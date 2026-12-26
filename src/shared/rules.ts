// Match rules: game modes, custom settings, spawn pickups and bot difficulty.
// Shared by the server simulation, the room server, the tests and the client UI.
import { ROUND_MS } from "./constants";
import { maxHpFor } from "./perks";

export type GameMode = "online" | "story" | "pve" | "custom";
export type BotDifficulty = "easy" | "normal" | "hard";

/** Win condition for a story stage. */
export type StageGoal =
  | { kind: "knockouts"; count: number }
  | { kind: "survive"; seconds: number }
  | { kind: "boss" };

export interface MatchRules {
  mode: GameMode;
  /** Match time in seconds. 0 = infinite time. */
  timerSec: number;
  /** Stock lives for humans. 0 = infinite lives. */
  lives: number;
  /** Stock lives for bots. 0 = infinite lives. */
  botLives: number;
  /** Item power-ups drop at random spots on a timer. */
  spawnItems: boolean;
  /** Health pick-ups drop at random spots on a timer. */
  spawnHealth: boolean;
  /** Fixed number of bots (0 to 6). null = fill the room with bots (online mode). */
  botCount: number | null;
  difficulty: BotDifficulty;
  /** Story goal. null outside story mode. */
  goal: StageGoal | null;
  stageId: string;
  stageName: string;
  goalText: string;
  /** Weapon index for the boss bot (story), or null. */
  bossWeapon: number | null;
  /** Weapon indices for ordinary story bots (cycled). Empty = rotating mix. */
  botWeapons: number[];
}

export const MODES: GameMode[] = ["story", "online", "pve", "custom"];

export const TIMER_MIN_MAX = 60;
export const LIVES_MAX = 10;
export const BOTS_MIN = 0;
export const BOTS_MAX = 6;
export const PVE_BOTS_MIN = 1;
export const DEFAULT_BOT_COUNT = 4;

/** Base rules: a 2 minute match, infinite lives, no spawns, bots fill the room. */
export const BASE_RULES: MatchRules = {
  mode: "online",
  timerSec: ROUND_MS / 1000,
  lives: 0,
  botLives: 0,
  spawnItems: false,
  spawnHealth: false,
  botCount: null,
  difficulty: "normal",
  goal: null,
  stageId: "",
  stageName: "",
  goalText: "",
  bossWeapon: null,
  botWeapons: [],
};

/** Online rooms: 2 minute rounds, infinite lives, power-ups and health on, bots fill the room. */
export const ONLINE_RULES: MatchRules = {
  ...BASE_RULES,
  mode: "online",
  spawnItems: true,
  spawnHealth: true,
};

// ---- pickups (power-ups and health) ----
export const ITEM_FIRST_MS = 4000;
export const ITEM_EVERY_MS = 9000;
export const HEALTH_FIRST_MS = 5000;
export const HEALTH_EVERY_MS = 11000;
export const PICKUP_TTL_MS = 14000;
export const PICKUP_RADIUS = 18;
export const MAX_PICKUPS = 3;
export const HEAL_AMOUNT = 35;
export const BUFF_MS = 8000;
export const POWER_MULT = 1.35;
export const RAPID_MULT = 0.6;
export const SWIFT_MULT = 1.3;
export const GUARD_SHIELD = 40;
export const GUARD_MS = 8000;

export type BuffKey = "power" | "rapid" | "swift" | "guard";
export const BUFFS: BuffKey[] = ["power", "rapid", "swift", "guard"];
export const BUFF_INFO: Record<BuffKey, { name: string; blurb: string; color: string }> = {
  power: { name: "Power Up", blurb: "Shots do 35% more damage for 8 s.", color: "#FF7A5C" },
  rapid: { name: "Rapid Fire", blurb: "Attacks come back 40% sooner for 8 s.", color: "#FFD34E" },
  swift: { name: "Swift Feet", blurb: "Move 30% faster for 8 s.", color: "#7FD8F5" },
  guard: { name: "Guard Bubble", blurb: "A 40 point bubble soaks damage for 8 s.", color: "#A6E36B" },
};

export const PICKUP_LABEL: Record<"item" | "health", string> = {
  item: "Power-up",
  health: "Health",
};

// ---- bot difficulty ----
export const DIFFICULTY: Record<BotDifficulty, { aim: number; think: number; dry: number; skill: number }> = {
  easy: { aim: 1.8, think: 1.45, dry: 1.5, skill: 0.55 },
  normal: { aim: 1, think: 1, dry: 1, skill: 1 },
  hard: { aim: 0.55, think: 0.65, dry: 0.55, skill: 1 },
};

export const DIFFICULTY_LABEL: Record<BotDifficulty, string> = {
  easy: "Easy",
  normal: "Normal",
  hard: "Hard",
};

/** Boss bots have this many times the HP of a normal archer. */
export const BOSS_HP_MULT = 3;

/** Max HP for a player: perk bonus, times the boss multiplier when it is a boss bot. */
export function maxHpForPlayer(perk: number, boss = false): number {
  return Math.round(maxHpFor(perk) * (boss ? BOSS_HP_MULT : 1));
}

// ---- cleaning and defaults ----

export function cleanMode(raw: unknown): GameMode {
  return raw === "story" || raw === "pve" || raw === "custom" || raw === "online" ? raw : "online";
}

export function cleanDifficulty(raw: unknown): BotDifficulty {
  return raw === "easy" || raw === "hard" || raw === "normal" ? raw : "normal";
}

function whole(v: unknown, fallback: number): number {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : fallback;
}

function flag(v: unknown, fallback: boolean): boolean {
  if (v === undefined || v === null) return fallback;
  return v === true || v === 1 || v === "1" || v === "true" || v === "on";
}

export interface CustomSettings {
  /** Match time in whole minutes. 0 = infinite. */
  timerMin: number;
  /** Stock lives. 0 = infinite. */
  lives: number;
  botCount: number;
  difficulty: BotDifficulty;
  spawnItems: boolean;
  spawnHealth: boolean;
}

export const DEFAULT_CUSTOM: CustomSettings = {
  timerMin: 2,
  lives: 0,
  botCount: DEFAULT_BOT_COUNT,
  difficulty: "normal",
  spawnItems: true,
  spawnHealth: true,
};

/** Accept any client input and return valid custom settings. */
export function sanitizeCustom(raw: unknown): CustomSettings {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  // "timerSec" is accepted as an alias so a client can send seconds instead of minutes.
  let timerMin = whole(src.timerMin, whole(src.timerSec, DEFAULT_CUSTOM.timerMin * 60) / 60);
  if (src.timerMin === undefined && src.timerSec !== undefined) timerMin = whole(src.timerSec, DEFAULT_CUSTOM.timerMin * 60) / 60;
  timerMin = Math.max(0, Math.min(TIMER_MIN_MAX, Math.round(timerMin)));
  const lives = Math.max(0, Math.min(LIVES_MAX, whole(src.lives, DEFAULT_CUSTOM.lives)));
  const botCount = Math.max(BOTS_MIN, Math.min(BOTS_MAX, whole(src.botCount, DEFAULT_CUSTOM.botCount)));
  return {
    timerMin,
    lives,
    botCount,
    difficulty: cleanDifficulty(src.difficulty),
    spawnItems: flag(src.spawnItems, DEFAULT_CUSTOM.spawnItems),
    spawnHealth: flag(src.spawnHealth, DEFAULT_CUSTOM.spawnHealth),
  };
}

/** Turn custom settings into match rules. Every fighter shares the same stock lives in custom mode. */
export function rulesForCustom(raw: unknown): MatchRules {
  const c = sanitizeCustom(raw);
  return {
    ...BASE_RULES,
    mode: "custom",
    timerSec: c.timerMin * 60,
    lives: c.lives,
    botLives: c.lives,
    spawnItems: c.spawnItems,
    spawnHealth: c.spawnHealth,
    botCount: c.botCount,
    difficulty: c.difficulty,
  };
}

export interface PveSettings {
  botCount: number;
  difficulty: BotDifficulty;
}

export const DEFAULT_PVE: PveSettings = { botCount: DEFAULT_BOT_COUNT, difficulty: "normal" };

export function sanitizePve(raw: unknown): PveSettings {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    botCount: Math.max(PVE_BOTS_MIN, Math.min(BOTS_MAX, whole(src.botCount, DEFAULT_PVE.botCount))),
    difficulty: cleanDifficulty(src.difficulty),
  };
}

/** PvE: one 2 minute match against bots, infinite lives, spawns on, difficulty picked by the player. */
export function rulesForPve(raw: unknown): MatchRules {
  const p = sanitizePve(raw);
  return {
    ...BASE_RULES,
    mode: "pve",
    timerSec: ROUND_MS / 1000,
    lives: 0,
    botLives: 0,
    spawnItems: true,
    spawnHealth: true,
    botCount: p.botCount,
    difficulty: p.difficulty,
  };
}

// ---- words for the HUD and the title screen ----

export function timerWords(timerSec: number): string {
  if (timerSec <= 0) return "Infinite time";
  if (timerSec < 60) {
    const s = Math.round(timerSec);
    return s === 1 ? "1 second" : `${s} seconds`;
  }
  const min = Math.round(timerSec / 60);
  if (min >= 60) return "1 hour";
  if (min === 1) return "1 minute";
  return `${min} minutes`;
}

export function livesWords(lives: number): string {
  if (lives <= 0) return "∞ lives";
  return lives === 1 ? "1 life" : `${lives} lives`;
}

export function botsWords(r: Pick<MatchRules, "botCount">): string {
  if (r.botCount === null) return "bots fill";
  if (r.botCount === 0) return "no bots";
  return r.botCount === 1 ? "1 bot" : `${r.botCount} bots`;
}

/** One small line that describes the rules of a match (shown on the HUD). */
export function describeRules(r: MatchRules): string {
  if (r.mode === "story") return `${r.goalText} · ${livesWords(r.lives)}`;
  const parts = [
    timerWords(r.timerSec),
    livesWords(r.lives),
    `items ${r.spawnItems ? "on" : "off"}`,
    `health ${r.spawnHealth ? "on" : "off"}`,
    botsWords(r),
  ];
  if ((r.mode === "pve" || r.mode === "custom") && (r.botCount === null || r.botCount > 0)) {
    parts.push(`${DIFFICULTY_LABEL[r.difficulty]} bots`);
  }
  return parts.join(" · ");
}

/** Short clock text for a timer: "2:00", "60:00". Not used for infinite time. */
export function clockWords(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}
