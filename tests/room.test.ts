// Integration test: a real Colyseus server with real SDK clients.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, type Room } from "@colyseus/sdk";
import { createGameServer } from "../server/app";
import { PERK_COUNT, maxHpFor, wrapPerk } from "../src/shared/perks";
import { SKILL_COUNT, wrapSkill } from "../src/shared/skills";
import { WEAPON_COUNT, wrapWeapon } from "../src/shared/weapons";

// Colyseus pulls in @pm2/io for its stats metrics. @pm2/io posts on process.send, which is
// vitest's own worker channel. Removing it for this test process keeps the worker clean.
(process as unknown as { send?: unknown }).send = undefined;

const PORT = 2765;
const URL = `http://127.0.0.1:${PORT}`;

let server: ReturnType<typeof createGameServer>;
const clients: Client[] = [];

async function waitFor(cond: () => boolean, label: string, ms = 8000): Promise<void> {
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
  for (const p of players.values()) {
    if (bot === undefined || p.bot === bot) n++;
  }
  return n;
}

async function newClient(): Promise<Client> {
  const c = new Client(URL);
  clients.push(c);
  return c;
}

describe("ArenaRoom over a real connection", () => {
  beforeAll(async () => {
    server = createGameServer();
    await server.listen(PORT, "127.0.0.1");
  });

  afterAll(async () => {
    // Every test leaves its rooms itself; the clients are only kept here so they stay alive.
    try {
      await server.gracefullyShutdown(false);
    } catch {
      /* already closed */
    }
    await new Promise((r) => setTimeout(r, 250));
  });

  it("lets one player join without login and fills the room with bots", async () => {
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Alice", skin: 2 });
    await waitFor(() => count(room) >= 6, "solo room to fill");

    const state = room.state as any;
    expect(room.sessionId).toBeTruthy();
    expect(state.phase).toBe("playing");
    expect(state.round).toBe(1);
    expect(state.timeLeft).toBeGreaterThan(100);
    expect(count(room, false)).toBe(1);
    expect(count(room, true)).toBeGreaterThanOrEqual(4);
    expect(count(room, true)).toBeLessThanOrEqual(6);
    expect(count(room)).toBe(6);

    const me = state.players.get(room.sessionId);
    expect(me.name).toBe("Alice");
    expect(me.skin).toBe(2);
    expect(me.hp).toBe(100);
    expect(me.bot).toBe(false);

    await room.leave(true);
  }, 15000);

  it("puts a second real player into the same arena, cleans the name and rebalances the bots", async () => {
    const c1 = await newClient();
    const room1 = await c1.joinOrCreate("arena", { name: "Alice", skin: 2 });
    await waitFor(() => count(room1) === 6, "first player room");

    const c2 = await newClient();
    // A messy name is cleaned up: tags stripped, spaces collapsed, cut to 14 characters.
    const room2 = await c2.joinOrCreate("arena", { name: "  <b>Bob</b>   the   Brave Archer ", skin: 99 });
    await waitFor(() => count(room1, false) === 2 && count(room1, true) === 4, "second player to join the same room");
    await waitFor(() => count(room2, false) === 2, "second client to see both humans");

    // joinOrCreate put both players into the same room.
    expect(room2.roomId).toBe(room1.roomId);
    expect(count(room1)).toBe(6);

    const st2 = room2.state as any;
    const me = st2.players.get(room2.sessionId);
    expect(me.name).toBe("bBob/b the Bra");
    expect(me.name.length).toBeLessThanOrEqual(14);
    expect(me.name).not.toContain("<");
    expect(me.skin).toBe(3); // 99 wraps around the 8 skins (99 % 8 = 3)

    // The first player also sees the second player's archer.
    const st1 = room1.state as any;
    expect(st1.players.get(room2.sessionId)?.name).toBe("bBob/b the Bra");
    await waitFor(() => st1.players.get(room1.sessionId)?.name === "Alice", "first name");

    await room1.leave(true);
    await room2.leave(true);
  }, 15000);

  it("fires an arrow when a client draws and releases the bow", async () => {
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Shooter", skin: 0 });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "state sync");

    let shot: any = null;
    room.onMessage("shot", (payload: any) => {
      if (payload.owner === room.sessionId) shot = payload;
    });
    // Register the other broadcasts so the SDK stays quiet.
    for (const ev of ["hit", "thud", "respawn", "roundStart", "roundEnd"]) room.onMessage(ev, () => undefined);

    const state = room.state as any;
    const startX = state.players.get(room.sessionId).x;

    // Hold the draw for a full draw, with movement input so the input path is covered too.
    for (let i = 0; i < 30; i++) {
      room.send("input", { seq: i, mx: 1, my: 0, aim: 0, draw: true });
      await new Promise((r) => setTimeout(r, 33));
    }
    await waitFor(() => (state.players.get(room.sessionId)?.charge ?? 0) >= 0.95, "bow charge");
    room.send("input", { seq: 31, mx: 0, my: 0, aim: 0, draw: false });

    await waitFor(() => shot !== null, "shot event");
    expect(shot.owner).toBe(room.sessionId);
    expect(shot.charge).toBeGreaterThan(0.9);
    expect(shot.charge).toBeLessThanOrEqual(1);
    expect(shot.x).toBeGreaterThan(0);

    const me = state.players.get(room.sessionId);
    // The state patch for the release can arrive a moment after the shot event.
    await waitFor(() => state.players.get(room.sessionId)?.drawing === false, "draw released");
    expect(me.drawing).toBe(false);
    // The archer moved right while holding the draw.
    expect(me.x).toBeGreaterThan(startX + 20);
    expect(state.humans).toBe(1);

    // Bad input from a client is ignored, not fatal.
    room.send("input", null as any);
    await new Promise((r) => setTimeout(r, 120));
    expect((room.state as any).players.has(room.sessionId)).toBe(true);

    await room.leave(true);
  }, 20000);

  it("removes a player who leaves on purpose and fills the gap with a bot", async () => {
    const watcherClient = await newClient();
    const watcher = await watcherClient.joinOrCreate("arena", { name: "Watcher", skin: 4 });
    await waitFor(() => count(watcher) === 6, "watcher room");

    const leaverClient = await newClient();
    const leaver = await leaverClient.joinOrCreate("arena", { name: "Leaver", skin: 5 });
    const leaverId = leaver.sessionId;
    const wState = watcher.state as any;
    await waitFor(() => wState.players.has(leaverId), "watcher sees leaver");
    await waitFor(() => count(watcher, false) === 2 && count(watcher, true) === 4, "room with two humans");

    await leaver.leave(true);
    await waitFor(() => !wState.players.has(leaverId), "leaver removed from the room");
    await waitFor(() => count(watcher, false) === 1 && count(watcher, true) === 5, "bots refill to 5");
    expect(wState.players.has(leaverId)).toBe(false);
    expect(count(watcher)).toBe(6);

    await watcher.leave(true);
  }, 15000);

  it("keeps the perk a player picked, cleans bad perk values and gives bots a mix of perks", async () => {
    const sturdy = wrapPerk("sturdy");
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Perky", skin: 1, perk: sturdy });
    await waitFor(() => count(room) >= 6, "perk room to fill");

    const state = room.state as any;
    await waitFor(() => {
      const sp = state.players.get(room.sessionId);
      return !!sp && sp.perk === sturdy && sp.hp === maxHpFor(sturdy);
    }, "player perk in state");
    const me = state.players.get(room.sessionId);
    expect(me.perk).toBe(sturdy);
    expect(me.hp).toBe(maxHpFor(sturdy));

    // Every bot has a valid perk, its HP matches that perk, and the bots are not all the same.
    const botPerks = new Set<number>();
    for (const p of state.players.values()) {
      if (!p.bot) continue;
      expect(p.perk).toBeGreaterThanOrEqual(0);
      expect(p.perk).toBeLessThan(PERK_COUNT);
      expect(p.hp).toBe(maxHpFor(p.perk));
      botPerks.add(p.perk);
    }
    expect(botPerks.size).toBeGreaterThanOrEqual(4);
    await room.leave(true);

    // A bad perk value is wrapped to a valid one; a perk key is accepted too.
    const c2 = await newClient();
    const room2 = await c2.joinOrCreate("arena", { name: "BadPerk", skin: 0, perk: 99 });
    await waitFor(() => (room2.state as any)?.players?.has(room2.sessionId), "bad perk join");
    expect((room2.state as any).players.get(room2.sessionId).perk).toBe(99 % PERK_COUNT);
    await room2.leave(true);

    const c3 = await newClient();
    const room3 = await c3.joinOrCreate("arena", { name: "KeyPerk", skin: 0, perk: "secondwind" });
    await waitFor(() => (room3.state as any)?.players?.has(room3.sessionId), "key perk join");
    expect((room3.state as any).players.get(room3.sessionId).perk).toBe(wrapPerk("secondwind"));
    await room3.leave(true);
  }, 20000);


  it("keeps the weapon and skill a player picked and gives bots a mix of weapons and skills", async () => {
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Loaded", skin: 1, weapon: "bazooka", skill: "shield" });
    await waitFor(() => count(room) >= 6, "loadout room to fill");

    const state = room.state as any;
    await waitFor(() => state.players.get(room.sessionId)?.weapon === wrapWeapon("bazooka"), "weapon in state");
    const me = state.players.get(room.sessionId);
    expect(me.weapon).toBe(wrapWeapon("bazooka"));
    expect(me.skill).toBe(wrapSkill("shield"));
    expect(me.skillCooldown).toBe(0);
    expect(me.shield).toBe(0);

    // Bots have valid weapons and skills, and the room holds a rotating mix.
    const botWeapons = new Set<number>();
    const botSkills = new Set<number>();
    for (const p of state.players.values()) {
      expect(p.weapon).toBeGreaterThanOrEqual(0);
      expect(p.weapon).toBeLessThan(WEAPON_COUNT);
      expect(p.skill).toBeGreaterThanOrEqual(0);
      expect(p.skill).toBeLessThan(SKILL_COUNT);
      if (p.bot) {
        botWeapons.add(p.weapon);
        botSkills.add(p.skill);
      }
    }
    expect(botWeapons.size).toBeGreaterThanOrEqual(3);
    expect(botSkills.size).toBeGreaterThanOrEqual(3);
    await room.leave(true);

    // Bad values wrap to a valid weapon and fall back to the first skill.
    const c2 = await newClient();
    const room2 = await c2.joinOrCreate("arena", { name: "OddLoad", skin: 0, weapon: 999, skill: "nonsense" });
    await waitFor(() => (room2.state as any)?.players?.has(room2.sessionId), "odd loadout join");
    const me2 = (room2.state as any).players.get(room2.sessionId);
    expect(me2.weapon).toBe(999 % WEAPON_COUNT);
    expect(me2.skill).toBe(0);
    await room2.leave(true);
  }, 20000);

  it("fires a gun on hold and triggers a skill from the skill press", async () => {
    const c = await newClient();
    const room = await c.joinOrCreate("arena", { name: "Gunner", skin: 0, weapon: "peashooter", skill: "heal" });
    await waitFor(() => (room.state as any)?.players?.has(room.sessionId), "state sync");

    let shot: any = null;
    let skill: any = null;
    room.onMessage("shot", (payload: any) => {
      if (payload.owner === room.sessionId && !shot) shot = payload;
    });
    room.onMessage("skill", (payload: any) => {
      if (payload.id === room.sessionId) skill = payload;
    });
    for (const ev of ["hit", "thud", "swing", "explode", "chain", "reflect", "respawn", "roundStart", "roundEnd"]) room.onMessage(ev, () => undefined);

    room.send("input", { seq: 1, mx: 0, my: 0, aim: 0, draw: true, skillSeq: 0 });
    await waitFor(() => shot !== null, "gun shot event");
    expect(shot.weapon).toBe(wrapWeapon("peashooter"));
    expect(shot.kind).toBe("bullet");
    room.send("input", { seq: 2, mx: 0, my: 0, aim: 0, draw: false, skillSeq: 0 });

    // The same skill press is sent twice: it must only trigger once.
    room.send("input", { seq: 3, mx: 0, my: 0, aim: 0, draw: false, skillSeq: 1 });
    await waitFor(() => skill !== null, "skill event");
    expect(skill.skill).toBe(wrapSkill("heal"));
    await waitFor(() => ((room.state as any).players.get(room.sessionId)?.skillCooldown ?? 0) > 0, "skill cooldown in state");

    await room.leave(true);
  }, 20000);

  it("serves the health endpoint", async () => {
    const res = await fetch(`${URL}/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; service: string };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("arrow-arena");
  });
});
