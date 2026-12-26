// Piece 4 tests: maps, map picker data, power-ups, spawn timers and the 8-stage story.
import { describe, expect, it } from "vitest";
import { ArenaSim } from "../src/shared/sim";
import { seededRandom } from "../src/render/draw";
import { MAPS, MAP_IDS, mapById, mapWalkSolids, mapSightSolids, isMapId, randomMapId, type MapDef, type MapId } from "../src/shared/maps";
import { pointBlocked, moveCircle, hasLineOfSight } from "../src/shared/physics";
import { WORLD_W, WORLD_H, PLAYER_RADIUS } from "../src/shared/constants";
import { wrapWeapon } from "../src/shared/weapons";
import {
  BUFFS,
  BUFF_INFO,
  BUFF_MS,
  BUFF_WEIGHT,
  DEFAULT_CUSTOM,
  DEFAULT_PVE,
  GOLD_BUFFS,
  GOLD_MS,
  GUARD_SHIELD,
  HASTE_MULT,
  HASTE_MS,
  HEAVY_MULT,
  ITEM_EVERY_MS,
  ITEM_FIRST_MS,
  POWER_STRONG,
  SHIELD_CHARGE,
  TWIN_FAN,
  VAMP_SHARE,
  cleanMapChoice,
  cleanSpawnRate,
  describeRules,
  pickGoldBuff,
  pickItemBuff,
  rulesForCustom,
  rulesForPve,
  sanitizeCustom,
  sanitizePve,
  type BuffKey,
} from "../src/shared/rules";
import { STAGES, STORY_COUNT, storyRulesFor, stageIndex } from "../src/shared/story";
import { freshProgress, markStageCleared, sanitizeProgress } from "../src/shared/progress";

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

const QUIET = { timerMin: 5, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" };

function custom(map: MapId | "random" = "island", extra: Record<string, unknown> = {}) {
  return rulesForCustom({ ...QUIET, map, ...extra });
}

/** Two humans with no spawn protection on an open island lane. */
function duel(weapon = wrapWeapon("peashooter"), extra: Record<string, unknown> = {}) {
  const sim = new ArenaSim(seededRandom(42), custom("island", extra));
  const a = sim.addHuman("a", "Alice", 0, 0, weapon, 0);
  const b = sim.addHuman("b", "Bob", 1, 0, weapon, 0);
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 900;
  for (const p of [a, b]) {
    p.hp = 100;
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

let pickupSeq = 900;
function give(sim: ArenaSim, p: { x: number; y: number }, buff: BuffKey, kind: "item" | "health" = "item"): void {
  const id = pickupSeq++;
  sim.pickups.set(id, { id, kind, buff, x: p.x, y: p.y, ttl: 5000 });
  sim.step(FRAME);
}

function shoot(sim: ArenaSim, id: string, aim: number): void {
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: true });
  sim.step(FRAME);
  sim.setHumanInput(id, { aim, mx: 0, my: 0, draw: false });
}

// ------------------------------------------------------------------- maps

function reachable(map: MapDef, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const walk = mapWalkSolids(map);
  const cell = 20;
  const cols = Math.floor(WORLD_W / cell);
  const rows = Math.floor(WORLD_H / cell);
  const free = (ix: number, iy: number): boolean => {
    if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) return false;
    const x = ix * cell + cell / 2;
    const y = iy * cell + cell / 2;
    return !pointBlocked(x, y, PLAYER_RADIUS - 1, walk);
  };
  const sx = Math.floor(from.x / cell);
  const sy = Math.floor(from.y / cell);
  const tx = Math.floor(to.x / cell);
  const ty = Math.floor(to.y / cell);
  if (!free(sx, sy) || !free(tx, ty)) return false;
  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [sy * cols + sx];
  seen[sy * cols + sx] = 1;
  while (queue.length) {
    const cur = queue.shift()!;
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    if (cx === tx && cy === ty) return true;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!free(nx, ny)) continue;
      const idx = ny * cols + nx;
      if (seen[idx]) continue;
      seen[idx] = 1;
      queue.push(idx);
    }
  }
  return false;
}

describe("maps: data, collisions and reach", () => {
  it("has five maps with names, one-line blurbs and valid collision data", () => {
    expect(MAPS.length).toBe(5);
    expect(new Set(MAP_IDS).size).toBe(5);
    expect(isMapId("island")).toBe(true);
    expect(isMapId("bogus")).toBe(false);
    expect(mapById("bogus").id).toBe("island");
    for (const m of MAPS) {
      expect(m.name.length).toBeGreaterThan(4);
      expect(m.blurb.length).toBeGreaterThan(12);
      expect(m.spawns.length).toBe(10);
      expect(m.walls.length).toBeGreaterThan(4);
      for (const w of m.walls) {
        expect(w.x).toBeGreaterThanOrEqual(0);
        expect(w.y).toBeGreaterThanOrEqual(0);
        expect(w.x + w.w).toBeLessThanOrEqual(WORLD_W);
        expect(w.y + w.h).toBeLessThanOrEqual(WORLD_H);
      }
      for (const c of m.rocks) {
        expect(c.x - c.r).toBeGreaterThanOrEqual(0);
        expect(c.x + c.r).toBeLessThanOrEqual(WORLD_W);
        expect(c.y - c.r).toBeGreaterThanOrEqual(0);
        expect(c.y + c.r).toBeLessThanOrEqual(WORLD_H);
      }
      // Every spawn point is free ground for a walking player. (The original island spawn
      // next to its lower rock is resolved by the physics on the first step.)
      const walk = mapWalkSolids(m);
      for (const s of m.spawns) {
        expect(s.x).toBeGreaterThan(PLAYER_RADIUS + 20);
        expect(s.x).toBeLessThan(WORLD_W - PLAYER_RADIUS - 20);
        expect(s.y).toBeGreaterThan(PLAYER_RADIUS + 20);
        expect(s.y).toBeLessThan(WORLD_H - PLAYER_RADIUS - 20);
        if (m.id === "island") continue;
        expect(pointBlocked(s.x, s.y, PLAYER_RADIUS, walk)).toBe(false);
      }
    }
    // The original island map data is unchanged.
    const island = mapById("island");
    expect(island.walls.length).toBe(14);
    expect(island.water.length).toBe(0);
    expect(island.ice.length).toBe(0);
  });

  it("each new map has its own identity: water and bridges, walls, ice, tower pit and ramps", () => {
    expect(mapById("lagoon").water.length).toBeGreaterThan(0);
    expect(mapById("lagoon").bridges.length).toBeGreaterThan(0);
    expect(mapById("ruins").walls.length).toBeGreaterThanOrEqual(16);
    expect(mapById("frost").ice.length).toBeGreaterThanOrEqual(4);
    expect(mapById("spire").pits.length).toBe(4);
    expect(mapById("spire").ramps.length).toBeGreaterThanOrEqual(2);
    expect(mapById("ruins").water.length).toBe(0);
    expect(mapById("frost").pits.length).toBe(0);
  });

  it("every spawn point can walk to every other spawn point on every map", () => {
    for (const m of MAPS) {
      const walk = mapWalkSolids(m);
      // Resolve each spawn point the way a spawning player is pushed out of any overlap.
      const pts = m.spawns.map((s) => moveCircle(s.x, s.y, PLAYER_RADIUS, 0, 0, walk));
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          expect({ map: m.id, from: i, to: j, ok: reachable(m, pts[i], pts[j]) }).toEqual({
            map: m.id,
            from: i,
            to: j,
            ok: true,
          });
        }
      }
    }
  });

  it("the server simulation loads each map's collision set and blocks walking in water and pits", () => {
    for (const id of MAP_IDS) {
      const sim = new ArenaSim(seededRandom(1), custom(id, { botCount: 2 }));
      expect(sim.map.id).toBe(id);
      expect(sim.map.walls).toBe(mapById(id).walls);
      expect(sim.map.spawns).toBe(mapById(id).spawns);
    }
    // Water blocks walking but not shots: on Lagoon Lanes a shot crosses the channel.
    const lagoonWalk = mapWalkSolids(mapById("lagoon"));
    const lagoonSight = mapSightSolids(mapById("lagoon"));
    expect(pointBlocked(540, 150, 0, lagoonWalk)).toBe(true);
    expect(pointBlocked(540, 150, 0, lagoonSight)).toBe(false);
    expect(hasLineOfSight(460, 150, 640, 150, lagoonSight)).toBe(true);
    // A walking player cannot cross the channel at the same spot.
    expect(pointBlocked(540, 150, PLAYER_RADIUS, lagoonWalk)).toBe(true);
    expect(pointBlocked(540, 150, PLAYER_RADIUS, lagoonSight)).toBe(false);
    // A player walking right on Lagoon Lanes stops at the water edge. On the island the same walk is free.
    const walkRight = (map: MapId): number => {
      const sim = new ArenaSim(seededRandom(2), custom(map));
      const a = sim.addHuman("a", "Alice", 0);
      a.x = 440;
      a.y = 150;
      a.protectIn = 0;
      sim.setHumanInput("a", { aim: 0, mx: 1, my: 0, draw: false });
      run(sim, 600);
      return a.x;
    };
    expect(walkRight("lagoon")).toBeLessThanOrEqual(480 - PLAYER_RADIUS + 0.5);
    expect(walkRight("island")).toBeGreaterThan(540);

    // Projectile flies over the water and hits the target on the other side.
    const sim = new ArenaSim(seededRandom(3), custom("lagoon"));
    const a = sim.addHuman("a", "Alice", 0, 0, wrapWeapon("peashooter"), 0);
    const b = sim.addHuman("b", "Bob", 1, 0, wrapWeapon("peashooter"), 0);
    a.x = 440;
    a.y = 150;
    b.x = 640;
    b.y = 150;
    for (const p of [a, b]) {
      p.protectIn = 0;
      p.hp = 100;
    }
    shoot(sim, "a", 0);
    run(sim, 250);
    expect(b.hp).toBeLessThan(100);

    // On Spire the pit pushes a walking player out, and the ramp cross is free ground.
    const spireWalk = mapWalkSolids(mapById("spire"));
    expect(pointBlocked(660, 470, 0, spireWalk)).toBe(true);
    expect(pointBlocked(800, 600, 0, spireWalk)).toBe(false);
    expect(pointBlocked(800, 450, 0, spireWalk)).toBe(false);
    const sim2 = new ArenaSim(seededRandom(4), custom("spire"));
    const s = sim2.addHuman("s", "Sage", 0);
    s.x = 800;
    s.y = 600;
    s.protectIn = 0;
    sim2.setHumanInput("s", { aim: 0, mx: 0, my: -1, draw: false });
    run(sim2, 900);
    // Walked straight up the vertical ramp without falling into the pit.
    expect(s.y).toBeLessThan(380);
    expect(pointBlocked(s.x, s.y, PLAYER_RADIUS - 2, spireWalk)).toBe(false);
  });

  it("a short-range weapon can still reach a fight on every big map", () => {
    for (const id of MAP_IDS) {
      const sim = new ArenaSim(seededRandom(7), custom(id, { botCount: 0, timerMin: 10 }));
      const melee = sim.addBot({ weapon: wrapWeapon("broadsword") })!;
      const ranged = sim.addBot({ weapon: wrapWeapon("peashooter") })!;
      sim.events.length = 0;
      run(sim, 45000, FRAME);
      expect({ map: id, meleeDealt: melee.damageDealt > 0 }).toEqual({ map: id, meleeDealt: true });
      expect(ranged.damageDealt).toBeGreaterThan(0);
    }
  }, 30000);
});

// --------------------------------------------------------------- power-ups

describe("power-ups: list, spawn timer and pick-ups", () => {
  it("has at least ten pick-ups, each with a name, colour and icon data, and the Golden Orb is rare", () => {
    expect(BUFFS.length).toBeGreaterThanOrEqual(10);
    // The original five pick-ups are still there (4 buffs + health).
    for (const k of ["power", "rapid", "swift", "guard"] as BuffKey[]) expect(BUFFS).toContain(k);
    for (const k of ["shield", "haste", "vamp", "bouncy", "twin", "heavy", "golden"] as BuffKey[]) expect(BUFFS).toContain(k);
    const names = new Set<string>();
    const colors = new Set<string>();
    for (const k of BUFFS) {
      const info = BUFF_INFO[k];
      expect(info.name.length).toBeGreaterThan(3);
      expect(info.blurb.length).toBeGreaterThan(10);
      expect(info.color.startsWith("#")).toBe(true);
      expect(names.has(info.name)).toBe(false);
      expect(colors.has(info.color)).toBe(false);
      names.add(info.name);
      colors.add(info.color);
    }
    // 11 item buffs + health = 12 pick-ups on the map.
    expect(BUFFS.length + 1).toBeGreaterThanOrEqual(10);
    expect(BUFF_WEIGHT.golden).toBeLessThan(BUFF_WEIGHT.power * 0.3);
    expect(GOLD_BUFFS).not.toContain("golden");
    // Weighted pick: every buff can drop and the Golden Orb stays rare.
    const rng = seededRandom(99);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const b = pickItemBuff(rng);
      counts[b] = (counts[b] || 0) + 1;
    }
    for (const k of BUFFS) expect(counts[k] || 0).toBeGreaterThan(0);
    expect(counts.golden / 4000).toBeLessThan(0.06);
    for (let i = 0; i < 50; i++) {
      const g = pickGoldBuff(rng);
      expect(GOLD_BUFFS).toContain(g);
      expect(g).not.toBe("golden");
    }
  });

  it("spawn timer setting off, slow, normal and fast changes when pick-ups drop", () => {
    const firstDrop = (rate: "off" | "slow" | "normal" | "fast", kind: "item" | "health", limitMs: number) => {
      const sim = new ArenaSim(
        seededRandom(5),
        rulesForCustom({ map: "island", timerMin: 1, lives: 0, botCount: 0, spawnItems: kind === "item", spawnHealth: kind === "health", spawnRate: rate }),
      );
      for (let t = 0; t < limitMs; t += FRAME) {
        sim.step(FRAME);
        if (sim.pickups.size > 0) return { at: sim.time, pk: [...sim.pickups.values()][0], sim };
      }
      return { at: Infinity, pk: null, sim };
    };
    // Off: nothing spawns at all.
    expect(firstDrop("off", "item", 30000).at).toBe(Infinity);
    expect(firstDrop("off", "health", 30000).at).toBe(Infinity);
    // Normal: item at 4 s, health at 5 s.
    const normal = firstDrop("normal", "item", 20000);
    expect(normal.pk?.kind).toBe("item");
    expect(normal.at).toBeGreaterThanOrEqual(ITEM_FIRST_MS);
    expect(normal.at).toBeLessThan(ITEM_FIRST_MS + 60);
    const normalHealth = firstDrop("normal", "health", 20000);
    expect(normalHealth.pk?.kind).toBe("health");
    expect(normalHealth.at).toBeGreaterThanOrEqual(5000);
    expect(normalHealth.at).toBeLessThan(5000 + 60);
    // Slow: 1.6x later. Fast: 0.6x sooner.
    const slow = firstDrop("slow", "item", 20000);
    expect(slow.at).toBeGreaterThanOrEqual(ITEM_FIRST_MS * 1.6);
    expect(slow.at).toBeLessThan(ITEM_FIRST_MS * 1.6 + 60);
    const fast = firstDrop("fast", "item", 20000);
    expect(fast.at).toBeGreaterThanOrEqual(ITEM_FIRST_MS * 0.6);
    expect(fast.at).toBeLessThan(ITEM_FIRST_MS * 0.6 + 60);
    // Normal: the next item comes ITEM_EVERY_MS after the first.
    const sim = normal.sim;
    let nextAt = Infinity;
    for (let t = 0; t < 25000; t += FRAME) {
      sim.step(FRAME);
      if (sim.pickups.size >= 2) {
        nextAt = sim.time;
        break;
      }
    }
    expect(nextAt).toBeLessThanOrEqual(normal.at + ITEM_EVERY_MS + 60);
    expect(nextAt).toBeGreaterThanOrEqual(ITEM_FIRST_MS + ITEM_EVERY_MS - 60);
  });

  it("cleans the spawn timer and map settings and describes them", () => {
    const off = sanitizeCustom({ spawnRate: "off", spawnItems: true, spawnHealth: true });
    expect(off.spawnRate).toBe("off");
    expect(off.spawnItems).toBe(false);
    expect(off.spawnHealth).toBe(false);
    expect(describeRules(rulesForCustom({ spawnRate: "off" }))).toContain("items off");
    expect(describeRules(rulesForCustom({ spawnRate: "off" }))).toContain("spawns off");
    const fast = sanitizeCustom({ spawnRate: "fast", spawnItems: true, spawnHealth: false });
    expect(fast.spawnRate).toBe("fast");
    expect(fast.spawnItems).toBe(true);
    expect(fast.spawnHealth).toBe(false);
    expect(describeRules(rulesForCustom({ spawnRate: "fast" }))).toContain("spawns fast");
    expect(describeRules(rulesForCustom({ spawnRate: "normal" }))).not.toContain("spawns");
    expect(cleanSpawnRate("warp")).toBe("normal");
    expect(cleanSpawnRate("slow")).toBe("slow");

    // Map cleaning: fresh defaults are random; old settings without a map field stay on the island.
    expect(DEFAULT_CUSTOM.map).toBe("random");
    expect(DEFAULT_PVE.map).toBe("random");
    expect(sanitizeCustom({}).map).toBe("island");
    expect(sanitizeCustom(DEFAULT_CUSTOM).map).toBe("random");
    expect(sanitizeCustom({ map: "frost" }).map).toBe("frost");
    expect(sanitizeCustom({ map: "bogus" }).map).toBe("island");
    expect(cleanMapChoice("nope", "lagoon")).toBe("lagoon");
    expect(isMapId(sanitizePve({ map: "spire" }).map)).toBe(true);
    expect(sanitizePve(DEFAULT_PVE).map).toBe("random");
    // Random resolves with the given rng; concrete picks are kept.
    expect(rulesForCustom({ map: "random" }, () => 0).mapId).toBe(MAP_IDS[0]);
    expect(rulesForCustom({ map: "random" }, () => 0.99).mapId).toBe(MAP_IDS[MAP_IDS.length - 1]);
    expect(rulesForCustom({ map: "ruins" }, () => 0.99).mapId).toBe("ruins");
    expect(rulesForPve({ map: "frost" }).mapId).toBe("frost");
    expect(randomMapId(() => 0.5)).toBe(MAP_IDS[Math.floor(0.5 * MAP_IDS.length)]);
  });

  it("Shield Charge gives an instant bubble", () => {
    const { sim, a } = duel();
    give(sim, a, "shield");
    expect(a.shieldHp).toBe(SHIELD_CHARGE);
    expect(a.shieldIn).toBeGreaterThan(0);
    expect(a.shieldIn).toBeLessThanOrEqual(6000);
  });

  it("Haste Burst gives a short speed burst", () => {
    const speedFor = (haste: boolean): number => {
      const { sim, a } = duel();
      if (haste) give(sim, a, "haste");
      const y0 = a.y;
      sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 1, draw: false });
      run(sim, 400);
      return a.y - y0;
    };
    const plain = speedFor(false);
    const hasted = speedFor(true);
    expect(hasted / plain).toBeCloseTo(HASTE_MULT, 1);
    const { sim, a } = duel();
    give(sim, a, "haste");
    expect(a.hasteIn).toBeLessThanOrEqual(HASTE_MS + 1);
    expect(a.hasteIn).toBeGreaterThan(HASTE_MS - 100);
    // Haste does not stack: a second orb only refreshes the timer.
    run(sim, 1000);
    const left = a.hasteIn;
    give(sim, a, "haste");
    expect(a.hasteIn).toBeLessThanOrEqual(HASTE_MS + 1);
    expect(a.hasteIn).toBeGreaterThan(left);
  });

  it("Vampiric Tip heals a little on hit", () => {
    const { sim, a, b } = duel(wrapWeapon("peashooter"));
    a.hp = 50;
    give(sim, a, "vamp");
    expect(a.vampIn).toBeGreaterThan(0);
    shoot(sim, "a", DOWN);
    run(sim, 400);
    const dealt = 100 - b.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(a.hp).toBeGreaterThan(50);
    expect(a.hp - 50).toBeCloseTo(dealt * VAMP_SHARE, 1);
  });

  it("Heavy Tip adds knockback on melee hits", () => {
    const push = (heavy: boolean): number => {
      const { sim, a, b } = duel(wrapWeapon("broadsword"));
      b.y = a.y + 80;
      if (heavy) give(sim, a, "heavy");
      const y0 = b.y;
      sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
      sim.step(FRAME);
      return b.y - y0;
    };
    const plain = push(false);
    const heavy = push(true);
    expect(plain).toBeGreaterThan(60);
    expect(heavy / plain).toBeCloseTo(HEAVY_MULT, 1);
  });

  it("Twin Shot fires two arrows per shot", () => {
    const countShots = (twin: boolean): Array<{ angle: number }> => {
      const { sim, a } = duel(wrapWeapon("peashooter"));
      if (twin) give(sim, a, "twin");
      sim.events.length = 0;
      shoot(sim, "a", DOWN);
      return [...sim.projectiles.values()].filter((p) => p.owner === "a" && !p.stuck).map((p) => ({ angle: p.angle }));
    };
    const one = countShots(false);
    expect(one.length).toBe(1);
    const two = countShots(true);
    expect(two.length).toBe(2);
    const gap = Math.abs(two[0].angle - two[1].angle);
    expect(Math.abs(gap - TWIN_FAN)).toBeLessThan(0.06);
    // The buff expires after its timer; shots go back to one arrow.
    const { sim, a } = duel(wrapWeapon("peashooter"));
    give(sim, a, "twin");
    expect(a.twinIn).toBeGreaterThan(0);
    run(sim, 10500);
    expect(a.twinIn).toBe(0);
    sim.events.length = 0;
    shoot(sim, "a", DOWN);
    expect([...sim.projectiles.values()].filter((p) => p.owner === "a" && !p.stuck).length).toBe(1);
  });

  it("Bouncy Shot makes arrows bounce off walls once", () => {
    // Island wall at x 120..184, y 560..740. Shooter at x=70 fires right into its side.
    const bounceTest = (bouncy: boolean) => {
      const sim = new ArenaSim(seededRandom(8), custom("island"));
      const a = sim.addHuman("a", "Alice", 0, 0, wrapWeapon("peashooter"), 0);
      const b = sim.addHuman("b", "Bob", 1, 0, wrapWeapon("peashooter"), 0);
      a.x = 70;
      a.y = 650;
      a.protectIn = 0;
      b.x = 1100;
      b.y = 1050;
      b.protectIn = 0;
      if (bouncy) give(sim, a, "bouncy");
      sim.events.length = 0;
      sim.setHumanInput("a", { aim: 0, mx: 0, my: 0, draw: true });
      sim.step(FRAME);
      sim.setHumanInput("a", { aim: 0, mx: 0, my: 0, draw: false });
      const live = [...sim.projectiles.values()].filter((p) => p.owner === "a" && !p.stuck);
      return { bounced: live.some((p) => p.vx < 0), live: live.length };
    };
    const plain = bounceTest(false);
    expect(plain.bounced).toBe(false);
    const bound = bounceTest(true);
    expect(bound.bounced).toBe(true);
  });

  it("Golden Orb gives a random strong buff and reports which one", () => {
    const { sim, a } = duel(wrapWeapon("peashooter"));
    give(sim, a, "golden");
    expect(a.goldIn).toBeGreaterThan(0);
    expect(a.goldIn).toBeLessThanOrEqual(GOLD_MS + 1);
    expect(a.goldBuff).not.toBeNull();
    expect(GOLD_BUFFS).toContain(a.goldBuff as BuffKey);
    const ev = sim.events.find((e) => e.type === "pickup");
    expect(ev && ev.type === "pickup" && ev.buff === "golden" && ev.gold === a.goldBuff).toBe(true);
    // The strong buff is live at once: at least one base buff is active.
    const live = a.powerIn + a.rapidIn + a.swiftIn + a.hasteIn + a.vampIn + a.bouncyIn + a.twinIn + a.heavyIn + a.shieldHp;
    expect(live).toBeGreaterThan(0);
    // Strong Power Up does more damage than a normal Power Up.
    a.powerIn = 5000;
    a.goldIn = 5000;
    a.goldBuff = "power";
    shoot(sim, "a", DOWN);
    const b = sim.players.get("b")!;
    b.x = a.x;
    b.y = a.y + 200;
    run(sim, 200);
    expect(100 - b.hp).toBeCloseTo(13 * POWER_STRONG, 1);
  });

  it("buff timers refresh instead of stacking", () => {
    const { sim, a } = duel();
    give(sim, a, "power");
    expect(a.powerIn).toBeLessThanOrEqual(BUFF_MS + 1);
    run(sim, 2000);
    expect(a.powerIn).toBeLessThan(BUFF_MS);
    give(sim, a, "power");
    expect(a.powerIn).toBeLessThanOrEqual(BUFF_MS + 1);
    expect(a.powerIn).toBeGreaterThan(BUFF_MS - 100);
    // Guard bubble refreshes, never doubles its shield points.
    give(sim, a, "guard");
    expect(a.shieldHp).toBe(GUARD_SHIELD);
    run(sim, 1000);
    a.shieldHp = 10;
    give(sim, a, "guard");
    expect(a.shieldHp).toBe(GUARD_SHIELD);
  });
});

// -------------------------------------------------------------------- story

describe("story: eight stages and old saves", () => {
  it("keeps stages 1-5 and adds stages 6-8 on the new maps with a goofy final boss", () => {
    expect(STORY_COUNT).toBe(8);
    expect(STAGES.map((s) => s.id)).toEqual(["shore", "meadow", "yard", "tower", "crag", "tide", "frost", "baron"]);
    expect(STAGES.map((s) => s.name).slice(0, 5)).toEqual(["Sunny Shore", "Bouncy Meadow", "Blast Yard", "Storm Tower", "Crown of Crag"]);
    // Stage maps: every new map has at least one stage.
    expect(STAGES[0].map).toBe("island");
    expect(STAGES[2].map).toBe("ruins");
    expect(STAGES[3].map).toBe("spire");
    expect(STAGES[5].map).toBe("lagoon");
    expect(STAGES[6].map).toBe("frost");
    expect(STAGES[7].map).toBe("spire");
    const kinds = new Set(STAGES.map((s) => s.goal.kind));
    expect(kinds.has("knockouts")).toBe(true);
    expect(kinds.has("survive")).toBe(true);
    expect(kinds.has("boss")).toBe(true);
    for (const s of STAGES) {
      expect(isMapId(s.map)).toBe(true);
      expect(s.num).toBe(STAGES.indexOf(s) + 1);
    }
    // Stage 5 keeps Captain Crag and his 300 HP.
    expect(STAGES[4].bossName).toBe("Captain Crag");
    expect(STAGES[4].bossHpMult).toBe(1);
    expect(STAGES[4].bossMove).toBeNull();
    // Stage 8: a goofy boss with more HP and a special move.
    const last = STAGES[7];
    expect(last.bossName).toBe("Baron Bumbershoot");
    expect(last.bossHpMult).toBe(1.5);
    expect(last.bossMove).toBe("bounce");
    expect(last.bossWeapon).toBeTruthy();
    expect(last.goal.kind).toBe("boss");
    const r = storyRulesFor("baron");
    expect(r.bossName).toBe("Baron Bumbershoot");
    expect(r.bossHpMult).toBe(1.5);
    expect(r.bossMove).toBe("bounce");
    expect(r.mapId).toBe("spire");
    expect(r.mode).toBe("story");
  });

  it("an old save with stages 1-5 cleared keeps them and sees stage 6 next", () => {
    const oldIds = ["shore", "meadow", "yard", "tower", "crag"];
    const migrated = sanitizeProgress({
      xp: 420,
      storyCleared: oldIds,
      stats: { knockouts: 14, wins: 6, matches: 9, bestStage: 5 },
    });
    expect(migrated.storyCleared).toEqual(oldIds);
    expect(migrated.stats.bestStage).toBe(5);
    expect(migrated.stats.wins).toBe(6);
    expect(migrated.level).toBeGreaterThanOrEqual(1);
    // The next open stage is stage 6 (index 5) on Lagoon Lanes.
    const next = STAGES.findIndex((s) => !migrated.storyCleared.includes(s.id) && (STAGES.indexOf(s) === 0 || migrated.storyCleared.includes(STAGES[STAGES.indexOf(s) - 1].id)));
    expect(next).toBe(5);
    expect(STAGES[next].name).toBe("Tidepool Trial");
    expect(STAGES[next].map).toBe("lagoon");
    const rules = storyRulesFor(next);
    expect(rules.stageId).toBe("tide");
    expect(rules.stageName).toContain("Stage 6");
    expect(rules.mapId).toBe("lagoon");
    expect(stageIndex("tide")).toBe(5);
    // An old save without any story field still works and starts at stage 1.
    expect(sanitizeProgress({ xp: 0 }).storyCleared).toEqual([]);
    expect(freshProgress().stats.bestStage).toBe(0);
    // Clearing stage 6 keeps the earlier clears and opens stage 7.
    const cleared6 = markStageCleared(migrated, 5);
    expect(cleared6.storyCleared).toContain("tide");
    expect(cleared6.storyCleared.length).toBe(6);
    expect(stageIndex(STAGES[6].id)).toBe(6);
    // Junk stage ids are dropped, valid new ones are kept.
    const junk = sanitizeProgress({ storyCleared: ["shore", "baron", "nope"] });
    expect(junk.storyCleared).toEqual(["shore", "baron"]);
    expect(junk.stats.bestStage).toBe(8);
  });

  it("story map override: stage map is the default, a map id or random can replace it", () => {
    expect(storyRulesFor("shore").mapId).toBe("island");
    expect(storyRulesFor("shore", "stage").mapId).toBe("island");
    expect(storyRulesFor("shore", "lagoon").mapId).toBe("lagoon");
    expect(storyRulesFor("tide", "frost").mapId).toBe("frost");
    expect(storyRulesFor("tide", "stage").mapId).toBe("lagoon");
    expect(storyRulesFor("tide", "bogus").mapId).toBe("lagoon");
    expect(storyRulesFor("shore", "random", () => 0.99).mapId).toBe(MAP_IDS[MAP_IDS.length - 1]);
    for (const id of MAP_IDS) expect(storyRulesFor("tide", id).mapId).toBe(id);
  });

  it("final boss: Baron Bumbershoot has 450 HP, one life and a bounce barrage special move", () => {
    const rules = { ...storyRulesFor("baron"), spawnItems: false, spawnHealth: false };
    const sim = new ArenaSim(seededRandom(9), rules);
    const h = sim.addHuman("h", "Hero", 0, 0, wrapWeapon("peashooter"), 0);
    sim.fillFixedBots();
    const bots = [...sim.players.values()].filter((p) => p.bot);
    const boss = bots.find((p) => p.boss)!;
    expect(boss).toBeTruthy();
    expect(boss.name).toBe("Baron Bumbershoot");
    expect(boss.hp).toBe(450);
    expect(boss.livesLeft).toBe(1);
    expect(boss.bossMove).toBe("bounce");
    expect(bots.filter((p) => !p.boss).length).toBe(STAGES[7].bots);
    // Clear the side bots, put the boss in the open and wait for the special move.
    for (const p of bots) if (!p.boss) sim.players.delete(p.id);
    boss.x = 800;
    boss.y = 900;
    boss.protectIn = 0;
    h.x = 120;
    h.y = 120;
    h.protectIn = 1e9;
    sim.events.length = 0;
    let movedAt = -1;
    let balls = 0;
    run(sim, 4200, FRAME, () => {
      if (movedAt < 0 && sim.events.some((e) => e.type === "bossMove" && e.id === boss.id)) {
        movedAt = sim.time;
        balls = [...sim.projectiles.values()].filter((p) => p.owner === boss.id).length;
      }
    });
    expect(movedAt).toBeGreaterThanOrEqual(3400);
    expect(movedAt).toBeLessThan(3900);
    expect(balls).toBeGreaterThanOrEqual(8);
    expect(sim.events.some((e) => e.type === "bossMove" && e.id === boss.id)).toBe(true);
  });

  it("final boss: knocking Baron Bumbershoot out clears stage 8 and the run", () => {
    const sim = new ArenaSim(seededRandom(10), { ...storyRulesFor("baron"), spawnItems: false, spawnHealth: false });
    const h = sim.addHuman("h", "Hero", 0, 0, wrapWeapon("broadsword"), 0);
    sim.fillFixedBots();
    const bots = [...sim.players.values()].filter((p) => p.bot);
    const boss = bots.find((p) => p.boss)!;
    for (const p of bots) if (!p.boss) sim.players.delete(p.id);
    boss.x = 500;
    boss.y = 700;
    boss.hp = 5;
    boss.protectIn = 0;
    boss.stunIn = 1e9;
    boss.specialIn = 1e9;
    h.x = 434;
    h.y = 700;
    h.protectIn = 1e9;
    sim.events.length = 0;
    sim.setHumanInput("h", { aim: 0, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    expect(boss.alive).toBe(false);
    expect(sim.phase).toBe("ended");
    expect(sim.result).toBe("win");
    expect(sim.endReason).toBe("boss");
    expect(sim.players.get("h")!.score).toBe(1);
  });
});

