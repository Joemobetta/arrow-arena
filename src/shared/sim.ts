// Authoritative arena simulation. Plain TypeScript with no Colyseus imports, so it is
// easy to unit test. ArenaRoom copies this data into the synced schema every tick.
import {
  ARROW_RADIUS,
  BOT_NAMES,
  DRAW_SLOW,
  HIT_FLASH_MS,
  INTERMISSION_MS,
  MAX_BOTS,
  MIN_DRAW_CHARGE,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SKIN_COUNT,
  SPAWN_ANIM_MS,
  SPAWN_PROTECT_MS,
  STICK_MS,
  WORLD_H,
  WORLD_W,
  clamp,
  desiredBotCount,
  lerp,
} from "./constants";
import { PERK_COUNT, hitRadiusFor, moveSpeedFor, perkOf, respawnMsFor, wrapPerk } from "./perks";
import { SKILL_COUNT, skillOf, wrapSkill } from "./skills";
import { skillBonusesFor, type NodeRanks, type SkillBonuses } from "./skilltree";
import { xpForMatch, xpForRound } from "./progress";
import {
  WEAPON_COUNT,
  type WeaponKind,
  isCharge,
  isMelee,
  weaponOf,
  wrapWeapon,
} from "./weapons";
import { mapById, mapSightSolids, mapWalkSolids, type MapDef } from "./maps";
import type { Solids } from "./physics";
import { hasLineOfSight, moveCircle, pointBlocked, raycastStatic, resolveCircle, segmentCircle } from "./physics";
import {
  BASE_RULES,
  BOUNCY_MS,
  BOUNCY_STRONG,
  BUFF_MS,
  DIFFICULTY,
  GOLD_MS,
  GUARD_MS,
  GUARD_SHIELD,
  GUARD_STRONG,
  HASTE_MULT,
  HASTE_MS,
  HASTE_STRONG,
  HEAL_AMOUNT,
  HEALTH_EVERY_MS,
  HEALTH_FIRST_MS,
  HEAVY_MULT,
  HEAVY_MS,
  HEAVY_STRONG,
  ITEM_EVERY_MS,
  ITEM_FIRST_MS,
  MAX_PICKUPS,
  PICKUP_RADIUS,
  PICKUP_TTL_MS,
  POWER_MULT,
  POWER_STRONG,
  RAPID_MULT,
  RAPID_STRONG,
  SHIELD_CHARGE,
  SHIELD_MS,
  SHIELD_STRONG,
  SPAWN_RATE_FACTOR,
  SWIFT_MULT,
  SWIFT_STRONG,
  TWIN_FAN,
  TWIN_MS,
  VAMP_MS,
  VAMP_SHARE,
  VAMP_STRONG,
  maxHpForPlayer,
  pickGoldBuff,
  pickItemBuff,
  type BuffKey,
  type MatchRules,
  type StageGoal,
} from "./rules";

export type Phase = "playing" | "intermission" | "ended";

/** A power-up orb or health pick-up waiting on the map. */
export interface SimPickup {
  id: number;
  kind: "item" | "health";
  /** Buff given by an item pickup ("power" for health pickups is unused). */
  buff: BuffKey;
  x: number;
  y: number;
  /** ms left on the ground. */
  ttl: number;
}

/** Time is treated as infinite with this much on the clock (about 24 hours). */
export const INFINITE_MS = 24 * 3600 * 1000;

export interface InputState {
  mx: number;
  my: number;
  aim: number;
  draw: boolean;
  /** Client-side press counter for the skill button. Each new value is one press. */
  skillSeq: number;
}

export interface BotBrain {
  targetId: string | null;
  thinkIn: number;
  strafeDir: number;
  strafeIn: number;
  wanderX: number;
  wanderY: number;
  aimErr: number;
  aimErrIn: number;
  charging: boolean;
  releaseIn: number;
  wantCharge: number;
  dryIn: number;
  dodgeIn: number;
  dodgeX: number;
  dodgeY: number;
}

export interface SimPlayer {
  id: string;
  name: string;
  skin: number;
  /** Index into PERKS (src/shared/perks.ts). */
  perk: number;
  /** Index into WEAPONS (src/shared/weapons.ts). */
  weapon: number;
  /** Index into SKILLS (src/shared/skills.ts). */
  skill: number;
  bot: boolean;
  x: number;
  y: number;
  aim: number;
  vx: number;
  vy: number;
  hp: number;
  score: number;
  /** Total damage this player dealt in the current round (used by the balance tests). */
  damageDealt: number;
  alive: boolean;
  charge: number;
  drawing: boolean;
  cooldown: number;
  respawnIn: number;
  protectIn: number;
  hitFlash: number;
  spawnAnim: number;
  connected: boolean;
  input: InputState;
  botState: BotBrain | null;
  botNum: number;
  // ---- skills and status effects
  skillCooldown: number;
  lastSkillSeq: number;
  shieldHp: number;
  shieldIn: number;
  reflectIn: number;
  invulnIn: number;
  /** Freeze (slow) time left in ms. */
  slowIn: number;
  /** Stun time left in ms. */
  stunIn: number;
  burnDps: number;
  burnMs: number;
  burnOwner: string | null;
  dashVx: number;
  dashVy: number;
  dashIn: number;
  /** True for a boss bot (more HP, bigger look). */
  boss: boolean;
  /** Stock lives left. -1 = infinite lives. 0 = out of the match. */
  livesLeft: number;
  /** True when stock lives ran out: stays down and spectates until the match ends. */
  eliminated: boolean;
  /** Pickup buff timers in ms. */
  powerIn: number;
  rapidIn: number;
  swiftIn: number;
  hasteIn: number;
  vampIn: number;
  bouncyIn: number;
  twinIn: number;
  heavyIn: number;
  /** Golden Orb: strong buff timer and which buff it boosts. */
  goldIn: number;
  goldBuff: BuffKey | null;
  /** Boss special move: next use timer, move kind and HP multiplier. */
  specialIn: number;
  bossMove: "bounce" | null;
  bossHpMult: number;
  /** Ice sliding momentum in px/s (only used on ice patches). */
  iceVx: number;
  iceVy: number;
  /** Spent skill tree nodes (fixed at join; bots always have none). */
  nodes: NodeRanks;
  /** Node bonuses worked out from `nodes` when the fighter is made. */
  bonus: SkillBonuses;
}

export interface SimProjectile {
  id: number;
  owner: string;
  skin: number;
  weapon: number;
  kind: WeaponKind;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Base speed used for range and lifetime maths. */
  speed: number;
  angle: number;
  charge: number;
  damage: number;
  /** Collision radius (generous, from hitRadiusFor plus the weapon size). */
  hitRadius: number;
  /** Visual size hint. */
  size: number;
  life: number;
  maxLife: number;
  pierce: number;
  bounce: number;
  explodeRadius: number;
  splashDamage: number;
  selfDamageCap: number;
  knockback: number;
  lifesteal: number;
  stunMs: number;
  freezeMs: number;
  burnDps: number;
  burnMs: number;
  chain: number;
  chainRange: number;
  gravity: number;
  fuseMs: number;
  sticky: boolean;
  returnTo: boolean;
  returning: boolean;
  childCount: number;
  stuck: boolean;
  stuckIn: number;
  /** Victims already hit (piercing shots cannot hit the same foe twice). */
  hit: Set<string>;
  fromTurret: boolean;
}

export interface SimTurret {
  id: number;
  owner: string;
  weapon: number;
  x: number;
  y: number;
  angle: number;
  /** ms left on the field. */
  in: number;
  cooldown: number;
}

export interface RankingRow {
  id: string;
  name: string;
  score: number;
  skin: number;
  perk: number;
  weapon: number;
  skill: number;
  bot: boolean;
  /** XP this fighter earned from the result (0 for bots). */
  xp: number;
}

export type SimEvent =
  | { type: "shot"; owner: string; x: number; y: number; angle: number; charge: number; skin: number; weapon: number; kind: WeaponKind; color: string; turret: boolean }
  | { type: "hit"; shooter: string | null; victim: string; x: number; y: number; damage: number; ko: boolean; charge: number; skin: number; weapon: number }
  | { type: "thud"; x: number; y: number; color?: string }
  | { type: "swing"; owner: string; x: number; y: number; angle: number; arc: number; range: number; color: string; weapon: number }
  | { type: "explode"; x: number; y: number; radius: number; color: string }
  | { type: "chain"; x0: number; y0: number; x1: number; y1: number; color: string }
  | { type: "reflect"; x: number; y: number; owner: string }
  | { type: "skill"; id: string; skill: number; x: number; y: number }
  | { type: "respawn"; id: string; x: number; y: number }
  | { type: "roundStart"; round: number }
  | { type: "roundEnd"; round: number; ranking: RankingRow[]; winnerIds: string[] }
  | { type: "pickup"; player: string; pickup: number; kind: "item" | "health"; buff: BuffKey; gold?: BuffKey; x: number; y: number }
  | { type: "bossMove"; id: string; x: number; y: number }
  | { type: "matchEnd"; outcome: "win" | "lose"; reason: "timer" | "lives" | "knockouts" | "boss"; ranking: RankingRow[]; winnerIds: string[] };

const TAU = Math.PI * 2;

function emptyInput(skillSeq = 0): InputState {
  return { mx: 0, my: 0, aim: 0, draw: false, skillSeq };
}

function angleDiff(a: number, b: number): number {
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

/**
 * Aim angle that lands a lobbed shot (gravity pulls toward +y) on a target.
 * Falls back to a 45 degree lob when the target is out of reach.
 */
export function lobAim(fromX: number, fromY: number, toX: number, toY: number, speed: number, gravity: number): number {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const d = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / d;
  const uy = dy / d;
  let theta = Math.PI / 4;
  if (gravity > 0 && speed > 0) {
    const s = (gravity * d) / (speed * speed);
    if (s <= 0.98) theta = 0.5 * Math.asin(s);
  }
  // Rotate the straight-line direction by -theta (upward) in screen space.
  const ax = ux * Math.cos(theta) + uy * Math.sin(theta);
  const ay = -ux * Math.sin(theta) + uy * Math.cos(theta);
  return Math.atan2(ay, ax);
}

function newBrain(rng: () => number): BotBrain {
  return {
    targetId: null,
    thinkIn: 0,
    strafeDir: rng() < 0.5 ? -1 : 1,
    strafeIn: 600 + rng() * 900,
    wanderX: 0,
    wanderY: 0,
    aimErr: 0,
    aimErrIn: 0,
    charging: false,
    releaseIn: 0,
    wantCharge: 1,
    dryIn: 400 + rng() * 900,
    dodgeIn: 0,
    dodgeX: 0,
    dodgeY: 0,
  };
}

interface DamageOpts {
  /** Where the knockback pushes away from. Defaults to the attacker. */
  fromX?: number;
  fromY?: number;
  /** Where the hit spark shows. Defaults to the victim. */
  hkx?: number;
  hky?: number;
  knockback?: number;
  stunMs?: number;
  freezeMs?: number;
  burnDps?: number;
  burnMs?: number;
  lifesteal?: number;
  /** Skip spawn protection (used by burn ticks and self-splash). */
  skipProtect?: boolean;
}

export class ArenaSim {
  time = 0;
  phase: Phase = "playing";
  round = 0;
  phaseEndsAt = 0;
  /** Match rules: mode, timer, lives, spawns, bots, difficulty, story goal. */
  rules: MatchRules;
  /** Active map and its collision sets (walk = walls, rocks, water, pits; sight = walls, rocks). */
  readonly map: MapDef;
  private walk: Solids;
  private sight: Solids;
  players = new Map<string, SimPlayer>();
  projectiles = new Map<number, SimProjectile>();
  turrets = new Map<number, SimTurret>();
  pickups = new Map<number, SimPickup>();
  events: SimEvent[] = [];
  /** Result of a finished non-online match: "win", "lose" or "" while playing. */
  result: "" | "win" | "lose" = "";
  endReason: "" | "timer" | "lives" | "knockouts" | "boss" = "";
  rng: () => number;
  private nextProjectileId = 1;
  private nextTurretId = 1;
  private nextPickupId = 1;
  private nextItemAt = 0;
  private nextHealthAt = 0;
  private nextBotNum = 1;
  private storyBotWeaponIdx = 0;
  /** Bots cycle through every perk, weapon and skill from a random start, so a room has a mix. */
  private nextBotPerk: number;
  private nextBotWeapon: number;
  private nextBotSkill: number;
  private botPerksUsed = 0;
  private botWeaponsUsed = 0;
  private botSkillsUsed = 0;

  constructor(rng: () => number = Math.random, rules: Partial<MatchRules> = {}) {
    this.rng = rng;
    this.rules = { ...BASE_RULES, ...rules };
    this.map = mapById(this.rules.mapId);
    this.rules.mapId = this.map.id;
    this.walk = mapWalkSolids(this.map);
    this.sight = mapSightSolids(this.map);
    this.nextBotPerk = wrapPerk(Math.floor(this.rng() * PERK_COUNT));
    this.nextBotWeapon = Math.floor(this.rng() * WEAPON_COUNT) % WEAPON_COUNT;
    this.nextBotSkill = Math.floor(this.rng() * SKILL_COUNT) % SKILL_COUNT;
    this.startRound();
    this.events = [];
  }

  /** Match length in ms; infinite time gets a very large value so the clock never ends it. */
  private get roundMs(): number {
    return this.rules.timerSec > 0 ? this.rules.timerSec * 1000 : INFINITE_MS;
  }

  /** Stock lives a fighter starts with: -1 for infinite lives. */
  private initialLives(bot: boolean): number {
    const stock = bot ? this.rules.botLives : this.rules.lives;
    return stock > 0 ? stock : -1;
  }

  // ---------------------------------------------------------------- players

  addHuman(id: string, name: string, skin: number, perk = 0, weapon = 0, skill = 0, nodes: NodeRanks = {}): SimPlayer {
    const spawn = this.pickSpawn();
    const p = this.makePlayer(id, name, skin, wrapPerk(perk), wrapWeapon(weapon), wrapSkill(skill), false, 0, spawn.x, spawn.y, false, nodes);
    this.players.set(id, p);
    return p;
  }

  private makePlayer(
    id: string,
    name: string,
    skin: number,
    perk: number,
    weapon: number,
    skill: number,
    bot: boolean,
    botNum: number,
    x: number,
    y: number,
    boss = false,
    nodes: NodeRanks = {},
    bossHpMult = 1,
  ): SimPlayer {
    const bonus = skillBonusesFor(nodes);
    const mult = boss ? Math.max(0.1, bossHpMult) : 1;
    return {
      id,
      name,
      skin: ((skin % SKIN_COUNT) + SKIN_COUNT) % SKIN_COUNT,
      perk,
      weapon,
      skill,
      bot,
      boss,
      livesLeft: this.initialLives(bot),
      eliminated: false,
      powerIn: 0,
      rapidIn: 0,
      swiftIn: 0,
      hasteIn: 0,
      vampIn: 0,
      bouncyIn: 0,
      twinIn: 0,
      heavyIn: 0,
      goldIn: 0,
      goldBuff: null,
      specialIn: 0,
      bossMove: null,
      bossHpMult: mult,
      iceVx: 0,
      iceVy: 0,
      nodes,
      bonus,
      x,
      y,
      aim: 0,
      vx: 0,
      vy: 0,
      hp: Math.round(maxHpForPlayer(perk, boss) * mult) + bonus.hp,
      score: 0,
      damageDealt: 0,
      alive: true,
      charge: 0,
      drawing: false,
      cooldown: 0,
      respawnIn: 0,
      protectIn: SPAWN_PROTECT_MS,
      hitFlash: 0,
      spawnAnim: 0,
      connected: true,
      input: emptyInput(),
      botState: bot ? newBrain(this.rng) : null,
      botNum,
      skillCooldown: 0,
      lastSkillSeq: 0,
      shieldHp: 0,
      shieldIn: 0,
      reflectIn: 0,
      invulnIn: 0,
      slowIn: 0,
      stunIn: 0,
      burnDps: 0,
      burnMs: 0,
      burnOwner: null,
      dashVx: 0,
      dashVy: 0,
      dashIn: 0,
    };
  }

  removeHuman(id: string): void {
    const p = this.players.get(id);
    if (p && !p.bot) this.players.delete(id);
  }

  setConnected(id: string, connected: boolean): void {
    const p = this.players.get(id);
    if (!p || p.bot) return;
    p.connected = connected;
    if (!connected) {
      p.input = emptyInput(p.input.skillSeq);
      p.drawing = false;
      p.charge = 0;
    }
  }

  setHumanInput(id: string, input: Partial<InputState>): void {
    const p = this.players.get(id);
    if (!p || p.bot || !p.connected) return;
    if (input.mx !== undefined) p.input.mx = clamp(Number(input.mx) || 0, -1, 1);
    if (input.my !== undefined) p.input.my = clamp(Number(input.my) || 0, -1, 1);
    if (input.aim !== undefined) {
      const aim = Number(input.aim) || 0;
      p.input.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    }
    if (input.draw !== undefined) p.input.draw = Boolean(input.draw);
    if (input.skillSeq !== undefined) {
      const seq = Math.floor(Number(input.skillSeq));
      if (Number.isFinite(seq) && seq > p.input.skillSeq) p.input.skillSeq = seq;
    }
  }

  addBot(opts: { boss?: boolean; weapon?: number } = {}): SimPlayer | null {
    const botCount = this.countBots();
    if (botCount >= MAX_BOTS) return null;
    const boss = Boolean(opts.boss);
    let name = "";
    for (let i = 0; i < BOT_NAMES.length; i++) {
      const candidate = BOT_NAMES[(this.nextBotNum - 1 + i) % BOT_NAMES.length];
      if (!this.botNameTaken(candidate, null)) {
        name = candidate;
        break;
      }
    }
    const botNum = this.nextBotNum++;
    if (!name) name = `Scout ${botNum}`;
    const id = `bot-${botNum}`;
    const skin = (botNum * 3 + 1) % SKIN_COUNT;
    const perk = boss ? 0 : wrapPerk(this.nextBotPerk + this.botPerksUsed++);
    const fixed = opts.weapon !== undefined ? wrapWeapon(opts.weapon) : null;
    const weapon = fixed ?? wrapWeapon(this.nextBotWeapon + this.botWeaponsUsed++);
    const skill = wrapSkill(this.nextBotSkill + this.botSkillsUsed++);
    const spawn = this.pickSpawn();
    const p = this.makePlayer(id, name, skin, perk, weapon, skill, true, botNum, spawn.x, spawn.y, boss, {}, boss ? this.rules.bossHpMult : 1);
    p.aim = this.rng() * TAU;
    if (boss) {
      p.bossMove = this.rules.bossMove;
      p.specialIn = 3500;
    }
    this.players.set(id, p);
    return p;
  }

  /** Add the bots a fixed-bot match asks for (story, PvE and custom rooms). */
  fillFixedBots(): void {
    const want = this.rules.botCount;
    if (want === null) return;
    if (this.rules.bossWeapon !== null) {
      const boss = this.addBot({ boss: true, weapon: this.rules.bossWeapon });
      if (boss) boss.name = this.rules.bossName || "Captain Crag";
    }
    const ordinary = Math.max(0, want - (this.rules.bossWeapon !== null ? 1 : 0));
    let guard = 0;
    while (this.countBots() - (this.rules.bossWeapon !== null ? 1 : 0) < ordinary && guard++ < 12) {
      const list = this.rules.botWeapons;
      const weapon = list.length > 0 ? list[this.storyBotWeaponIdx++ % list.length] : undefined;
      this.addBot(weapon === undefined ? {} : { weapon });
    }
  }

  removeLastBot(): void {
    let victim: SimPlayer | null = null;
    for (const p of this.players.values()) {
      if (p.bot && (!victim || p.botNum > victim.botNum)) victim = p;
    }
    if (victim) this.players.delete(victim.id);
  }

  countBots(): number {
    let n = 0;
    for (const p of this.players.values()) if (p.bot) n++;
    return n;
  }

  countHumans(): number {
    let n = 0;
    for (const p of this.players.values()) if (!p.bot) n++;
    return n;
  }

  /** Keep the room populated: 4 to 6 bots, about 6 opponents for a solo player. Fixed-bot matches keep their count. */
  balanceBots(): void {
    if (this.rules.botCount !== null) return;
    const want = desiredBotCount(this.countHumans());
    let guard = 0;
    while (this.countBots() < want && guard++ < 10) this.addBot();
    while (this.countBots() > want && guard++ < 20) this.removeLastBot();
  }

  private botNameTaken(name: string, exceptId: string | null): boolean {
    for (const p of this.players.values()) {
      if (p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase()) return true;
    }
    return false;
  }

  private pickSpawn(): { x: number; y: number } {
    // Prefer a spawn point that is far from every living player.
    const scored = this.map.spawns.map((s) => {
      let minD = Infinity;
      for (const p of this.players.values()) {
        if (!p.alive) continue;
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        if (d < minD) minD = d;
      }
      return { s, d: minD + this.rng() * 120 };
    }).sort((a, b) => b.d - a.d);
    return scored[0].s;
  }

  /** Max HP for a fighter: perk, boss multiplier and the Thick Skin node. */
  private maxHp(p: SimPlayer): number {
    return Math.round(maxHpForPlayer(p.perk, p.boss) * (p.boss ? p.bossHpMult : 1)) + p.bonus.hp;
  }

  /** Clear every pickup buff timer on a fighter. */
  private clearBuffs(p: SimPlayer): void {
    p.powerIn = 0;
    p.rapidIn = 0;
    p.swiftIn = 0;
    p.hasteIn = 0;
    p.vampIn = 0;
    p.bouncyIn = 0;
    p.twinIn = 0;
    p.heavyIn = 0;
    p.goldIn = 0;
    p.goldBuff = null;
  }

  private isGold(p: SimPlayer, buff: BuffKey): boolean {
    return p.goldIn > 0 && p.goldBuff === buff;
  }

  /** Damage multiplier from Power Up (or a strong golden Power Up). */
  private powerMult(p: SimPlayer): number {
    if (p.powerIn <= 0) return 1;
    return 1 + ((this.isGold(p, "power") ? POWER_STRONG : POWER_MULT) - 1) * p.bonus.pickup;
  }

  /** Cooldown multiplier from Rapid Fire (or a strong golden Rapid Fire). */
  private rapidCdMult(p: SimPlayer): number {
    if (p.rapidIn <= 0) return 1;
    return 1 - (1 - (this.isGold(p, "rapid") ? RAPID_STRONG : RAPID_MULT)) * p.bonus.pickup;
  }

  /** Movement multiplier from Swift Feet and Haste Burst (golden versions are stronger). */
  private speedBuffMult(p: SimPlayer): number {
    const k = p.bonus.pickup;
    let m = 1;
    if (p.swiftIn > 0) m *= 1 + ((this.isGold(p, "swift") ? SWIFT_STRONG : SWIFT_MULT) - 1) * k;
    if (p.hasteIn > 0) m *= 1 + ((this.isGold(p, "haste") ? HASTE_STRONG : HASTE_MULT) - 1) * k;
    return m;
  }

  /** True when the point is on an ice patch of the active map. */
  private onIce(x: number, y: number): boolean {
    for (const c of this.map.ice) {
      const dx = x - c.x;
      const dy = y - c.y;
      if (dx * dx + dy * dy <= c.r * c.r) return true;
    }
    return false;
  }

  ranking(): RankingRow[] {
    return [...this.players.values()]
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        skin: p.skin,
        perk: p.perk,
        weapon: p.weapon,
        skill: p.skill,
        bot: p.bot,
        xp: 0,
      }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }

  // ------------------------------------------------------------------ rounds

  private resetPlayerForRound(p: SimPlayer, x: number, y: number): void {
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.hp = this.maxHp(p);
    p.livesLeft = this.initialLives(p.bot);
    p.eliminated = false;
    this.clearBuffs(p);
    p.iceVx = 0;
    p.iceVy = 0;
    if (p.bossMove) p.specialIn = 3500;
    p.score = 0;
    p.damageDealt = 0;
    p.alive = true;
    p.charge = 0;
    p.drawing = false;
    p.cooldown = 0;
    p.respawnIn = 0;
    p.protectIn = SPAWN_PROTECT_MS + p.bonus.protectMs;
    p.hitFlash = 0;
    p.spawnAnim = 0;
    p.input = emptyInput(p.input.skillSeq);
    p.skillCooldown = 0;
    p.shieldHp = 0;
    p.shieldIn = 0;
    p.reflectIn = 0;
    p.invulnIn = 0;
    p.slowIn = 0;
    p.stunIn = 0;
    p.burnDps = 0;
    p.burnMs = 0;
    p.burnOwner = null;
    p.dashVx = 0;
    p.dashVy = 0;
    p.dashIn = 0;
    if (p.bot) p.botState = newBrain(this.rng);
  }

  private startRound(): void {
    this.round += 1;
    this.phase = "playing";
    this.phaseEndsAt = this.time + this.roundMs;
    this.result = "";
    this.endReason = "";
    this.projectiles.clear();
    this.turrets.clear();
    this.pickups.clear();
    const rateF = SPAWN_RATE_FACTOR[this.rules.spawnRate] ?? 1;
    this.nextItemAt = this.time + ITEM_FIRST_MS * rateF;
    this.nextHealthAt = this.time + HEALTH_FIRST_MS * rateF;
    const spawns = [...this.map.spawns].sort(() => this.rng() - 0.5);
    let i = 0;
    for (const p of this.players.values()) {
      const s = spawns[i++ % spawns.length];
      this.resetPlayerForRound(p, s.x, s.y);
      p.aim = Math.atan2(600 - s.y, 800 - s.x);
    }
    this.events.push({ type: "roundStart", round: this.round });
  }

  private endRound(): void {
    this.phase = "intermission";
    this.phaseEndsAt = this.time + INTERMISSION_MS;
    this.projectiles.clear();
    this.turrets.clear();
    for (const p of this.players.values()) {
      p.drawing = false;
      p.charge = 0;
      p.input.draw = false;
      p.input.mx = 0;
      p.input.my = 0;
      p.dashIn = 0;
      if (p.botState) p.botState.charging = false;
    }
    const ranking = this.ranking();
    const top = ranking.length ? ranking[0].score : 0;
    const winnerIds = top > 0 ? ranking.filter((r) => r.score === top).map((r) => r.id) : [];
    // XP is awarded here, in the match result: nobody can ask for XP from the client.
    for (const r of ranking) if (!r.bot) r.xp = xpForRound(r.score, winnerIds.includes(r.id));
    this.events.push({ type: "roundEnd", round: this.round, ranking, winnerIds });
  }

  /** End a non-online match with a result (story win or lose, PvE and custom match over). */
  private finishMatch(outcome: "win" | "lose", reason: "timer" | "lives" | "knockouts" | "boss"): void {
    if (this.phase === "ended") return;
    this.phase = "ended";
    this.phaseEndsAt = this.time;
    this.result = outcome;
    this.endReason = reason;
    this.projectiles.clear();
    this.turrets.clear();
    this.pickups.clear();
    for (const p of this.players.values()) {
      p.drawing = false;
      p.charge = 0;
      p.input.draw = false;
      p.input.mx = 0;
      p.input.my = 0;
      p.dashIn = 0;
      if (p.botState) p.botState.charging = false;
    }
    const ranking = this.ranking();
    const top = ranking.length ? ranking[0].score : 0;
    const winnerIds = top > 0 ? ranking.filter((r) => r.score === top).map((r) => r.id) : [];
    for (const r of ranking) if (!r.bot) r.xp = xpForMatch(this.rules.mode, outcome, r.score, reason);
    this.events.push({ type: "matchEnd", outcome, reason, ranking, winnerIds });
  }

  /** The clock ran out in a non-online match. */
  private onTimeUp(): void {
    const human = this.humanPlayer();
    if (this.rules.mode === "story" && this.rules.goal) {
      const g = this.rules.goal;
      if (g.kind === "survive") {
        this.finishMatch(human && !human.eliminated ? "win" : "lose", "timer");
      } else {
        this.finishMatch("lose", "timer");
      }
      return;
    }
    const ranking = this.ranking();
    const top = ranking.length ? ranking[0].score : 0;
    const humanWon = !!human && top > 0 && human.score === top;
    this.finishMatch(humanWon ? "win" : "lose", "timer");
  }

  private humanPlayer(): SimPlayer | null {
    for (const p of this.players.values()) if (!p.bot) return p;
    return null;
  }

  /** Story goals and stock-lives endings, checked after each simulation step. */
  private checkMatchState(): void {
    if (this.phase !== "playing" || this.rules.mode === "online") return;
    const list = [...this.players.values()];
    if (this.rules.mode === "story" && this.rules.goal) {
      const human = this.humanPlayer();
      if (!human) return;
      const g: StageGoal = this.rules.goal;
      if (human.eliminated) {
        this.finishMatch("lose", "lives");
        return;
      }
      if (g.kind === "knockouts" && human.score >= g.count) {
        this.finishMatch("win", "knockouts");
        return;
      }
      if (g.kind === "boss") {
        const boss = list.find((p) => p.boss);
        if (!boss || boss.eliminated) this.finishMatch("win", "boss");
      }
      return;
    }
    // PvE and custom: with stock lives, the match ends when one fighter is left standing.
    const stock = this.rules.lives > 0 || this.rules.botLives > 0;
    if (!stock || list.length < 2) return;
    const standing = list.filter((p) => !p.eliminated && p.connected);
    if (standing.length <= 1) {
      const humanStanding = standing.some((p) => !p.bot);
      this.finishMatch(humanStanding ? "win" : "lose", "lives");
    }
  }

  // -------------------------------------------------------------------- step

  step(dtMs: number): void {
    const dt = clamp(dtMs, 0, 100);
    this.time += dt;

    if (this.phase === "playing" && this.time >= this.phaseEndsAt) {
      if (this.rules.mode === "online") this.endRound();
      else this.onTimeUp();
    } else if (this.phase === "intermission" && this.time >= this.phaseEndsAt) {
      this.startRound();
    }

    if (this.phase !== "ended") {
      for (const p of this.players.values()) {
        if (p.bot) this.updateBot(p, dt);
        this.updatePlayer(p, dt);
      }
      this.updateTurrets(dt);
      this.updateProjectiles(dt);
      this.updatePickups(dt);
      this.checkMatchState();
    }
  }

  private updatePlayer(p: SimPlayer, dt: number): void {
    if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.spawnAnim < SPAWN_ANIM_MS + 500) p.spawnAnim += dt;

    if (this.phase !== "playing") {
      p.vx = 0;
      p.vy = 0;
      return;
    }

    if (!p.alive) {
      p.vx = 0;
      p.vy = 0;
      // Out of stock lives: stay down and spectate until the match ends.
      if (p.eliminated) return;
      p.respawnIn -= dt;
      if (p.connected && p.respawnIn <= 0) this.respawn(p);
      return;
    }

    if (p.protectIn > 0) p.protectIn = Math.max(0, p.protectIn - dt);
    if (!p.connected) {
      p.vx = 0;
      p.vy = 0;
      return;
    }

    // ---- timed states
    if (p.skillCooldown > 0) p.skillCooldown = Math.max(0, p.skillCooldown - dt);
    if (p.shieldIn > 0) {
      p.shieldIn = Math.max(0, p.shieldIn - dt);
      if (p.shieldIn <= 0) p.shieldHp = 0;
    }
    if (p.reflectIn > 0) p.reflectIn = Math.max(0, p.reflectIn - dt);
    if (p.invulnIn > 0) p.invulnIn = Math.max(0, p.invulnIn - dt);
    if (p.powerIn > 0) p.powerIn = Math.max(0, p.powerIn - dt);
    if (p.rapidIn > 0) p.rapidIn = Math.max(0, p.rapidIn - dt);
    if (p.swiftIn > 0) p.swiftIn = Math.max(0, p.swiftIn - dt);
    if (p.hasteIn > 0) p.hasteIn = Math.max(0, p.hasteIn - dt);
    if (p.vampIn > 0) p.vampIn = Math.max(0, p.vampIn - dt);
    if (p.bouncyIn > 0) p.bouncyIn = Math.max(0, p.bouncyIn - dt);
    if (p.twinIn > 0) p.twinIn = Math.max(0, p.twinIn - dt);
    if (p.heavyIn > 0) p.heavyIn = Math.max(0, p.heavyIn - dt);
    if (p.goldIn > 0) {
      p.goldIn = Math.max(0, p.goldIn - dt);
      if (p.goldIn <= 0) p.goldBuff = null;
    }
    if (p.slowIn > 0) p.slowIn = Math.max(0, p.slowIn - dt);
    if (p.stunIn > 0) {
      p.stunIn = Math.max(0, p.stunIn - dt);
      p.drawing = false;
      p.charge = 0;
    }

    // ---- burn damage over time
    if (p.burnMs > 0) {
      const tick = Math.min(dt, p.burnMs);
      p.burnMs -= tick;
      if (p.burnMs <= 0) p.burnMs = 0;
      if (p.invulnIn <= 0) {
        this.dealDamage(p, p.burnOwner, (p.burnDps * tick) / 1000, { skipProtect: true, hkx: p.x, hky: p.y });
      }
      if (p.burnMs <= 0) {
        p.burnDps = 0;
        p.burnOwner = null;
      }
      if (!p.alive) return;
    }

    // ---- skill press
    if (p.input.skillSeq !== p.lastSkillSeq) {
      p.lastSkillSeq = p.input.skillSeq;
      this.useSkill(p);
      if (!p.alive) return;
    }

    const inp = p.input;
    p.aim = inp.aim;
    const def = weaponOf(p.weapon);
    const frozen = p.slowIn > 0;
    const stunned = p.stunIn > 0;

    // ---- attack
    if (!stunned) {
      if (isMelee(def)) {
        p.drawing = inp.draw;
        p.charge = 0;
        if (inp.draw && p.cooldown <= 0) this.swing(p);
      } else if (isCharge(def)) {
        if (inp.draw) {
          if (p.cooldown <= 0) {
            p.drawing = true;
            const drawMs = def.chargeMs * perkOf(p.perk).draw * p.bonus.draw * (frozen ? 1.6 : 1);
            p.charge = Math.min(1, p.charge + dt / Math.max(80, drawMs));
          }
        } else if (p.drawing) {
          p.drawing = false;
          if (p.charge >= MIN_DRAW_CHARGE) this.fireWeapon(p, p.charge);
          p.charge = 0;
        }
      } else {
        // Instant weapons (guns, launchers, thrown, flame): fire while the button is held.
        p.drawing = inp.draw;
        p.charge = 0;
        if (inp.draw && p.cooldown <= 0) this.fireWeapon(p, 1);
      }
    } else {
      p.drawing = false;
      p.charge = 0;
    }

    // ---- move
    let mx = inp.mx;
    let my = inp.my;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const ox = p.x;
    const oy = p.y;
    if (p.dashIn > 0) {
      const step = Math.min(dt, p.dashIn);
      p.dashIn = Math.max(0, p.dashIn - dt);
      const pos = moveCircle(p.x, p.y, PLAYER_RADIUS, (p.dashVx * step) / 1000, (p.dashVy * step) / 1000, this.walk);
      p.x = pos.x;
      p.y = pos.y;
      p.iceVx = 0;
      p.iceVy = 0;
    } else if (!stunned) {
      const speed =
        PLAYER_SPEED *
        moveSpeedFor(p.perk) *
        p.bonus.speed *
        (p.drawing && isCharge(def) ? DRAW_SLOW : 1) *
        (frozen ? 0.55 : 1) *
        this.speedBuffMult(p);
      const wx = mx * speed;
      const wy = my * speed;
      const onIce = this.onIce(p.x, p.y);
      if (onIce) {
        // Ice: blend the walk velocity slowly so the player slides to a stop.
        const k = 1 - Math.exp(-dt / 280);
        p.iceVx += (wx - p.iceVx) * k;
        p.iceVy += (wy - p.iceVy) * k;
      } else {
        p.iceVx = 0;
        p.iceVy = 0;
      }
      const vx = onIce ? p.iceVx : wx;
      const vy = onIce ? p.iceVy : wy;
      const pos = moveCircle(p.x, p.y, PLAYER_RADIUS, (vx * dt) / 1000, (vy * dt) / 1000, this.walk);
      p.x = pos.x;
      p.y = pos.y;
    }
    p.vx = dt > 0 ? ((p.x - ox) / dt) * 1000 : 0;
    p.vy = dt > 0 ? ((p.y - oy) / dt) * 1000 : 0;
  }

  private respawn(p: SimPlayer): void {
    const s = this.pickSpawn();
    const seq = p.input.skillSeq;
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.hp = this.maxHp(p);
    this.clearBuffs(p);
    p.iceVx = 0;
    p.iceVy = 0;
    if (p.bossMove) p.specialIn = 3500;
    p.charge = 0;
    p.drawing = false;
    p.cooldown = 0;
    p.respawnIn = 0;
    p.protectIn = SPAWN_PROTECT_MS + p.bonus.protectMs;
    p.hitFlash = 0;
    p.spawnAnim = 0;
    p.input = emptyInput(seq);
    p.skillCooldown = 0;
    p.shieldHp = 0;
    p.shieldIn = 0;
    p.reflectIn = 0;
    p.invulnIn = 0;
    p.slowIn = 0;
    p.stunIn = 0;
    p.burnDps = 0;
    p.burnMs = 0;
    p.burnOwner = null;
    p.dashIn = 0;
    if (p.bot && p.botState) {
      p.botState.charging = false;
      p.botState.dryIn = 400 + this.rng() * 700;
    }
    this.events.push({ type: "respawn", id: p.id, x: p.x, y: p.y });
  }

  // ------------------------------------------------------------------ damage

  /** Apply damage and the extra effects of a hit. Returns the HP damage dealt. */
  private dealDamage(victim: SimPlayer, attackerId: string | null, amount: number, opts: DamageOpts = {}): number {
    if (!victim.alive || !victim.connected) return 0;
    if (!opts.skipProtect && victim.protectIn > 0) return 0;
    if (victim.invulnIn > 0) return 0;
    if (!(amount > 0)) return 0;

    let dmg = amount;
    let absorbed = 0;
    if (victim.shieldHp > 0) {
      absorbed = Math.min(victim.shieldHp, dmg);
      victim.shieldHp -= absorbed;
      dmg -= absorbed;
      if (victim.shieldHp <= 0) victim.shieldIn = 0;
    }

    const attacker = attackerId ? this.players.get(attackerId) ?? null : null;
    const self = attacker && attacker.id === victim.id;
    const hx = opts.hkx ?? victim.x;
    const hy = opts.hky ?? victim.y;
    const ko = dmg > 0 && victim.hp - dmg <= 0;

    if (dmg > 0) {
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.hitFlash = HIT_FLASH_MS;
      if (attacker && !self) attacker.damageDealt += dmg;
      if (opts.stunMs && opts.stunMs > 0) victim.stunIn = Math.max(victim.stunIn, opts.stunMs);
      if (opts.freezeMs && opts.freezeMs > 0) victim.slowIn = Math.max(victim.slowIn, opts.freezeMs);
      if (opts.burnDps && opts.burnDps > 0) {
        victim.burnDps = Math.max(victim.burnDps, opts.burnDps);
        victim.burnMs = Math.max(victim.burnMs, opts.burnMs || 0);
        victim.burnOwner = attackerId;
      }
      if (opts.knockback && opts.knockback > 0) {
        let fx = opts.fromX ?? attacker?.x ?? victim.x - 1;
        let fy = opts.fromY ?? attacker?.y ?? victim.y;
        let dx = victim.x - fx;
        let dy = victim.y - fy;
        const d = Math.hypot(dx, dy);
        if (d < 0.01) {
          dx = 1;
          dy = 0;
        } else {
          dx /= d;
          dy /= d;
        }
        // Heavy Tip makes your hits knock foes back further.
        const heavyMult = attacker && !self && attacker.heavyIn > 0 ? 1 + ((this.isGold(attacker, "heavy") ? HEAVY_STRONG : HEAVY_MULT) - 1) * attacker.bonus.pickup : 1;
        const kb = opts.knockback * heavyMult;
        const pos = moveCircle(victim.x, victim.y, PLAYER_RADIUS, dx * kb, dy * kb, this.walk);
        victim.x = pos.x;
        victim.y = pos.y;
      }
      // Weapon lifesteal plus the Vampiric Tip buff.
      const vamp = attacker && !self && attacker.vampIn > 0 ? (this.isGold(attacker, "vamp") ? VAMP_STRONG : VAMP_SHARE) * attacker.bonus.pickup : 0;
      const steal = (opts.lifesteal ?? 0) + vamp;
      if (attacker && !self && steal > 0) {
        attacker.hp = Math.min(this.maxHp(attacker), attacker.hp + dmg * steal);
      }
    }

    if (ko) {
      victim.alive = false;
      victim.drawing = false;
      victim.charge = 0;
      victim.cooldown = 0;
      victim.respawnIn = respawnMsFor(victim.perk) * victim.bonus.respawn;
      victim.shieldHp = 0;
      victim.shieldIn = 0;
      victim.reflectIn = 0;
      victim.stunIn = 0;
      victim.slowIn = 0;
      victim.dashIn = 0;
      victim.burnDps = 0;
      victim.burnMs = 0;
      victim.burnOwner = null;
      victim.input = emptyInput(victim.input.skillSeq);
      if (victim.botState) victim.botState.charging = false;
      if (attacker && attacker.id !== victim.id) attacker.score += 1;
      // Stock lives: one life is gone. At zero the fighter is out for the rest of the match.
      if (victim.livesLeft > 0) {
        victim.livesLeft -= 1;
        if (victim.livesLeft <= 0) {
          victim.livesLeft = 0;
          victim.eliminated = true;
          victim.respawnIn = 0;
          this.clearBuffs(victim);
          victim.iceVx = 0;
          victim.iceVy = 0;
        }
      }
    }

    const total = absorbed + dmg;
    if (total > 0) {
      this.events.push({
        type: "hit",
        shooter: attackerId,
        victim: victim.id,
        x: hx,
        y: hy,
        damage: Math.round(total * 10) / 10,
        ko,
        charge: 0,
        skin: victim.skin,
        weapon: attacker ? attacker.weapon : 0,
      });
    }
    return dmg;
  }

  // ------------------------------------------------------------------ attacks

  private spawnProjectile(p: {
    owner: string;
    skin: number;
    weapon: number;
    kind: WeaponKind;
    color: string;
    x: number;
    y: number;
    angle: number;
    speed: number;
    damage: number;
    hitRadius: number;
    size: number;
    life: number;
    charge: number;
    pierce: number;
    bounce: number;
    explodeRadius: number;
    splashDamage: number;
    selfDamageCap: number;
    knockback: number;
    lifesteal: number;
    stunMs: number;
    freezeMs: number;
    burnDps: number;
    burnMs: number;
    chain: number;
    chainRange: number;
    gravity: number;
    fuseMs: number;
    sticky: boolean;
    returnTo: boolean;
    childCount: number;
    fromTurret?: boolean;
  }): SimProjectile {
    const pr: SimProjectile = {
      id: this.nextProjectileId++,
      owner: p.owner,
      skin: p.skin,
      weapon: p.weapon,
      kind: p.kind,
      color: p.color,
      x: p.x,
      y: p.y,
      vx: Math.cos(p.angle) * p.speed,
      vy: Math.sin(p.angle) * p.speed,
      speed: p.speed,
      angle: p.angle,
      charge: p.charge,
      damage: p.damage,
      hitRadius: p.hitRadius,
      size: p.size,
      life: p.life,
      maxLife: p.life,
      pierce: p.pierce,
      bounce: p.bounce,
      explodeRadius: p.explodeRadius,
      splashDamage: p.splashDamage,
      selfDamageCap: p.selfDamageCap,
      knockback: p.knockback,
      lifesteal: p.lifesteal,
      stunMs: p.stunMs,
      freezeMs: p.freezeMs,
      burnDps: p.burnDps,
      burnMs: p.burnMs,
      chain: p.chain,
      chainRange: p.chainRange,
      gravity: p.gravity,
      fuseMs: p.fuseMs,
      sticky: p.sticky,
      returnTo: p.returnTo,
      returning: false,
      childCount: p.childCount,
      stuck: false,
      stuckIn: 0,
      hit: new Set<string>(),
      fromTurret: Boolean(p.fromTurret),
    };
    this.projectiles.set(pr.id, pr);
    return pr;
  }

  private fireWeapon(p: SimPlayer, charge: number): void {
    const def = weaponOf(p.weapon);
    const c = clamp(charge, 0, 1);
    const charged = isCharge(def);
    const power = this.powerMult(p) * p.bonus.damage;
    const dmg = (charged ? lerp(def.minDamage, def.damage, c) : def.damage) * power;
    const speed = def.speed * (charged ? lerp(0.62, 1, c) : 1);
    const range = def.range * (charged ? lerp(0.55, 1, c) : 1) * (charged ? perkOf(p.perk).range : 1);
    const pellets = Math.max(1, Math.floor(def.pellets));
    const hitRadius = hitRadiusFor(p.perk) + (def.radius - ARROW_RADIUS);
    const life = def.fuseMs > 0 ? def.fuseMs : def.returnToOwner ? (range / speed) * 1000 * 2.3 : (range / speed) * 1000;
    // Bouncy Shot adds bounces to walls (the golden version adds two).
    const bounce = def.bounce + (p.bouncyIn > 0 ? (this.isGold(p, "bouncy") ? BOUNCY_STRONG : 1) : 0);

    const fireAt = (ang: number): void => {
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      let sx = p.x + ux * (PLAYER_RADIUS + 12);
      let sy = p.y + uy * (PLAYER_RADIUS + 12);
      if (pointBlocked(sx, sy, def.radius * 0.5, this.sight)) {
        sx = p.x;
        sy = p.y;
      }
      const sp = def.kind === "flame" ? speed * (0.86 + this.rng() * 0.28) : speed;
      this.spawnProjectile({
        owner: p.id,
        skin: p.skin,
        weapon: p.weapon,
        kind: def.kind,
        color: def.color,
        x: sx,
        y: sy,
        angle: ang,
        speed: sp,
        damage: dmg,
        hitRadius,
        size: def.radius,
        life,
        charge: c,
        pierce: def.pierce,
        bounce,
        explodeRadius: def.explodeRadius,
        splashDamage: def.splashDamage,
        selfDamageCap: def.selfDamageCap,
        knockback: def.knockback,
        lifesteal: def.lifesteal,
        stunMs: def.stunMs,
        freezeMs: def.freezeMs,
        burnDps: def.burnDps,
        burnMs: def.burnMs,
        chain: def.chain,
        chainRange: def.chainRange,
        gravity: def.gravity,
        fuseMs: def.fuseMs,
        sticky: def.sticky,
        returnTo: def.returnToOwner,
        childCount: def.childCount,
      });
    };

    // Twin Shot fires one more arrow, fanned out beside the normal shot.
    const twin = p.twinIn > 0;
    for (let i = 0; i < pellets; i++) {
      let off: number;
      if (pellets > 1) {
        off = ((i + 0.5) / pellets - 0.5) * def.spread + (this.rng() - 0.5) * (def.spread / pellets) * 0.6;
      } else {
        off = (this.rng() - 0.5) * def.spread;
      }
      fireAt(p.aim + off - (twin ? TWIN_FAN / 2 : 0));
    }
    if (twin) fireAt(p.aim + TWIN_FAN / 2);
    p.cooldown = def.cooldownMs * this.rapidCdMult(p) * p.bonus.cooldown;
    this.events.push({
      type: "shot",
      owner: p.id,
      x: p.x,
      y: p.y,
      angle: p.aim,
      charge: c,
      skin: p.skin,
      weapon: p.weapon,
      kind: def.kind,
      color: def.color,
      turret: false,
    });
  }

  private swing(p: SimPlayer): void {
    const def = weaponOf(p.weapon);
    const arc = def.meleeArc;
    const range = def.meleeRange;
    const power = this.powerMult(p) * p.bonus.damage * p.bonus.heavy;
    p.cooldown = def.cooldownMs * this.rapidCdMult(p) * p.bonus.cooldown;
    this.events.push({
      type: "swing",
      owner: p.id,
      x: p.x,
      y: p.y,
      angle: p.aim,
      arc,
      range,
      color: def.color,
      weapon: p.weapon,
    });
    for (const v of this.players.values()) {
      if (v.id === p.id || !v.alive || !v.connected || v.protectIn > 0 || v.invulnIn > 0) continue;
      const dx = v.x - p.x;
      const dy = v.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > range + PLAYER_RADIUS) continue;
      const ang = Math.atan2(dy, dx);
      const da = Math.abs(angleDiff(ang, p.aim));
      // Close targets count as in front even if they stand a little to the side.
      const grace = d > 1 ? Math.min(1.2, Math.asin(Math.min(1, (PLAYER_RADIUS * 0.8) / d))) : Math.PI;
      if (da > arc / 2 + grace) continue;
      if (!hasLineOfSight(p.x, p.y, v.x, v.y, this.sight)) continue;
      this.dealDamage(v, p.id, def.damage * power, {
        fromX: p.x,
        fromY: p.y,
        hkx: v.x - Math.cos(p.aim) * 10,
        hky: v.y - Math.sin(p.aim) * 10,
        knockback: def.knockback,
        stunMs: def.stunMs,
        freezeMs: def.freezeMs,
        burnDps: def.burnDps,
        burnMs: def.burnMs,
        lifesteal: def.lifesteal,
      });
    }
  }

  private updateTurrets(dt: number): void {
    if (this.phase !== "playing") return;
    for (const t of [...this.turrets.values()]) {
      t.in -= dt;
      if (t.in <= 0) {
        this.turrets.delete(t.id);
        continue;
      }
      t.cooldown -= dt;
      if (t.cooldown > 0) continue;
      const owner = this.players.get(t.owner);
      if (!owner) {
        this.turrets.delete(t.id);
        continue;
      }
      const def = skillOf(owner.skill);
      let target: SimPlayer | null = null;
      let best = def.turretRange;
      for (const v of this.players.values()) {
        if (v.id === t.owner || !v.alive || !v.connected || v.protectIn > 0) continue;
        const d = Math.hypot(v.x - t.x, v.y - t.y);
        if (d < best && hasLineOfSight(t.x, t.y, v.x, v.y, this.sight)) {
          best = d;
          target = v;
        }
      }
      if (!target) continue;
      const flight = best / 1900;
      const leadX = target.x + target.vx * flight * 0.8;
      const leadY = target.y + target.vy * flight * 0.8;
      t.angle = Math.atan2(leadY - t.y, leadX - t.x);
      t.cooldown = def.turretCooldownMs;
      const wpn = weaponOf(owner.weapon);
      this.spawnProjectile({
        owner: t.owner,
        skin: owner.skin,
        weapon: owner.weapon,
        kind: "bullet",
        color: def.color,
        x: t.x + Math.cos(t.angle) * 18,
        y: t.y + Math.sin(t.angle) * 18,
        angle: t.angle,
        speed: 1900,
        damage: def.turretDamage,
        hitRadius: hitRadiusFor(owner.perk),
        size: 5,
        life: ((def.turretRange + 60) / 1900) * 1000,
        charge: 1,
        pierce: 0,
        bounce: 0,
        explodeRadius: 0,
        splashDamage: 0,
        selfDamageCap: 0,
        knockback: 0,
        lifesteal: 0,
        stunMs: 0,
        freezeMs: 0,
        burnDps: 0,
        burnMs: 0,
        chain: 0,
        chainRange: 0,
        gravity: 0,
        fuseMs: 0,
        sticky: false,
        returnTo: false,
        childCount: 0,
        fromTurret: true,
      });
      this.events.push({
        type: "shot",
        owner: t.owner,
        x: t.x,
        y: t.y,
        angle: t.angle,
        charge: 1,
        skin: owner.skin,
        weapon: owner.weapon,
        kind: "bullet",
        color: def.color,
        turret: true,
      });
      void wpn;
    }
  }

  private explode(
    ownerId: string,
    x: number,
    y: number,
    radius: number,
    splash: number,
    selfCap: number,
    knockback: number,
    color: string,
    extras: { freezeMs?: number; stunMs?: number; burnDps?: number; burnMs?: number; lifesteal?: number },
    childCount = 0,
    gravity = 0,
  ): void {
    if (!(radius > 0)) return;
    this.events.push({ type: "explode", x, y, radius, color });
    const blast = this.players.get(ownerId)?.bonus.heavy ?? 1;
    for (const v of this.players.values()) {
      if (!v.alive || !v.connected || v.invulnIn > 0) continue;
      const d = Math.hypot(v.x - x, v.y - y);
      if (d > radius + PLAYER_RADIUS) continue;
      const fall = Math.max(0.5, 1 - 0.5 * (d / radius));
      const isOwner = v.id === ownerId;
      if (isOwner) {
        if (selfCap <= 0) continue;
        const dmg = splash * selfCap * fall;
        this.dealDamage(v, ownerId, dmg, {
          fromX: x,
          fromY: y,
          hkx: v.x,
          hky: v.y,
          knockback: knockback * selfCap,
          skipProtect: true,
        });
        continue;
      }
      this.dealDamage(v, ownerId, splash * fall * blast, {
        fromX: x,
        fromY: y,
        hkx: v.x,
        hky: v.y,
        knockback,
        stunMs: extras.stunMs,
        freezeMs: extras.freezeMs,
        burnDps: extras.burnDps,
        burnMs: extras.burnMs,
        lifesteal: extras.lifesteal,
      });
    }
    if (childCount > 0) {
      const base = this.rng() * TAU;
      for (let i = 0; i < childCount; i++) {
        const ang = base + (i / childCount) * TAU;
        this.spawnProjectile({
          owner: ownerId,
          skin: 0,
          weapon: 0,
          kind: "spike",
          color,
          x,
          y,
          angle: ang,
          speed: 380,
          damage: 0,
          hitRadius: 0,
          size: 6,
          life: 480,
          charge: 1,
          pierce: 0,
          bounce: 0,
          explodeRadius: 55,
          splashDamage: Math.max(6, Math.round(splash * 0.5)),
          selfDamageCap: 0.1,
          knockback: 80,
          lifesteal: 0,
          stunMs: 0,
          freezeMs: 0,
          burnDps: 0,
          burnMs: 0,
          chain: 0,
          chainRange: 0,
          gravity: gravity > 0 ? 700 : 0,
          fuseMs: 480,
          sticky: false,
          returnTo: false,
          childCount: 0,
        });
      }
    }
  }

  private detonate(pr: SimProjectile): void {
    this.projectiles.delete(pr.id);
    this.explode(
      pr.owner,
      pr.x,
      pr.y,
      pr.explodeRadius,
      pr.splashDamage,
      pr.selfDamageCap,
      pr.knockback,
      pr.color,
      { freezeMs: pr.freezeMs, stunMs: pr.stunMs, burnDps: pr.burnDps, burnMs: pr.burnMs, lifesteal: pr.lifesteal },
      pr.childCount,
      pr.gravity,
    );
  }

  private chainFrom(pr: SimProjectile, first: SimPlayer, hx: number, hy: number): void {
    if (pr.chain <= 0) return;
    const hit = new Set<string>([pr.owner, first.id]);
    let fromX = hx;
    let fromY = hy;
    let left = pr.chain;
    while (left > 0) {
      let next: SimPlayer | null = null;
      let best = pr.chainRange;
      for (const v of this.players.values()) {
        if (hit.has(v.id) || !v.alive || !v.connected || v.protectIn > 0 || v.invulnIn > 0) continue;
        const d = Math.hypot(v.x - fromX, v.y - fromY);
        if (d < best) {
          best = d;
          next = v;
        }
      }
      if (!next) break;
      hit.add(next.id);
      left--;
      this.events.push({ type: "chain", x0: fromX, y0: fromY, x1: next.x, y1: next.y, color: pr.color });
      fromX = next.x;
      fromY = next.y;
      this.dealDamage(next, pr.owner, pr.damage * 0.6, {
        fromX: pr.x,
        fromY: pr.y,
        hkx: next.x,
        hky: next.y,
        knockback: pr.knockback * 0.5,
        stunMs: pr.stunMs,
        freezeMs: pr.freezeMs,
        burnDps: pr.burnDps,
        burnMs: pr.burnMs,
        lifesteal: pr.lifesteal,
      });
    }
  }

  private reflectProjectile(pr: SimProjectile, victim: SimPlayer): void {
    const back = this.players.get(pr.owner);
    pr.owner = victim.id;
    pr.skin = victim.skin;
    pr.hit.clear();
    pr.hit.add(victim.id);
    pr.returning = false;
    pr.returnTo = false;
    let ang: number;
    if (back && back.id !== victim.id && back.alive) {
      ang = Math.atan2(back.y - pr.y, back.x - pr.x);
    } else {
      ang = 0;
    }
    const sp = Math.max(1, Math.hypot(pr.vx, pr.vy));
    pr.vx = Math.cos(ang) * sp;
    pr.vy = Math.sin(ang) * sp;
    pr.angle = Math.atan2(pr.vy, pr.vx);
    pr.damage *= 1.25;
    pr.gravity = 0;
    pr.fuseMs = 0;
    pr.life = Math.max(pr.life, 600);
    this.events.push({ type: "reflect", x: pr.x, y: pr.y, owner: victim.id });
  }

  private updateProjectiles(dt: number): void {
    for (const pr of [...this.projectiles.values()]) {
      if (!this.projectiles.has(pr.id)) continue;

      // ---- stuck shots (arrows in walls, sticky bombs)
      if (pr.stuck) {
        pr.life -= dt;
        if (pr.life <= 0) {
          if (pr.explodeRadius > 0 && pr.fuseMs > 0) this.detonate(pr);
          else this.projectiles.delete(pr.id);
        } else if (pr.fuseMs <= 0) {
          pr.stuckIn -= dt;
          if (pr.stuckIn <= 0) this.projectiles.delete(pr.id);
        }
        continue;
      }

      // ---- timers
      pr.life -= dt;
      if (pr.returnTo && !pr.returning && pr.life <= pr.maxLife * 0.5) {
        pr.returning = true;
        pr.hit.clear();
        pr.pierce = 99;
      }
      if (pr.fuseMs > 0 && pr.life <= 0) {
        this.detonate(pr);
        continue;
      }
      if (pr.life <= 0) {
        if (pr.explodeRadius > 0) this.detonate(pr);
        else this.projectiles.delete(pr.id);
        continue;
      }

      // ---- gravity (lobbed shots)
      if (pr.gravity > 0) pr.vy += (pr.gravity * dt) / 1000;

      // ---- boomerang homing
      if (pr.returning) {
        const owner = this.players.get(pr.owner);
        const tx = owner && owner.alive ? owner.x : pr.x - pr.vx * 0.05;
        const ty = owner && owner.alive ? owner.y : pr.y - pr.vy * 0.05;
        const dx = tx - pr.x;
        const dy = ty - pr.y;
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, (dt / 1000) * 7);
        const sp = pr.speed;
        pr.vx += ((dx / d) * sp - pr.vx) * k;
        pr.vy += ((dy / d) * sp - pr.vy) * k;
        const m = Math.hypot(pr.vx, pr.vy) || 1;
        pr.vx = (pr.vx / m) * sp;
        pr.vy = (pr.vy / m) * sp;
        if (owner && owner.alive && d < PLAYER_RADIUS + 14 && pr.life < pr.maxLife * 0.45) {
          this.projectiles.delete(pr.id);
          continue;
        }
      }

      pr.angle = Math.atan2(pr.vy, pr.vx);

      // ---- move with small steps so fast shots cannot skip a target
      const sp = Math.hypot(pr.vx, pr.vy);
      const dist = (sp * dt) / 1000;
      const steps = Math.max(1, Math.ceil(dist / 10));
      const stepMs = dt / steps;
      let removed = false;

      for (let i = 0; i < steps && !removed; i++) {
        if (pr.returning && pr.gravity <= 0) {
          // Homing is recomputed every step for a smooth return path.
          const owner = this.players.get(pr.owner);
          if (owner && owner.alive) {
            const dx = owner.x - pr.x;
            const dy = owner.y - pr.y;
            const d = Math.hypot(dx, dy) || 1;
            const k = Math.min(1, (stepMs / 1000) * 7);
            pr.vx += ((dx / d) * pr.speed - pr.vx) * k;
            pr.vy += ((dy / d) * pr.speed - pr.vy) * k;
            const m = Math.hypot(pr.vx, pr.vy) || 1;
            pr.vx = (pr.vx / m) * pr.speed;
            pr.vy = (pr.vy / m) * pr.speed;
            if (d < PLAYER_RADIUS + 14 && pr.life < pr.maxLife * 0.45) {
              this.projectiles.delete(pr.id);
              removed = true;
              break;
            }
          }
        }
        if (pr.gravity > 0) pr.vy += (pr.gravity * stepMs) / 1000;
        const x0 = pr.x;
        const y0 = pr.y;
        const x1 = x0 + (pr.vx * stepMs) / 1000;
        const y1 = y0 + (pr.vy * stepMs) / 1000;
        const w = WORLD_W;
        const hh = WORLD_H;
        const pad = Math.min(8, pr.size);

        // ---- world edge
        if (x1 < pad || x1 > w - pad || y1 < pad || y1 > hh - pad) {
          if (pr.bounce > 0) {
            pr.bounce--;
            if (x1 < pad || x1 > w - pad) pr.vx = -pr.vx * 0.82;
            if (y1 < pad || y1 > hh - pad) pr.vy = -pr.vy * 0.82;
            pr.x = clamp(x0, pad, w - pad);
            pr.y = clamp(y0, pad, hh - pad);
            pr.angle = Math.atan2(pr.vy, pr.vx);
            continue;
          }
          pr.x = clamp(x1, pad, w - pad);
          pr.y = clamp(y1, pad, hh - pad);
          this.impact(pr);
          removed = true;
          break;
        }

        // ---- walls and rocks
        const wall = raycastStatic(x0, y0, x1, y1, pr.size * 0.35, this.sight);
        if (wall) {
          if (pr.bounce > 0) {
            pr.bounce--;
            const probe = 6;
            // Step back to the hit point, then flip the velocity component that points into the wall.
            pr.x = wall.x;
            pr.y = wall.y;
            const bx = pointBlocked(wall.x + Math.sign(pr.vx) * probe, wall.y, pr.size * 0.35 + 2, this.sight);
            const by = pointBlocked(wall.x, wall.y + Math.sign(pr.vy) * probe, pr.size * 0.35 + 2, this.sight);
            if (bx) pr.vx = -pr.vx * 0.82;
            if (by) pr.vy = -pr.vy * 0.82;
            if (!bx && !by) {
              // Corner case: no side probe found the wall, so flip both.
              pr.vx = -pr.vx * 0.82;
              pr.vy = -pr.vy * 0.82;
            }
            pr.angle = Math.atan2(pr.vy, pr.vx);
            // Nudge the shot 2 px off the wall along its new heading so it cannot hit the same wall again.
            pr.x = wall.x + Math.cos(pr.angle) * 2;
            pr.y = wall.y + Math.sin(pr.angle) * 2;
            continue;
          }
          pr.x = wall.x;
          pr.y = wall.y;
          this.impact(pr);
          removed = true;
          break;
        }

        // ---- players
        let bestT = Infinity;
        let victim: SimPlayer | null = null;
        for (const p of this.players.values()) {
          if (p.id === pr.owner || !p.alive || !p.connected || p.protectIn > 0 || p.invulnIn > 0) continue;
          if (pr.hit.has(p.id)) continue;
          const t = segmentCircle(x0, y0, x1, y1, p.x, p.y, pr.hitRadius);
          if (t !== null && t < bestT) {
            bestT = t;
            victim = p;
          }
        }
        if (victim) {
          const hx = x0 + (x1 - x0) * bestT;
          const hy = y0 + (y1 - y0) * bestT;
          pr.x = hx;
          pr.y = hy;

          // Reflect: bounce the shot back at the shooter.
          if (victim.reflectIn > 0 && victim.id !== pr.owner) {
            this.reflectProjectile(pr, victim);
            continue;
          }

          const dealt = this.dealDamage(victim, pr.owner, pr.damage, {
            fromX: pr.x - Math.cos(pr.angle) * 8,
            fromY: pr.y - Math.sin(pr.angle) * 8,
            hkx: hx,
            hky: hy,
            knockback: pr.knockback,
            stunMs: pr.stunMs,
            freezeMs: pr.freezeMs,
            burnDps: pr.burnDps,
            burnMs: pr.burnMs,
            lifesteal: pr.lifesteal,
          });
          void dealt;
          pr.hit.add(victim.id);
          this.chainFrom(pr, victim, hx, hy);

          if (pr.explodeRadius > 0) {
            this.detonate(pr);
            removed = true;
            break;
          }
          if (pr.pierce > 0) {
            pr.pierce--;
          } else {
            this.projectiles.delete(pr.id);
            removed = true;
            break;
          }
        }

        pr.x = x1;
        pr.y = y1;
        if (!pr.returning) pr.angle = Math.atan2(pr.vy, pr.vx);
      }
    }
  }

  /** A shot hits a wall, the world edge or runs out of pierce. */
  private impact(pr: SimProjectile): void {
    const def = weaponOf(pr.weapon);
    if (pr.explodeRadius > 0 && pr.fuseMs > 0 && pr.sticky) {
      pr.stuck = true;
      pr.life = Math.max(pr.life, pr.fuseMs);
      return;
    }
    if (pr.explodeRadius > 0 && pr.fuseMs > 0) {
      // A loose fuse grenade: bounce off, or burst on the last bounce.
      if (pr.bounce > 0) {
        pr.bounce--;
        pr.vx = -pr.vx * 0.5;
        pr.vy = -pr.vy * 0.5;
        return;
      }
      this.detonate(pr);
      return;
    }
    if (pr.explodeRadius > 0) {
      this.detonate(pr);
      return;
    }
    const sticks = pr.kind === "arrow" || pr.kind === "bolt" || pr.kind === "knife" || pr.kind === "axe";
    if (sticks) {
      pr.stuck = true;
      pr.stuckIn = STICK_MS;
      pr.life = STICK_MS;
    } else {
      this.projectiles.delete(pr.id);
    }
    this.events.push({ type: "thud", x: pr.x, y: pr.y, color: def.color });
  }

  // ------------------------------------------------------------------ skills

  private useSkill(p: SimPlayer): void {
    if (!p.alive || this.phase !== "playing" || p.skillCooldown > 0) return;
    const sk = skillOf(p.skill);
    const seq = p.input.skillSeq;
    let used = true;
    switch (sk.key) {
      case "dash": {
        let dx = p.input.mx;
        let dy = p.input.my;
        if (Math.hypot(dx, dy) < 0.1) {
          dx = Math.cos(p.aim);
          dy = Math.sin(p.aim);
        }
        const l = Math.hypot(dx, dy) || 1;
        p.dashVx = (dx / l) * sk.dashSpeed;
        p.dashVy = (dy / l) * sk.dashSpeed;
        p.dashIn = sk.dashMs;
        p.invulnIn = Math.max(p.invulnIn, sk.invulnMs);
        break;
      }
      case "shield": {
        p.shieldHp = sk.shieldHp * p.bonus.shieldPower;
        p.shieldIn = sk.shieldMs;
        break;
      }
      case "reflect": {
        p.reflectIn = sk.reflectMs;
        break;
      }
      case "heal": {
        p.hp = Math.min(this.maxHp(p), p.hp + sk.heal * p.bonus.healPower);
        break;
      }
      case "turret": {
        let tx = p.x + Math.cos(p.aim) * 46;
        let ty = p.y + Math.sin(p.aim) * 46;
        const pos = resolveCircle(tx, ty, 16, this.walk);
        tx = pos.x;
        ty = pos.y;
        // Keep rival sentries from stacking on top of each other.
        for (const t of this.turrets.values()) {
          if (Math.hypot(t.x - tx, t.y - ty) < 30) {
            const dx = tx - t.x || 1;
            const dy = ty - t.y || 0;
            const d = Math.hypot(dx, dy) || 1;
            const moved = resolveCircle(t.x + (dx / d) * 34, t.y + (dy / d) * 34, 16, this.walk);
            tx = moved.x;
            ty = moved.y;
          }
        }
        const turretId = this.nextTurretId++;
        this.turrets.set(turretId, {
          id: turretId,
          owner: p.id,
          weapon: p.weapon,
          x: tx,
          y: ty,
          angle: p.aim,
          in: sk.turretMs,
          cooldown: 250,
        });
        break;
      }
      default:
        used = false;
    }
    if (!used) return;
    p.skillCooldown = sk.cooldownMs * (sk.key === "dash" ? p.bonus.dashCooldown : 1);
    p.input.skillSeq = seq;
    this.events.push({ type: "skill", id: p.id, skill: p.skill, x: p.x, y: p.y });
  }

  // ------------------------------------------------------------------ pickups

  private randomPickupSpot(): { x: number; y: number } {
    for (let i = 0; i < 40; i++) {
      const x = 80 + this.rng() * (WORLD_W - 160);
      const y = 80 + this.rng() * (WORLD_H - 160);
      if (!pointBlocked(x, y, PICKUP_RADIUS + 8, this.walk)) return { x, y };
    }
    return { x: WORLD_W / 2, y: WORLD_H / 2 };
  }

  private spawnPickup(kind: "item" | "health"): SimPickup {
    const spot = this.randomPickupSpot();
    const buff: BuffKey = kind === "health" ? "power" : pickItemBuff(this.rng);
    const pk: SimPickup = { id: this.nextPickupId++, kind, buff, x: spot.x, y: spot.y, ttl: PICKUP_TTL_MS };
    this.pickups.set(pk.id, pk);
    return pk;
  }

  /** Drop power-ups and health on a timer when the rules allow it, and let fighters pick them up. */
  private updatePickups(dt: number): void {
    if (this.phase !== "playing") return;
    if (this.rules.spawnRate !== "off" && this.rules.spawnItems && this.time >= this.nextItemAt) {
      this.nextItemAt = this.time + ITEM_EVERY_MS;
      let items = 0;
      for (const pk of this.pickups.values()) if (pk.kind === "item") items++;
      if (items < MAX_PICKUPS) this.spawnPickup("item");
    }
    if (this.rules.spawnRate !== "off" && this.rules.spawnHealth && this.time >= this.nextHealthAt) {
      this.nextHealthAt = this.time + HEALTH_EVERY_MS;
      let health = 0;
      for (const pk of this.pickups.values()) if (pk.kind === "health") health++;
      if (health < MAX_PICKUPS) this.spawnPickup("health");
    }
    for (const pk of [...this.pickups.values()]) {
      pk.ttl -= dt;
      if (pk.ttl <= 0) {
        this.pickups.delete(pk.id);
        continue;
      }
      for (const p of this.players.values()) {
        if (!p.alive || !p.connected || p.eliminated) continue;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) > PLAYER_RADIUS + PICKUP_RADIUS + 4) continue;
        const buffMs = BUFF_MS * p.bonus.buffMs;
        const k = p.bonus.pickup;
        const bm = p.bonus.buffMs;
        let gold: BuffKey | undefined;
        if (pk.kind === "health") {
          const full = this.maxHp(p);
          if (p.hp >= full - 0.5) continue;
          p.hp = Math.min(full, p.hp + HEAL_AMOUNT * k);
        } else if (pk.buff === "golden") {
          // Golden Orb: one random strong buff at once.
          const gb = pickGoldBuff(this.rng);
          gold = gb;
          const gt = GOLD_MS * bm;
          p.goldBuff = gb;
          p.goldIn = gt;
          switch (gb) {
            case "power":
              p.powerIn = Math.max(p.powerIn, gt);
              break;
            case "rapid":
              p.rapidIn = Math.max(p.rapidIn, gt);
              break;
            case "swift":
              p.swiftIn = Math.max(p.swiftIn, gt);
              break;
            case "guard":
              p.shieldHp = Math.max(p.shieldHp, GUARD_STRONG * k);
              p.shieldIn = Math.max(p.shieldIn, gt);
              break;
            case "shield":
              p.shieldHp = Math.max(p.shieldHp, SHIELD_STRONG * k);
              p.shieldIn = Math.max(p.shieldIn, gt);
              break;
            case "haste":
              p.hasteIn = Math.max(p.hasteIn, gt);
              break;
            case "vamp":
              p.vampIn = Math.max(p.vampIn, gt);
              break;
            case "bouncy":
              p.bouncyIn = Math.max(p.bouncyIn, gt);
              break;
            case "twin":
              p.twinIn = Math.max(p.twinIn, gt);
              break;
            case "heavy":
              p.heavyIn = Math.max(p.heavyIn, gt);
              break;
          }
        } else {
          switch (pk.buff) {
            case "power":
              p.powerIn = buffMs;
              break;
            case "rapid":
              p.rapidIn = buffMs;
              break;
            case "swift":
              p.swiftIn = buffMs;
              break;
            case "guard":
              p.shieldHp = Math.max(p.shieldHp, GUARD_SHIELD * k);
              p.shieldIn = Math.max(p.shieldIn, GUARD_MS * bm);
              break;
            case "shield":
              p.shieldHp = Math.max(p.shieldHp, SHIELD_CHARGE * k);
              p.shieldIn = Math.max(p.shieldIn, SHIELD_MS * bm);
              break;
            case "haste":
              p.hasteIn = HASTE_MS * bm;
              break;
            case "vamp":
              p.vampIn = VAMP_MS * bm;
              break;
            case "bouncy":
              p.bouncyIn = BOUNCY_MS * bm;
              break;
            case "twin":
              p.twinIn = TWIN_MS * bm;
              break;
            case "heavy":
              p.heavyIn = HEAVY_MS * bm;
              break;
          }
        }
        this.pickups.delete(pk.id);
        this.events.push({ type: "pickup", player: p.id, pickup: pk.id, kind: pk.kind, buff: pk.buff, ...(gold ? { gold } : {}), x: pk.x, y: pk.y });
        break;
      }
    }
  }

  // -------------------------------------------------------------------- bots

  /** Baron Bumbershoot's special move: a ring of bouncing balls. */
  private bossBounce(bot: SimPlayer): void {
    const weapon = wrapWeapon("bouncyball");
    const def = weaponOf(weapon);
    const shots = 10;
    for (let i = 0; i < shots; i++) {
      const ang = bot.aim + (i * TAU) / shots;
      this.spawnProjectile({
        owner: bot.id,
        skin: bot.skin,
        weapon,
        kind: def.kind,
        color: def.color,
        x: bot.x + Math.cos(ang) * (PLAYER_RADIUS + 10),
        y: bot.y + Math.sin(ang) * (PLAYER_RADIUS + 10),
        angle: ang,
        speed: def.speed * 0.62,
        damage: def.damage * 0.6,
        hitRadius: hitRadiusFor(bot.perk) + (def.radius - ARROW_RADIUS),
        size: def.radius,
        life: 2600,
        charge: 0.4,
        pierce: 0,
        bounce: 2,
        explodeRadius: 0,
        splashDamage: 0,
        selfDamageCap: 0,
        knockback: def.knockback,
        lifesteal: 0,
        stunMs: 0,
        freezeMs: 0,
        burnDps: 0,
        burnMs: 0,
        chain: 0,
        chainRange: 0,
        gravity: 0,
        fuseMs: 0,
        sticky: false,
        returnTo: false,
        childCount: 0,
      });
    }
    this.events.push({ type: "bossMove", id: bot.id, x: bot.x, y: bot.y });
    this.events.push({ type: "shot", owner: bot.id, x: bot.x, y: bot.y, angle: bot.aim, charge: 0.5, skin: bot.skin, weapon, kind: def.kind, color: def.color, turret: false });
  }

  private updateBot(bot: SimPlayer, dt: number): void {
    const b = bot.botState;
    if (!b || !bot.alive || this.phase !== "playing") {
      if (b) b.charging = false;
      bot.input = emptyInput(bot.input.skillSeq);
      return;
    }

    // ---- boss special move on a timer
    if (bot.bossMove === "bounce") {
      bot.specialIn -= dt;
      if (bot.specialIn <= 0) {
        bot.specialIn = 6000;
        this.bossBounce(bot);
      }
    }

    const def = weaponOf(bot.weapon);
    const melee = isMelee(def);
    const charge = isCharge(def);
    const lob = def.gravity > 0;
    const perk = perkOf(bot.perk);
    const reach = melee ? def.meleeRange + PLAYER_RADIUS : def.range * (charge ? perk.range : 1);
    const maxHp = this.maxHp(bot);
    const diff = DIFFICULTY[this.rules.difficulty];

    b.thinkIn -= dt;
    b.strafeIn -= dt;
    b.aimErrIn -= dt;
    b.dryIn -= dt;
    b.dodgeIn -= dt;

    // ---- pick a target now and then
    if (b.thinkIn <= 0) {
      b.thinkIn = (320 + this.rng() * 480) * diff.think;
      let best: SimPlayer | null = null;
      let bestScore = Infinity;
      for (const p of this.players.values()) {
        if (p.id === bot.id || !p.alive || !p.connected) continue;
        const d = Math.hypot(p.x - bot.x, p.y - bot.y);
        let score = d * (p.protectIn > 0 ? 2.6 : 1) + (p.bot ? 50 : 0) + this.rng() * 90;
        if (d > reach * 0.95) score += 420 + d * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = p;
        }
      }
      b.targetId = best ? best.id : null;
    }
    let target = b.targetId ? this.players.get(b.targetId) ?? null : null;
    if (target && (!target.alive || !target.connected)) target = null;

    // ---- look for incoming shots. Step aside, and note a threat for Reflect.
    let incoming = false;
    for (const pr of this.projectiles.values()) {
      if (pr.stuck || pr.owner === bot.id || pr.fromTurret) continue;
      const ax = bot.x - pr.x;
      const ay = bot.y - pr.y;
      const d = Math.hypot(ax, ay);
      if (d > 340 || d < 1) continue;
      const sp = Math.hypot(pr.vx, pr.vy) || 1;
      const ux = pr.vx / sp;
      const uy = pr.vy / sp;
      const along = (ax * ux + ay * uy) / d;
      if (along < 0.74) continue;
      incoming = true;
      const cross = ux * ay - uy * ax;
      const side = cross >= 0 ? 1 : -1;
      b.dodgeX = -uy * side;
      b.dodgeY = ux * side;
      b.dodgeIn = 190;
      break;
    }

    // ---- use the skill when it helps
    if (bot.skillCooldown <= 0) {
      const sk = skillOf(bot.skill);
      let want = false;
      switch (sk.key) {
        case "heal":
          want = bot.hp < maxHp * 0.45;
          break;
        case "shield":
          want = bot.hp < maxHp * 0.72 && (incoming || (!!target && Math.hypot(target.x - bot.x, target.y - bot.y) < 520));
          break;
        case "reflect":
          want = incoming;
          break;
        case "dash":
          want = !!target && Math.hypot(target.x - bot.x, target.y - bot.y) < (melee ? 210 : 300) && (bot.hp < maxHp * 0.6 || this.rng() < 0.02);
          break;
        case "turret":
          want = !!target && Math.hypot(target.x - bot.x, target.y - bot.y) < 560 && hasLineOfSight(bot.x, bot.y, target.x, target.y, this.sight);
          break;
      }
      if (want && (diff.skill >= 1 || this.rng() < diff.skill)) bot.input.skillSeq += 1;
    }

    // ---- movement
    let mvx = 0;
    let mvy = 0;
    let dist = Infinity;
    let los = false;
    let aim = bot.aim;

    if (target) {
      const dx = target.x - bot.x;
      const dy = target.y - bot.y;
      dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      los = hasLineOfSight(bot.x, bot.y, target.x, target.y, this.sight);

      if (b.strafeIn <= 0) {
        b.strafeIn = 800 + this.rng() * 1300;
        b.strafeDir *= -1;
      }
      let radial = 0;
      if (melee) {
        radial = dist > def.meleeRange * 0.5 + PLAYER_RADIUS ? 1 : 0;
      } else {
        const wantMax = reach * (lob ? 0.72 : 0.82);
        const wantMin = Math.min(280, wantMax * 0.45);
        if (!los || dist > wantMax) radial = 1;
        else if (dist < wantMin) radial = -1;
        if (!los && dist < 150) radial = 0;
      }
      const tx = -ny * b.strafeDir;
      const ty = nx * b.strafeDir;
      mvx = nx * radial + tx * (melee ? 0.45 : 0.85);
      mvy = ny * radial + ty * (melee ? 0.45 : 0.85);

      if (b.dodgeIn > 0) {
        mvx = b.dodgeX * 1.2 + nx * 0.2;
        mvy = b.dodgeY * 1.2 + ny * 0.2;
      }

      // ---- aim with a little human error and a little lead
      if (b.aimErrIn <= 0) {
        b.aimErrIn = 380 + this.rng() * 520;
        b.aimErr = (this.rng() * 2 - 1) * (melee || def.kind === "flame" ? 0.05 : 0.07) * diff.aim;
      }
      if (lob) {
        const flight = Math.min(1.4, dist / Math.max(200, def.speed));
        const lx = target.x + target.vx * flight * 0.35;
        const ly = target.y + target.vy * flight * 0.35;
        aim = lobAim(bot.x, bot.y, lx, ly, def.speed, def.gravity) + b.aimErr * 0.25;
      } else if (def.returnToOwner || melee) {
        aim = Math.atan2(dy, dx) + b.aimErr * 0.5;
      } else {
        const flight = dist / Math.max(300, def.speed);
        const leadX = target.x + target.vx * flight * 0.9;
        const leadY = target.y + target.vy * flight * 0.9;
        aim = Math.atan2(leadY - bot.y, leadX - bot.x) + b.aimErr;
      }
    } else {
      // Wander to a random open point.
      const wd = Math.hypot(b.wanderX - bot.x, b.wanderY - bot.y);
      if (wd < 48 || (b.wanderX === 0 && b.wanderY === 0) || pointBlocked(b.wanderX, b.wanderY, PLAYER_RADIUS + 6, this.walk)) {
        for (let i = 0; i < 12; i++) {
          const p = { x: 90 + this.rng() * 1420, y: 90 + this.rng() * 1020 };
          if (!pointBlocked(p.x, p.y, PLAYER_RADIUS + 10, this.walk)) {
            b.wanderX = p.x;
            b.wanderY = p.y;
            break;
          }
        }
      }
      const dx = b.wanderX - bot.x;
      const dy = b.wanderY - bot.y;
      const d = Math.hypot(dx, dy) || 1;
      mvx = dx / d;
      mvy = dy / d;
      if (b.dodgeIn > 0) {
        mvx = b.dodgeX;
        mvy = b.dodgeY;
      }
      aim = Math.atan2(dy, dx);
    }

    const ml = Math.hypot(mvx, mvy);
    if (ml > 1) {
      mvx /= ml;
      mvy /= ml;
    }

    // ---- attack
    let shouldDraw = false;
    if (target && los) {
      if (melee) {
        shouldDraw = dist < def.meleeRange + PLAYER_RADIUS * 0.75;
      } else if (charge) {
        const canShoot = dist < reach * 0.95;
        if (canShoot) {
          if (!b.charging) {
            if (b.dryIn <= 0 && bot.cooldown <= 0) {
              b.charging = true;
              b.wantCharge = 0.6 + this.rng() * 0.4;
              b.releaseIn = b.wantCharge * def.chargeMs * perk.draw;
            }
          }
          if (b.charging) {
            b.releaseIn -= dt;
            if (b.releaseIn <= 0) {
              b.charging = false;
              b.dryIn = (450 + this.rng() * 800 + dist * 0.5) * diff.dry;
            } else {
              shouldDraw = true;
            }
          }
        } else if (b.charging) {
          // Lost the target mid-draw: let the arrow go anyway.
          b.releaseIn -= dt;
          if (b.releaseIn <= 0) {
            b.charging = false;
            b.dryIn = (600 + this.rng() * 700) * diff.dry;
          } else {
            shouldDraw = true;
          }
        }
      } else {
        const canShoot = dist < reach * 0.94;
        if (canShoot) {
          if (b.dryIn > 0) shouldDraw = false;
          else {
            shouldDraw = true;
            // Short natural pauses between bursts.
            if (this.rng() < (dt / 1000) * 0.45) b.dryIn = (160 + this.rng() * 320) * diff.dry;
          }
        }
      }
    } else if (b.charging) {
      b.releaseIn -= dt;
      if (b.releaseIn <= 0) {
        b.charging = false;
        b.dryIn = (700 + this.rng() * 800) * diff.dry;
      } else {
        shouldDraw = !melee;
      }
    }

    bot.input.mx = mvx;
    bot.input.my = mvy;
    bot.input.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    bot.input.draw = shouldDraw;
  }
}

