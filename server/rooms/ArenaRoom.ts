// Colyseus room: owns one ArenaSim, applies inputs, broadcasts events, syncs schema state.
import type { Client } from "@colyseus/core";
import { Room } from "@colyseus/core";
import { ArenaSim, type SimEvent } from "../../src/shared/sim";
import {
  HIT_FLASH_MS,
  INTERMISSION_MS,
  MAX_HUMANS,
  NAME_MAX,
  RECONNECT_SECONDS,
  ROUND_MS,
  SKIN_COUNT,
} from "../../src/shared/constants";
import { wrapPerk } from "../../src/shared/perks";
import { ArenaState, ArrowState, PlayerState } from "./ArenaState";

export interface JoinOptions {
  name?: string;
  skin?: number;
  perk?: number | string;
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

export class ArenaRoom extends Room {
  state = new ArenaState();
  maxClients = MAX_HUMANS;
  patchRate = 50;

  private sim = new ArenaSim();
  private syncedIds = new Set<string>();

  onCreate(): void {
    this.autoDispose = true;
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
    // The selected perk: index into PERKS (0..PERK_COUNT-1), bad values fall back to the first perk.
    const perk = wrapPerk(options?.perk);
    this.sim.addHuman(client.sessionId, name, skin, perk);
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
          this.broadcast("shot", ev);
          break;
        case "hit":
          this.broadcast("hit", ev);
          break;
        case "thud":
          this.broadcast("thud", ev);
          break;
        case "respawn":
          this.broadcast("respawn", ev);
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
    st.timeLeft = Math.max(0, (sim.phaseEndsAt - sim.time) / 1000);
    st.phaseTotal = (sim.phase === "playing" ? ROUND_MS : INTERMISSION_MS) / 1000;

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
    }
    st.humans = humans;
    for (const id of [...st.players.keys()]) {
      if (!sim.players.has(id)) st.players.delete(id);
    }

    for (const [id, a] of sim.arrows) {
      const key = String(id);
      let sa = st.arrows.get(key);
      if (!sa) {
        sa = new ArrowState();
        st.arrows.set(key, sa);
      }
      sa.x = round2(a.x);
      sa.y = round2(a.y);
      sa.vx = round2(a.vx);
      sa.vy = round2(a.vy);
      sa.angle = round2(a.angle);
      sa.skin = a.skin;
      sa.chargePct = Math.round(a.charge * 100);
      sa.stuck = a.stuck;
      sa.ttl = round2(Math.max(0, a.stuck ? a.stuckIn : a.life) / 1000);
    }
    for (const key of [...st.arrows.keys()]) {
      if (!sim.arrows.has(Number(key))) st.arrows.delete(key);
    }
  }
}
