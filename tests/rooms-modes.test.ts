// Room tests for the game modes: the server sets the rules for custom, PvE and story rooms,
// and a second client cannot change the rules of a running match.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, type Room } from "@colyseus/sdk";
import { createGameServer } from "../server/app";
import { maxHpForPlayer } from "../src/shared/rules";
import { MAP_IDS, mapById } from "../src/shared/maps";

(process as unknown as { send?: unknown }).send = undefined;

const PORT = 2767;
const URL = `http://127.0.0.1:${PORT}`;

let server: ReturnType<typeof createGameServer>;
const clients: Client[] = [];

async function waitFor(cond: () => boolean, label: string, ms = 9000): Promise<void> {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for: ${label}`);
}

function count(room: Room, bot?: boolean): number {
  const players = (room.state as any)?.players;
  if (!players) return 0;
  let n = 0;
  for (const p of players.values()) if (bot === undefined || p.bot === bot) n++;
  return n;
}

async function newClient(): Promise<Client> {
  const c = new Client(URL);
  clients.push(c);
  return c;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("game mode rooms over real connections", () => {
  beforeAll(async () => {
    server = createGameServer();
    await server.listen(PORT, "127.0.0.1");
  });

  afterAll(async () => {
    try {
      await server.gracefullyShutdown(false);
    } catch {
      /* already closed */
    }
    await sleep(250);
  });

  it("custom room: infinite time, stock lives, fixed bots; a joiner cannot change the rules", async () => {
    const c1 = await newClient();
    const room = await c1.create("custom", {
      name: "Host",
      custom: { timerMin: 0, lives: 3, spawnItems: true, spawnHealth: false, botCount: 2, difficulty: "hard" },
    });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "host in state");
    const st = room.state as any;
    expect(st.mode).toBe("custom");
    expect(st.timerInfinite).toBe(true);
    expect(st.timeLeft).toBe(0);
    expect(st.rulesText).toContain("Infinite time");
    expect(st.rulesText).toContain("3 lives");
    expect(st.rulesText).toContain("items on");
    expect(st.rulesText).toContain("health off");
    expect(st.rulesText).toContain("2 bots");
    expect(count(room, false)).toBe(1);
    expect(count(room, true)).toBe(2);
    expect(st.players.get(room.sessionId).lives).toBe(3);
    expect(st.phase).toBe("playing");

    const rulesBefore = st.rulesText;

    // A second player joins the same room with very different settings: they are ignored.
    const c2 = await newClient();
    const room2 = await c2.joinById(room.roomId, {
      name: "Late",
      custom: { timerMin: 30, lives: 0, spawnItems: false, spawnHealth: true, botCount: 0, difficulty: "easy" },
      timerMin: 30,
      lives: 0,
    });
    await waitFor(() => count(room, false) === 2, "second human in the custom room");
    for (const ev of ["pickup", "matchEnd", "shot", "hit", "thud", "swing", "explode", "chain", "reflect"]) room2.onMessage(ev, () => undefined);
    await sleep(300);
    expect(st.rulesText).toBe(rulesBefore);
    expect(st.timerInfinite).toBe(true);
    expect(st.timeLeft).toBe(0);
    expect(count(room, true)).toBe(2);
    expect(st.players.get(room.sessionId).lives).toBe(3);
    expect(st.players.get(room2.sessionId).lives).toBe(3);

    // A client that tries to send new rules or a fake mode gets nothing changed.
    room2.send("rules", { timerMin: 30, lives: 0, mode: "online" });
    room2.send("custom", { timerMin: 30, lives: 0 });
    await sleep(300);
    expect(st.mode).toBe("custom");
    expect(st.rulesText).toBe(rulesBefore);
    expect(st.timerInfinite).toBe(true);

    // Items are on: a power-up drops on the map on its timer; health never does.
    await waitFor(() => st.pickups.size >= 1, "item pickup to drop", 8000);
    for (const pk of st.pickups.values()) expect(pk.kind).toBe("item");

    await room2.leave(true);
    await room.leave(true);
  }, 20000);

  it("custom room: with both spawn toggles off and a short timer, no pickups drop", async () => {
    const c = await newClient();
    const room = await c.create("custom", {
      name: "Calm",
      custom: { timerMin: 1, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" },
    });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "calm player in state");
    const st = room.state as any;
    expect(st.mode).toBe("custom");
    expect(st.timerInfinite).toBe(false);
    expect(st.timeLeft).toBeGreaterThan(50);
    expect(st.timeLeft).toBeLessThanOrEqual(60);
    expect(st.rulesText).toContain("1 minute");
    expect(st.rulesText).toContain("∞ lives");
    expect(st.rulesText).toContain("items off");
    expect(st.rulesText).toContain("health off");
    expect(st.rulesText).toContain("no bots");
    expect(count(room, true)).toBe(0);

    // Past the first item (4 s) and health (5 s) drop times: still nothing.
    await sleep(5600);
    expect(st.pickups.size).toBe(0);
    await room.leave(true);
  }, 15000);

  it("PvE room: uses the picked bot count and difficulty, spawns on, and takes one player only", async () => {
    const c = await newClient();
    const room = await c.create("pve", { name: "Solo", botCount: 2, difficulty: "hard" });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "pve player in state");
    const st = room.state as any;
    expect(st.mode).toBe("pve");
    expect(st.timerInfinite).toBe(false);
    expect(st.rulesText).toContain("Hard");
    expect(st.rulesText).toContain("2 bots");
    expect(st.rulesText).toContain("items on");
    expect(st.rulesText).toContain("health on");
    expect(st.rulesText).toContain("∞ lives");
    expect(count(room, false)).toBe(1);
    expect(count(room, true)).toBe(2);
    expect(st.timeLeft).toBeGreaterThan(100);

    // A second player cannot join a solo PvE match.
    const c2 = await newClient();
    let joined = false;
    try {
      const r2 = await c2.joinById(room.roomId, { name: "Crasher" });
      joined = true;
      await r2.leave(true);
    } catch {
      joined = false;
    }
    expect(joined).toBe(false);
    expect(count(room, false)).toBe(1);

    // Bot count is clamped: 99 bots becomes 6.
    const c3 = await newClient();
    const big = await c3.create("pve", { name: "Big", botCount: 99, difficulty: "easy" });
    await waitFor(() => (big.state as any)?.players?.has(big.sessionId), "big pve in state");
    expect(count(big, true)).toBe(6);
    expect((big.state as any).rulesText).toContain("Easy");
    await big.leave(true);
    await room.leave(true);
  }, 20000);

  it("story rooms: stage 2 is a survive stage and the last stage has the 300 HP boss", async () => {
    const c1 = await newClient();
    const meadow = await c1.create("story", { name: "Hero", stage: "meadow" });
    await waitFor(() => (meadow.state as any)?.players?.has(meadow.sessionId), "meadow player in state");
    const m = meadow.state as any;
    expect(m.mode).toBe("story");
    expect(m.stageName).toBe("Stage 2: Bouncy Meadow");
    expect(m.goalText).toBe("Survive 45 seconds without going down");
    expect(m.rulesText).toContain("Survive 45 seconds");
    expect(m.rulesText).toContain("1 life");
    expect(m.timerInfinite).toBe(false);
    expect(m.timeLeft).toBeLessThanOrEqual(45);
    expect(count(meadow, false)).toBe(1);
    expect(count(meadow, true)).toBe(3);
    expect(m.players.get(meadow.sessionId).lives).toBe(1);
    await meadow.leave(true);

    const c2 = await newClient();
    const crag = await c2.create("story", { name: "Hero", stage: "crag" });
    await waitFor(() => (crag.state as any)?.players?.has(crag.sessionId), "crag player in state");
    const s = crag.state as any;
    expect(s.stageName).toBe("Stage 5: Crown of Crag");
    expect(s.rulesText).toContain("Captain Crag");
    expect(count(crag, false)).toBe(1);
    expect(count(crag, true)).toBe(3);
    let boss: any = null;
    for (const p of s.players.values()) if (p.boss) boss = p;
    expect(boss).toBeTruthy();
    expect(boss.name).toBe("Captain Crag");
    expect(boss.hp).toBe(300);
    expect(boss.lives).toBe(1);
    expect(s.players.get(crag.sessionId).lives).toBe(3);
    await crag.leave(true);
  }, 20000);

  it("online room still uses the online rules: 2 minutes, spawns on, bots fill the room", async () => {
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Online" });
    await waitFor(() => count(room) === 6, "online room filled");
    const st = room.state as any;
    expect(st.mode).toBe("online");
    expect(st.timerInfinite).toBe(false);
    expect(st.timeLeft).toBeGreaterThan(100);
    expect(st.rulesText).toContain("2 minutes");
    expect(st.rulesText).toContain("∞ lives");
    expect(st.rulesText).toContain("items on");
    expect(st.rulesText).toContain("health on");
    expect(st.rulesText).toContain("bots fill");
    expect(st.players.get(room.sessionId).lives).toBe(-1);
    await room.leave(true);
  }, 15000);

  it("every map loads on the server: collision data, map name in the HUD line, random picks resolved", async () => {
    for (const id of MAP_IDS) {
      const c = await newClient();
      const room = await c.create("custom", {
        name: "Mapper",
        map: id,
        custom: { map: id, timerMin: 1, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" },
      });
      await waitFor(() => (room.state as any)?.players?.has(room.sessionId), `${id} player in state`);
      const st = room.state as any;
      expect(st.mapId).toBe(id);
      expect(st.mapName).toBe(mapById(id).name);
      expect(st.rulesText).toContain(mapById(id).name);
      await room.leave(true);
    }
    // Random pick: the server rolls one concrete map and shows it.
    const c = await newClient();
    const rnd = await c.create("custom", {
      name: "Random",
      custom: { map: "random", timerMin: 1, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" },
    });
    await waitFor(() => (rnd.state as any)?.players?.has(rnd.sessionId), "random player in state");
    const rs = rnd.state as any;
    expect(MAP_IDS).toContain(rs.mapId);
    expect(rs.rulesText).toContain(rs.mapName);
    await rnd.leave(true);

    // Story stage 6 plays on Lagoon Lanes; stage 8 is the 450 HP goofy boss on the Spire.
    const c2 = await newClient();
    const tide = await c2.create("story", { name: "Hero", stage: "tide" });
    await waitFor(() => (tide.state as any)?.players?.has(tide.sessionId), "tide player in state");
    const ts = tide.state as any;
    expect(ts.stageName).toContain("Stage 6");
    expect(ts.mapId).toBe("lagoon");
    expect(ts.mapName).toBe("Lagoon Lanes");
    expect(ts.rulesText).toContain("Lagoon Lanes");
    await tide.leave(true);

    const c3 = await newClient();
    const baron = await c3.create("story", { name: "Hero", stage: "baron" });
    await waitFor(() => (baron.state as any)?.players?.has(baron.sessionId), "baron player in state");
    const bs = baron.state as any;
    expect(bs.mapId).toBe("spire");
    expect(bs.rulesText).toContain("Baron Bumbershoot");
    let boss: any = null;
    for (const p of bs.players.values()) if (p.boss) boss = p;
    expect(boss).toBeTruthy();
    expect(boss.name).toBe("Baron Bumbershoot");
    expect(boss.hp).toBe(450);
    await baron.leave(true);
  }, 30000);

  it("skill tree nodes: sent at join, cleaned by the server, and fixed for the match", async () => {
    const c1 = await newClient();
    const room = await c1.create("custom", {
      name: "Veteran",
      perk: 0,
      nodes: { tough: 2, sharp: 3, quick: 2, bogus: 5 },
      custom: { timerMin: 1, lives: 0, spawnItems: false, spawnHealth: false, botCount: 0, difficulty: "normal" },
    });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "veteran in state");
    const st = room.state as any;
    const base = maxHpForPlayer(0);
    expect(st.mode).toBe("custom");
    // Thick Skin 2 = +16 max HP. quick is dropped (it needs Sharpened Tips 1 first); bogus is unknown.
    expect(st.players.get(room.sessionId).hp).toBe(base + 16);

    // A joiner's nodes are cleaned too: tough 9 clamps to 3 (+24 HP); quick without its prerequisite is dropped.
    const c2 = await newClient();
    const room2 = await c2.joinById(room.roomId, { name: "Newbie", perk: 0, nodes: { tough: 9, quick: 2 } });
    await waitFor(() => count(room, false) === 2, "second player in the custom room");
    expect(st.players.get(room2.sessionId).hp).toBe(base + 24);
    // The first player's numbers did not move when the second joined.
    expect(st.players.get(room.sessionId).hp).toBe(base + 16);

    // There is no message that changes nodes or grants XP mid-match: the server drops the sender,
    // and nothing about the fighters changes.
    room2.send("nodes", { tough: 3, sharp: 3 });
    await sleep(400);
    expect(st.players.get(room.sessionId).hp).toBe(base + 16);
    const newbie = st.players.get(room2.sessionId);
    if (newbie) expect(newbie.hp).toBe(base + 24);

    await room.leave(true);
  }, 20000);
});
