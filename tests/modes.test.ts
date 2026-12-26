// Piece 2 rules tests: custom match settings (timer, lives, spawns), PvE and the story stage flow.
import { describe, expect, it } from "vitest";
import { ArenaSim } from "../src/shared/sim";
import { seededRandom } from "../src/render/draw";
import { RESPAWN_MS } from "../src/shared/constants";
import { wrapWeapon } from "../src/shared/weapons";
import { pointBlocked } from "../src/shared/physics";
import {
  BASE_RULES,
  BUFF_MS,
  DIFFICULTY,
  GUARD_MS,
  GUARD_SHIELD,
  HEAL_AMOUNT,
  HEALTH_FIRST_MS,
  ITEM_EVERY_MS,
  ITEM_FIRST_MS,
  MAX_PICKUPS,
  PICKUP_TTL_MS,
  PVE_BOTS_MIN,
  BOTS_MAX,
  TIMER_MIN_MAX,
  describeRules,
  livesWords,
  rulesForCustom,
  rulesForPve,
  sanitizeCustom,
  sanitizePve,
  timerWords,
  type MatchRules,
} from "../src/shared/rules";
import { STAGES, STORY_COUNT, storyRulesFor, stageIndex } from "../src/shared/story";
import { maxHpForPlayer } from "../src/shared/rules";

const FRAME = 1000 / 60;
const DOWN = Math.PI / 2;

function run(sim: ArenaSim, ms: number, dt = FRAME, onTick?: () => void): void {
  let left = ms;
  while (left > 1e-6) {
    const stepMs = Math.min(dt, left);
    sim.step(stepMs);
    left -= stepMs;
    onTick?.();
  }
}

/** Two human fighters with no spawn protection, on an open lane. */
function duel(rules: Partial<MatchRules>, weapon = 0) {
  const sim = new ArenaSim(seededRandom(42), rules);
  const a = sim.addHuman("a", "Alice", 0, 0, weapon, 0);
  const b = sim.addHuman("b", "Bob", 1, 0, weapon, 0);
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 900;
  for (const p of [a, b]) {
    p.hp = maxHpForPlayer(p.perk, p.boss);
    p.alive = true;
    p.protectIn = 0;
    p.cooldown = 0;
    p.charge = 0;
    p.drawing = false;
    p.respawnIn = 0;
  }
  sim.events.length = 0;
  return { sim, a, b };
}

/** Hold a charge bow for 1 s, release, and let the arrow fly. */
function bowShot(sim: ArenaSim, id: string, aim: number, flightMs = 500): void {
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: true });
  run(sim, 1000);
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: false });
  sim.step(FRAME);
  run(sim, flightMs);
}

const NO_SPAWNS = { spawnItems: false, spawnHealth: false };

describe("custom settings: cleaning and words", () => {
  it("cleans every custom setting into its valid range", () => {
    const base = sanitizeCustom({});
    expect(base.timerMin).toBe(2);
    expect(base.lives).toBe(0);
    expect(base.botCount).toBe(4);
    expect(base.difficulty).toBe("normal");
    expect(base.spawnItems).toBe(true);
    expect(base.spawnHealth).toBe(true);

    expect(sanitizeCustom({ timerMin: 999 }).timerMin).toBe(TIMER_MIN_MAX);
    expect(sanitizeCustom({ timerMin: -10 }).timerMin).toBe(0);
    expect(sanitizeCustom({ timerMin: "12.6" }).timerMin).toBe(13);
    expect(sanitizeCustom({ lives: 99 }).lives).toBe(10);
    expect(sanitizeCustom({ lives: -3 }).lives).toBe(0);
    expect(sanitizeCustom({ botCount: 99 }).botCount).toBe(BOTS_MAX);
    expect(sanitizeCustom({ botCount: -2 }).botCount).toBe(0);
    expect(sanitizeCustom({ difficulty: "nightmare" }).difficulty).toBe("normal");
    expect(sanitizeCustom({ difficulty: "hard" }).difficulty).toBe("hard");
    expect(sanitizeCustom({ spawnItems: false, spawnHealth: false })).toMatchObject({ spawnItems: false, spawnHealth: false });
    expect(sanitizeCustom(null).timerMin).toBe(2);
  });

  it("turns custom settings into match rules and describes them in plain words", () => {
    expect(timerWords(0)).toBe("Infinite time");
    expect(timerWords(60)).toBe("1 minute");
    expect(timerWords(60 * 60)).toBe("1 hour");
    expect(timerWords(15 * 60)).toBe("15 minutes");
    expect(timerWords(45)).toBe("45 seconds");
    expect(timerWords(1)).toBe("1 second");
    expect(livesWords(0)).toBe("∞ lives");
    expect(livesWords(1)).toBe("1 life");
    expect(livesWords(5)).toBe("5 lives");

    const r = rulesForCustom({ timerMin: 0, lives: 3, spawnItems: false, spawnHealth: true, botCount: 2, difficulty: "hard" });
    expect(r.mode).toBe("custom");
    expect(r.timerSec).toBe(0);
    expect(r.lives).toBe(3);
    expect(r.botLives).toBe(3);
    expect(r.botCount).toBe(2);
    expect(r.spawnItems).toBe(false);
    expect(r.spawnHealth).toBe(true);
    const text = describeRules(r);
    expect(text).toContain("Infinite time");
    expect(text).toContain("3 lives");
    expect(text).toContain("items off");
    expect(text).toContain("health on");
    expect(text).toContain("2 bots");

    const hour = rulesForCustom({ timerMin: 60, lives: 0, botCount: 0 });
    expect(hour.timerSec).toBe(3600);
    expect(describeRules(hour)).toContain("1 hour");
    expect(describeRules(hour)).toContain("no bots");

    // PvE: bot count clamped to 1..6, difficulty kept, spawns on, infinite lives, 2 minutes.
    const pve = rulesForPve({ botCount: 0, difficulty: "easy" });
    expect(pve.mode).toBe("pve");
    expect(pve.botCount).toBe(PVE_BOTS_MIN);
    expect(pve.difficulty).toBe("easy");
    expect(pve.timerSec).toBe(120);
    expect(pve.lives).toBe(0);
    expect(pve.spawnItems).toBe(true);
    expect(pve.spawnHealth).toBe(true);
    expect(sanitizePve({ botCount: 99 }).botCount).toBe(BOTS_MAX);
    expect(describeRules(rulesForPve({ botCount: 3, difficulty: "hard" }))).toContain("Hard");
  });
});

describe("custom match timer", () => {
  it("ends the match when a short timer runs out and keeps the result", () => {
    const { sim, a } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 5, lives: 0, botLives: 0 });
    a.score = 2;
    run(sim, 4000);
    expect(sim.phase).toBe("playing");
    run(sim, 1200);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("timer");
    const end = sim.events.find((e) => e.type === "matchEnd");
    expect(end).toMatchObject({ outcome: "win", reason: "timer" });
    if (end && end.type === "matchEnd") expect(end.ranking[0].id).toBe("a");

    // No intermission and no new round: the match stays ended.
    sim.events.length = 0;
    run(sim, 10_000, 100);
    expect(sim.phase).toBe("ended");
    expect(sim.round).toBe(1);
    expect(sim.events.some((e) => e.type === "roundStart" || e.type === "roundEnd")).toBe(false);
  });

  it("loses on time when a bot tops the board", () => {
    const { sim, b } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 3, lives: 0, botLives: 0 });
    b.score = 4;
    run(sim, 3300);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("lose");
    expect(sim.endReason).toBe("timer");
  });

  it("infinite time never ends a match", () => {
    const { sim } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 0, botLives: 0 });
    run(sim, 10 * 60 * 1000, 100);
    expect(sim.phase).toBe("playing");
    expect(sim.result).toBe("");
    expect(sim.events.some((e) => e.type === "matchEnd" || e.type === "roundEnd")).toBe(false);
  });

  it("online keeps its repeating rounds", () => {
    const { sim } = duel({ ...NO_SPAWNS, mode: "online", timerSec: 4, lives: 0, botLives: 0 });
    run(sim, 4200, 100);
    expect(sim.phase).toBe("intermission");
    run(sim, 9000, 100);
    expect(sim.phase).toBe("playing");
    expect(sim.round).toBe(2);
  });
});

describe("stock lives", () => {
  it("takes a life per knockout and respawns while lives remain", () => {
    const { sim, a, b } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 2, botLives: 2 });
    expect(a.livesLeft).toBe(2);
    b.hp = 10;
    bowShot(sim, "a", DOWN);
    expect(b.alive).toBe(false);
    expect(b.eliminated).toBe(false);
    expect(b.livesLeft).toBe(1);
    expect(sim.phase).toBe("playing");

    // Comes back with the full HP after the respawn time.
    run(sim, RESPAWN_MS + 200);
    expect(b.alive).toBe(true);
    expect(b.hp).toBe(maxHpForPlayer(b.perk, b.boss));
    expect(b.livesLeft).toBe(1);
  });

  it("a fighter out of lives stays down and the match ends when one fighter is left", () => {
    const { sim, a, b } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 1, botLives: 1 });
    sim.events.length = 0;
    b.hp = 10;
    bowShot(sim, "a", DOWN);
    expect(b.alive).toBe(false);
    expect(b.livesLeft).toBe(0);
    expect(b.eliminated).toBe(true);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("lives");
    const end = sim.events.find((e) => e.type === "matchEnd");
    expect(end).toMatchObject({ outcome: "win", reason: "lives" });

    // Still down long after the normal respawn time: spectating only.
    sim.events.length = 0;
    run(sim, RESPAWN_MS + 4000);
    expect(b.alive).toBe(false);
    expect(b.eliminated).toBe(true);
    expect(sim.events.some((e) => e.type === "respawn" && e.id === "b")).toBe(false);
  });

  it("with stock lives, knocking out the last bot wins the match", () => {
    const rules = rulesForCustom({ timerMin: 0, lives: 1, botCount: 1, difficulty: "easy", spawnItems: false, spawnHealth: false });
    const sim = new ArenaSim(seededRandom(7), rules);
    const human = sim.addHuman("h", "Human", 0, 0, wrapWeapon("broadsword"), 0);
    sim.fillFixedBots();
    const bot = [...sim.players.values()].find((p) => p.bot)!;
    expect(bot).toBeTruthy();
    expect(bot.livesLeft).toBe(1);
    human.x = 300;
    human.y = 700;
    bot.x = 366;
    bot.y = 700;
    bot.hp = 5;
    bot.protectIn = 0;
    bot.stunIn = 1e9;
    human.protectIn = 0;
    sim.events.length = 0;
    sim.setHumanInput("h", { aim: 0, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    expect(bot.alive).toBe(false);
    expect(bot.eliminated).toBe(true);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("lives");
  });
});

describe("random spawns: power-up items and health", () => {
  it("no spawns at all when both toggles are off", () => {
    const { sim } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 0, botLives: 0 });
    let maxSeen = 0;
    run(sim, 40_000, FRAME, () => {
      maxSeen = Math.max(maxSeen, sim.pickups.size);
    });
    expect(maxSeen).toBe(0);
    expect(sim.events.some((e) => e.type === "pickup")).toBe(false);
  });

  it("items drop on a timer at open spots, cap at three, and only when items are on", () => {
    const sim = new ArenaSim(seededRandom(5), { ...NO_SPAWNS, spawnItems: true, spawnHealth: false, mode: "custom", timerSec: 0 });
    const a = sim.addHuman("a", "Alice", 0);
    // Park the fighter in the corner, outside the drop area.
    a.x = 16;
    a.y = 16;
    a.protectIn = 1e9;

    run(sim, ITEM_FIRST_MS - 100);
    expect(sim.pickups.size).toBe(0);
    run(sim, 200);
    expect(sim.pickups.size).toBe(1);
    const first = [...sim.pickups.values()][0];
    expect(first.kind).toBe("item");
    expect(["power", "rapid", "swift", "guard"]).toContain(first.buff);
    expect(first.x).toBeGreaterThan(60);
    expect(first.y).toBeGreaterThan(60);
    expect(first.x).toBeLessThan(1540);
    expect(first.y).toBeLessThan(1140);
    expect(pointBlocked(first.x, first.y, 10)).toBe(false);
    expect(first.ttl).toBeLessThanOrEqual(PICKUP_TTL_MS);

    // A second item arrives one interval later; no health pickups appear.
    run(sim, ITEM_EVERY_MS);
    expect(sim.pickups.size).toBeGreaterThanOrEqual(1);
    // Keep going: never more than MAX_PICKUPS items on the ground, and never a health pickup.
    let maxItems = 0;
    run(sim, ITEM_EVERY_MS * 5, FRAME, () => {
      let items = 0;
      for (const pk of sim.pickups.values()) {
        if (pk.kind === "item") items++;
        else throw new Error("health pickup spawned while health is off");
      }
      maxItems = Math.max(maxItems, items);
    });
    expect(maxItems).toBeLessThanOrEqual(MAX_PICKUPS);
  });

  it("health pickups drop on a timer and only when health is on", () => {
    const sim = new ArenaSim(seededRandom(6), { ...NO_SPAWNS, spawnItems: false, spawnHealth: true, mode: "custom", timerSec: 0 });
    const a = sim.addHuman("a", "Alice", 0);
    a.x = 16;
    a.y = 16;
    a.protectIn = 1e9;
    run(sim, HEALTH_FIRST_MS - 100);
    expect(sim.pickups.size).toBe(0);
    run(sim, 200);
    expect(sim.pickups.size).toBe(1);
    expect([...sim.pickups.values()][0].kind).toBe("health");
  });

  it("an item pickup gives a short buff, with a pickup event", () => {
    const { sim, a } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 0, botLives: 0 }, wrapWeapon("peashooter"));
    // Power: shots do 35% more damage for 8 seconds.
    sim.pickups.set(900, { id: 900, kind: "item", buff: "power", x: a.x, y: a.y, ttl: 5000 });
    sim.events.length = 0;
    run(sim, FRAME);
    expect(a.powerIn).toBeGreaterThan(BUFF_MS - 100);
    expect(sim.pickups.has(900)).toBe(false);
    const ev = sim.events.find((e) => e.type === "pickup");
    expect(ev).toMatchObject({ player: "a", kind: "item", buff: "power" });

    const b = sim.players.get("b")!;
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    run(sim, 300);
    expect(b.hp).toBeCloseTo(100 - 13 * 1.35, 1);
    expect(b.protectIn).toBe(0);

    // Rapid: cooldown drops to 60%.
    a.powerIn = 0;
    a.cooldown = 0;
    sim.pickups.set(901, { id: 901, kind: "item", buff: "rapid", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    expect(a.rapidIn).toBeGreaterThan(BUFF_MS - 100);
    a.cooldown = 0;
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    expect(a.cooldown).toBeCloseTo(230 * 0.6, 0);

    // Swift: 30% faster for 8 seconds.
    sim.pickups.set(902, { id: 902, kind: "item", buff: "swift", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    expect(a.swiftIn).toBeGreaterThan(BUFF_MS - 100);
    a.x = 300;
    a.y = 700;
    a.cooldown = 0;
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 1, draw: false });
    run(sim, 500);
    expect(a.y - 700).toBeGreaterThan(235 * 0.5 * 1.25);

    // Guard: a 40 point bubble for 8 seconds.
    sim.pickups.set(903, { id: 903, kind: "item", buff: "guard", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    expect(a.shieldHp).toBe(GUARD_SHIELD);
    expect(a.shieldIn).toBeGreaterThan(GUARD_MS - 100);

    // Buffs run out after their time.
    a.swiftIn = 100;
    run(sim, 200);
    expect(a.swiftIn).toBe(0);
  });

  it("a health pickup heals 35 HP, is skipped at full HP, and expires after its time", () => {
    const { sim, a, b } = duel({ ...NO_SPAWNS, mode: "custom", timerSec: 0, lives: 0, botLives: 0 });
    a.hp = 100;
    sim.pickups.set(910, { id: 910, kind: "health", buff: "power", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    // Full HP: the pickup stays on the ground.
    expect(sim.pickups.has(910)).toBe(true);
    expect(a.hp).toBe(100);

    a.hp = 50;
    sim.events.length = 0;
    run(sim, FRAME);
    expect(a.hp).toBe(50 + HEAL_AMOUNT);
    expect(sim.pickups.has(910)).toBe(false);
    expect(sim.events.find((e) => e.type === "pickup")).toMatchObject({ player: "a", kind: "health" });

    // Heal never goes over max HP.
    a.hp = 90;
    sim.pickups.set(911, { id: 911, kind: "health", buff: "power", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    expect(a.hp).toBe(100);

    // A pickup far from everyone fades away after its time.
    b.x = 1200;
    b.y = 200;
    sim.pickups.set(912, { id: 912, kind: "item", buff: "swift", x: 300, y: 1000, ttl: 500 });
    run(sim, 700);
    expect(sim.pickups.has(912)).toBe(false);
  });
});

describe("PvE bot count and difficulty", () => {
  it("uses the fixed bot count instead of auto-filling", () => {
    const rules = { ...NO_SPAWNS, mode: "pve", timerSec: 120, botCount: 2, difficulty: "hard", lives: 0, botLives: 0 } as Partial<MatchRules>;
    const sim = new ArenaSim(seededRandom(11), rules);
    sim.addHuman("h", "Human", 0);
    sim.fillFixedBots();
    expect(sim.countBots()).toBe(2);
    sim.balanceBots();
    expect(sim.countBots()).toBe(2);

    // Online (no fixed count) still fills the room with 5 bots for one human.
    const online = new ArenaSim(seededRandom(11), BASE_RULES);
    online.addHuman("h", "Human", 0);
    online.balanceBots();
    expect(online.countBots()).toBe(5);
  });

  it("bot count 0 adds no bots in custom", () => {
    const sim = new ArenaSim(seededRandom(12), { ...NO_SPAWNS, mode: "custom", timerSec: 0, botCount: 0, lives: 0, botLives: 0 });
    sim.addHuman("h", "Human", 0);
    sim.fillFixedBots();
    sim.balanceBots();
    expect(sim.countBots()).toBe(0);
    expect(sim.players.size).toBe(1);
  });

  it("has three difficulty levels and Easy bots aim less accurately than Hard bots", () => {
    expect(DIFFICULTY.easy.aim).toBeGreaterThan(DIFFICULTY.normal.aim);
    expect(DIFFICULTY.normal.aim).toBeGreaterThan(DIFFICULTY.hard.aim);
    expect(DIFFICULTY.easy.think).toBeGreaterThan(DIFFICULTY.hard.think);
    // Hard bots land more hits than Easy bots on the same still target with the same bow bot.
    const hitsFor = (difficulty: "easy" | "hard"): number => {
      let hits = 0;
      for (const seed of [1, 2, 3]) {
        const sim = new ArenaSim(seededRandom(seed), {
          ...NO_SPAWNS,
          mode: "pve",
          timerSec: 60,
          botCount: 1,
          difficulty,
          lives: 0,
          botLives: 0,
        });
        const h = sim.addHuman("h", "Human", 0);
        const bot = sim.addBot({ weapon: wrapWeapon("bow") })!;
        bot.protectIn = 0;
        for (let i = 0; i < 600; i++) {
          h.x = 800;
          h.y = 600;
          h.hp = 100;
          sim.step(100);
          for (const e of sim.events) if (e.type === "hit" && e.victim === "h" && e.shooter === bot.id) hits++;
          sim.events.length = 0;
        }
      }
      return hits;
    };
    expect(hitsFor("hard")).toBeGreaterThan(hitsFor("easy"));
  });

  it("ends a PvE match on time and gives the win to the top scorer", () => {
    const rules = { ...rulesForPve({ botCount: 1, difficulty: "easy" }), timerSec: 4, spawnItems: false, spawnHealth: false };
    const win = duel(rules);
    win.a.score = 5;
    run(win.sim, 4300);
    expect(win.sim.phase).toBe("ended");
    expect(win.sim.result).toBe("win");

    const lose = duel(rules);
    lose.b.score = 5;
    run(lose.sim, 4300);
    expect(lose.sim.phase).toBe("ended");
    expect(lose.sim.result).toBe("lose");
  });
});

describe("story mode stages", () => {
  it("has eight stages in order with names, intros, goals and a mix of goals", () => {
    expect(STORY_COUNT).toBe(8);
    expect(STAGES.length).toBe(8);
    const kinds = new Set(STAGES.map((s) => s.goal.kind));
    expect(kinds.has("knockouts")).toBe(true);
    expect(kinds.has("survive")).toBe(true);
    expect(kinds.has("boss")).toBe(true);
    STAGES.forEach((st, i) => {
      expect(st.num).toBe(i + 1);
      expect(st.name.length).toBeGreaterThan(3);
      expect(st.intro.length).toBeGreaterThan(12);
      expect(st.goalText.length).toBeGreaterThan(8);
      expect(st.timerSec).toBeGreaterThan(0);
      expect(st.bots).toBeGreaterThanOrEqual(1);
    });
    expect(STAGES[4].bossWeapon).toBeTruthy();
    expect(STAGES[7].bossWeapon).toBeTruthy();
    expect(stageIndex("crag")).toBe(4);
    expect(stageIndex("baron")).toBe(7);
    expect(stageIndex(99)).toBe(7);
    expect(stageIndex("bogus")).toBe(0);

    const r = storyRulesFor("shore");
    expect(r.mode).toBe("story");
    expect(r.stageName).toContain(STAGES[0].name);
    expect(r.goal).toEqual(STAGES[0].goal);
    expect(r.timerSec).toBe(STAGES[0].timerSec);
    expect(r.botCount).toBe(STAGES[0].bots);
    expect(r.goalText).toBe(STAGES[0].goalText);
    expect(describeRules(r)).toContain(String(STAGES[0].goalText));
  });

  it("knockout stage: wins when the human reaches the knockout goal, loses on time", () => {
    const sim = new ArenaSim(seededRandom(21), storyRulesFor(0));
    const h = sim.addHuman("h", "Hero", 0);
    sim.fillFixedBots();
    expect(sim.countBots()).toBe(3);
    for (const p of [...sim.players.values()]) if (p.bot) sim.players.delete(p.id);
    sim.events.length = 0;
    h.score = 2;
    run(sim, 300);
    expect(sim.phase).toBe("playing");
    h.score = 3;
    run(sim, 50);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("knockouts");
    expect(sim.events.some((e) => e.type === "matchEnd" && e.outcome === "win" && e.reason === "knockouts")).toBe(true);

    const late = new ArenaSim(seededRandom(22), { ...storyRulesFor(0), timerSec: 2 });
    late.addHuman("h", "Hero", 0);
    run(late, 2300);
    expect(late.phase).toBe("ended");
    expect(late.result).toBe("lose");
    expect(late.endReason).toBe("timer");
  });

  it("survive stage: wins when the timer ends, loses when the human runs out of lives", () => {
    // Win: no bots left, the clock runs down.
    const win = new ArenaSim(seededRandom(23), { ...storyRulesFor("meadow"), timerSec: 3 });
    const h = win.addHuman("h", "Hero", 0);
    win.fillFixedBots();
    for (const p of [...win.players.values()]) if (p.bot) win.players.delete(p.id);
    h.protectIn = 1e9;
    run(win, 3300, 100);
    expect(win.phase).toBe("ended");
    expect(win.result).toBe("win");
    expect(win.endReason).toBe("timer");

    // Lose: one life, a rival knocks the hero out.
    const lose = new ArenaSim(seededRandom(24), { ...storyRulesFor("meadow"), timerSec: 30 });
    const hero = lose.addHuman("h", "Hero", 0);
    const rival = lose.addHuman("r", "Rival", 1);
    hero.x = 300;
    hero.y = 700;
    rival.x = 300;
    rival.y = 900;
    for (const p of [hero, rival]) {
      p.protectIn = 0;
      p.hp = maxHpForPlayer(p.perk, p.boss);
    }
    expect(hero.livesLeft).toBe(1);
    for (let i = 0; i < 3 && hero.alive; i++) {
      bowShot(lose, "r", -DOWN, 600);
      run(lose, 500);
    }
    expect(hero.alive).toBe(false);
    expect(hero.eliminated).toBe(true);
    expect(lose.phase).toBe("ended");
    expect(lose.result).toBe("lose");
    expect(lose.endReason).toBe("lives");
  });

  it("boss stage: the boss has 300 HP, one life, and beating it clears the stage", () => {
    const rules = storyRulesFor("crag");
    const sim = new ArenaSim(seededRandom(25), rules);
    const h = sim.addHuman("h", "Hero", 0, 0, wrapWeapon("broadsword"), 0);
    sim.fillFixedBots();
    const bots = [...sim.players.values()].filter((p) => p.bot);
    const boss = bots.find((p) => p.boss)!;
    expect(boss).toBeTruthy();
    expect(boss.name).toBe("Captain Crag");
    expect(boss.hp).toBe(300);
    expect(boss.livesLeft).toBe(1);
    expect([...sim.players.values()].filter((p) => p.bot && !p.boss).length).toBe(STAGES[4].bots);

    // Clear the side bots, then knock the boss out in one heavy swing.
    for (const p of bots) if (!p.boss) sim.players.delete(p.id);
    boss.x = 500;
    boss.y = 700;
    boss.hp = 5;
    boss.protectIn = 0;
    boss.stunIn = 1e9;
    h.x = 434;
    h.y = 700;
    h.protectIn = 1e9;
    sim.events.length = 0;
    sim.setHumanInput("h", { aim: 0, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    expect(boss.alive).toBe(false);
    expect(boss.eliminated).toBe(true);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("boss");
    expect(sim.events.some((e) => e.type === "matchEnd" && e.reason === "boss")).toBe(true);

    // The boss does not get back up.
    run(sim, RESPAWN_MS + 2000);
    expect(boss.alive).toBe(false);
  });

  it("boss stage: loses when the timer runs out before the boss is down", () => {
    const sim = new ArenaSim(seededRandom(26), { ...storyRulesFor("crag"), timerSec: 3 });
    const h = sim.addHuman("h", "Hero", 0);
    sim.fillFixedBots();
    h.protectIn = 1e9;
    run(sim, 3300, 100);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("lose");
    expect(sim.endReason).toBe("timer");
  });
});
