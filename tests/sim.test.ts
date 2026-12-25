import { describe, expect, it } from "vitest";
import { ArenaSim } from "../src/shared/sim";
import {
  ARROW_COOLDOWN_MS,
  FULL_DRAW_MS,
  INTERMISSION_MS,
  MAX_DAMAGE,
  MAX_HP,
  MIN_DRAW_CHARGE,
  RESPAWN_MS,
  ROUND_MS,
  SPAWN_PROTECT_MS,
  STICK_MS,
  TARGET_PARTICIPANTS,
  damageForCharge,
  desiredBotCount,
} from "../src/shared/constants";
import { seededRandom } from "../src/render/draw";

const FRAME = 1000 / 60;

/** Step the simulation in fixed frames. */
function run(sim: ArenaSim, ms: number, dt = FRAME, onTick?: () => void): void {
  let left = ms;
  while (left > 1e-6) {
    const stepMs = Math.min(dt, left);
    sim.step(stepMs);
    left -= stepMs;
    onTick?.();
  }
}

function freshDuel(): { sim: ArenaSim; a: ReturnType<ArenaSim["addHuman"]>; b: ReturnType<ArenaSim["addHuman"]> } {
  const sim = new ArenaSim(seededRandom(42));
  const a = sim.addHuman("a", "Alice", 0);
  const b = sim.addHuman("b", "Bob", 1);
  // Open lane: no walls or rocks between (300, 700) and (300, 900).
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 900;
  for (const p of [a, b]) {
    p.hp = MAX_HP;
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

/** Hold the bow for holdMs, release, then let the arrow fly for flightMs. */
function shoot(sim: ArenaSim, id: string, aim: number, holdMs = 1000, flightMs = 500): void {
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: true });
  run(sim, holdMs);
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: false });
  sim.step(FRAME); // release step fires the arrow
  run(sim, flightMs);
}

const DOWN = Math.PI / 2; // toward +y, from Alice at y=700 to Bob at y=900
const UP = -Math.PI / 2;

describe("bow damage rules", () => {
  it("100 HP and 3 full-draw hits knock out an archer", () => {
    expect(MAX_HP).toBe(100);
    expect(damageForCharge(1)).toBe(MAX_DAMAGE);
    expect(MAX_DAMAGE * 2).toBeLessThan(MAX_HP);
    expect(MAX_DAMAGE * 3).toBeGreaterThanOrEqual(MAX_HP);
  });

  it("a full draw deals 34 damage and the arrow takes time to arrive", () => {
    const { sim, a, b } = freshDuel();
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, 1000);
    expect(a.drawing).toBe(true);
    expect(a.charge).toBe(1);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    sim.step(FRAME);

    // Arrow is in flight, the victim is still at 100 HP one frame after the shot.
    expect(sim.arrows.size).toBe(1);
    expect(b.hp).toBe(100);
    const shot = sim.events.find((e) => e.type === "shot");
    expect(shot).toBeTruthy();

    // It hits after a short flight.
    run(sim, 350);
    expect(b.hp).toBe(MAX_HP - MAX_DAMAGE);
    expect(b.hp).toBe(66);
    expect(sim.arrows.size).toBe(0);
    const hit = sim.events.find((e) => e.type === "hit");
    expect(hit).toMatchObject({ shooter: "a", victim: "b", damage: 34, ko: false });

    // Cooldown is active right after the shot.
    expect(a.cooldown).toBeGreaterThan(0);
    expect(ARROW_COOLDOWN_MS).toBeGreaterThan(0);
  });

  it("three full-draw hits knock Bob out, score a knockout and respawn Bob with protection", () => {
    const { sim, a, b } = freshDuel();
    shoot(sim, "a", DOWN);
    expect(b.hp).toBe(66);
    run(sim, 600);
    shoot(sim, "a", DOWN);
    expect(b.hp).toBe(32);
    expect(b.alive).toBe(true);
    run(sim, 600);
    shoot(sim, "a", DOWN);

    expect(b.hp).toBe(0);
    expect(b.alive).toBe(false);
    expect(b.respawnIn).toBeGreaterThan(0);
    expect(a.score).toBe(1);
    const ko = sim.events.find((e) => e.type === "hit" && e.ko);
    expect(ko).toMatchObject({ shooter: "a", victim: "b", ko: true });

    // Still down before the respawn timer ends.
    run(sim, RESPAWN_MS - 500);
    expect(b.alive).toBe(false);

    // Back on their feet with full HP and spawn protection.
    run(sim, 900);
    expect(b.alive).toBe(true);
    expect(b.hp).toBe(MAX_HP);
    expect(b.protectIn).toBeGreaterThan(0);
    expect(b.protectIn).toBeLessThanOrEqual(SPAWN_PROTECT_MS);
    expect(sim.events.some((e) => e.type === "respawn" && e.id === "b")).toBe(true);
  });

  it("a short tap does not fire at all", () => {
    const { sim, b } = freshDuel();
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, MIN_DRAW_CHARGE * FULL_DRAW_MS * 0.6);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    run(sim, 600);
    expect(sim.arrows.size).toBe(0);
    expect(b.hp).toBe(MAX_HP);
    expect(sim.events.some((e) => e.type === "shot")).toBe(false);
  });

  it("a half draw flies slower and deals less damage than a full draw", () => {
    const { sim, b } = freshDuel();
    const hold = 300;
    shoot(sim, "a", DOWN, hold, 700);
    const expected = damageForCharge(hold / FULL_DRAW_MS);
    expect(expected).toBeLessThan(MAX_DAMAGE);
    expect(b.hp).toBe(MAX_HP - expected);
    const shot = sim.events.find((e) => e.type === "shot");
    expect(shot && shot.type === "shot" ? shot.charge : 0).toBeCloseTo(hold / FULL_DRAW_MS, 1);
  });

  it("arrows do not hit a player who is still under spawn protection", () => {
    const { sim, b } = freshDuel();
    b.protectIn = SPAWN_PROTECT_MS;
    shoot(sim, "a", DOWN, 1000, 700);
    expect(b.hp).toBe(MAX_HP);
    expect(b.alive).toBe(true);
  });

  it("an arrow cannot hit its owner", () => {
    const { sim, a } = freshDuel();
    // Alice aims straight down, walks into her own arrow lane is not possible; instead aim up
    // so nothing is in the way, and check Alice's HP never drops from her own shot.
    shoot(sim, "a", UP, 1000, 800);
    expect(a.hp).toBe(MAX_HP);
  });
});

describe("walls and arrows", () => {
  it("an arrow sticks into a wall and disappears after a short while", () => {
    const { sim } = freshDuel();
    // Alice at (300, 700) firing up: the wall at x 300..356, y 220..410 is in the way.
    sim.setHumanInput("a", { aim: UP, mx: 0, my: 0, draw: true });
    run(sim, 1000);
    sim.setHumanInput("a", { aim: UP, mx: 0, my: 0, draw: false });
    sim.step(FRAME);
    expect(sim.arrows.size).toBe(1);
    run(sim, 500);

    const stuck = [...sim.arrows.values()][0];
    expect(stuck).toBeTruthy();
    expect(stuck.stuck).toBe(true);
    expect(stuck.y).toBeGreaterThan(405);
    expect(stuck.y).toBeLessThan(425);
    expect(sim.events.some((e) => e.type === "thud")).toBe(true);

    // Sticks for a few seconds, then is removed.
    run(sim, STICK_MS - 600);
    expect(sim.arrows.size).toBe(1);
    run(sim, 900);
    expect(sim.arrows.size).toBe(0);
  });

  it("players cannot walk through walls", () => {
    const { sim, a } = freshDuel();
    // Walk up into the wall at y 410..600 for three seconds.
    sim.setHumanInput("a", { aim: UP, mx: 0, my: -1, draw: false });
    run(sim, 2000);
    expect(a.y).toBeGreaterThanOrEqual(410 - 0.01);
    expect(a.y).toBeLessThan(440);
  });
});

describe("rounds and scores", () => {
  it("ends the round after the round time, posts the ranking, then starts a fresh round", () => {
    const sim = new ArenaSim(seededRandom(7));
    const a = sim.addHuman("a", "Alice", 0);
    const b = sim.addHuman("b", "Bob", 1);
    expect(sim.round).toBe(1);
    expect(sim.phase).toBe("playing");
    a.score = 3;
    b.score = 1;
    sim.events.length = 0;

    // Almost at the end: still playing.
    run(sim, ROUND_MS - 1000, 100);
    expect(sim.phase).toBe("playing");
    run(sim, 1100, 100);
    expect(sim.phase).toBe("intermission");
    const end = sim.events.find((e) => e.type === "roundEnd");
    expect(end).toBeTruthy();
    if (end && end.type === "roundEnd") {
      expect(end.round).toBe(1);
      expect(end.winnerIds).toEqual(["a"]);
      expect(end.ranking.map((r) => r.name)).toEqual(["Alice", "Bob"]);
      expect(end.ranking[0].score).toBe(3);
    }
    // Intermission freezes shooting.
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, 1000, 100);
    expect(sim.arrows.size).toBe(0);

    // Intermission over: new round, scores reset, full HP.
    sim.events.length = 0;
    run(sim, INTERMISSION_MS - 900, 100);
    expect(sim.phase).toBe("playing");
    expect(sim.round).toBe(2);
    expect(a.score).toBe(0);
    expect(b.score).toBe(0);
    expect(a.hp).toBe(MAX_HP);
    expect(b.hp).toBe(MAX_HP);
    expect(a.alive).toBe(true);
    expect(sim.events.some((e) => e.type === "roundStart" && e.round === 2)).toBe(true);
  });

  it("a round with no knockouts has no winner", () => {
    const sim = new ArenaSim(seededRandom(3));
    sim.addHuman("a", "Alice", 0);
    run(sim, ROUND_MS + 200, 100);
    const end = sim.events.find((e) => e.type === "roundEnd");
    expect(end && end.type === "roundEnd" ? end.winnerIds : null).toEqual([]);
  });
});

describe("bot fill", () => {
  it("keeps 4 to 6 bots so a solo player always has 4 to 6 opponents", () => {
    const sim = new ArenaSim(seededRandom(11));
    sim.balanceBots();
    expect(sim.countBots()).toBe(TARGET_PARTICIPANTS); // solo player gets 5 bots
    expect(sim.countBots()).toBeGreaterThanOrEqual(4);
    expect(sim.countBots()).toBeLessThanOrEqual(6);
    expect(desiredBotCount(0)).toBe(6);

    for (let humans = 1; humans <= 6; humans++) {
      sim.addHuman(`h${humans}`, `Human ${humans}`, humans);
      sim.balanceBots();
      expect(sim.countBots()).toBeGreaterThanOrEqual(4);
      expect(sim.countBots()).toBeLessThanOrEqual(6);
      expect(sim.countBots()).toBe(desiredBotCount(humans));
      expect(sim.countHumans()).toBe(humans);
    }

    // After humans leave, bots fill the room again.
    for (let humans = 1; humans <= 6; humans++) sim.removeHuman(`h${humans}`);
    sim.balanceBots();
    expect(sim.countHumans()).toBe(0);
    expect(sim.countBots()).toBe(6);
    expect(sim.players.size).toBe(6);
  });

  it("bots move around, draw their bows and shoot", () => {
    const sim = new ArenaSim(seededRandom(99));
    const human = sim.addHuman("h", "Human", 0);
    human.x = 300;
    human.y = 700;
    human.protectIn = 0;
    const bot = sim.addBot();
    expect(bot).toBeTruthy();
    if (!bot) return;
    const startX = bot.x;
    const startY = bot.y;
    let moved = 0;
    let shotByBot = false;
    sim.events.length = 0;

    run(sim, 30_000, 1000 / 30, () => {
      moved = Math.max(moved, Math.hypot(bot.x - startX, bot.y - startY));
      if (sim.events.some((e) => e.type === "shot" && e.owner === bot.id)) shotByBot = true;
    });

    expect(moved).toBeGreaterThan(60);
    expect(shotByBot).toBe(true);
    // The bot stays inside the arena.
    expect(bot.x).toBeGreaterThanOrEqual(0);
    expect(bot.x).toBeLessThanOrEqual(1600);
    expect(bot.y).toBeGreaterThanOrEqual(0);
    expect(bot.y).toBeLessThanOrEqual(1200);
  });
});
