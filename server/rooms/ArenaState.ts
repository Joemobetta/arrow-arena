// Synced room state (Colyseus Schema). The room copies ArenaSim data into this every tick.
import { MapSchema, Schema, type } from "@colyseus/schema";

export class PlayerState extends Schema {
  @type("string") name = "";
  @type("uint8") skin = 0;
  /** Index into PERKS (src/shared/perks.ts). */
  @type("uint8") perk = 0;
  /** Index into WEAPONS (src/shared/weapons.ts). */
  @type("uint8") weapon = 0;
  /** Index into SKILLS (src/shared/skills.ts). */
  @type("uint8") skill = 0;
  @type("boolean") bot = false;
  @type("float32") x = 0;
  @type("float32") y = 0;
  @type("float32") aim = 0;
  @type("uint16") hp = 100;
  @type("uint8") score = 0;
  @type("boolean") alive = true;
  @type("float32") charge = 0;
  @type("boolean") drawing = false;
  /** Seconds until respawn while dead. */
  @type("float32") respawnIn = 0;
  /** 1 right after a hit, falls to 0 over the hit flash time. */
  @type("float32") hitFlash = 0;
  /** Seconds since this archer spawned (capped). */
  @type("float32") spawnAge = 5;
  /** True while spawn protection is active. */
  @type("boolean") shielded = false;
  /** False while the player is waiting to reconnect. */
  @type("boolean") connected = true;
  /** Seconds left on the skill cooldown. */
  @type("float32") skillCooldown = 0;
  /** Shield bubble points left (0 = no bubble). */
  @type("uint16") shield = 0;
  /** True while Reflect is active. */
  @type("boolean") reflecting = false;
  /** True while dash invulnerability is active. */
  @type("boolean") invulnerable = false;
  /** True while frozen (slowed). */
  @type("boolean") frozen = false;
  /** True while stunned. */
  @type("boolean") stunned = false;
  /** True while burning. */
  @type("boolean") burning = false;
  /** True for a short moment after a dash (used by the renderer). */
  @type("boolean") dashing = false;
  /** Stock lives left. -1 = infinite lives. */
  @type("int16") lives = -1;
  /** True when stock lives ran out (out of the match, spectating). */
  @type("boolean") eliminated = false;
  /** True for the story boss bot. */
  @type("boolean") boss = false;
  /** Pickup buffs active on this fighter. */
  @type("boolean") power = false;
  @type("boolean") rapid = false;
  @type("boolean") swift = false;
  @type("boolean") haste = false;
  @type("boolean") vamp = false;
  @type("boolean") bouncy = false;
  @type("boolean") twin = false;
  @type("boolean") heavy = false;
  /** True while a Golden Orb strong buff is active. */
  @type("boolean") golden = false;
}

/** A power-up or health pickup on the map. */
export class PickupState extends Schema {
  /** "item" or "health". */
  @type("string") kind = "item";
  /** Buff key for item pickups ("power", "rapid", "swift", "guard", "shield", "haste", "vamp", "bouncy", "twin", "heavy", "golden"). */
  @type("string") buff = "power";
  @type("float32") x = 0;
  @type("float32") y = 0;
  /** Seconds left on the ground. */
  @type("float32") ttl = 0;
}

export class ProjectileState extends Schema {
  @type("float32") x = 0;
  @type("float32") y = 0;
  @type("float32") vx = 0;
  @type("float32") vy = 0;
  @type("float32") angle = 0;
  @type("uint8") skin = 0;
  /** Index into WEAPONS (the weapon that fired this shot). */
  @type("uint8") weapon = 0;
  /** Visual kind ("arrow", "rocket", "orb", ...). */
  @type("string") kind = "arrow";
  /** Main colour of the shot. */
  @type("string") color = "#FFD34E";
  /** Visual size hint in world units. */
  @type("float32") size = 6;
  @type("uint8") chargePct = 100;
  @type("boolean") stuck = false;
  /** Seconds left before the shot disappears. */
  @type("float32") ttl = 0;
}

export class TurretState extends Schema {
  @type("float32") x = 0;
  @type("float32") y = 0;
  @type("float32") angle = 0;
  /** Owner session id. */
  @type("string") owner = "";
  /** Seconds left on the field. */
  @type("float32") ttl = 0;
}

export class ArenaState extends Schema {
  @type("string") phase = "playing";
  @type("uint16") round = 1;
  /** Seconds left in the current phase (round or intermission). */
  @type("float32") timeLeft = 120;
  /** Length of the current phase in seconds. */
  @type("float32") phaseTotal = 120;
  @type("uint8") humans = 0;
  /** "online", "story", "pve" or "custom". Set by the server from the room type. */
  @type("string") mode = "online";
  /** One small line that describes the rules of this match. */
  @type("string") rulesText = "";
  /** True when the match has infinite time (the clock shows ∞). */
  @type("boolean") timerInfinite = false;
  /** Result of a finished non-online match: "win", "lose" or "". */
  @type("string") result = "";
  @type("string") endReason = "";
  /** Story stage name and goal line (empty outside story mode). */
  @type("string") stageName = "";
  @type("string") goalText = "";
  /** Active map id and name. */
  @type("string") mapId = "island";
  @type("string") mapName = "Sunny Island";
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: ProjectileState }) projectiles = new MapSchema<ProjectileState>();
  @type({ map: TurretState }) turrets = new MapSchema<TurretState>();
  @type({ map: PickupState }) pickups = new MapSchema<PickupState>();
}
