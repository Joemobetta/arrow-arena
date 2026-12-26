// Story mode: a short run of five stages in order. Each stage is one fight against bots.
// The stage list is shared by the server (rules for the room) and the client (stage cards).
import { wrapWeapon } from "./weapons";
import { BASE_RULES, type BotDifficulty, type MatchRules, type StageGoal } from "./rules";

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
  /** Boss weapon key (stage 5). */
  bossWeapon: string | null;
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
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "yard",
    num: 3,
    name: "Blast Yard",
    intro: "Rockets, bombs and big booms. Blast five rivals before the time runs out.",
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
    spawnItems: true,
    spawnHealth: true,
  },
  {
    id: "tower",
    num: 4,
    name: "Storm Tower",
    intro: "Storm mages guard the tower. Survive 60 seconds in the storm.",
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
    spawnItems: true,
    spawnHealth: true,
  },
];

export const STORY_COUNT = STAGES.length;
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

/** Match rules for one story stage. */
export function storyRulesFor(raw: unknown): MatchRules {
  const st = stageOf(raw);
  return {
    ...BASE_RULES,
    mode: "story",
    timerSec: st.timerSec,
    lives: st.lives,
    botLives: st.botLives,
    spawnItems: st.spawnItems,
    spawnHealth: st.spawnHealth,
    botCount: st.bots + (st.bossWeapon ? 1 : 0),
    difficulty: st.difficulty,
    goal: st.goal,
    stageId: st.id,
    stageName: `Stage ${st.num}: ${st.name}`,
    goalText: st.goalText,
    bossWeapon: st.bossWeapon ? wrapWeapon(st.bossWeapon) : null,
    botWeapons: st.botWeapons.map((k) => wrapWeapon(k)),
  };
}
