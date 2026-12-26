// Match rules: game modes, custom settings, spawn pickups and bot difficulty.
// Shared by the server simulation, the room server, the tests and the client UI.
import { ROUND_MS } from "./constants";
import { maxHpFor } from "./perks";
import { DEFAULT_MAP_ID, isMapId, randomMapId, type MapId } from "./maps";

export type GameMode = "online" | "story" | "pve" | "custom";
export type BotDifficulty = "easy" | "normal" | "hard";
/** Map choice in settings: a concrete map, or "random" (the server picks one at room start). */
export type MapChoice = MapId | "random";
/** Pick-up spawn timer setting. */
export type SpawnRate = "off" | "slow" | "normal" | "fast";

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
  /** Pick-up spawn timer speed. "off" turns all spawns off. */
  spawnRate: SpawnRate;
  /** Arena map. */
  mapId: MapId;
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
  /** Boss name (story). Empty = default. */
  bossName: string;
  /** Boss HP multiplier on top of the normal boss HP. */
  bossHpMult: number;
  /** Boss special move. null = none. */
  bossMove: "bounce" | null;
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
  spawnRate: "normal",
  mapId: DEFAULT_MAP_ID,
  botCount: null,
  difficulty: "normal",
  goal: null,
  stageId: "",
  stageName: "",
  goalText: "",
  bossWeapon: null,
  botWeapons: [],
  bossName: "",
  bossHpMult: 1,
  bossMove: null,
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
/** Shield Charge: an instant bubble that does not need a Guard. */
export const SHIELD_CHARGE = 55;
export const SHIELD_MS = 6000;
/** Haste Burst: a short, strong speed burst. */
export const HASTE_MULT = 1.55;
export const HASTE_MS = 3500;
/** Vampiric Tip: heal a share of the damage you deal. */
export const VAMP_SHARE = 0.25;
export const VAMP_MS = 10000;
/** Bouncy Shot: arrows bounce off walls one more time. */
export const BOUNCY_MS = 10000;
/** Twin Shot: every shot fires two arrows. */
export const TWIN_MS = 10000;
export const TWIN_FAN = 0.14;
/** Heavy Tip: more knockback on your hits. */
export const HEAVY_MULT = 1.6;
export const HEAVY_MS = 10000;
/** Golden Orb: a random strong buff with bigger numbers and a longer timer. */
export const GOLD_MS = 12000;
export const POWER_STRONG = 1.7;
export const RAPID_STRONG = 0.42;
export const SWIFT_STRONG = 1.55;
export const GUARD_STRONG = 60;
export const SHIELD_STRONG = 80;
export const HASTE_STRONG = 1.9;
export const VAMP_STRONG = 0.4;
export const HEAVY_STRONG = 2.0;
export const BOUNCY_STRONG = 2;

/** Spawn timer factor: interval = base interval * factor. */
export const SPAWN_RATE_FACTOR: Record<SpawnRate, number> = { off: 1, slow: 1.6, normal: 1, fast: 0.6 };
export const SPAWN_RATE_LABEL: Record<SpawnRate, string> = { off: "Off", slow: "Slow", normal: "Normal", fast: "Fast" };

export type BuffKey =
  | "power"
  | "rapid"
  | "swift"
  | "guard"
  | "shield"
  | "haste"
  | "vamp"
  | "bouncy"
  | "twin"
  | "heavy"
  | "golden";
export const BUFFS: BuffKey[] = [
  "power",
  "rapid",
  "swift",
  "guard",
  "shield",
  "haste",
  "vamp",
  "bouncy",
  "twin",
  "heavy",
  "golden",
];
export const BUFF_INFO: Record<BuffKey, { name: string; blurb: string; color: string }> = {
  power: { name: "Power Up", blurb: "Shots do 35% more damage for 8 s.", color: "#FF7A5C" },
  rapid: { name: "Rapid Fire", blurb: "Attacks come back 40% sooner for 8 s.", color: "#FFD34E" },
  swift: { name: "Swift Feet", blurb: "Move 30% faster for 8 s.", color: "#7FD8F5" },
  guard: { name: "Guard Bubble", blurb: "A 40 point bubble soaks damage for 8 s.", color: "#A6E36B" },
  shield: { name: "Shield Charge", blurb: "An instant 55 point bubble for 6 s.", color: "#59C3FF" },
  haste: { name: "Haste Burst", blurb: "A burst of 55% more speed for 3.5 s.", color: "#FF9F43" },
  vamp: { name: "Vampiric Tip", blurb: "Heal 25% of the damage you deal for 10 s.", color: "#E85C8A" },
  bouncy: { name: "Bouncy Shot", blurb: "Your arrows bounce off walls one more time for 10 s.", color: "#B58CFF" },
  twin: { name: "Twin Shot", blurb: "Every shot fires two arrows for 10 s.", color: "#5CE0B8" },
  heavy: { name: "Heavy Tip", blurb: "Your hits knock foes back 60% more for 10 s.", color: "#C9A227" },
  golden: { name: "Golden Orb", blurb: "A random strong buff for 12 s!", color: "#FFC83D" },
};

/** Spawn weight of each item buff. The Golden Orb is rare. */
export const BUFF_WEIGHT: Record<BuffKey, number> = {
  power: 1,
  rapid: 1,
  swift: 1,
  guard: 1,
  shield: 1,
  haste: 1,
  vamp: 1,
  bouncy: 1,
  twin: 1,
  heavy: 1,
  golden: 0.14,
};

/** Item buffs the Golden Orb can roll. */
export const GOLD_BUFFS: BuffKey[] = ["power", "rapid", "swift", "guard", "shield", "haste", "vamp", "bouncy", "twin", "heavy"];

/** Pick one item buff by weight. The Golden Orb is rare. */
export function pickItemBuff(rng: () => number = Math.random): BuffKey {
  let total = 0;
  for (const b of BUFFS) total += BUFF_WEIGHT[b];
  let roll = rng() * total;
  for (const b of BUFFS) {
    roll -= BUFF_WEIGHT[b];
    if (roll < 0) return b;
  }
  return "power";
}

/** Pick the strong buff a Golden Orb gives. */
export function pickGoldBuff(rng: () => number = Math.random): BuffKey {
  const i = Math.min(GOLD_BUFFS.length - 1, Math.max(0, Math.floor(rng() * GOLD_BUFFS.length)));
  return GOLD_BUFFS[i];
}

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

export function cleanSpawnRate(raw: unknown, fallback: SpawnRate = "normal"): SpawnRate {
  return raw === "off" || raw === "slow" || raw === "normal" || raw === "fast" ? raw : fallback;
}

/** Clean a map choice. Unknown values fall back to `fallback`. */
export function cleanMapChoice(raw: unknown, fallback: MapChoice = "random"): MapChoice {
  if (raw === "random") return "random";
  if (isMapId(raw)) return raw;
  return fallback;
}

/** Resolve a map choice to a concrete map id. "random" rolls with rng. */
export function resolveMapChoice(raw: unknown, fallback: MapChoice = "random", rng: () => number = Math.random): MapId {
  const c = cleanMapChoice(raw, fallback);
  return c === "random" ? randomMapId(rng) : c;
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
  /** Pick-up spawn timer: off, slow, normal or fast. */
  spawnRate: SpawnRate;
  /** Map choice: a map id or "random". */
  map: MapChoice;
}

export const DEFAULT_CUSTOM: CustomSettings = {
  timerMin: 2,
  lives: 0,
  botCount: DEFAULT_BOT_COUNT,
  difficulty: "normal",
  spawnItems: true,
  spawnHealth: true,
  spawnRate: "normal",
  map: "random",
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
  const spawnRate = cleanSpawnRate(src.spawnRate);
  let spawnItems = flag(src.spawnItems, DEFAULT_CUSTOM.spawnItems);
  let spawnHealth = flag(src.spawnHealth, DEFAULT_CUSTOM.spawnHealth);
  // "Off" turns all spawns off, whatever the two toggles say.
  if (spawnRate === "off") {
    spawnItems = false;
    spawnHealth = false;
  }
  return {
    timerMin,
    lives,
    botCount,
    difficulty: cleanDifficulty(src.difficulty),
    spawnItems,
    spawnHealth,
    spawnRate,
    // Old saved custom settings (no map field) and junk values stay on the original island map.
    map: cleanMapChoice(src.map, DEFAULT_MAP_ID),
  };
}

/** Turn custom settings into match rules. Every fighter shares the same stock lives in custom mode. */
export function rulesForCustom(raw: unknown, rng: () => number = Math.random): MatchRules {
  const c = sanitizeCustom(raw);
  return {
    ...BASE_RULES,
    mode: "custom",
    timerSec: c.timerMin * 60,
    lives: c.lives,
    botLives: c.lives,
    spawnItems: c.spawnItems,
    spawnHealth: c.spawnHealth,
    spawnRate: c.spawnRate,
    mapId: resolveMapChoice(c.map, DEFAULT_MAP_ID, rng),
    botCount: c.botCount,
    difficulty: c.difficulty,
  };
}

export interface PveSettings {
  botCount: number;
  difficulty: BotDifficulty;
  map: MapChoice;
}

export const DEFAULT_PVE: PveSettings = { botCount: DEFAULT_BOT_COUNT, difficulty: "normal", map: "random" };

export function sanitizePve(raw: unknown): PveSettings {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    botCount: Math.max(PVE_BOTS_MIN, Math.min(BOTS_MAX, whole(src.botCount, DEFAULT_PVE.botCount))),
    difficulty: cleanDifficulty(src.difficulty),
    map: cleanMapChoice(src.map, DEFAULT_MAP_ID),
  };
}

/** PvE: one 2 minute match against bots, infinite lives, spawns on, difficulty picked by the player. */
export function rulesForPve(raw: unknown, rng: () => number = Math.random): MatchRules {
  const p = sanitizePve(raw);
  return {
    ...BASE_RULES,
    mode: "pve",
    timerSec: ROUND_MS / 1000,
    lives: 0,
    botLives: 0,
    spawnItems: true,
    spawnHealth: true,
    mapId: resolveMapChoice(p.map, DEFAULT_MAP_ID, rng),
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
  ];
  if (r.spawnRate !== "normal") parts.push(`spawns ${r.spawnRate}`);
  parts.push(botsWords(r));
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
