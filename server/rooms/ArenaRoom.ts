// Colyseus room: owns one ArenaSim, applies inputs, broadcasts events, syncs schema state.
// The room type (arena / story / pve / custom) and the rules it was created with decide the
// match rules. Joiners cannot change the rules of a match that is already running.
import type { Client } from "@colyseus/core";
import { Room } from "@colyseus/core";
import { ArenaSim, type SimEvent } from "../../src/shared/sim";
import {
  HIT_FLASH_MS,
  INTERMISSION_MS,
  MAX_HUMANS,
  NAME_MAX,
  RECONNECT_SECONDS,
  SKIN_COUNT,
} from "../../src/shared/constants";
import { wrapPerk } from "../../src/shared/perks";
import { wrapSkill } from "../../src/shared/skills";
import { wrapWeapon } from "../../src/shared/weapons";
import {
  ONLINE_RULES,
  describeRules,
  resolveMapChoice,
  rulesForCustom,
  rulesForPve,
  type GameMode,
  type MatchRules,
} from "../../src/shared/rules";
import { mapById } from "../../src/shared/maps";
import { storyRulesFor } from "../../src/shared/story";
import { sanitizeNodes } from "../../src/shared/skilltree";
import { ArenaState, PickupState, PlayerState, ProjectileState, TurretState } from "./ArenaState";

export interface JoinOptions {
  name?: string;
  skin?: number;
  perk?: number | string;
  weapon?: number | string;
  skill?: number | string;
  /** Story room: stage id or 0-based stage index. */
  stage?: number | string;
  /** PvE room: bot count and difficulty. */
  botCount?: number;
  difficulty?: string;
  /** Map pick: a map id or "random" (default). Story also accepts "stage". */
  map?: string;
  /** Custom room: timerMin, lives, spawnItems, spawnHealth, spawnRate, map, botCount, difficulty (or inside `custom`). */
  timerMin?: number;
  lives?: number;
  spawnItems?: boolean;
  spawnHealth?: boolean;
  spawnRate?: string;
  custom?: Record<string, unknown>;
  /** Spent skill tree nodes (id -> rank). Cleaned on join; read once and fixed for this fighter. */
  nodes?: Record<string, unknown>;
}

function cleanName(raw: unknown): string {
  const name = String(raw ?? "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX);
  return name || "Archer";
}

function cleanSkin(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return ((Math.floor(n) % SKIN_COUNT) + SKIN_COUNT) % SKIN_COUNT;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Rules for a room, decided by the room type and the options of the client that created it. */
export function rulesForRoom(roomName: string, options: JoinOptions = {}): MatchRules {
  const opts = options ?? {};
  if (roomName === "story") return storyRulesFor(opts.stage, opts.map);
  if (roomName === "pve") return rulesForPve(opts);
  if (roomName === "custom") {
    const raw = opts.custom && typeof opts.custom === "object" ? opts.custom : opts;
    return rulesForCustom(raw);
  }
  // Online: random map unless the host (the room creator) picked one.
  return { ...ONLINE_RULES, mapId: resolveMapChoice(opts.map, "random") };
}

export class ArenaRoom extends Room {
  state = new ArenaState();
  maxClients = MAX_HUMANS;
  patchRate = 50;

  private sim!: ArenaSim;
  private rules: MatchRules = { ...ONLINE_RULES };
  private rulesText = "";

  onCreate(options: JoinOptions = {}): void {
    this.autoDispose = true;
    // Story, PvE and custom rooms are made fresh per match by their creator; online is the public arena.
    const mode: GameMode = this.roomName === "story" ? "story" : this.roomName === "pve" ? "pve" : this.roomName === "custom" ? "custom" : "online";
    this.rules = rulesForRoom(this.roomName, options);
    this.rulesText = `${describeRules(this.rules)} · ${mapById(this.rules.mapId).name}`;
    this.sim = new ArenaSim(Math.random, this.rules);
    // Fixed-bot matches (story, PvE, custom) get their bots before the player arrives.
    this.sim.fillFixedBots();
    this.maxClients = mode === "online" || mode === "custom" ? MAX_HUMANS : 1;

    this.onMessage("input", (client: Client, message: unknown) => {
      if (!message || typeof message !== "object") return;
      this.sim.setHumanInput(client.sessionId, message as Record<string, number | boolean>);
    });
    this.setSimulationInterval((dt) => this.tick(dt), 1000 / 60);
    this.syncState();
  }

  onJoin(client: Client, options: JoinOptions = {}): void {
    const name = cleanName(options?.name);
    const skin = cleanSkin(options?.skin);
    // Loadout: bad values fall back (or wrap) to a valid perk, weapon and skill.
    const perk = wrapPerk(options?.perk);
    const weapon = wrapWeapon(options?.weapon);
    const skill = wrapSkill(options?.skill);
    // Skill tree nodes: cleaned here (ranks clamped, requirements checked, at most 19 points).
    // They are only read at join; there is no message that can change a fighter's nodes mid-match.
    const nodes = sanitizeNodes(options?.nodes);
    this.sim.addHuman(client.sessionId, name, skin, perk, weapon, skill, nodes);
    this.sim.balanceBots();
    this.syncState();
  }

  /** Unexpected disconnect: hold the seat and let the SDK reconnect for a few seconds. */
  onDrop(client: Client): void {
    this.sim.setConnected(client.sessionId, false);
    this.syncState();
    this.allowReconnection(client, RECONNECT_SECONDS).catch(() => {
      // Reconnection window closed. onLeave() removes the player.
    });
  }

  onReconnect(client: Client): void {
    this.sim.setConnected(client.sessionId, true);
    this.syncState();
  }

  /** Consented leave, or the reconnect window has closed. */
  onLeave(client: Client): void {
    this.sim.removeHuman(client.sessionId);
    this.sim.balanceBots();
    this.syncState();
  }

  onDispose(): void {
    // The simulation interval is cleared by Colyseus. Nothing else to release.
  }

  /** Advance the simulation one step. Public so tests can drive the room by hand. */
  tick(dtMs: number): void {
    this.sim.step(dtMs);
    this.flushEvents(this.sim.events.splice(0, this.sim.events.length));
    this.syncState();
  }

  /** Read-only view for tests and debugging. */
  get simulation(): ArenaSim {
    return this.sim;
  }

  private flushEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case "shot":
        case "hit":
        case "thud":
        case "swing":
        case "explode":
        case "chain":
        case "reflect":
        case "skill":
        case "respawn":
        case "pickup":
        case "bossMove":
          this.broadcast(ev.type, ev);
          break;
        case "matchEnd":
          this.broadcast("matchEnd", {
            outcome: ev.outcome,
            reason: ev.reason,
            ranking: ev.ranking,
            winnerIds: ev.winnerIds,
          });
          break;
        case "roundStart":
          this.broadcast("roundStart", { round: ev.round });
          break;
        case "roundEnd":
          this.broadcast("roundEnd", { round: ev.round, ranking: ev.ranking, winnerIds: ev.winnerIds });
          break;
      }
    }
  }

  private syncState(): void {
    const sim = this.sim;
    const st = this.state;

    st.phase = sim.phase;
    st.round = sim.round;
    const infinite = sim.rules.timerSec <= 0;
    st.timerInfinite = infinite;
    st.timeLeft = infinite ? 0 : Math.max(0, (sim.phaseEndsAt - sim.time) / 1000);
    st.phaseTotal = sim.phase === "intermission" ? INTERMISSION_MS / 1000 : Math.max(1, sim.rules.timerSec);
    st.mode = sim.rules.mode;
    st.rulesText = this.rulesText;
    st.result = sim.result;
    st.endReason = sim.endReason;
    st.stageName = sim.rules.stageName;
    st.goalText = sim.rules.goalText;
    st.mapId = sim.map.id;
    st.mapName = sim.map.name;

    let humans = 0;
    for (const [id, p] of sim.players) {
      if (!p.bot) humans++;
      let sp = st.players.get(id);
      if (!sp) {
        sp = new PlayerState();
        st.players.set(id, sp);
      }
      sp.name = p.name;
      sp.skin = p.skin;
      sp.perk = p.perk;
      sp.weapon = p.weapon;
      sp.skill = p.skill;
      sp.bot = p.bot;
      sp.x = round2(p.x);
      sp.y = round2(p.y);
      sp.aim = round2(p.aim);
      sp.hp = Math.max(0, Math.round(p.hp));
      sp.score = Math.min(255, p.score);
      sp.alive = p.alive;
      sp.charge = round2(p.charge);
      sp.drawing = p.drawing;
      sp.respawnIn = round2(Math.max(0, p.respawnIn) / 1000);
      sp.hitFlash = round2(Math.max(0, p.hitFlash) / HIT_FLASH_MS);
      sp.spawnAge = round2(Math.min(99, p.spawnAnim / 1000));
      sp.shielded = p.protectIn > 0;
      sp.connected = p.connected;
      sp.skillCooldown = round2(Math.max(0, p.skillCooldown) / 1000);
      sp.shield = Math.max(0, Math.round(p.shieldHp));
      sp.reflecting = p.reflectIn > 0;
      sp.invulnerable = p.invulnIn > 0;
      sp.frozen = p.slowIn > 0;
      sp.stunned = p.stunIn > 0;
      sp.burning = p.burnMs > 0;
      sp.dashing = p.dashIn > 0;
      sp.lives = p.livesLeft;
      sp.eliminated = p.eliminated;
      sp.boss = p.boss;
      sp.power = p.powerIn > 0;
      sp.rapid = p.rapidIn > 0;
      sp.swift = p.swiftIn > 0;
      sp.haste = p.hasteIn > 0;
      sp.vamp = p.vampIn > 0;
      sp.bouncy = p.bouncyIn > 0;
      sp.twin = p.twinIn > 0;
      sp.heavy = p.heavyIn > 0;
      sp.golden = p.goldIn > 0;
    }
    st.humans = humans;
    for (const id of [...st.players.keys()]) {
      if (!sim.players.has(id)) st.players.delete(id);
    }

    for (const [id, pr] of sim.projectiles) {
      const key = String(id);
      let sp = st.projectiles.get(key);
      if (!sp) {
        sp = new ProjectileState();
        st.projectiles.set(key, sp);
      }
      sp.x = round2(pr.x);
      sp.y = round2(pr.y);
      sp.vx = round2(pr.vx);
      sp.vy = round2(pr.vy);
      sp.angle = round2(pr.angle);
      sp.skin = pr.skin;
      sp.weapon = pr.weapon;
      sp.kind = pr.kind;
      sp.color = pr.color;
      sp.size = round2(pr.size);
      sp.chargePct = Math.round(pr.charge * 100);
      sp.stuck = pr.stuck;
      sp.ttl = round2(Math.max(0, pr.stuck ? Math.max(pr.stuckIn, pr.fuseMs > 0 ? pr.life : 0) : pr.life) / 1000);
    }
    for (const key of [...st.projectiles.keys()]) {
      if (!sim.projectiles.has(Number(key))) st.projectiles.delete(key);
    }

    for (const [id, t] of sim.turrets) {
      const key = String(id);
      let stt = st.turrets.get(key);
      if (!stt) {
        stt = new TurretState();
        st.turrets.set(key, stt);
      }
      stt.x = round2(t.x);
      stt.y = round2(t.y);
      stt.angle = round2(t.angle);
      stt.owner = t.owner;
      stt.ttl = round2(Math.max(0, t.in) / 1000);
    }
    for (const key of [...st.turrets.keys()]) {
      if (!sim.turrets.has(Number(key))) st.turrets.delete(key);
    }

    for (const [id, pk] of sim.pickups) {
      const key = String(id);
      let spk = st.pickups.get(key);
      if (!spk) {
        spk = new PickupState();
        st.pickups.set(key, spk);
      }
      spk.kind = pk.kind;
      spk.buff = pk.buff;
      spk.x = round2(pk.x);
      spk.y = round2(pk.y);
      spk.ttl = round2(Math.max(0, pk.ttl) / 1000);
    }
    for (const key of [...st.pickups.keys()]) {
      if (!sim.pickups.has(Number(key))) st.pickups.delete(key);
    }
  }
}
