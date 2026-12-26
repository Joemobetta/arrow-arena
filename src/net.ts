// Colyseus client wrapper: join, input sending, room events and connection status.
import { Client, type Room } from "@colyseus/sdk";
import type { BotDifficulty, CustomSettings, GameMode } from "./shared/rules";

export type NetStatus = "reconnecting" | "reconnected" | "left" | "failed";
export type NetEventName =
  | "shot"
  | "hit"
  | "thud"
  | "swing"
  | "explode"
  | "chain"
  | "reflect"
  | "skill"
  | "respawn"
  | "pickup"
  | "bossMove"
  | "roundStart"
  | "roundEnd"
  | "matchEnd";

export interface JoinExtra {
  mode?: GameMode;
  /** Story room: 0-based stage index. */
  stage?: number;
  /** PvE room: bot count and difficulty. */
  pve?: { botCount: number; difficulty: BotDifficulty; map?: string };
  /** Custom room: full custom settings. */
  custom?: CustomSettings;
  /** Map pick: a map id, "random" or (story) "stage". Sent with every join. */
  map?: string;
  /** Spent skill tree nodes (id -> rank). Sent with every join; the server cleans them. */
  nodes?: Record<string, number>;
}

export interface NetHandlers {
  onRoom(room: Room): void;
  onEvent(type: NetEventName, payload: any): void;
  onStatus(status: NetStatus): void;
}

const ROOM_EVENTS: NetEventName[] = [
  "shot",
  "hit",
  "thud",
  "swing",
  "explode",
  "chain",
  "reflect",
  "skill",
  "respawn",
  "pickup",
  "bossMove",
  "roundStart",
  "roundEnd",
  "matchEnd",
];

export class Net {
  readonly client: Client;
  room: Room | null = null;
  private handlers: NetHandlers;

  constructor(handlers: NetHandlers) {
    this.handlers = handlers;
    const proto = location.protocol === "https:" ? "https:" : "http:";
    this.client = new Client(`${proto}//${location.host}`);
  }

  /**
   * Online joins the public arena room. Story, PvE and custom create a fresh room of their own,
   * so each match keeps the rules its creator picked.
   */
  async join(
    name: string,
    skin: number,
    perk: number,
    weapon: number,
    skill: number,
    extra: JoinExtra = {},
  ): Promise<Room> {
    const mode: GameMode = extra.mode ?? "online";
    const opts: Record<string, unknown> = { name, skin, perk, weapon, skill, mode, nodes: extra.nodes ?? {} };
    if (mode === "story") opts.stage = extra.stage ?? 0;
    if (mode === "pve") {
      opts.botCount = extra.pve?.botCount;
      opts.difficulty = extra.pve?.difficulty;
    }
    if (mode === "custom") opts.custom = extra.custom;
    if (extra.map !== undefined) opts.map = extra.map;
    const room =
      mode === "online" ? await this.client.joinOrCreate("arena", opts) : await this.client.create(mode, opts);
    this.attach(room);
    return room;
  }

  private attach(room: Room): void {
    this.room = room;
    for (const ev of ROOM_EVENTS) {
      room.onMessage(ev, (payload: unknown) => this.handlers.onEvent(ev, payload));
    }
    // The SDK reconnects by itself after a drop. We mirror its state to the UI.
    room.onDrop(() => this.handlers.onStatus("reconnecting"));
    room.onReconnect(() => this.handlers.onStatus("reconnected"));
    room.onLeave((code: number) => {
      if (this.room === room) this.room = null;
      this.handlers.onStatus(code === 1000 ? "left" : "failed");
    });
    this.handlers.onRoom(room);
  }

  sendInput(payload: { seq: number; mx: number; my: number; aim: number; draw: boolean; skillSeq: number }): void {
    if (!this.room) return;
    try {
      this.room.send("input", payload);
    } catch {
      // Connection is down; the SDK buffers or reconnects. Nothing to do here.
    }
  }

  async leave(): Promise<void> {
    const room = this.room;
    this.room = null;
    if (!room) return;
    try {
      await room.leave(true);
    } catch {
      /* already gone */
    }
  }
}
