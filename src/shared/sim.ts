// Authoritative arena simulation. Plain TypeScript with no Colyseus imports, so it is
// easy to unit test. ArenaRoom copies this data into the synced schema every tick.
import {
  ARROW_COOLDOWN_MS,
  ARROW_RADIUS,
  BOT_NAMES,
  DRAW_SLOW,
  HIT_FLASH_MS,
  INTERMISSION_MS,
  MAX_BOTS,
  MIN_BOTS,
  MIN_DRAW_CHARGE,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  ROUND_MS,
  SKIN_COUNT,
  SPAWN_ANIM_MS,
  SPAWN_PROTECT_MS,
  STICK_MS,
  TARGET_PARTICIPANTS,
  arrowSpeedForCharge,
  clamp,
  damageForCharge,
  desiredBotCount,
} from "./constants";
import {
  PERK_COUNT,
  arrowRangeFor,
  drawMsFor,
  hitRadiusFor,
  maxHpFor,
  moveSpeedFor,
  perkOf,
  respawnMsFor,
  wrapPerk,
} from "./perks";
import { SPAWNS } from "./map";
import { WORLD_W, WORLD_H } from "./constants";
import { hasLineOfSight, moveCircle, pointBlocked, raycastStatic, segmentCircle } from "./physics";

export type Phase = "playing" | "intermission";

export interface InputState {
  mx: number;
  my: number;
  aim: number;
  draw: boolean;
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
  bot: boolean;
  x: number;
  y: number;
  aim: number;
  vx: number;
  vy: number;
  hp: number;
  score: number;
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
}

export interface SimArrow {
  id: number;
  owner: string;
  skin: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  charge: number;
  damage: number;
  /** Hit radius in world units, from the shooter's perk. */
  hitRadius: number;
  life: number;
  stuck: boolean;
  stuckIn: number;
  angle: number;
}

export interface RankingRow {
  id: string;
  name: string;
  score: number;
  skin: number;
  perk: number;
  bot: boolean;
}

export type SimEvent =
  | { type: "shot"; owner: string; x: number; y: number; angle: number; charge: number; skin: number }
  | { type: "hit"; shooter: string | null; victim: string; x: number; y: number; damage: number; ko: boolean; charge: number; skin: number }
  | { type: "thud"; x: number; y: number }
  | { type: "respawn"; id: string; x: number; y: number }
  | { type: "roundStart"; round: number }
  | { type: "roundEnd"; round: number; ranking: RankingRow[]; winnerIds: string[] };

const TAU = Math.PI * 2;

function emptyInput(): InputState {
  return { mx: 0, my: 0, aim: 0, draw: false };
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

export class ArenaSim {
  time = 0;
  phase: Phase = "playing";
  round = 0;
  phaseEndsAt = 0;
  players = new Map<string, SimPlayer>();
  arrows = new Map<number, SimArrow>();
  events: SimEvent[] = [];
  rng: () => number;
  private nextArrowId = 1;
  private nextBotNum = 1;
  /** Bots cycle through every perk from a random starting point, so a room always has a mix. */
  private nextBotPerk: number;
  private botPerksUsed = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    this.nextBotPerk = Math.floor(this.rng() * PERK_COUNT) % PERK_COUNT;
    this.startRound();
    this.events = [];
  }

  // ---------------------------------------------------------------- players

  addHuman(id: string, name: string, skin: number, perk = 0): SimPlayer {
    const spawn = this.pickSpawn();
    const pk = wrapPerk(perk);
    const p: SimPlayer = {
      id,
      name,
      skin: ((skin % SKIN_COUNT) + SKIN_COUNT) % SKIN_COUNT,
      perk: pk,
      bot: false,
      x: spawn.x,
      y: spawn.y,
      aim: 0,
      vx: 0,
      vy: 0,
      hp: maxHpFor(pk),
      score: 0,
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
      botState: null,
      botNum: 0,
    };
    this.players.set(id, p);
    return p;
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
      p.input = emptyInput();
      p.drawing = false;
      p.charge = 0;
    }
  }

  setHumanInput(id: string, input: Partial<InputState>): void {
    const p = this.players.get(id);
    if (!p || p.bot || !p.connected) return;
    const mx = Number(input.mx) || 0;
    const my = Number(input.my) || 0;
    const aim = Number(input.aim) || 0;
    p.input.mx = clamp(mx, -1, 1);
    p.input.my = clamp(my, -1, 1);
    p.input.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    p.input.draw = Boolean(input.draw);
  }

  addBot(): SimPlayer | null {
    const botCount = this.countBots();
    if (botCount >= MAX_BOTS) return null;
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
    const perk = (this.nextBotPerk + this.botPerksUsed++) % PERK_COUNT;
    const spawn = this.pickSpawn();
    const p: SimPlayer = {
      id,
      name,
      skin,
      perk,
      bot: true,
      x: spawn.x,
      y: spawn.y,
      aim: this.rng() * TAU,
      vx: 0,
      vy: 0,
      hp: maxHpFor(perk),
      score: 0,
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
      botState: newBrain(this.rng),
      botNum,
    };
    this.players.set(id, p);
    return p;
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

  /** Keep the room populated: 4 to 6 bots, about 6 opponents for a solo player. */
  balanceBots(): void {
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
    const scored = SPAWNS.map((s) => {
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

  ranking(): RankingRow[] {
    return [...this.players.values()]
      .map((p) => ({ id: p.id, name: p.name, score: p.score, skin: p.skin, perk: p.perk, bot: p.bot }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }

  // ------------------------------------------------------------------ rounds

  private startRound(): void {
    this.round += 1;
    this.phase = "playing";
    this.phaseEndsAt = this.time + ROUND_MS;
    this.arrows.clear();
    const spawns = [...SPAWNS].sort(() => this.rng() - 0.5);
    let i = 0;
    for (const p of this.players.values()) {
      const s = spawns[i++ % spawns.length];
      p.x = s.x;
      p.y = s.y;
      p.vx = 0;
      p.vy = 0;
      p.hp = maxHpFor(p.perk);
      p.score = 0;
      p.alive = true;
      p.charge = 0;
      p.drawing = false;
      p.cooldown = 0;
      p.respawnIn = 0;
      p.protectIn = SPAWN_PROTECT_MS;
      p.hitFlash = 0;
      p.spawnAnim = 0;
      p.input = emptyInput();
      p.aim = Math.atan2(600 - s.y, 800 - s.x);
      if (p.bot) p.botState = newBrain(this.rng);
    }
    this.events.push({ type: "roundStart", round: this.round });
  }

  private endRound(): void {
    this.phase = "intermission";
    this.phaseEndsAt = this.time + INTERMISSION_MS;
    this.arrows.clear();
    for (const p of this.players.values()) {
      p.drawing = false;
      p.charge = 0;
      p.input.draw = false;
      p.input.mx = 0;
      p.input.my = 0;
      if (p.botState) p.botState.charging = false;
    }
    const ranking = this.ranking();
    const top = ranking.length ? ranking[0].score : 0;
    const winnerIds = top > 0 ? ranking.filter((r) => r.score === top).map((r) => r.id) : [];
    this.events.push({ type: "roundEnd", round: this.round, ranking, winnerIds });
  }

  // -------------------------------------------------------------------- step

  step(dtMs: number): void {
    const dt = clamp(dtMs, 0, 100);
    this.time += dt;

    if (this.phase === "playing" && this.time >= this.phaseEndsAt) {
      this.endRound();
    } else if (this.phase === "intermission" && this.time >= this.phaseEndsAt) {
      this.startRound();
    }

    for (const p of this.players.values()) {
      if (p.bot) this.updateBot(p, dt);
      this.updatePlayer(p, dt);
    }
    this.updateArrows(dt);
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

    const inp = p.input;
    p.aim = inp.aim;

    // Draw the bow while the button is held, fire on release.
    if (inp.draw) {
      if (p.cooldown <= 0) {
        p.drawing = true;
        p.charge = Math.min(1, p.charge + dt / drawMsFor(p.perk));
      }
    } else if (p.drawing) {
      p.drawing = false;
      if (p.charge >= MIN_DRAW_CHARGE) this.fireArrow(p);
      p.charge = 0;
    }

    // Move (slower while the bow is drawn).
    let mx = inp.mx;
    let my = inp.my;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const speed = PLAYER_SPEED * moveSpeedFor(p.perk) * (p.drawing ? DRAW_SLOW : 1);
    const ox = p.x;
    const oy = p.y;
    const pos = moveCircle(p.x, p.y, PLAYER_RADIUS, (mx * speed * dt) / 1000, (my * speed * dt) / 1000);
    p.x = pos.x;
    p.y = pos.y;
    p.vx = dt > 0 ? ((p.x - ox) / dt) * 1000 : 0;
    p.vy = dt > 0 ? ((p.y - oy) / dt) * 1000 : 0;
  }

  private respawn(p: SimPlayer): void {
    const s = this.pickSpawn();
    p.x = s.x;
    p.y = s.y;
    p.vx = 0;
    p.vy = 0;
    p.alive = true;
    p.hp = maxHpFor(p.perk);
    p.charge = 0;
    p.drawing = false;
    p.cooldown = 0;
    p.respawnIn = 0;
    p.protectIn = SPAWN_PROTECT_MS;
    p.hitFlash = 0;
    p.spawnAnim = 0;
    p.input = emptyInput();
    if (p.bot && p.botState) {
      p.botState.charging = false;
      p.botState.dryIn = 500 + this.rng() * 700;
    }
    this.events.push({ type: "respawn", id: p.id, x: p.x, y: p.y });
  }

  private fireArrow(p: SimPlayer): void {
    const charge = clamp(p.charge, 0, 1);
    const speed = arrowSpeedForCharge(charge);
    const range = arrowRangeFor(p.perk, charge);
    const ux = Math.cos(p.aim);
    const uy = Math.sin(p.aim);
    const dist = PLAYER_RADIUS + 14;
    const arrow: SimArrow = {
      id: this.nextArrowId++,
      owner: p.id,
      skin: p.skin,
      x: p.x + ux * dist,
      y: p.y + uy * dist,
      vx: ux * speed,
      vy: uy * speed,
      speed,
      charge,
      damage: damageForCharge(charge),
      hitRadius: hitRadiusFor(p.perk),
      life: (range / speed) * 1000,
      stuck: false,
      stuckIn: 0,
      angle: p.aim,
    };
    this.arrows.set(arrow.id, arrow);
    p.cooldown = ARROW_COOLDOWN_MS;
    this.events.push({ type: "shot", owner: p.id, x: arrow.x, y: arrow.y, angle: p.aim, charge, skin: p.skin });
  }

  private applyHit(arrow: SimArrow, victim: SimPlayer, hx: number, hy: number): void {
    victim.hp = Math.max(0, victim.hp - arrow.damage);
    victim.hitFlash = HIT_FLASH_MS;
    const ko = victim.hp <= 0;
    const shooter = this.players.get(arrow.owner) ?? null;
    if (ko) {
      victim.alive = false;
      victim.drawing = false;
      victim.charge = 0;
      victim.cooldown = 0;
      victim.respawnIn = respawnMsFor(victim.perk);
      victim.input = emptyInput();
      if (victim.botState) victim.botState.charging = false;
      if (shooter && shooter.id !== victim.id) shooter.score += 1;
    }
    this.events.push({
      type: "hit",
      shooter: shooter ? shooter.id : null,
      victim: victim.id,
      x: hx,
      y: hy,
      damage: arrow.damage,
      ko,
      charge: arrow.charge,
      skin: victim.skin,
    });
  }

  private updateArrows(dt: number): void {
    for (const arrow of [...this.arrows.values()]) {
      if (arrow.stuck) {
        arrow.stuckIn -= dt;
        if (arrow.stuckIn <= 0) this.arrows.delete(arrow.id);
        continue;
      }
      arrow.life -= dt;
      if (arrow.life <= 0) {
        this.arrows.delete(arrow.id);
        continue;
      }
      const dist = (arrow.speed * dt) / 1000;
      const steps = Math.max(1, Math.ceil(dist / 12));
      const stepLen = dist / steps;
      const ux = arrow.vx / arrow.speed;
      const uy = arrow.vy / arrow.speed;
      let removed = false;

      for (let i = 0; i < steps && !removed; i++) {
        const x0 = arrow.x;
        const y0 = arrow.y;
        const x1 = x0 + ux * stepLen;
        const y1 = y0 + uy * stepLen;

        // World edge
        if (x1 < ARROW_RADIUS || x1 > WORLD_W - ARROW_RADIUS || y1 < ARROW_RADIUS || y1 > WORLD_H - ARROW_RADIUS) {
          const hitEdge = this.clampToWorld(x0, y0, x1, y1);
          arrow.x = hitEdge.x;
          arrow.y = hitEdge.y;
          arrow.stuck = true;
          arrow.stuckIn = STICK_MS;
          this.events.push({ type: "thud", x: arrow.x, y: arrow.y });
          break;
        }

        // Walls and rocks
        const wall = raycastStatic(x0, y0, x1, y1, ARROW_RADIUS * 0.6);
        if (wall) {
          arrow.x = wall.x - ux * 5;
          arrow.y = wall.y - uy * 5;
          arrow.stuck = true;
          arrow.stuckIn = STICK_MS;
          this.events.push({ type: "thud", x: arrow.x, y: arrow.y });
          break;
        }

        // Players
        let bestT = Infinity;
        let victim: SimPlayer | null = null;
        for (const p of this.players.values()) {
          if (p.id === arrow.owner || !p.alive || !p.connected || p.protectIn > 0) continue;
          const t = segmentCircle(x0, y0, x1, y1, p.x, p.y, arrow.hitRadius);
          if (t !== null && t < bestT) {
            bestT = t;
            victim = p;
          }
        }
        if (victim) {
          const hx = x0 + (x1 - x0) * bestT;
          const hy = y0 + (y1 - y0) * bestT;
          this.applyHit(arrow, victim, hx, hy);
          this.arrows.delete(arrow.id);
          removed = true;
          break;
        }

        arrow.x = x1;
        arrow.y = y1;
      }
    }
  }

  private clampToWorld(x0: number, y0: number, x1: number, y1: number): { x: number; y: number } {
    const lo = ARROW_RADIUS;
    const hiX = WORLD_W - ARROW_RADIUS;
    const hiY = WORLD_H - ARROW_RADIUS;
    let t = 1;
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (dx > 0) t = Math.min(t, (hiX - x0) / dx);
    if (dx < 0) t = Math.min(t, (lo - x0) / dx);
    if (dy > 0) t = Math.min(t, (hiY - y0) / dy);
    if (dy < 0) t = Math.min(t, (lo - y0) / dy);
    t = clamp(t, 0, 1);
    return { x: x0 + dx * t, y: y0 + dy * t };
  }

  // -------------------------------------------------------------------- bots

  private updateBot(bot: SimPlayer, dt: number): void {
    const b = bot.botState;
    if (!b || !bot.alive || this.phase !== "playing") {
      if (b) b.charging = false;
      bot.input = emptyInput();
      return;
    }

    b.thinkIn -= dt;
    b.strafeIn -= dt;
    b.aimErrIn -= dt;
    b.dryIn -= dt;
    b.dodgeIn -= dt;

    // ---- pick a target now and then
    if (b.thinkIn <= 0) {
      b.thinkIn = 320 + this.rng() * 480;
      let best: SimPlayer | null = null;
      let bestScore = Infinity;
      for (const p of this.players.values()) {
        if (p.id === bot.id || !p.alive || !p.connected) continue;
        const d = Math.hypot(p.x - bot.x, p.y - bot.y);
        const score = d * (p.protectIn > 0 ? 2.6 : 1) + (p.bot ? 60 : 0) + this.rng() * 90;
        if (score < bestScore) {
          bestScore = score;
          best = p;
        }
      }
      b.targetId = best ? best.id : null;
    }
    let target = b.targetId ? this.players.get(b.targetId) ?? null : null;
    if (target && (!target.alive || !target.connected)) target = null;

    // ---- look for incoming arrows and step out of the way
    for (const arrow of this.arrows.values()) {
      if (arrow.stuck || arrow.owner === bot.id) continue;
      const ax = bot.x - arrow.x;
      const ay = bot.y - arrow.y;
      const d = Math.hypot(ax, ay);
      if (d > 320 || d < 1) continue;
      const ux = arrow.vx / arrow.speed;
      const uy = arrow.vy / arrow.speed;
      const along = (ax * ux + ay * uy) / d;
      if (along < 0.72) continue;
      // Move to the side of the arrow's line, away from it.
      const cross = ux * ay - uy * ax;
      const side = cross >= 0 ? 1 : -1;
      b.dodgeX = -uy * side;
      b.dodgeY = ux * side;
      b.dodgeIn = 190;
      break;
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
      los = hasLineOfSight(bot.x, bot.y, target.x, target.y);

      if (b.strafeIn <= 0) {
        b.strafeIn = 800 + this.rng() * 1300;
        b.strafeDir *= -1;
      }
      let radial = 0;
      if (!los || dist > 440) radial = 1;
      else if (dist < 250) radial = -1;
      if (!los && dist < 150) radial = 0;
      const tx = -ny * b.strafeDir;
      const ty = nx * b.strafeDir;
      mvx = nx * radial + tx * 0.85;
      mvy = ny * radial + ty * 0.85;

      if (b.dodgeIn > 0) {
        mvx = b.dodgeX * 1.2 + nx * 0.2;
        mvy = b.dodgeY * 1.2 + ny * 0.2;
      }

      // ---- aim with a little human error and a little lead
      if (b.aimErrIn <= 0) {
        b.aimErrIn = 380 + this.rng() * 520;
        b.aimErr = (this.rng() * 2 - 1) * 0.115;
      }
      const flight = dist / 780;
      const leadX = target.x + target.vx * flight * 0.62;
      const leadY = target.y + target.vy * flight * 0.62;
      aim = Math.atan2(leadY - bot.y, leadX - bot.x) + b.aimErr;
    } else {
      // Wander to a random open point.
      const wd = Math.hypot(b.wanderX - bot.x, b.wanderY - bot.y);
      if (wd < 48 || (b.wanderX === 0 && b.wanderY === 0) || pointBlocked(b.wanderX, b.wanderY, PLAYER_RADIUS + 6)) {
        for (let i = 0; i < 12; i++) {
          const p = { x: 90 + this.rng() * 1420, y: 90 + this.rng() * 1020 };
          if (!pointBlocked(p.x, p.y, PLAYER_RADIUS + 10)) {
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

    // ---- draw and shoot
    let shouldDraw = false;
    const canShoot = !!target && los && dist < 840 * perkOf(bot.perk).range;
    if (canShoot) {
      if (!b.charging) {
        if (b.dryIn <= 0 && bot.cooldown <= 0) {
          b.charging = true;
          b.wantCharge = 0.55 + this.rng() * 0.45;
          b.releaseIn = b.wantCharge * drawMsFor(bot.perk);
        }
      }
      if (b.charging) {
        b.releaseIn -= dt;
        if (b.releaseIn <= 0) {
          b.charging = false;
          b.dryIn = 650 + this.rng() * 900 + dist * 0.7;
        } else {
          shouldDraw = true;
        }
      }
    } else if (b.charging) {
      // Lost the target mid-draw: let the arrow go anyway.
      b.releaseIn -= dt;
      if (b.releaseIn <= 0) {
        b.charging = false;
        b.dryIn = 700 + this.rng() * 800;
      } else {
        shouldDraw = true;
      }
    }

    bot.input.mx = mvx;
    bot.input.my = mvy;
    bot.input.aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    bot.input.draw = shouldDraw;
  }
}
