import { describe, expect, it } from "vitest";
import { ArenaSim } from "../src/shared/sim";
import {
  ARROW_COOLDOWN_MS,
  FULL_DRAW_MS,
  INTERMISSION_MS,
  MAX_DAMAGE,
  MAX_HP,
  MIN_DAMAGE,
  MIN_DRAW_CHARGE,
  RESPAWN_MS,
  ROUND_MS,
  SPAWN_PROTECT_MS,
  STICK_MS,
  TARGET_PARTICIPANTS,
  damageForCharge,
  desiredBotCount,
} from "../src/shared/constants";
import {
  PERKS,
  PERK_COUNT,
  arrowRangeFor,
  drawMsFor,
  hitRadiusFor,
  maxHpFor,
  moveSpeedFor,
  respawnMsFor,
  wrapPerk,
} from "../src/shared/perks";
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

function freshDuel(
  perkA = 0,
  perkB = 0,
): { sim: ArenaSim; a: ReturnType<ArenaSim["addHuman"]>; b: ReturnType<ArenaSim["addHuman"]> } {
  const sim = new ArenaSim(seededRandom(42));
  const a = sim.addHuman("a", "Alice", 0, perkA);
  const b = sim.addHuman("b", "Bob", 1, perkB);
  // Open lane: no walls or rocks between (300, 700) and (300, 900).
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 900;
  for (const p of [a, b]) {
    p.hp = maxHpFor(p.perk);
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

  it("a full draw deals MAX_DAMAGE and the arrow takes time to arrive", () => {
    const { sim, a, b } = freshDuel();
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, 1000);
    expect(a.drawing).toBe(true);
    expect(a.charge).toBe(1);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    sim.step(FRAME);

    // Arrow is in flight, the victim is still at 100 HP one frame after the shot.
    expect(sim.projectiles.size).toBe(1);
    expect(b.hp).toBe(100);
    const shot = sim.events.find((e) => e.type === "shot");
    expect(shot).toBeTruthy();

    // It hits after a short flight.
    run(sim, 350);
    expect(b.hp).toBe(MAX_HP - MAX_DAMAGE);
    expect(b.hp).toBe(62);
    expect(sim.projectiles.size).toBe(0);
    const hit = sim.events.find((e) => e.type === "hit");
    expect(hit).toMatchObject({ shooter: "a", victim: "b", damage: MAX_DAMAGE, ko: false });

    // Cooldown is active right after the shot.
    expect(a.cooldown).toBeGreaterThan(0);
    expect(ARROW_COOLDOWN_MS).toBeGreaterThan(0);
  });

  it("three full-draw hits knock Bob out, score a knockout and respawn Bob with protection", () => {
    const { sim, a, b } = freshDuel();
    shoot(sim, "a", DOWN);
    expect(b.hp).toBe(62);
    run(sim, 600);
    shoot(sim, "a", DOWN);
    expect(b.hp).toBe(24);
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
    expect(sim.projectiles.size).toBe(0);
    expect(b.hp).toBe(MAX_HP);
    expect(sim.events.some((e) => e.type === "shot")).toBe(false);
  });

  it("a half draw flies slower and deals less damage than a full draw", () => {
    const { sim, b } = freshDuel();
    const hold = 300;
    shoot(sim, "a", DOWN, hold, 700);
    const expected = damageForCharge(hold / FULL_DRAW_MS);
    expect(expected).toBeLessThan(MAX_DAMAGE);
    expect(b.hp).toBeLessThan(MAX_HP);
    expect(b.hp).toBeCloseTo(MAX_HP - (MIN_DAMAGE + (MAX_DAMAGE - MIN_DAMAGE) * (hold / FULL_DRAW_MS)), 0);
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
    expect(sim.projectiles.size).toBe(1);
    run(sim, 500);

    const stuck = [...sim.projectiles.values()][0];
    expect(stuck).toBeTruthy();
    expect(stuck.stuck).toBe(true);
    expect(stuck.y).toBeGreaterThan(405);
    expect(stuck.y).toBeLessThan(425);
    expect(sim.events.some((e) => e.type === "thud")).toBe(true);

    // Sticks for a few seconds, then is removed.
    run(sim, STICK_MS - 600);
    expect(sim.projectiles.size).toBe(1);
    run(sim, 900);
    expect(sim.projectiles.size).toBe(0);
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
    expect(sim.projectiles.size).toBe(0);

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
      if (sim.events.some((e) => (e.type === "shot" || e.type === "swing") && e.owner === bot.id)) shotByBot = true;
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

describe("perks", () => {
  it("ships 5 or more perks that each change one thing and have a name and a short line", () => {
    expect(PERK_COUNT).toBeGreaterThanOrEqual(5);
    expect(PERK_COUNT).toBe(PERKS.length);
    for (const p of PERKS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.blurb.length).toBeGreaterThan(8);
      expect(p.blurb.endsWith(".")).toBe(true);
      expect(p.short.length).toBeGreaterThan(2);
      const changed = [p.speed !== 1, p.draw !== 1, p.range !== 1, p.hpBonus !== 0, p.respawn !== 1, p.hitBonus !== 0].filter(Boolean).length;
      expect(changed).toBe(1);
    }
    // Keys and indices are accepted; bad values wrap or fall back to the first perk.
    expect(wrapPerk("sturdy")).toBe(PERKS.findIndex((p) => p.key === "sturdy"));
    expect(wrapPerk(PERK_COUNT)).toBe(0);
    expect(wrapPerk(99)).toBe(99 % PERK_COUNT);
    expect(wrapPerk(-1)).toBe(PERK_COUNT - 1);
    expect(wrapPerk("nonsense")).toBe(0);
    expect(wrapPerk(undefined)).toBe(0);
    expect(wrapPerk(null)).toBe(0);
  });

  it("Swift moves faster than a base archer", () => {
    const moveFor = (perk: number, ms: number): number => {
      const sim = new ArenaSim(seededRandom(42));
      const a = sim.addHuman("a", "Alice", 0, perk);
      a.x = 300;
      a.y = 700;
      a.protectIn = 0;
      sim.events.length = 0;
      sim.setHumanInput("a", { mx: 0, my: 1, aim: DOWN, draw: false });
      run(sim, ms);
      return a.y - 700;
    };
    const swift = wrapPerk("swift");
    expect(moveSpeedFor(swift)).toBeGreaterThan(1.1);
    const base = moveFor(wrapPerk("sturdy"), 600);
    const fast = moveFor(swift, 600);
    expect(base).toBeGreaterThan(120);
    expect(fast / base).toBeCloseTo(moveSpeedFor(swift), 1);
    expect(fast).toBeGreaterThan(base * 1.1);
  });

  it("Quick Draw fills the bow sooner and fires a full-power arrow earlier", () => {
    const quick = wrapPerk("quickdraw");
    expect(drawMsFor(quick)).toBeLessThan(FULL_DRAW_MS * 0.85);
    const chargeAfter = (perk: number, ms: number): number => {
      const sim = new ArenaSim(seededRandom(42));
      const a = sim.addHuman("a", "Alice", 0, perk);
      a.protectIn = 0;
      sim.setHumanInput("a", { aim: 0, mx: 0, my: 0, draw: true });
      run(sim, ms);
      return a.charge;
    };
    // After 720 ms of holding: Quick Draw is at full charge, a base bow is not.
    expect(chargeAfter(quick, 720)).toBe(1);
    const baseCharge = chargeAfter(wrapPerk("sturdy"), 720);
    expect(baseCharge).toBeGreaterThan(0.75);
    expect(baseCharge).toBeLessThan(1);

    // Same hold time on a real target: Quick Draw deals full damage, the base bow does not.
    const sturdy = wrapPerk("sturdy");
    const targetHp = maxHpFor(sturdy);
    const base = freshDuel(sturdy, sturdy);
    shoot(base.sim, "a", DOWN, 720, 500);
    expect(base.b.hp).toBeGreaterThan(targetHp - MAX_DAMAGE);
    expect(base.b.hp).toBeLessThan(targetHp);
    const fast = freshDuel(quick, sturdy);
    shoot(fast.sim, "a", DOWN, 720, 500);
    expect(fast.b.hp).toBe(targetHp - MAX_DAMAGE);
  });

  it("Sturdy starts with 20 extra HP and takes one more full-draw hit", () => {
    const sturdy = wrapPerk("sturdy");
    expect(maxHpFor(sturdy)).toBe(MAX_HP + 20);
    const { sim, a, b } = freshDuel(sturdy, sturdy);
    expect(a.hp).toBe(120);
    expect(b.hp).toBe(120);

    shoot(sim, "a", DOWN);
    run(sim, 600);
    shoot(sim, "a", DOWN);
    run(sim, 600);
    shoot(sim, "a", DOWN);
    // Three full-draw hits would knock out a base archer. Sturdy is still standing.
    expect(b.alive).toBe(true);
    expect(b.hp).toBe(120 - 3 * MAX_DAMAGE);

    run(sim, 600);
    shoot(sim, "a", DOWN);
    expect(b.alive).toBe(false);
    expect(a.score).toBe(1);

    // Sturdy respawns with the full 120 HP.
    run(sim, RESPAWN_MS + 100);
    expect(b.alive).toBe(true);
    expect(b.hp).toBe(120);
  });

  it("Long Shot arrows fly 25% farther", () => {
    const longShot = wrapPerk("longshot");
    expect(arrowRangeFor(longShot, 1)).toBeCloseTo(1500 * 1.25, 5);
    const far = (perk: number): { maxX: number; thud: boolean; expired: boolean } => {
      const sim = new ArenaSim(seededRandom(42));
      const a = sim.addHuman("a", "Alice", 0, perk);
      // Open lane along the very top edge of the arena, from left to right.
      a.x = 20;
      a.y = 60;
      a.protectIn = 0;
      sim.events.length = 0;
      sim.setHumanInput("a", { aim: 0, mx: 0, my: 0, draw: true });
      run(sim, 1000);
      sim.setHumanInput("a", { aim: 0, mx: 0, my: 0, draw: false });
      sim.step(FRAME);
      let maxX = 0;
      for (let i = 0; i < 400 && sim.projectiles.size > 0; i++) {
        for (const ar of sim.projectiles.values()) maxX = Math.max(maxX, ar.x);
        sim.step(FRAME);
      }
      const thud = sim.events.some((e) => e.type === "thud");
      return { maxX, thud, expired: sim.projectiles.size === 0 && !thud };
    };
    const base = far(wrapPerk("sturdy"));
    const long = far(longShot);
    expect(base.expired).toBe(true); // the base arrow runs out of range in mid-air
    expect(base.thud).toBe(false);
    expect(long.expired).toBe(false); // Long Shot reaches the far edge of the arena
    expect(long.thud).toBe(true);
    expect(base.maxX).toBeGreaterThan(1450);
    expect(long.maxX).toBeGreaterThan(base.maxX + 50);
    expect(long.maxX).toBeGreaterThan(1580);
  });

  it("Second Wind gets you back on your feet sooner", () => {
    const wind = wrapPerk("secondwind");
    expect(respawnMsFor(wind)).toBeLessThan(RESPAWN_MS * 0.7);
    // Time from a knockout hit until the archer is alive again.
    const downTime = (perk: number): number => {
      const { sim, b } = freshDuel(wrapPerk("sturdy"), perk);
      b.hp = 10;
      shoot(sim, "a", DOWN, 1000, 400);
      expect(b.alive).toBe(false);
      let t = 0;
      while (!b.alive && t < 6000) {
        sim.step(FRAME);
        t += FRAME;
      }
      return t;
    };
    const base = downTime(wrapPerk("sturdy"));
    const fast = downTime(wind);
    expect(base).toBeGreaterThan(2800);
    expect(fast).toBeGreaterThan(1400);
    expect(fast).toBeLessThan(2300);
    // About 1.4 seconds sooner (40% of 3.5 s).
    expect(base - fast).toBeGreaterThan(1200);
    expect(base - fast).toBeLessThan(1600);
  });

  it("Wide Tip arrows hit an archer that a normal arrow would miss", () => {
    const wide = wrapPerk("widetip");
    expect(hitRadiusFor(wide)).toBeGreaterThan(hitRadiusFor(wrapPerk("sturdy")));
    // Aim so the arrow passes about 42 units beside Bob's centre.
    // A base arrow (hit radius 38) misses; a Wide Tip arrow (46) clips him.
    expect(hitRadiusFor(wrapPerk("sturdy"))).toBe(38);
    expect(hitRadiusFor(wide)).toBe(46);
    const offsetAim = DOWN + Math.atan(42 / 200);
    const sturdy = wrapPerk("sturdy");
    const targetHp = maxHpFor(sturdy);
    const base = freshDuel(sturdy, sturdy);
    shoot(base.sim, "a", offsetAim, 1000, 700);
    expect(base.b.hp).toBe(targetHp); // miss
    const tip = freshDuel(wide, sturdy);
    shoot(tip.sim, "a", offsetAim, 1000, 700);
    expect(tip.b.hp).toBe(targetHp - MAX_DAMAGE); // hit
  });

  it("bots pick a mix of perks and keep the perk a human selected", () => {
    const sim = new ArenaSim(seededRandom(5));
    const st = wrapPerk("sturdy");
    const human = sim.addHuman("h", "Human", 0, st);
    expect(human.perk).toBe(st);
    expect(human.hp).toBe(maxHpFor(st));
    sim.balanceBots();

    const bots = [...sim.players.values()].filter((p) => p.bot);
    expect(bots.length).toBe(5);
    // Bots cycle through the perks, so a room always has a mix instead of all the same one.
    expect(new Set(bots.map((p) => p.perk)).size).toBe(bots.length);
    for (const p of bots) {
      expect(p.perk).toBeGreaterThanOrEqual(0);
      expect(p.perk).toBeLessThan(PERK_COUNT);
      expect(p.hp).toBe(maxHpFor(p.perk));
    }
    // The ranking carries every player's perk (shown on the scoreboard).
    const rows = sim.ranking();
    expect(rows.find((r) => r.id === "h")?.perk).toBe(st);
    for (const r of rows) expect(r.perk).toBe(sim.players.get(r.id)?.perk);
  });

  it("a room with one bot per perk still gives close rounds", () => {
    const rounds = 30;
    const totals = PERKS.map(() => 0);
    const wins = PERKS.map(() => 0);
    let closeRounds = 0;
    let blowouts = 0;

    for (let seed = 1; seed <= rounds; seed++) {
      const sim = new ArenaSim(seededRandom(seed * 17 + 3));
      const bots = PERKS.map((_, i) => {
        const b = sim.addBot();
        if (!b) throw new Error("bot missing");
        b.perk = i;
        b.hp = maxHpFor(i);
        // Same weapon for every bot, so this test measures the perks only.
        b.weapon = 0;
        return b;
      });
      let left = ROUND_MS + 100;
      while (left > 0) {
        const dt = Math.min(FRAME, left);
        sim.step(dt);
        left -= dt;
      }
      const scores = bots.map((b) => b.score);
      scores.forEach((s, i) => (totals[i] += s));
      const sorted = [...scores].sort((x, y) => y - x);
      if (sorted[0] > 0) scores.forEach((s, i) => s === sorted[0] && wins[i]++);
      if (sorted[0] - sorted[1] <= 2) closeRounds++;
      if (sorted[0] - sorted[1] >= 4) blowouts++;
    }

    const mean = totals.reduce((x, y) => x + y, 0) / PERKS.length;
    expect(mean / rounds).toBeGreaterThan(0.2); // the room is lively, not a stalemate
    PERKS.forEach((p, i) => {
      // No perk is clearly the best or unusable: every average sits near the room average.
      expect(totals[i], `${p.name} average is too low`).toBeGreaterThan(mean * 0.55);
      expect(totals[i], `${p.name} average is too high`).toBeLessThan(mean * 1.6);
      expect(wins[i], `${p.name} never won a round`).toBeGreaterThanOrEqual(2);
    });
    // Most rounds end within two knockouts of the top score.
    expect(closeRounds).toBeGreaterThanOrEqual(18);
    expect(blowouts).toBeLessThanOrEqual(6);
  }, 30000);
});
