// Story mode: a run of eight stages in order. Each stage is one fight against bots.
// The stage list is shared by the server (rules for the room) and the client (stage cards).
import { wrapWeapon } from "./weapons";
import {
  BASE_RULES,
  cleanMapChoice,
  resolveMapChoice,
  type BotDifficulty,
  type MapChoice,
  type MatchRules,
  type StageGoal,
} from "./rules";
import { mapById, type MapId } from "./maps";

export interface StageDef {
  id: string;
  /** 1-based stage number. */
  num: number;
  name: string;
  /** One short intro line. */
  intro: string;
  /** Short goal line for the stage card and the HUD. */
  goalText: string;
  goal: StageGoal;
  mode: "knockouts" | "survive" | "boss";
  /** Match time in seconds. */
  timerSec: number;
  /** Player stock lives. 0 = infinite. */
  lives: number;
  /** Bot stock lives. 0 = infinite. */
  botLives: number;
  /** Number of ordinary bots. */
  bots: number;
  difficulty: BotDifficulty;
  /** Bot weapon keys (cycled through the ordinary bots). */
  botWeapons: string[];
  /** Boss weapon key, or null for a normal stage. */
  bossWeapon: string | null;
  /** Boss name (boss stages). */
  bossName: string;
  /** Boss HP multiplier on top of the normal boss HP. */
  bossHpMult: number;
  /** Boss special move. */
  bossMove: "bounce" | null;
  /** Map this stage plays on. */
  map: MapId;
  spawnItems: boolean;
  spawnHealth: boolean;
}

export const STAGES: StageDef[] = [
  {
    id: "shore",
    num: 1,
    name: "Sunny Shore",
    intro: "A calm beach and three scouts. Knock out three of them before time runs out.",
    goalText: "Knock out 3 scouts in 90 seconds",
    goal: { kind: "knockouts", count: 3 },
    mode: "knockouts",
    timerSec: 90,
    lives: 3,
    botLives: 0,
    bots: 3,
    difficulty: "easy",
    botWeapons: ["peashooter", "shortsword", "recurve"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "island",
    spawnItems: false,
    spawnHealth: true,
  },
  {
    id: "meadow",
    num: 2,
    name: "Bouncy Meadow",
    intro: "Boomerangs and bouncy balls fly here. Stay on your feet for 45 seconds.",
    goalText: "Survive 45 seconds without going down",
    goal: { kind: "survive", seconds: 45 },
    mode: "survive",
    timerSec: 45,
    lives: 1,
    botLives: 0,
    bots: 3,
    difficulty: "normal",
    botWeapons: ["boomerang", "bouncyball", "chakram"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "island",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "yard",
    num: 3,
    name: "Blast Yard",
    intro: "Rockets, bombs and big booms in a tight ruined courtyard. Blast five rivals before time runs out.",
    goalText: "Knock out 5 rivals in 100 seconds",
    goal: { kind: "knockouts", count: 5 },
    mode: "knockouts",
    timerSec: 100,
    lives: 3,
    botLives: 0,
    bots: 4,
    difficulty: "normal",
    botWeapons: ["bazooka", "grenadelauncher", "spikebomb", "mortar"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "ruins",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "tower",
    num: 4,
    name: "Storm Tower",
    intro: "Storm mages guard the spire. Survive 60 seconds on the high ground in the storm.",
    goalText: "Survive 60 seconds against hard bots",
    goal: { kind: "survive", seconds: 60 },
    mode: "survive",
    timerSec: 60,
    lives: 2,
    botLives: 0,
    bots: 3,
    difficulty: "hard",
    botWeapons: ["lightningrod", "stormstaff", "frostwand", "flamethrower"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "spire",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "crag",
    num: 5,
    name: "Crown of Crag",
    intro: "Captain Crag has 300 HP and a rocket launcher. Knock the boss out to win.",
    goalText: "Knock out Captain Crag, the boss",
    goal: { kind: "boss" },
    mode: "boss",
    timerSec: 120,
    lives: 3,
    botLives: 1,
    bots: 2,
    difficulty: "hard",
    botWeapons: ["battleaxe", "katana"],
    bossWeapon: "bazooka",
    bossName: "Captain Crag",
    bossHpMult: 1,
    bossMove: null,
    map: "island",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "tide",
    num: 6,
    name: "Tidepool Trial",
    intro: "Cross the bridges of Lagoon Lanes and knock out five tide raiders before time runs out.",
    goalText: "Knock out 5 raiders in 100 seconds",
    goal: { kind: "knockouts", count: 5 },
    mode: "knockouts",
    timerSec: 100,
    lives: 3,
    botLives: 0,
    bots: 4,
    difficulty: "normal",
    botWeapons: ["spear", "boomerang", "crossbow", "twinpistols"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "lagoon",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "frost",
    num: 7,
    name: "Frostbite Ridge",
    intro: "The ice makes you slide. Keep your footing on Frostbite Ridge for 60 seconds.",
    goalText: "Survive 60 seconds on the ice",
    goal: { kind: "survive", seconds: 60 },
    mode: "survive",
    timerSec: 60,
    lives: 2,
    botLives: 0,
    bots: 3,
    difficulty: "hard",
    botWeapons: ["frostwand", "frostorb", "crossbow", "battleaxe"],
    bossWeapon: null,
    bossName: "",
    bossHpMult: 1,
    bossMove: null,
    map: "frost",
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "baron",
    num: 8,
    name: "Baron Bumbershoot",
    intro: "Baron Bumbershoot has 450 HP, a bouncy ball and a trick: he bursts out a ring of bouncy balls every few seconds. Knock the goofy boss out to win.",
    goalText: "Knock out Baron Bumbershoot, the boss",
    goal: { kind: "boss" },
    mode: "boss",
    timerSec: 150,
    lives: 3,
    botLives: 1,
    bots: 2,
    difficulty: "hard",
    botWeapons: ["boomerang", "chakram"],
    bossWeapon: "bouncyball",
    bossName: "Baron Bumbershoot",
    bossHpMult: 1.5,
    bossMove: "bounce",
    map: "spire",
    spawnItems: true,
    spawnHealth: true,
  },
];

export const STORY_COUNT = STAGES.length;
/** Boss of stage 5 (the original boss). */
export const BOSS_NAME = "Captain Crag";

/** Accept a stage id or a 0-based index and return the cleaned 0-based index. */
export function stageIndex(raw: unknown): number {
  let value: number = Number.NaN;
  if (typeof raw === "string") {
    const key = raw.toLowerCase();
    const byId = STAGES.findIndex((s) => s.id === key);
    if (byId >= 0) return byId;
    value = Number(key);
  } else {
    value = Number(raw);
  }
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(STORY_COUNT - 1, Math.floor(value)));
}

export function stageOf(raw: unknown): StageDef {
  return STAGES[stageIndex(raw)];
}

/**
 * Match rules for one story stage.
 * `mapChoice` can be "stage" (default, the stage's own map), "random", or a map id.
 */
export function storyRulesFor(raw: unknown, mapChoice?: unknown, rng: () => number = Math.random): MatchRules {
  const st = stageOf(raw);
  const choice: MapChoice = mapChoice === "stage" || mapChoice === undefined || mapChoice === null ? st.map : cleanMapChoice(mapChoice, st.map);
  const mapId = resolveMapChoice(choice, st.map, rng);
  return {
    ...BASE_RULES,
    mode: "story",
    timerSec: st.timerSec,
    lives: st.lives,
    botLives: st.botLives,
    spawnItems: st.spawnItems,
    spawnHealth: st.spawnHealth,
    mapId,
    botCount: st.bots + (st.bossWeapon ? 1 : 0),
    difficulty: st.difficulty,
    goal: st.goal,
    stageId: st.id,
    stageName: `Stage ${st.num}: ${st.name}`,
    goalText: st.goalText,
    bossWeapon: st.bossWeapon ? wrapWeapon(st.bossWeapon) : null,
    botWeapons: st.botWeapons.map((k) => wrapWeapon(k)),
    bossName: st.bossName,
    bossHpMult: st.bossHpMult,
    bossMove: st.bossMove,
  };
}

/** Short map name for a stage, for the stage card and the picker. */
export function stageMapName(st: StageDef): string {
  return mapById(st.map).name;
}
