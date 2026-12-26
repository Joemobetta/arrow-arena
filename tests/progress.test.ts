// Piece 3 tests: XP curve, levels and skill points, the save round trip, the skill tree rules,
// one node per branch changing the right simulation number, bots keeping their baseline,
// and a levelled human fighting a level 1 bot.
import { afterEach, describe, expect, it } from "vitest";
import { ArenaSim } from "../src/shared/sim";
import { seededRandom } from "../src/render/draw";
import { MAX_HP, SPAWN_PROTECT_MS } from "../src/shared/constants";
import { FULL_DRAW_MS, PLAYER_SPEED } from "../src/shared/constants";
import { maxHpFor, moveSpeedFor, wrapPerk } from "../src/shared/perks";
import { skillOf, wrapSkill } from "../src/shared/skills";
import { wrapWeapon } from "../src/shared/weapons";
import {
  BUFF_MS,
  GUARD_MS,
  GUARD_SHIELD,
  HEAL_AMOUNT,
  POWER_MULT,
  maxHpForPlayer,
  rulesForCustom,
  rulesForPve,
  type MatchRules,
} from "../src/shared/rules";
import {
  BRANCHES,
  EMPTY_BONUS,
  MAX_SKILL_POINTS,
  SKILL_NODES,
  branchNodes,
  canBuyNode,
  nodeRank,
  requirementMet,
  sanitizeNodes,
  skillBonusesFor,
  spentInBranch,
  spentPoints,
  type NodeRanks,
} from "../src/shared/skilltree";
import {
  MAX_LEVEL,
  XP_FINISH,
  XP_KO,
  XP_STORY_WIN,
  addStats,
  addXp,
  freshProgress,
  levelForXp,
  markStageCleared,
  resetSpentNodes,
  sanitizeProgress,
  totalXpForLevel,
  xpForMatch,
  xpForRound,
  xpGain,
  xpProgress,
  xpToNext,
  type Progress,
} from "../src/shared/progress";

import { STAGES } from "../src/shared/story";

const FRAME = 1000 / 60;
const DOWN = Math.PI / 2;
const S1 = STAGES[0].id;
const S2 = STAGES[1].id;

function run(sim: ArenaSim, ms: number, dt = FRAME, onTick?: () => void): void {
  let left = ms;
  while (left > 1e-6) {
    const stepMs = Math.min(dt, left);
    sim.step(stepMs);
    left -= stepMs;
    onTick?.();
  }
}

const NO_SPAWNS = { timerMin: 0, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" as const };

interface DuelOpts {
  wA?: string;
  wB?: string;
  sA?: string;
  nodesA?: NodeRanks;
  nodesB?: NodeRanks;
  rules?: Partial<MatchRules>;
}

/** Two humans on an open lane, no spawn protection, with optional skill tree nodes. */
function duel(opts: DuelOpts = {}) {
  const rules = { ...rulesForCustom(NO_SPAWNS), ...opts.rules };
  const sim = new ArenaSim(seededRandom(42), rules);
  const a = sim.addHuman("a", "Alice", 0, 0, wrapWeapon(opts.wA ?? "peashooter"), wrapSkill(opts.sA ?? "dash"), opts.nodesA ?? {});
  const b = sim.addHuman("b", "Bob", 1, 0, wrapWeapon(opts.wB ?? "peashooter"), wrapSkill("dash"), opts.nodesB ?? {});
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 900;
  for (const p of [a, b]) {
    p.hp = maxHpForPlayer(p.perk, p.boss) + p.bonus.hp;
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

/** Alice fires one pistol shot straight down at Bob and the bullet flies. */
function pistolShot(sim: ArenaSim, id = "a", aim = DOWN, flightMs = 300): void {
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: true });
  sim.step(FRAME);
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: false });
  run(sim, flightMs);
}

/** Knock Alice out with Bob's pistol and return the respawn time that was set. */
function koAlice(sim: ArenaSim, a: ReturnType<ArenaSim["addHuman"]>, b: ReturnType<ArenaSim["addHuman"]>): number {
  a.hp = 1;
  b.y = a.y + 200;
  b.cooldown = 0;
  b.protectIn = 0;
  sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: true });
  sim.step(FRAME);
  sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: false });
  let respawn = 0;
  for (let i = 0; i < 120 && !respawn; i++) {
    sim.step(FRAME);
    if (!a.alive && a.respawnIn > 0) respawn = a.respawnIn;
  }
  return respawn;
}

// ---------------------------------------------------------------- XP curve

describe("XP curve and awards", () => {
  it("has 20 levels and the XP needed for each level grows every time", () => {
    expect(MAX_LEVEL).toBe(20);
    expect(xpToNext(1)).toBe(40);
    for (let lv = 1; lv < MAX_LEVEL - 1; lv++) {
      expect(xpToNext(lv + 1)).toBeGreaterThan(xpToNext(lv));
    }
    // The cap: top level needs no more XP.
    expect(xpToNext(MAX_LEVEL)).toBe(0);
    expect(xpToNext(99)).toBe(0);
    // Total XP to reach the top level: about 7,800, every stage a little longer than the last.
    const total = totalXpForLevel(MAX_LEVEL);
    expect(total).toBeGreaterThan(5000);
    expect(total).toBeLessThan(9000);
    for (let lv = 1; lv <= MAX_LEVEL; lv++) expect(levelForXp(totalXpForLevel(lv))).toBe(lv);
  });

  it("maps XP to a level and XP inside that level", () => {
    expect(levelForXp(-50)).toBe(1);
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(39)).toBe(1);
    expect(levelForXp(40)).toBe(2);
    expect(levelForXp(40 + xpToNext(2) - 1)).toBe(2);
    expect(levelForXp(40 + xpToNext(2))).toBe(3);
    expect(xpProgress(40)).toEqual({ level: 2, into: 0, need: xpToNext(2), maxed: false });
    expect(xpProgress(50).into).toBe(10);
    expect(xpProgress(999999)).toEqual({ level: MAX_LEVEL, into: 0, need: 0, maxed: true });
  });

  it("gives XP in every mode: knockouts, a finished match, and more for a story win", () => {
    // Level 2 comes quickly: two knockouts and a finished round (even without the top score).
    expect(xpForRound(2, false)).toBe(40);
    expect(levelForXp(xpForRound(2, false))).toBe(2);
    expect(xpForRound(0, false)).toBe(XP_FINISH);
    expect(xpForRound(0, true)).toBe(XP_FINISH + 10);
    expect(xpForRound(3, true)).toBe(3 * XP_KO + XP_FINISH + 10);
    expect(xpForRound(-4, false)).toBe(XP_FINISH);

    // Every mode pays for a finished match even with no knockouts.
    for (const mode of ["story", "online", "pve", "custom"] as const) {
      expect(xpForMatch(mode, "lose", 0, "time")).toBe(XP_FINISH);
      expect(xpForMatch(mode, "win", 0, "time")).toBeGreaterThanOrEqual(XP_FINISH);
    }
    // A story stage win pays more than a PvE or custom win, and the boss pays extra.
    const pveWin = xpForMatch("pve", "win", 2, "knockouts");
    const storyWin = xpForMatch("story", "win", 2, "knockouts");
    const bossWin = xpForMatch("story", "win", 2, "boss");
    expect(storyWin).toBe(pveWin + XP_STORY_WIN);
    expect(bossWin).toBe(storyWin + 20);
    expect(xpForMatch("story", "lose", 2, "time")).toBe(2 * XP_KO + XP_FINISH);
  });
});

// ------------------------------------------- levels, points, skill tree rules

describe("levels, skill points and the skill tree rules", () => {
  it("gives one skill point per level and one point per new level in the summary", () => {
    let p = freshProgress();
    expect(p).toMatchObject({ xp: 0, level: 1, points: 0, nodes: {} });
    expect(p.unlockedPerks.length).toBe(6);

    // First level up: 40 XP in one round.
    const first = addXp(p, xpForRound(2, false));
    p = first.progress;
    expect(p.level).toBe(2);
    expect(p.points).toBe(1);
    expect(first.summary).toMatchObject({ gained: 40, oldLevel: 1, level: 2, leveledUp: true, levelsGained: 1, points: 1 });

    // Every further level gives exactly one more point.
    for (let lv = 3; lv <= MAX_LEVEL; lv++) {
      const before = p.level;
      const res = addXp(p, xpToNext(before) - xpProgress(p.xp).into);
      p = res.progress;
      expect(p.level).toBe(lv);
      expect(p.points).toBe(lv - 1);
      expect(res.summary.levelsGained).toBe(1);
    }
    // At the top level XP still counts up in the save but no more levels or points come.
    const capped = addXp(p, 100000);
    expect(capped.progress.level).toBe(MAX_LEVEL);
    expect(capped.progress.points).toBe(MAX_SKILL_POINTS);
    expect(capped.summary.leveledUp).toBe(false);
    expect(capped.summary.maxed).toBe(true);
  });

  it("has four short branches, 3 to 5 nodes each, with prerequisites that point backwards", () => {
    expect(BRANCHES.map((b) => b.key)).toEqual(["offense", "mobility", "survival", "utility"]);
    expect(SKILL_NODES.length).toBe(14);
    const ids = new Set<string>();
    for (const b of BRANCHES) {
      const nodes = branchNodes(b.key);
      expect(nodes.length).toBeGreaterThanOrEqual(3);
      expect(nodes.length).toBeLessThanOrEqual(5);
      // Every branch starts with a node that needs nothing.
      expect(nodes.some((n) => n.requires === null)).toBe(true);
      expect(nodes.filter((n) => n.requires !== null).length).toBeGreaterThanOrEqual(2);
    }
    let needsTwo = 0;
    SKILL_NODES.forEach((n, i) => {
      expect(ids.has(n.id)).toBe(false);
      ids.add(n.id);
      expect(n.maxRank).toBeGreaterThanOrEqual(1);
      expect(n.maxRank).toBeLessThanOrEqual(3);
      expect(n.effect.length).toBeGreaterThan(3);
      expect(n.blurb.length).toBeGreaterThan(5);
      if (n.requires) {
        // The requirement is an earlier node in the same branch.
        const reqIndex = SKILL_NODES.findIndex((x) => x.id === n.requires!.id);
        expect(reqIndex).toBeGreaterThanOrEqual(0);
        expect(reqIndex).toBeLessThan(i);
        expect(SKILL_NODES[reqIndex].branch).toBe(n.branch);
        expect(n.requires.rank).toBeGreaterThanOrEqual(1);
        if (n.requires.rank === 2) needsTwo++;
      }
    });
    expect(needsTwo).toBeGreaterThanOrEqual(1);
  });

  it("cleans node input: clamps ranks, drops unmet prerequisites and unknown nodes, caps the points", () => {
    // Ranks clamp to the node maximum; an unknown node is dropped.
    expect(sanitizeNodes({ tough: 9, bogus: 3 })).toEqual({ tough: 3 });
    // A node without its requirement is dropped, even when points are free.
    expect(sanitizeNodes({ quick: 2, mend: 1 })).toEqual({});
    expect(sanitizeNodes({ sharp: 1, quick: 5 })).toEqual({ sharp: 1, quick: 2 });
    // Requirement with rank 2: Quick Recovery needs two points in Light Feet first.
    expect(sanitizeNodes({ fleet: 1, revive: 2 })).toEqual({ fleet: 1 });
    expect(sanitizeNodes({ fleet: 2, revive: 2 })).toEqual({ fleet: 2, revive: 2 });
    // Dependants are kept when the points run out before them.
    // With 8 points: fleet 3, dash 2, revive 2 use 7, and the last point goes to guard (rank 1 of 2).
    expect(sanitizeNodes({ fleet: 3, dash: 2, revive: 2, guard: 2 }, 8)).toEqual({ fleet: 3, dash: 2, revive: 2, guard: 1 });
    // The cap: never more than the available points, never more than 19.
    expect(spentPoints(sanitizeNodes({ sharp: 3, quick: 2, draw: 2, heavy: 2, fleet: 3, dash: 2, revive: 2, guard: 2, tough: 3, mend: 2, bubble: 2, greed: 2, linger: 2, scholar: 2 }))).toBe(MAX_SKILL_POINTS);
    expect(spentPoints(sanitizeNodes({ fleet: 3, dash: 2 }, 2))).toBe(2);
    expect(sanitizeNodes({ fleet: 3, dash: 2 }, 2)).toEqual({ fleet: 2 });
    expect(sanitizeNodes({ fleet: 3 }, 0)).toEqual({});
    // Bad input gives an empty tree.
    for (const bad of [null, undefined, 5, "sharp", {}, [], { sharp: -2 }, { sharp: "x" }]) {
      expect(spentPoints(sanitizeNodes(bad))).toBe(0);
    }
    // A list of ids works too (one rank per entry).
    expect(sanitizeNodes(["tough", "tough", "mend"])).toEqual({ tough: 2, mend: 1 });
  });

  it("buys nodes only with free points, under the rank cap and with the requirement met", () => {
    const ranks: NodeRanks = { fleet: 1 };
    expect(canBuyNode("fleet", ranks, 1)).toBe(true);
    expect(canBuyNode("fleet", ranks, 0)).toBe(false);
    expect(canBuyNode("dash", ranks, 1)).toBe(true);
    expect(canBuyNode("revive", ranks, 1)).toBe(false); // needs fleet 2
    expect(canBuyNode("nope", ranks, 5)).toBe(false);
    expect(canBuyNode("tough", { tough: 3 }, 5)).toBe(false); // maxed
    expect(nodeRank({ tough: 2 }, "tough")).toBe(2);
    expect(spentInBranch({ sharp: 2, quick: 1, fleet: 3 }, "offense")).toBe(3);
    expect(requirementMet(SKILL_NODES[0], {})).toBe(true);
    expect(skillBonusesFor({})).toEqual(EMPTY_BONUS);
  });

  it("Fast Learner raises the XP gain and resetSpentNodes refunds every point", () => {
    expect(skillBonusesFor({ greed: 1, scholar: 2 }).xp).toBeCloseTo(1.2, 5);
    expect(xpGain(20, {})).toBe(20);
    expect(xpGain(20, { greed: 1, scholar: 2 })).toBe(24);
    expect(xpGain(0, { greed: 1, scholar: 2 })).toBe(0);

    let p = freshProgress();
    p = addXp(p, totalXpForLevel(4)).progress;
    expect(p.level).toBe(4);
    expect(p.points).toBe(3);
    p = sanitizeProgress({ ...p, nodes: { sharp: 1, quick: 2 } });
    expect(p.points).toBe(0);
    expect(p.level).toBe(4);
    p = resetSpentNodes(p);
    expect(p.nodes).toEqual({});
    expect(p.points).toBe(3);
    expect(p.level).toBe(4);
    expect(p.xp).toBe(totalXpForLevel(4));
  });

  it("cleans a tampered save: level and points always agree with XP and spent nodes", () => {
    // A level 1 player with nodes and huge points: nodes are cut to 0 and points to 0.
    const cheat = sanitizeProgress({ xp: 0, level: 20, points: 19, nodes: { sharp: 3, tough: 3 } });
    expect(cheat.level).toBe(1);
    expect(cheat.points).toBe(0);
    expect(cheat.nodes).toEqual({});
    expect(cheat.unlockedPerks.length).toBe(6);
    expect(cheat.storyCleared).toEqual([]);
    expect(cheat.stats).toEqual({ knockouts: 0, wins: 0, matches: 0, bestStage: 0 });

    // A level 3 player (2 points) cannot hold 5 spent points: only the first 2 points stay.
    const p = sanitizeProgress({ xp: totalXpForLevel(3), nodes: { fleet: 3, dash: 2 } });
    expect(p.level).toBe(3);
    expect(spentPoints(p.nodes)).toBe(2);
    expect(p.points).toBe(0);

    // Junk values fall back to safe numbers.
    const junk = sanitizeProgress({
      xp: -500,
      nodes: "nope",
      unlockedPerks: [1, 1, 99, -2, "x"],
      storyCleared: ["nope", S1, S1],
      stats: { knockouts: -3, wins: "many", matches: 4.7, bestStage: 99 },
    });
    expect(junk.xp).toBe(0);
    expect(junk.level).toBe(1);
    expect(junk.nodes).toEqual({});
    expect(junk.unlockedPerks).toEqual([1]);
    expect(junk.storyCleared).toEqual([S1]);
    expect(junk.stats).toEqual({ knockouts: 0, wins: 0, matches: 4, bestStage: STAGES.length });
    expect(sanitizeProgress(null)).toEqual(freshProgress());
  });

  it("records stats and cleared story stages", () => {
    let p = freshProgress();
    p = addStats(p, { knockouts: 3, won: false });
    p = addStats(p, { knockouts: 2, won: true });
    expect(p.stats).toEqual({ knockouts: 5, wins: 1, matches: 2, bestStage: 0 });
    p = markStageCleared(p, 0);
    p = markStageCleared(p, 0);
    expect(p.storyCleared.length).toBe(1);
    expect(p.stats.bestStage).toBe(1);
    p = markStageCleared(p, 2);
    expect(p.storyCleared.length).toBe(2);
    expect(p.stats.bestStage).toBe(3);
    // A cleared stage does not cost XP or points.
    expect(p.xp).toBe(0);
    expect(p.points).toBe(0);
  });
});

// ----------------------------------------------------------- save round trip

describe("save round trip (localStorage)", () => {
  const mem = new Map<string, string>();
  const fakeStorage = {
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    setItem: (k: string, v: string) => void mem.set(k, String(v)),
    removeItem: (k: string) => void mem.delete(k),
    clear: () => mem.clear(),
  };

  afterEach(() => {
    mem.clear();
  });

  it("saves, reloads and keeps level, XP, skill points, nodes, perks, story progress and stats", async () => {
    (globalThis as any).localStorage = fakeStorage;
    const save = await import("../src/save");

    // Start with no save at all.
    expect(save.loadProgress()).toEqual(freshProgress());

    // Play: two rounds (40 XP -> level 2, 1 point), clear story stage 1, spend the point.
    let p: Progress = freshProgress();
    p = addXp(p, xpForRound(2, false)).progress;
    p = addStats(p, { knockouts: 2, won: false });
    p = markStageCleared(p, 0);
    p = sanitizeProgress({ ...p, nodes: { sharp: 1 } });
    expect(p).toMatchObject({ level: 2, points: 0, nodes: { sharp: 1 }, storyCleared: [S1] });
    save.saveProgress(p);
    expect(mem.has(save.SAVE_KEY)).toBe(true);

    // Reload: a fresh load reads the same record back.
    const reloaded = save.loadProgress();
    expect(reloaded).toEqual(p);
    expect(reloaded.level).toBe(2);
    expect(reloaded.points).toBe(0);
    expect(reloaded.nodes.sharp).toBe(1);
    expect(reloaded.storyCleared).toEqual([S1]);
    expect(reloaded.unlockedPerks.length).toBe(6);
    expect(reloaded.stats).toMatchObject({ knockouts: 2, matches: 1, bestStage: 1 });

    // Earn another level, spend the new point on top of the old one, save and reload again.
    let next = addXp(reloaded, totalXpForLevel(3) - reloaded.xp).progress;
    expect(next.level).toBe(3);
    expect(next.points).toBe(1);
    next = sanitizeProgress({ ...next, nodes: { ...next.nodes, quick: 1 } });
    save.saveProgress(next);
    const again = save.loadProgress();
    expect(again.level).toBe(3);
    expect(again.points).toBe(0);
    expect(again.nodes).toEqual({ sharp: 1, quick: 1 });

    // Reset points refunds both, the reload keeps the refund.
    save.saveProgress(resetSpentNodes(again));
    const refunded = save.loadProgress();
    expect(refunded.points).toBe(2);
    expect(refunded.nodes).toEqual({});
    expect(refunded.level).toBe(3);

    // Reset progress wipes everything back to a new player.
    const fresh = save.clearProgress();
    expect(fresh).toEqual(freshProgress());
    expect(save.loadProgress()).toEqual(freshProgress());
    expect(mem.has(save.SAVE_KEY)).toBe(true);
  });

  it("migrates the piece 2 story save once and survives a broken save", async () => {
    (globalThis as any).localStorage = fakeStorage;
    const save = await import("../src/save");
    mem.clear();

    mem.set("arrow-arena-story", JSON.stringify({ cleared: [S1, S2, "nope"] }));
    const migrated = save.loadProgress();
    expect(migrated.storyCleared).toEqual([S1, S2]);
    expect(migrated.stats.bestStage).toBe(2);
    expect(migrated.level).toBe(1);
    expect(mem.has(save.SAVE_KEY)).toBe(true);

    // A broken save falls back to a fresh record (the legacy key stays ignored once the save exists).
    mem.set(save.SAVE_KEY, "{not json");
    expect(save.loadProgress()).toEqual(freshProgress());
  });
});

// ----------------------------------------------- skill nodes in the simulation

describe("one skill node per branch changes the right number", () => {
  it("Offense - Sharpened Tips raises shot damage", () => {
    const plain = duel();
    pistolShot(plain.sim);
    expect(plain.b.hp).toBeCloseTo(100 - 13, 1);

    const { sim, b } = duel({ nodesA: { sharp: 2 } });
    pistolShot(sim);
    expect(b.hp).toBeCloseTo(100 - 13 * 1.12, 1);
    expect(maxHpForPlayer(0)).toBe(MAX_HP);
  });

  it("Offense - Quick Hands shortens the attack cooldown", () => {
    const plain = duel();
    plain.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    plain.sim.step(FRAME);
    plain.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    expect(plain.a.cooldown).toBeCloseTo(230, 0);

    const { sim, a } = duel({ nodesA: { sharp: 1, quick: 2 } });
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    expect(a.cooldown).toBeCloseTo(230 * 0.86, 1);
  });

  it("Offense - Steady Draw makes a bow reach full draw sooner", () => {
    const plain = duel({ wA: "recurve" });
    plain.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(plain.sim, 700);
    expect(plain.a.charge).toBeCloseTo(700 / FULL_DRAW_MS, 2);

    const { sim, a } = duel({ wA: "recurve", nodesA: { sharp: 1, quick: 1, draw: 2 } });
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, 700);
    // 850 ms * 0.76 = 646 ms: full draw after 700 ms.
    expect(a.charge).toBe(1);
  });

  it("Offense - Heavy Hitter raises melee and blast damage", () => {
    // Melee: Broadsword, base 9, +6% Sharpened Tips, +24% Heavy Hitter (rank 2).
    const close = (nodesA: NodeRanks) =>
      duel({ wA: "broadsword", nodesA, wB: "peashooter" });
    const plain = close({});
    plain.b.y = plain.a.y + 80;
    plain.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    plain.sim.step(FRAME);
    expect(100 - plain.b.hp).toBeCloseTo(9, 1);

    const heavy = close({ sharp: 1, quick: 1, draw: 1, heavy: 2 });
    heavy.b.y = heavy.a.y + 80;
    heavy.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    heavy.sim.step(FRAME);
    expect(100 - heavy.b.hp).toBeCloseTo(9 * 1.06 * 1.24, 1);

    // Blast: a Bazooka rocket that bursts next to Bob hurts more with Heavy Hitter.
    const blast = (nodesA: NodeRanks) => {
      const d = duel({ wA: "bazooka", nodesA });
      d.b.y = d.a.y + 260;
      d.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
      d.sim.step(FRAME);
      d.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
      run(d.sim, 700);
      return 100 - d.b.hp;
    };
    const blastPlain = blast({});
    const blastHeavy = blast({ sharp: 1, quick: 1, draw: 1, heavy: 2 });
    expect(blastPlain).toBeGreaterThan(0);
    expect(blastHeavy).toBeGreaterThan(blastPlain);
  });

  it("Mobility - Light Feet raises move speed", () => {
    const plain = duel();
    plain.a.x = 300;
    plain.sim.setHumanInput("a", { aim: 0, mx: 0, my: 1, draw: false });
    run(plain.sim, 500);
    const baseSpeed = PLAYER_SPEED * moveSpeedFor(0);
    expect(plain.a.y - 700).toBeCloseTo(baseSpeed * 0.5, 0);

    const { sim, a } = duel({ nodesA: { fleet: 2 } });
    a.x = 300;
    sim.setHumanInput("a", { aim: 0, mx: 0, my: 1, draw: false });
    run(sim, 500);
    expect(a.y - 700).toBeCloseTo(baseSpeed * 1.1 * 0.5, 0);
  });

  it("Mobility - Swift Dash shortens the Dash cooldown only", () => {
    const plain = duel({ sA: "dash" });
    plain.sim.setHumanInput("a", { skillSeq: 1 });
    plain.sim.step(FRAME);
    expect(plain.a.skillCooldown).toBeCloseTo(4500, -1);

    const { sim, a } = duel({ sA: "dash", nodesA: { fleet: 1, dash: 2 } });
    sim.setHumanInput("a", { skillSeq: 1 });
    sim.step(FRAME);
    expect(a.skillCooldown).toBeCloseTo(4500 * 0.76, 0);

    // Other skills keep their own cooldown.
    const shield = duel({ sA: "shield", nodesA: { fleet: 1, dash: 2 } });
    shield.sim.setHumanInput("a", { skillSeq: 1 });
    shield.sim.step(FRAME);
    expect(shield.a.skillCooldown).toBeCloseTo(12000, 0);
  });

  it("Mobility - Quick Recovery shortens the respawn time", () => {
    const plain = duel();
    expect(koAlice(plain.sim, plain.a, plain.b)).toBeCloseTo(3500, -2);

    const { sim, a, b } = duel({ nodesA: { fleet: 2, revive: 2 } });
    expect(koAlice(sim, a, b)).toBeCloseTo(3500 * 0.76, -2);
  });

  it("Mobility - Ready Guard lengthens spawn protection after a respawn", () => {
    const plain = duel();
    koAlice(plain.sim, plain.a, plain.b);
    run(plain.sim, 3500 + 50);
    expect(plain.a.alive).toBe(true);
    expect(plain.a.protectIn).toBeLessThanOrEqual(SPAWN_PROTECT_MS);
    expect(plain.a.protectIn).toBeGreaterThan(SPAWN_PROTECT_MS - 150);

    const { sim, a, b } = duel({ nodesA: { fleet: 2, revive: 1, guard: 2 } });
    const respawn = koAlice(sim, a, b);
    run(sim, respawn + 40);
    expect(a.alive).toBe(true);
    expect(a.protectIn).toBeGreaterThan(SPAWN_PROTECT_MS + 800 - 120);
    expect(a.protectIn).toBeLessThanOrEqual(SPAWN_PROTECT_MS + 800);
  });

  it("Survivability - Thick Skin raises max HP", () => {
    const plain = duel();
    expect(plain.a.hp).toBe(100);

    const { sim, a, b } = duel({ nodesA: { tough: 2 } });
    expect(a.hp).toBe(116);
    expect(a.bonus.hp).toBe(16);
    expect(b.hp).toBe(100);
    // A health pack at full HP (116) is skipped; at 100 HP it tops up to max 116.
    a.hp = 116;
    sim.pickups.set(800, { id: 800, kind: "health", buff: "power", x: a.x, y: a.y, ttl: 5000 });
    run(sim, FRAME);
    expect(a.hp).toBe(116);
    expect(sim.pickups.has(800)).toBe(true);
    a.hp = 100;
    run(sim, FRAME);
    expect(a.hp).toBe(116);
    expect(sim.pickups.has(800)).toBe(false);
  });

  it("Survivability - Better Mend heals more; Sturdy Bubble shields more", () => {
    const healPlain = duel({ sA: "heal" });
    healPlain.a.hp = 10;
    healPlain.sim.setHumanInput("a", { skillSeq: 1 });
    healPlain.sim.step(FRAME);
    expect(healPlain.a.hp).toBe(10 + 45);

    const healNode = duel({ sA: "heal", nodesA: { tough: 1, mend: 2 } });
    healNode.a.hp = 10;
    healNode.sim.setHumanInput("a", { skillSeq: 1 });
    healNode.sim.step(FRAME);
    expect(healNode.a.hp).toBeCloseTo(10 + 45 * 1.3, 5);

    const shieldPlain = duel({ sA: "shield" });
    shieldPlain.sim.setHumanInput("a", { skillSeq: 1 });
    shieldPlain.sim.step(FRAME);
    expect(shieldPlain.a.shieldHp).toBe(skillOf(wrapSkill("shield")).shieldHp);

    const shieldNode = duel({ sA: "shield", nodesA: { tough: 2, bubble: 2 } });
    shieldNode.sim.setHumanInput("a", { skillSeq: 1 });
    shieldNode.sim.step(FRAME);
    expect(shieldNode.a.shieldHp).toBeCloseTo(60 * 1.24, 5);
  });

  it("Utility - Strong Pick-ups raises pick-up strength", () => {
    // Power buff: 13 * (1 + 0.35 * 1.2) = 18.46 damage per shot.
    const power = duel({ nodesA: { greed: 2 } });
    power.sim.pickups.set(900, { id: 900, kind: "item", buff: "power", x: power.a.x, y: power.a.y, ttl: 5000 });
    run(power.sim, FRAME);
    expect(power.a.powerIn).toBeGreaterThan(BUFF_MS - 100);
    pistolShot(power.sim);
    expect(power.b.hp).toBeCloseTo(100 - 13 * (1 + (POWER_MULT - 1) * 1.2), 1);

    // Health pack heals 35 * 1.2 = 42.
    const health = duel({ nodesA: { greed: 2 } });
    health.a.hp = 10;
    health.sim.pickups.set(901, { id: 901, kind: "health", buff: "power", x: health.a.x, y: health.a.y, ttl: 5000 });
    run(health.sim, FRAME);
    expect(health.a.hp).toBeCloseTo(10 + HEAL_AMOUNT * 1.2, 5);

    // Guard bubble: 40 * 1.2 = 48 shield points.
    const guard = duel({ nodesA: { greed: 2 } });
    guard.sim.pickups.set(902, { id: 902, kind: "item", buff: "guard", x: guard.a.x, y: guard.a.y, ttl: 5000 });
    run(guard.sim, FRAME);
    expect(guard.a.shieldHp).toBeCloseTo(GUARD_SHIELD * 1.2, 5);
  });

  it("Utility - Long Buffs makes buffs last 15% longer per rank", () => {
    const { sim, a } = duel({ nodesA: { greed: 1, linger: 2 } });
    sim.pickups.set(903, { id: 903, kind: "item", buff: "rapid", x: a.x, y: a.y, ttl: 5000 });
    sim.step(FRAME);
    expect(a.rapidIn).toBeGreaterThan(BUFF_MS * 1.3 - 50);
    expect(a.rapidIn).toBeLessThanOrEqual(BUFF_MS * 1.3);

    sim.pickups.set(904, { id: 904, kind: "item", buff: "guard", x: a.x, y: a.y, ttl: 5000 });
    sim.step(FRAME);
    expect(a.shieldIn).toBeGreaterThan(GUARD_MS * 1.3 - 50);
    expect(a.shieldIn).toBeLessThanOrEqual(GUARD_MS * 1.3);
  });

  it("Utility - Fast Learner gives no match stat but raises the XP the save adds", () => {
    // The node does not touch the simulation numbers; it multiplies the XP award on the save side.
    const { sim, a } = duel({ nodesA: { greed: 1, scholar: 2 } });
    expect(a.bonus.xp).toBeCloseTo(1.2, 5);
    expect(a.bonus.damage).toBe(1);
    expect(a.bonus.hp).toBe(0);
    const sim2 = new ArenaSim(seededRandom(1), rulesForCustom({ ...NO_SPAWNS, timerMin: 1, botCount: 0 }));
    sim2.addHuman("h", "Hero", 0, 0, 0, 0, { greed: 1, scholar: 2 });
    run(sim2, 61000);
    const end = sim2.events.find((e) => e.type === "matchEnd");
    expect(end && end.type === "matchEnd" ? end.ranking[0].xp : 0).toBe(XP_FINISH);
    expect(xpGain(XP_FINISH, { greed: 1, scholar: 2 })).toBe(24);
  });
});

// ------------------------------------------- bots, levelled fighter, result XP

describe("bots keep their baseline and a levelled fighter beats a level 1 bot", () => {
  it("bots have no nodes and keep baseline HP and damage", () => {
    const sim = new ArenaSim(seededRandom(3), rulesForPve({ difficulty: "easy", botCount: 2 }));
    sim.addHuman("h", "Hero", 0, wrapPerk(0), 0, 0, { sharp: 3, tough: 3, quick: 2, fleet: 2 });
    for (const p of sim.players.values()) {
      if (!p.bot) continue;
      expect(p.nodes).toEqual({});
      expect(p.bonus).toEqual(EMPTY_BONUS);
      expect(p.hp).toBe(maxHpForPlayer(p.perk, p.boss));
    }
  });

  it("a levelled human fights a level 1 bot: better numbers, and wins the exchange", () => {
    const rules = rulesForCustom({ timerMin: 1, lives: 1, spawnItems: false, spawnHealth: false, botCount: 1, difficulty: "easy" });
    const sim = new ArenaSim(seededRandom(11), rules);
    const nodes: NodeRanks = { sharp: 3, tough: 3 };
    const h = sim.addHuman("h", "Hero", 0, wrapPerk(0), wrapWeapon("peashooter"), wrapSkill("dash"), nodes);
    const bot = sim.addBot({ weapon: wrapWeapon("peashooter") })!;
    expect(sim.players.size).toBe(2);

    // The levelled fighter: 124 max HP and +18% damage. The bot: level 1 baseline (100 HP, +0%).
    expect(h.hp).toBe(100 + 24);
    expect(h.bonus.damage).toBeCloseTo(1.18, 5);
    expect(bot.nodes).toEqual({});
    expect(bot.bonus).toEqual(EMPTY_BONUS);
    // The bot is a plain level 1 fighter: its own perk's HP, no node bonus.
    expect(bot.hp).toBe(maxHpForPlayer(bot.perk, bot.boss));
    expect(bot.hp).toBe(maxHpFor(bot.perk));

    // Put them on the open lane, no spawn protection.
    h.x = 300;
    h.y = 700;
    h.aim = DOWN;
    bot.x = 300;
    bot.y = 900;
    bot.aim = -DOWN;
    h.protectIn = 0;
    bot.protectIn = 0;
    h.cooldown = 0;
    bot.cooldown = 0;
    sim.events.length = 0;

    const heroMax = h.hp;
    const botMax = bot.hp;
    let botHit = 0;
    let heroHit = 0;
    for (let i = 0; i < 1500; i++) {
      // The human tracks the bot with the pistol held down.
      const aim = Math.atan2(bot.y - h.y, bot.x - h.x);
      sim.setHumanInput("h", { aim, mx: 0, my: 0, draw: true });
      sim.step(FRAME);
      if (!botHit && bot.hp < botMax && bot.alive) botHit = botMax - bot.hp;
      if (!heroHit && h.hp < heroMax && h.alive) heroHit = heroMax - h.hp;
      if (!bot.alive || !h.alive) break;
    }

    // The levelled fighter's first hit is 13 * 1.18 = 15.34; the bot's is the plain 13.
    expect(botHit).toBeCloseTo(13 * 1.18, 1);
    expect(heroHit).toBeCloseTo(13, 1);
    // The levelled fighter knocks the level 1 bot out first.
    expect(bot.alive).toBe(false);
    expect(h.alive).toBe(true);

    // The match result is where the XP comes from: the bot row pays 0, the human row pays for the KO.
    const end = [...sim.events].reverse().find((e) => e.type === "matchEnd");
    if (end && end.type === "matchEnd") {
      const heroRow = end.ranking.find((r) => r.id === "h")!;
      const botRow = end.ranking.find((r) => r.id === bot.id)!;
      expect(heroRow.xp).toBeGreaterThanOrEqual(XP_KO);
      expect(heroRow.xp).toBe(xpForMatch("custom", end.outcome, heroRow.score, end.reason));
      expect(botRow.xp).toBe(0);
    } else {
      // With 1 life each the knockout ends the match; if the clock ran first the test above failed.
      throw new Error("match did not end after the knockout");
    }
  });

  it("puts XP on the human result rows for Online rounds and for a finished match", () => {
    // Online: round XP per human row, bots pay 0.
    const online = new ArenaSim(seededRandom(5));
    expect(online.rules.mode).toBe("online");
    online.addHuman("h", "Hero", 0);
    online.addHuman("r", "Rival", 1);
    // Run past the base round length so the round ends by the clock.
    run(online, 120100, 100);
    const roundEnd = online.events.find((e) => e.type === "roundEnd");
    expect(roundEnd).toBeDefined();
    if (roundEnd && roundEnd.type === "roundEnd") {
      const top = Math.max(...roundEnd.ranking.map((r) => r.score));
      for (const row of roundEnd.ranking) {
        if (row.bot) expect(row.xp).toBe(0);
        else expect(row.xp).toBe(xpForRound(row.score, top > 0 && row.score === top));
      }
      expect(roundEnd.ranking.some((r) => !r.bot && r.xp >= XP_FINISH)).toBe(true);
    }

    // Custom match with no bots: a finished match pays XP even with no knockouts.
    const solo = new ArenaSim(seededRandom(6), rulesForCustom({ ...NO_SPAWNS, timerMin: 1 }));
    solo.addHuman("h", "Hero", 0, 0, 0, 0, { sharp: 1 });
    run(solo, 61000, 100);
    const matchEnd = solo.events.find((e) => e.type === "matchEnd");
    expect(matchEnd).toBeDefined();
    if (matchEnd && matchEnd.type === "matchEnd") {
      expect(matchEnd.ranking[0].xp).toBe(XP_FINISH);
      expect(matchEnd.ranking[0].xp).toBe(xpForMatch("custom", matchEnd.outcome, 0, matchEnd.reason));
    }
  });
});
