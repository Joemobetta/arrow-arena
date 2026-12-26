// Colyseus client wrapper: join, input sending, room events and connection status.
import { Client, type Room } from "@colyseus/sdk";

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
  | "roundStart"
  | "roundEnd";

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
  "roundStart",
  "roundEnd",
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

  async join(name: string, skin: number, perk: number, weapon: number, skill: number): Promise<Room> {
    const room = await this.client.joinOrCreate("arena", { name, skin, perk, weapon, skill });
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
