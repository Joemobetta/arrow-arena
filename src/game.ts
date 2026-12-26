// The playable game: loop, net sync, prediction, camera, rendering and HUD.
import type { Room } from "@colyseus/sdk";
import {
  DRAW_SLOW,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SPAWN_ANIM_MS,
  WORLD_H,
  WORLD_W,
  clamp,
} from "./shared/constants";
import { mapById, mapWalkSolids, type MapDef } from "./shared/maps";
import { moveCircle } from "./shared/physics";
import { moveSpeedFor, perkOf, respawnMsFor } from "./shared/perks";
import { skillOf } from "./shared/skills";
import { isCharge, weaponOf, type WeaponKind, type WeaponDef } from "./shared/weapons";
import type { RankingRow } from "./shared/sim";
import type { AwardInfo, XpSummary } from "./shared/progress";
import {
  BUFF_INFO,
  HASTE_MULT,
  HASTE_STRONG,
  SWIFT_MULT,
  SWIFT_STRONG,
  maxHpForPlayer,
  type BuffKey,
  type GameMode,
  type StageGoal,
} from "./shared/rules";
import { STORY_COUNT } from "./shared/story";
import { Sfx } from "./audio";
import { Input } from "./input";
import { Net, type JoinExtra, type NetEventName, type NetStatus } from "./net";
import { drawArcher, type ArcherPose } from "./render/character";
import { OUT, circle, clamp01, ellipse, fillRR, mixColor } from "./render/draw";
import { Particles } from "./render/particles";
import { drawPickup } from "./render/pickups";
import { skinOf } from "./render/skins";
import { drawExplosion, drawProjectile, drawSwingArc, drawTurret } from "./render/weapons";
import { drawArena, drawBush, drawMinimap, drawRock, drawWall, type View } from "./render/world";

interface PlayerView {
  name: string;
  skin: number;
  perk: number;
  weapon: number;
  skill: number;
  bot: boolean;
  x: number;
  y: number;
  aim: number;
  hp: number;
  score: number;
  alive: boolean;
  charge: number;
  drawing: boolean;
  respawnIn: number;
  hitFlash: number;
  spawnAge: number;
  shielded: boolean;
  connected: boolean;
  skillCooldown: number;
  shield: number;
  reflecting: boolean;
  invulnerable: boolean;
  frozen: boolean;
  stunned: boolean;
  burning: boolean;
  dashing: boolean;
  /** Stock lives left. -1 = infinite lives. */
  lives: number;
  /** Out of stock lives: spectating until the match ends. */
  eliminated: boolean;
  /** Story boss bot (more HP, bigger look). */
  boss: boolean;
  /** Pickup buffs active. */
  power: boolean;
  rapid: boolean;
  swift: boolean;
  haste: boolean;
  vamp: boolean;
  bouncy: boolean;
  twin: boolean;
  heavy: boolean;
  golden: boolean;
}

interface PickupView {
  kind: "item" | "health";
  buff: string;
  x: number;
  y: number;
  ttl: number;
}

interface ProjectileView {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  skin: number;
  weapon: number;
  kind: WeaponKind;
  color: string;
  size: number;
  chargePct: number;
  stuck: boolean;
  ttl: number;
}

interface TurretView {
  x: number;
  y: number;
  angle: number;
  owner: string;
  ttl: number;
}

interface StateView {
  phase: string;
  round: number;
  timeLeft: number;
  phaseTotal: number;
  humans: number;
  mode: string;
  rulesText: string;
  timerInfinite: boolean;
  result: string;
  endReason: string;
  stageName: string;
  goalText: string;
  mapId: string;
  mapName: string;
  players: Map<string, PlayerView>;
  projectiles: Map<string, ProjectileView>;
  turrets: Map<string, TurretView>;
  pickups: Map<string, PickupView>;
}

interface Visual {
  x: number;
  y: number;
  px: number;
  py: number;
  aim: number;
  move: number;
  phase: number;
  chargeVis: number;
  recoil: number;
  prevDrawing: boolean;
  prevAlive: boolean;
  deadAt: number;
  spawnAt: number;
  dustT: number;
  hadHit: number;
}

interface ProjectileVisual {
  x: number;
  y: number;
  tx: number;
  ty: number;
  angle: number;
  skin: number;
  weapon: number;
  kind: WeaponKind;
  color: string;
  size: number;
  charge: number;
  stuck: boolean;
  stuckAt: number;
  ttl: number;
}

interface SlashFx {
  x: number;
  y: number;
  angle: number;
  arc: number;
  range: number;
  color: string;
  t: number;
  life: number;
}

interface BoomFx {
  x: number;
  y: number;
  radius: number;
  color: string;
  t: number;
  life: number;
}

interface ChainFx {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  t: number;
  life: number;
}

export type ReplayKind = "retry" | "next" | "again";

export interface GameUi {
  onStatus(status: NetStatus): void;
  /** The player pressed Menu or left a finished match back to the title screen. */
  onExit(): void;
  /** Retry (story), Next (story) or Play again (PvE / custom). */
  onReplay(kind: ReplayKind): void;
  /**
   * A round or match ended. The save adds the XP (and stats) and returns the summary shown on the
   * end screen. The XP amount comes from the server's result row, never from a client request.
   */
  onAward(info: AwardInfo): XpSummary;
}

interface RoundEndPayload {
  round: number;
  ranking: RankingRow[];
  winnerIds: string[];
}

interface MatchEndPayload {
  outcome: "win" | "lose";
  reason: string;
  ranking: RankingRow[];
  winnerIds: string[];
}

const TOUCH_CLASS = "touch";

function shortAngle(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function blinkAt(t: number, phase: number): number {
  const c = ((t * 0.35 + phase * 0.71) % 1 + 1) % 1;
  return c > 0.955 ? 0.1 : 1;
}

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing UI element #${id}`);
  return el as T;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? "0" : ""}${r}`;
}

export class Game {
  readonly net: Net;
  private sfx: Sfx;
  private ui: GameUi;
  private input: Input;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private vw = 0;
  private vh = 0;
  private scale = 1;

  private room: Room | null = null;
  private attached = false;
  private stateReady = false;
  private meId = "";
  private running = false;

  // input sending
  private seq = 0;
  private sendAcc = 0;
  private lastSent = { draw: false, mx: 0, my: 0 };
  private lastSentSkill = 0;
  private lastSentAt = 0;
  private aim = 0;
  private lastAim = 0;
  private attackingNow = false;

  // prediction and camera
  private pred = { x: 800, y: 600 };
  private predReady = false;
  private needSnap = true;
  private cam = { x: 800, y: 600 };
  private view: View = { x0: 0, y0: 0, x1: WORLD_W, y1: WORLD_H };

  // visuals
  private visuals = new Map<string, Visual>();
  private projectileVis = new Map<string, ProjectileVisual>();
  private slashes: SlashFx[] = [];
  private booms: BoomFx[] = [];
  private chains: ChainFx[] = [];
  private particles = new Particles();
  private names = new Map<string, string>();
  private time = 0;
  private lastT = 0;
  private shake = 0;
  private hurt = 0;
  private crossCharge = 0;
  private hitMarker = { t: 0, ko: false };
  private bannerUntil = 0;
  private hintUntil = 0;
  private lastTouchClass = false;
  /** Mode and story stage of the current room (from the join options). */
  private mode: GameMode = "online";
  private stageIndex = 0;
  /** Active map of the current room (from the synced state). */
  private map: MapDef = mapById("island");
  private mapId = "";
  private seenPickups = new Set<string>();

  // HUD caches
  private hudCache = {
    timer: "",
    round: "",
    hp: -1,
    hpColor: "",
    ko: -1,
    board: "",
    respawn: "",
    hints: "",
    next: "",
    perk: -1,
    weapon: -1,
    skill: "",
    touch: false,
    rules: "",
    lives: "",
    timedOut: false,
  };

  // DOM
  private elHud = byId("hud");
  private elRulesLine = byId("rulesLine");
  private elLivesChip = byId("livesChip");
  private elLivesText = byId("livesText");
  private elMenuBtn = byId<HTMLButtonElement>("menuBtn");
  private elMatchEnd = byId("matchEnd");
  private elMeTitle = byId("meTitle");
  private elMeSub = byId("meSub");
  private elMeList = byId("meList");
  private elMeXp = byId("meXp");
  private elMeBtns = byId("meBtns");
  private elRespawnWait = byId("respawnWait");
  private elRespawnOut = byId("respawnOut");
  private elRoundChip = byId("roundChip");
  private elTimerChip = byId("timerChip");
  private elTimerText = byId("timerText");
  private elToasts = byId("toasts");
  private elBoardList = byId("boardList");
  private elHpFill = byId("hpFill");
  private elHpText = byId("hpText");
  private elKoCount = byId("koCount");
  private elPerkChip = byId("perkChip");
  private elPerkDot = byId("perkDot");
  private elPerkChipName = byId("perkChipName");
  private elPerkChipDesc = byId("perkChipDesc");
  private elWeaponChip = byId("weaponChip");
  private elWeaponDot = byId("weaponDot");
  private elWeaponChipName = byId("weaponChipName");
  private elWeaponChipDesc = byId("weaponChipDesc");
  private elSkillBtn = byId<HTMLButtonElement>("skillBtn");
  private elSkillName = byId("skillName");
  private elSkillCd = byId("skillCd");
  private elMinimap = byId<HTMLCanvasElement>("minimap");
  private elRespawn = byId("respawnMsg");
  private elRespawnSec = byId("respawnSec");
  private elKeyHint = byId("keyHint");
  private elTouchHint = byId("touchHint");
  private elBanner = byId("banner");
  private elBannerTitle = byId("bannerTitle");
  private elBannerSub = byId("bannerSub");
  private elRoundEnd = byId("roundEnd");
  private elReTitle = byId("reTitle");
  private elReSub = byId("reSub");
  private elReXp = byId("reXp");
  private elReList = byId("reList");
  private elReNext = byId("reNext");
  private elHurt = byId("hurtVignette");
  private mmCtx: CanvasRenderingContext2D | null;

  constructor(canvas: HTMLCanvasElement, sfx: Sfx, ui: GameUi) {
    this.canvas = canvas;
    this.sfx = sfx;
    this.ui = ui;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
    this.mmCtx = this.elMinimap.getContext("2d");
    this.input = new Input(canvas);
    this.input.setEnabled(false);
    this.input.onRelease = () => {
      // Send the release right away so the shot feels instant.
      this.sendAcc = 1;
    };
    this.elSkillBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.pressSkill();
    });
    this.input.mouseX = window.innerWidth / 2 + 120;
    this.input.mouseY = window.innerHeight / 2;

    this.net = new Net({
      onRoom: (room) => this.attach(room),
      onEvent: (type, payload) => this.onEvent(type, payload),
      onStatus: (status) => this.onStatus(status),
    });
    this.elMenuBtn.addEventListener("click", () => {
      this.sfx.unlock();
      this.sfx.click();
      void this.exitToMenu();
    });

    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  async join(name: string, skin: number, perk: number, weapon = 0, skill = 0, extra: JoinExtra = {}): Promise<void> {
    this.sfx.unlock();
    this.mode = extra.mode ?? "online";
    this.stageIndex = extra.stage ?? 0;
    await this.net.join(name, skin, perk, weapon, skill, extra);
    // Wait for the first state patch so the map name (random picks included) is known.
    for (let i = 0; i < 40; i++) {
      const st = this.room?.state as unknown as StateView | undefined;
      if (st && st.mapName) break;
      await new Promise((resolve) => window.setTimeout(resolve, 40));
    }
  }

  /** Leave the current match and go back to the title screen. */
  async exitToMenu(): Promise<void> {
    this.attached = false;
    this.input.setEnabled(false);
    this.hideRoundEnd();
    this.hideMatchEnd();
    await this.net.leave();
    this.elHud.classList.add("hidden");
    this.ui.onExit();
  }

  /** Fire the skill button (the DOM button and the keyboard both call this). */
  pressSkill(): void {
    this.input.pressSkill();
    this.sfx.unlock();
    this.sfx.click();
  }

  async leave(): Promise<void> {
    this.attached = false;
    this.input.setEnabled(false);
    await this.net.leave();
  }

  /** Name of the map the current room plays on. */
  get mapName(): string {
    const state = this.room?.state as unknown as StateView | undefined;
    return state?.mapName || this.map.name;
  }

  setTouchMode(on: boolean): void {
    this.input.setTouchMode(on);
    this.applyTouchClass(true);
  }

  get touchMode(): boolean {
    return this.input.touchMode;
  }

  // ------------------------------------------------------------------ joining

  private attach(room: Room): void {
    this.room = room;
    this.meId = room.sessionId;
    this.attached = true;
    this.visuals.clear();
    this.projectileVis.clear();
    this.slashes = [];
    this.booms = [];
    this.chains = [];
    this.particles.clear();
    this.predReady = false;
    this.needSnap = true;
    this.lastSent = { draw: false, mx: 0, my: 0 };
    this.lastSentSkill = this.input.skillSeq;
    this.hitMarker.t = 0;
    this.hurt = 0;
    this.shake = 0;
    this.hudCache.perk = -1;
    this.hudCache.weapon = -1;
    this.hudCache.skill = "";
    this.hudCache.rules = "";
    this.hudCache.lives = "";
    this.hudCache.timer = "";
    this.hudCache.timedOut = false;
    this.seenPickups.clear();
    this.map = mapById("island");
    this.mapId = "";
    this.stateReady = false;
    this.hideRoundEnd();
    this.hideMatchEnd();
    this.input.setEnabled(true);
    this.elHud.classList.remove("hidden");
    // The title screen stays up until main.ts has shown the picked map on the loading line.
    if (!this.running) {
      this.running = true;
      this.lastT = performance.now() / 1000;
      requestAnimationFrame(this.frame);
    }
  }

  /** The first state patch arrives just after the join handshake. */
  private onFirstState(state: StateView): void {
    this.stateReady = true;
    const me = state.players.get(this.meId);
    if (me) {
      this.pred.x = me.x;
      this.pred.y = me.y;
      this.cam.x = me.x;
      this.cam.y = me.y;
    }
    this.predReady = false;
    this.needSnap = true;
    this.hintUntil = this.time + 10;
    const myWeapon = weaponOf(me?.weapon ?? 0);
    const mapName = state.mapName || this.map.name;
    if (state.mode === "story" && state.stageName) {
      this.showBanner(state.stageName, `${mapName} · ${state.goalText || `${myWeapon.name} is ready!`}`, 2800);
    } else {
      this.showBanner(
        `Round ${state.round}`,
        state.phase === "playing" ? `${mapName} · ${myWeapon.name} is ready!` : "Next round is starting soon",
        2200,
      );
    }
  }

  private onStatus(status: NetStatus): void {
    if (status === "reconnecting") {
      this.input.setEnabled(false);
    } else if (status === "reconnected") {
      this.input.setEnabled(true);
      this.predReady = false;
      this.needSnap = true;
      this.stateReady = false;
      this.hintUntil = this.time + 6;
    } else {
      this.input.setEnabled(false);
    }
    this.ui.onStatus(status);
  }

  // ------------------------------------------------------------------- events

  private nameOf(id: string): string {
    const room = this.room;
    const state = room?.state as unknown as StateView | undefined;
    const n = state?.players.get(id)?.name ?? this.names.get(id);
    return n ?? "Archer";
  }

  /** Perk name of a player, for the kill feed. */
  private perkNameOf(id: string): string {
    const room = this.room;
    const state = room?.state as unknown as StateView | undefined;
    const perk = state?.players.get(id)?.perk ?? 0;
    return perkOf(perk).name;
  }

  private toast(text: string, kind: "gold" | "red" | "white" | "grey"): void {
    const div = document.createElement("div");
    div.className = `toast ${kind}`;
    div.textContent = text;
    this.elToasts.appendChild(div);
    while (this.elToasts.children.length > 4) this.elToasts.firstElementChild?.remove();
    window.setTimeout(() => {
      div.classList.add("out");
      window.setTimeout(() => div.remove(), 380);
    }, 2400);
  }

  private showBanner(title: string, sub: string, ms: number): void {
    this.elBannerTitle.textContent = title;
    this.elBannerSub.textContent = sub;
    this.elBanner.classList.remove("hidden");
    this.elBanner.classList.remove("pop");
    // Restart the CSS animation.
    void this.elBanner.offsetWidth;
    this.elBanner.classList.add("pop");
    this.bannerUntil = this.time + ms / 1000;
  }

  private onEvent(type: NetEventName, p: any): void {
    switch (type) {
      case "shot": {
        const own = p.owner === this.meId;
        const kind = String(p.kind || "arrow");
        if (p.turret) {
          if (own || Math.random() < 0.45) this.sfx.shoot("bullet", own);
          break;
        }
        this.sfx.shoot(kind, own);
        if (!own) this.particles.dust(p.x, p.y);
        const v = this.visuals.get(p.owner);
        if (v && kind !== "arrow" && kind !== "bolt" && kind !== "flame") v.recoil = 1;
        break;
      }
      case "hit": {
        const victimName = this.nameOf(p.victim);
        const shooterName = p.shooter ? this.nameOf(p.shooter) : "";
        const shooterPerk = p.shooter ? this.perkNameOf(p.shooter) : "";
        const accent = skinOf(Number(p.skin) || 0).trim;
        this.particles.hitSpark(p.x, p.y, accent, Boolean(p.ko));
        this.sfx.hit(Boolean(p.ko));
        if (p.shooter === this.meId && p.victim !== this.meId) {
          this.hitMarker = { t: 0.26, ko: Boolean(p.ko) };
          this.sfx.hitmarker();
          if (p.ko) this.toast(`Knockout! ${victimName}`, "gold");
          else this.toast(`Hit ${victimName}  -${p.damage}`, "white");
        }
        if (p.victim === this.meId) {
          this.hurt = 1;
          this.shake = Math.max(this.shake, p.ko ? 0.55 : 0.28);
          this.sfx.hurt();
        }
        if (p.ko && p.victim !== this.meId) {
          if (p.shooter === this.meId) {
            // Toast above already says it.
          } else if (p.shooter) {
            this.toast(`${shooterName} knocked out ${victimName}`, "grey");
          } else {
            this.toast(`${victimName} was knocked out`, "grey");
          }
        } else if (p.ko && p.victim === this.meId) {
          this.toast(p.shooter ? `${shooterName} (${shooterPerk}) knocked you out` : "You were knocked out", "red");
        }
        break;
      }
      case "thud": {
        this.particles.thud(p.x, p.y);
        this.sfx.thud();
        break;
      }
      case "swing": {
        const own = p.owner === this.meId;
        const v = this.visuals.get(p.owner);
        if (v) v.recoil = 1;
        this.slashes.push({
          x: p.x,
          y: p.y,
          angle: Number(p.angle) || 0,
          arc: Number(p.arc) || 1.6,
          range: Number(p.range) || 90,
          color: String(p.color || "#FFD34E"),
          t: 0,
          life: 0.24,
        });
        this.sfx.swing(own);
        break;
      }
      case "explode": {
        this.booms.push({
          x: p.x,
          y: p.y,
          radius: Number(p.radius) || 90,
          color: String(p.color || "#FF8A3D"),
          t: 0,
          life: 0.46,
        });
        this.sfx.boom();
        const d = Math.hypot(p.x - this.pred.x, p.y - this.pred.y);
        if (d < 540) this.shake = Math.max(this.shake, 0.4 * (1 - d / 540));
        break;
      }
      case "chain": {
        this.chains.push({
          x0: p.x0,
          y0: p.y0,
          x1: p.x1,
          y1: p.y1,
          color: String(p.color || "#FFE066"),
          t: 0,
          life: 0.26,
        });
        break;
      }
      case "reflect": {
        this.particles.hitSpark(p.x, p.y, "#FFE066", false);
        this.sfx.reflect();
        break;
      }
      case "skill": {
        const own = p.id === this.meId;
        this.particles.sparkle(p.x, p.y - 30);
        if (own) this.sfx.skill();
        break;
      }
      case "respawn":
        break;
      case "pickup": {
        const own = p.player === this.meId;
        const kind = p.kind === "health" ? "health" : "item";
        this.sfx.pickup(own, kind);
        this.particles.sparkle(p.x, p.y - 24);
        if (own) {
          if (kind === "health") this.toast("Health +35", "gold");
          else {
            const info = BUFF_INFO[(p.buff as BuffKey) in BUFF_INFO ? (p.buff as BuffKey) : "power"];
            if (p.buff === "golden" && typeof p.gold === "string" && (p.gold as BuffKey) in BUFF_INFO) {
              const g = BUFF_INFO[p.gold as BuffKey];
              this.toast(`${info.name} → ${g.name}! ${g.blurb}`, "gold");
            } else {
              this.toast(`${info.name}! ${info.blurb}`, "gold");
            }
          }
        }
        break;
      }
      case "bossMove": {
        this.toast(`${this.nameOf(p.id)}: Bounce Barrage!`, "red");
        this.sfx.boom();
        this.particles.sparkle(p.x, p.y - 30);
        this.shake = Math.max(this.shake, 0.35);
        break;
      }
      case "matchEnd": {
        this.sfx.roundEnd();
        this.showMatchEnd(p as MatchEndPayload);
        break;
      }
      case "roundStart": {
        const round = Number(p.round) || 1;
        this.hideRoundEnd();
        this.showBanner(`Round ${round}`, round === 1 ? `${this.mapName} · Attack!` : "Attack!", 2000);
        this.sfx.roundStart();
        this.particles.clear();
        this.slashes = [];
        this.booms = [];
        this.chains = [];
        this.hitMarker.t = 0;
        this.hintUntil = this.time + 8;
        break;
      }
      case "roundEnd": {
        this.sfx.roundEnd();
        this.showRoundEnd(p as RoundEndPayload);
        break;
      }
      default:
        break;
    }
  }

  private showRoundEnd(p: RoundEndPayload): void {
    const ranking = Array.isArray(p.ranking) ? p.ranking : [];
    const winners = Array.isArray(p.winnerIds) ? p.winnerIds : [];
    const winNames = ranking.filter((r) => winners.includes(r.id)).map((r) => r.name);
    if (winNames.length === 1) this.elReTitle.textContent = `${winNames[0]} wins the round!`;
    else if (winNames.length > 1) this.elReTitle.textContent = "It's a tie!";
    else this.elReTitle.textContent = "No knockouts this round";
    const myPlace = ranking.findIndex((r) => r.id === this.meId) + 1;
    if (winners.includes(this.meId)) this.elReSub.textContent = "That's you - great shooting!";
    else if (myPlace > 0) this.elReSub.textContent = `You placed #${myPlace} this round.`;
    else this.elReSub.textContent = "Round over.";
    const my = ranking.find((r) => r.id === this.meId);
    const summary = my
      ? this.ui.onAward({
          kind: "round",
          mode: "online",
          stageIndex: -1,
          knockouts: my.score,
          baseXp: my.xp ?? 0,
          won: winners.includes(this.meId),
          reason: "round",
        })
      : null;
    this.renderXpBlock(this.elReXp, summary);
    const medals = ["🥇", "🥈", "🥉"];
    this.elReList.innerHTML = ranking
      .map((r, i) => {
        const cls = r.id === this.meId ? "me" : r.bot ? "bot" : "";
        const badge = i < 3 ? medals[i] : `${i + 1}`;
        const wk = weaponOf(r.weapon ?? 0);
        return `<li class="${cls}"><span class="rk">${badge}</span><span class="nm">${escapeHtml(r.name)}${r.id === this.meId ? " (you)" : ""}</span><span class="pk" style="color:${wk.color}">${escapeHtml(wk.name)}</span><span class="sc">${r.score}</span></li>`;
      })
      .join("");
    this.elRoundEnd.classList.remove("hidden");
  }

  private hideRoundEnd(): void {
    this.elRoundEnd.classList.add("hidden");
  }

  /** XP + level block under the result list: "+N XP", level, a short bar and a note. */
  private renderXpBlock(el: HTMLElement, summary: XpSummary | null): void {
    if (!summary) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }
    el.classList.remove("hidden");
    el.classList.toggle("up", summary.leveledUp);
    const pct = summary.maxed ? 100 : summary.need > 0 ? clamp((summary.into / summary.need) * 100, 0, 100) : 0;
    const levelText = summary.maxed ? `Level ${summary.level} (max)` : `Level ${summary.level}`;
    const xpText = summary.maxed ? "Top level reached" : `${summary.into} / ${summary.need} XP to level ${summary.level + 1}`;
    let note: string;
    if (summary.leveledUp) {
      const pts = summary.levelsGained === 1 ? "1 skill point" : `${summary.levelsGained} skill points`;
      note = `<b>LEVEL UP!</b> You got ${pts}. Spend ${summary.levelsGained === 1 ? "it" : "them"} in the Skill tree on the menu.`;
    } else if (summary.maxed) {
      note = summary.points > 0 ? `Top level. You still have ${summary.points} skill point${summary.points === 1 ? "" : "s"} to spend.` : "Top level reached.";
    } else if (summary.points > 0) {
      note = `You have ${summary.points} unspent skill point${summary.points === 1 ? "" : "s"}. Spend ${summary.points === 1 ? "it" : "them"} in the Skill tree.`;
    } else {
      note = "Keep playing to level up.";
    }
    el.innerHTML =
      `<div class="end-xp-top"><b class="xp-gain">+${summary.gained} XP</b><span class="xp-level">${levelText}</span></div>` +
      `<div class="xpbar"><i style="width:${pct.toFixed(1)}%"></i></div>` +
      `<div class="end-xp-mid">${xpText}</div>` +
      `<div class="end-xp-note">${note}</div>`;
  }

  /** Win / lose screen for story, PvE and custom matches. */
  private showMatchEnd(p: MatchEndPayload): void {
    const ranking = Array.isArray(p.ranking) ? p.ranking : [];
    const state = this.room?.state as unknown as StateView | undefined;
    const mode = (state?.mode as GameMode | undefined) ?? this.mode;
    const won = p.outcome === "win";
    const stageName = state?.stageName ?? "";
    if (mode === "story") {
      this.elMeTitle.textContent = won ? "Stage cleared!" : "Try again!";
      const reason = won
        ? p.reason === "boss"
          ? "The boss is down. Great fight!"
          : p.reason === "knockouts"
            ? "You reached the knockout goal."
            : "You stayed on your feet to the end."
        : p.reason === "lives"
          ? "You ran out of lives."
          : "Time ran out before you reached the goal.";
      this.elMeSub.textContent = stageName ? `${stageName} - ${reason}` : reason;
    } else {
      this.elMeTitle.textContent = won ? "You win!" : "Match over";
      this.elMeSub.textContent = won ? "You top the board. Nice shooting!" : "Good run. Try again?";
    }
    const medals = ["🥇", "🥈", "🥉"];
    this.elMeList.innerHTML = ranking
      .map((r, i) => {
        const cls = r.id === this.meId ? "me" : r.bot ? "bot" : "";
        const badge = i < 3 ? medals[i] : `${i + 1}`;
        const wk = weaponOf(r.weapon ?? 0);
        return `<li class="${cls}"><span class="rk">${badge}</span><span class="nm">${escapeHtml(r.name)}${r.id === this.meId ? " (you)" : ""}</span><span class="pk" style="color:${wk.color}">${escapeHtml(wk.name)}</span><span class="sc">${r.score}</span></li>`;
      })
      .join("");
    const hasNext = mode === "story" && won && this.stageIndex + 1 < STORY_COUNT;
    const btns: Array<{ kind: ReplayKind | "exit"; label: string; primary?: boolean }> = [];
    if (mode === "story") {
      if (hasNext) btns.push({ kind: "next", label: "NEXT STAGE", primary: true });
      btns.push({ kind: "retry", label: won ? "REPLAY" : "RETRY", primary: !hasNext });
    } else {
      btns.push({ kind: "again", label: "PLAY AGAIN", primary: true });
    }
    btns.push({ kind: "exit", label: "MENU" });
    this.elMeBtns.innerHTML = "";
    for (const b of btns) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = b.primary ? "play" : "play ghost";
      btn.textContent = b.label;
      btn.dataset.act = b.kind;
      btn.addEventListener("click", () => {
        this.sfx.unlock();
        this.sfx.click();
        if (b.kind === "exit") void this.exitToMenu();
        else this.ui.onReplay(b.kind);
      });
      this.elMeBtns.appendChild(btn);
    }
    const my = ranking.find((r) => r.id === this.meId);
    const summary = my
      ? this.ui.onAward({
          kind: "match",
          mode,
          stageIndex: this.stageIndex,
          knockouts: my.score,
          baseXp: my.xp ?? 0,
          won,
          reason: p.reason,
        })
      : null;
    this.renderXpBlock(this.elMeXp, summary);
    this.elMatchEnd.classList.remove("hidden");
  }

  private hideMatchEnd(): void {
    this.elMatchEnd.classList.add("hidden");
    this.elMatchEnd.classList.remove("show");
  }

  // ------------------------------------------------------------------- layout

  private resize(): void {
    this.vw = window.innerWidth;
    this.vh = window.innerHeight;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(this.vw * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.vh * this.dpr));
    this.canvas.style.width = `${this.vw}px`;
    this.canvas.style.height = `${this.vh}px`;
    const dense = Math.min(1, Math.sqrt((this.vw * this.vh) / (1250 * 760)));
    this.scale = clamp(0.62 + dense * 0.68, 0.62, 1.32);
  }

  private applyTouchClass(force = false): void {
    const on = this.input.touchMode;
    if (force || on !== this.lastTouchClass) {
      this.lastTouchClass = on;
      document.body.classList.toggle(TOUCH_CLASS, on);
    }
  }

  // --------------------------------------------------------------------- loop

  private frame = (nowMs: number): void => {
    if (!this.running) return;
    requestAnimationFrame(this.frame);
    const now = nowMs / 1000;
    let dt = now - this.lastT;
    this.lastT = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    this.time += dt;

    const room = this.room;
    const state = room?.state as unknown as StateView | undefined;
    if (!this.attached || !room || !state || !state.players) return;
    if (!this.stateReady) this.onFirstState(state);
    const mid = state.mapId || "island";
    if (mid !== this.mapId) {
      this.mapId = mid;
      this.map = mapById(mid);
    }

    const me = state.players.get(this.meId) ?? null;
    this.applyTouchClass(false);
    this.updateInputAndSend(me, state, dt);
    this.updateOwnPrediction(me, state, dt);
    this.updateVisuals(state, dt);
    this.updateProjectiles(state, dt);
    this.updateFx(dt);
    this.particles.update(dt);
    this.updateCamera(dt, me);
    this.render(state);
    this.updateHud(state, me, dt);
  };

  // -------------------------------------------------------------------- input

  private updateInputAndSend(me: PlayerView | null, state: StateView, dt: number): void {
    const inp = this.input;
    inp.update();
    const playing = state.phase === "playing";
    const alive = !!me && me.alive && playing;

    if (me) {
      if (inp.touchMode) {
        if (inp.aimTouchAngle !== null) {
          this.aim = inp.aimTouchAngle;
          this.lastAim = this.aim;
        } else {
          this.aim = this.lastAim;
        }
      } else if (alive) {
        const wx = (inp.mouseX - this.vw / 2) / this.scale + this.cam.x;
        const wy = (inp.mouseY - this.vh / 2) / this.scale + this.cam.y;
        this.aim = Math.atan2(wy - this.pred.y, wx - this.pred.x);
        this.lastAim = this.aim;
      }
    }
    this.attackingNow = alive && inp.attack;

    const payload = {
      seq: ++this.seq,
      mx: alive ? inp.moveX : 0,
      my: alive ? inp.moveY : 0,
      aim: this.aim,
      draw: this.attackingNow,
      skillSeq: inp.skillSeq,
    };
    this.sendAcc += dt;
    const changed =
      payload.draw !== this.lastSent.draw ||
      payload.mx !== this.lastSent.mx ||
      payload.my !== this.lastSent.my ||
      payload.skillSeq !== this.lastSentSkill;
    const stale = (performance.now() - this.lastSentAt) / 1000 > 0.25;
    if (this.sendAcc >= 1 / 32 || changed || stale) {
      this.net.sendInput(payload);
      this.sendAcc = 0;
      this.lastSent = { draw: payload.draw, mx: payload.mx, my: payload.my };
      this.lastSentSkill = payload.skillSeq;
      this.lastSentAt = performance.now();
    }
  }

  // --------------------------------------------------------------- prediction

  private updateOwnPrediction(me: PlayerView | null, state: StateView, dt: number): void {
    if (!me) return;
    if (!this.predReady) {
      this.pred.x = me.x;
      this.pred.y = me.y;
      this.predReady = true;
      this.needSnap = false;
      return;
    }
    if (this.needSnap) {
      this.pred.x = me.x;
      this.pred.y = me.y;
      this.needSnap = false;
      return;
    }
    if (!me.alive || state.phase !== "playing") {
      // Dead or between rounds: glide to the authoritative position.
      const k = Math.min(1, dt * 10);
      this.pred.x += (me.x - this.pred.x) * k;
      this.pred.y += (me.y - this.pred.y) * k;
      return;
    }

    let mx = this.input.moveX;
    let my = this.input.moveY;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const charging = this.attackingNow && isCharge(weaponOf(me.weapon));
    const swiftMult = me.swift ? (me.golden ? SWIFT_STRONG : SWIFT_MULT) : 1;
    const hasteMult = me.haste ? (me.golden ? HASTE_STRONG : HASTE_MULT) : 1;
    const speed = PLAYER_SPEED * moveSpeedFor(me.perk) * (charging ? DRAW_SLOW : 1) * swiftMult * hasteMult;
    const pos = moveCircle(this.pred.x, this.pred.y, PLAYER_RADIUS, mx * speed * dt, my * speed * dt, mapWalkSolids(this.map));
    this.pred.x = pos.x;
    this.pred.y = pos.y;

    // Gently reconcile with the server position.
    const ex = me.x - this.pred.x;
    const ey = me.y - this.pred.y;
    const err = Math.hypot(ex, ey);
    if (err > 140) {
      this.pred.x = me.x;
      this.pred.y = me.y;
    } else {
      const k = Math.min(1, dt * 5);
      this.pred.x += ex * k;
      this.pred.y += ey * k;
    }
  }

  // ------------------------------------------------------------------ visuals

  private updateVisuals(state: StateView, dt: number): void {
    const seen = new Set<string>();
    const playing = state.phase === "playing";
    for (const [id, p] of state.players) {
      seen.add(id);
      this.names.set(id, p.name);
      const isMe = id === this.meId;
      let v = this.visuals.get(id);
      if (!v) {
        v = {
          x: p.x,
          y: p.y,
          px: p.x,
          py: p.y,
          aim: p.aim,
          move: 0,
          phase: Math.random() * 6.28,
          chargeVis: 0,
          recoil: 0,
          prevDrawing: false,
          prevAlive: p.alive,
          deadAt: p.alive ? -10 : -5,
          spawnAt: -10,
          dustT: Math.random() * 0.1,
          hadHit: 0,
        };
        this.visuals.set(id, v);
      }

      if (p.alive && !v.prevAlive) {
        // Respawned
        v.x = p.x;
        v.y = p.y;
        v.px = p.x;
        v.py = p.y;
        v.aim = p.aim;
        v.spawnAt = this.time;
        v.recoil = 0;
        v.chargeVis = 0;
        v.move = 0;
        this.particles.sparkle(p.x, p.y);
        if (isMe) {
          this.pred.x = p.x;
          this.pred.y = p.y;
          this.needSnap = false;
          this.sfx.respawn();
        }
      } else if (!p.alive && v.prevAlive) {
        // Just got knocked out
        v.deadAt = this.time;
        this.particles.poof(v.x, v.y, skinOf(p.skin).trim);
        this.needSnap = false;
      }
      v.prevAlive = p.alive;

      if (isMe) {
        v.x = this.pred.x;
        v.y = this.pred.y;
      } else if (p.alive) {
        const dx = p.x - v.x;
        const dy = p.y - v.y;
        if (Math.hypot(dx, dy) > 240) {
          v.x = p.x;
          v.y = p.y;
          v.px = p.x;
          v.py = p.y;
        } else {
          const k = 1 - Math.exp(-dt * 15);
          v.x += dx * k;
          v.y += dy * k;
        }
      }

      // Aim follows the server angle smoothly.
      v.aim += shortAngle(v.aim, p.aim) * (isMe ? 1 : Math.min(1, dt * 20));

      // Run amount from real displacement.
      const moved = dt > 0 ? Math.hypot(v.x - v.px, v.y - v.py) / dt : 0;
      v.px = v.x;
      v.py = v.y;
      const targetMove = Math.hypot(this.input.moveX, this.input.moveY) > 0.05 || !isMe ? clamp01(moved / (PLAYER_SPEED * 0.62)) : 0;
      v.move += (targetMove - v.move) * Math.min(1, dt * 12);

      // Bow draw / release
      if (p.drawing && !v.prevDrawing) v.chargeVis = 0;
      if (!p.drawing && v.prevDrawing) v.recoil = 1;
      v.prevDrawing = p.drawing;
      const targetCharge = p.drawing && p.alive ? clamp01(p.charge) : 0;
      v.chargeVis += (targetCharge - v.chargeVis) * Math.min(1, dt * 26);
      if (v.recoil > 0) v.recoil = Math.max(0, v.recoil - dt * 5.5);

      // Footstep dust while running
      if (p.alive && playing && v.move > 0.45) {
        v.dustT -= dt;
        if (v.dustT <= 0) {
          v.dustT = 0.13;
          this.particles.dust(v.x, v.y);
        }
      }
      if (p.hitFlash > v.hadHit + 0.25) {
        // Server hit flash started (backup to the hit event particle).
      }
      v.hadHit = p.hitFlash;
    }
    for (const id of [...this.visuals.keys()]) {
      if (!seen.has(id)) this.visuals.delete(id);
    }
  }

  private updateProjectiles(state: StateView, dt: number): void {
    const seen = new Set<string>();
    const k = 1 - Math.exp(-dt * 32);
    for (const [key, a] of state.projectiles) {
      seen.add(key);
      let va = this.projectileVis.get(key);
      if (!va) {
        va = {
          x: a.x,
          y: a.y,
          tx: a.x,
          ty: a.y,
          angle: a.angle,
          skin: a.skin,
          weapon: a.weapon,
          kind: a.kind,
          color: a.color,
          size: a.size,
          charge: a.chargePct / 100,
          stuck: a.stuck,
          stuckAt: this.time,
          ttl: a.ttl,
        };
        this.projectileVis.set(key, va);
      }
      if (a.stuck) {
        if (!va.stuck) {
          va.stuck = true;
          va.stuckAt = this.time;
          va.x = a.x;
          va.y = a.y;
        }
        va.ttl = a.ttl;
        va.angle = a.angle;
        va.kind = a.kind;
        va.color = a.color;
        va.size = a.size;
      } else {
        va.stuck = false;
        va.angle = a.angle;
        va.skin = a.skin;
        va.weapon = a.weapon;
        va.kind = a.kind;
        va.color = a.color;
        va.size = a.size;
        va.charge = a.chargePct / 100;
        va.tx = a.x + a.vx * 0.03;
        va.ty = a.y + a.vy * 0.03;
        const d = Math.hypot(va.tx - va.x, va.ty - va.y);
        if (d > 260) {
          va.x = a.x;
          va.y = a.y;
        } else {
          va.x += (va.tx - va.x) * k;
          va.y += (va.ty - va.y) * k;
        }
      }
    }
    for (const key of [...this.projectileVis.keys()]) {
      if (!seen.has(key)) this.projectileVis.delete(key);
    }
  }

  private updateFx(dt: number): void {
    for (const f of this.slashes) f.t += dt;
    for (const f of this.booms) f.t += dt;
    for (const f of this.chains) f.t += dt;
    this.slashes = this.slashes.filter((f) => f.t < f.life);
    this.booms = this.booms.filter((f) => f.t < f.life);
    this.chains = this.chains.filter((f) => f.t < f.life);
  }

  private updateCamera(dt: number, me: PlayerView | null): void {
    const viewW = this.vw / this.scale;
    const viewH = this.vh / this.scale;
    const v = me ? this.visuals.get(this.meId) : null;
    const fx = v ? v.x : this.pred.x;
    const fy = v ? v.y : this.pred.y;
    const look = 42;
    const tx = fx + Math.cos(this.aim) * look;
    const ty = fy + Math.sin(this.aim) * look - 14;
    const fit = (target: number, view: number, size: number): number => {
      const half = view / 2;
      const lo = -70 + half;
      const hi = size + 70 - half;
      return lo >= hi ? size / 2 : clamp(target, lo, hi);
    };
    const k = 1 - Math.exp(-dt * 9);
    this.cam.x += (fit(tx, viewW, WORLD_W) - this.cam.x) * k;
    this.cam.y += (fit(ty, viewH, WORLD_H) - this.cam.y) * k;
    this.view = { x0: this.cam.x - viewW / 2, y0: this.cam.y - viewH / 2, x1: this.cam.x + viewW / 2, y1: this.cam.y + viewH / 2 };
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.8);
    if (this.hurt > 0) this.hurt = Math.max(0, this.hurt - dt * 2.2);
    if (this.hitMarker.t > 0) this.hitMarker.t = Math.max(0, this.hitMarker.t - dt);
  }

  // ------------------------------------------------------------------ render

  private render(state: StateView): void {
    const ctx = this.ctx;
    const view = this.view;
    const playing = state.phase === "playing";

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.vw, this.vh);

    // World space
    ctx.save();
    const sh = this.shake * 16;
    ctx.translate(this.vw / 2 + (Math.random() - 0.5) * sh, this.vh / 2 + (Math.random() - 0.5) * sh);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cam.x, -this.cam.y);

    drawArena(ctx, this.time, this.map, view);
    for (const pk of state.pickups.values()) {
      drawPickup(ctx, pk.x, pk.y, pk.kind === "health" ? "health" : "item", pk.buff, this.time, pk.ttl);
    }

    type Ent = { y: number; draw: () => void };
    const ents: Ent[] = [];
    for (const w of this.map.walls) ents.push({ y: w.y + w.h, draw: () => drawWall(ctx, w) });
    for (const c of this.map.rocks) ents.push({ y: c.y + c.r * 0.55, draw: () => drawRock(ctx, c) });
    for (const c of this.map.bushes) ents.push({ y: c.y + c.r * 0.3, draw: () => drawBush(ctx, c, this.time) });

    const labels: Array<{ x: number; y: number; p: PlayerView; isMe: boolean }> = [];
    for (const [id, p] of state.players) {
      const v = this.visuals.get(id);
      if (!v) continue;
      const isMe = id === this.meId;
      if (!p.alive) {
        const dead = clamp01((this.time - v.deadAt) / 0.55);
        // Fallen archers are drawn first so living ones walk in front.
        ents.push({
          y: -1000 + v.y,
          draw: () => this.drawFighter(ctx, p, v, dead),
        });
      } else {
        ents.push({ y: v.y + 6, draw: () => this.drawFighter(ctx, p, v, 0) });
        labels.push({ x: v.x, y: v.y, p, isMe });
      }
    }
    for (const t of state.turrets.values()) {
      const owner = state.players.get(t.owner);
      const col = skillOf(owner?.skill ?? 4).color;
      ents.push({ y: t.y + 8, draw: () => drawTurret(ctx, t.x, t.y, t.angle, col, t.ttl, this.time) });
    }
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();

    // Status auras: spawn protection, shield bubble, reflect, dash glow, freeze, burn, stun
    for (const [id, p] of state.players) {
      const v = this.visuals.get(id);
      if (!v || !p.alive) continue;
      ctx.save();
      if (p.shielded) {
        ctx.strokeStyle = "rgba(170,236,255,0.85)";
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 9]);
        ctx.lineDashOffset = -this.time * 30;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 38, 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (p.shield > 0) {
        const frac = clamp01(p.shield / 60);
        circle(ctx, v.x, v.y - 38, 48, "rgba(166,227,107,0.16)", "rgba(166,227,107,0.95)", 3.5);
        ctx.strokeStyle = "#FFE066";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(v.x, v.y - 38, 53, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.stroke();
      }
      if (p.reflecting) {
        ctx.strokeStyle = "rgba(255,224,102,0.95)";
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = this.time * 60;
        circle(ctx, v.x, v.y - 38, 54, undefined, "rgba(255,224,102,0.95)", 4);
        ctx.setLineDash([]);
        const a = this.time * 6;
        for (let i = 0; i < 3; i++) {
          const ang = a + (i * Math.PI * 2) / 3;
          circle(ctx, v.x + Math.cos(ang) * 54, v.y - 38 + Math.sin(ang) * 54, 4.5, "#FFFFFF", OUT, 2);
        }
      }
      if (p.invulnerable || p.dashing) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(v.x, v.y - 38, 40 + Math.sin(this.time * 30) * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.power || p.rapid || p.swift || p.haste || p.vamp || p.bouncy || p.twin || p.heavy || p.golden) {
        // Pickup buff dots orbit the fighter in the buff colour.
        const cols: string[] = [];
        if (p.power) cols.push(BUFF_INFO.power.color);
        if (p.rapid) cols.push(BUFF_INFO.rapid.color);
        if (p.swift) cols.push(BUFF_INFO.swift.color);
        if (p.haste) cols.push(BUFF_INFO.haste.color);
        if (p.vamp) cols.push(BUFF_INFO.vamp.color);
        if (p.bouncy) cols.push(BUFF_INFO.bouncy.color);
        if (p.twin) cols.push(BUFF_INFO.twin.color);
        if (p.heavy) cols.push(BUFF_INFO.heavy.color);
        if (p.golden) cols.push(BUFF_INFO.golden.color);
        cols.forEach((col, ci) => {
          const a = this.time * 3.4 + (ci * Math.PI * 2) / cols.length;
          circle(ctx, v.x + Math.cos(a) * 36, v.y - 42 + Math.sin(a) * 22, 4.6, col, OUT, 1.8);
        });
        if (p.golden) {
          // Golden aura ring while a strong buff is active.
          circle(ctx, v.x, v.y - 42, 30, undefined, "rgba(255,200,61,0.75)", 2.5);
        }
      }
      if (p.frozen) {
        ellipse(ctx, v.x, v.y + 2, 28, 10, "rgba(159,232,255,0.4)");
        ctx.strokeStyle = "#C9F3FF";
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 3; i++) {
          const a = this.time * 1.5 + (i * Math.PI * 2) / 3;
          const sx = v.x + Math.cos(a) * 24;
          const sy = v.y - 46 + Math.sin(a) * 10;
          ctx.beginPath();
          ctx.moveTo(sx - 4, sy);
          ctx.lineTo(sx + 4, sy);
          ctx.moveTo(sx, sy - 4);
          ctx.lineTo(sx, sy + 4);
          ctx.stroke();
        }
      }
      if (p.burning) {
        for (let i = 0; i < 3; i++) {
          const ft = (this.time * 3 + i * 0.37) % 1;
          const fx = v.x + Math.sin(this.time * 9 + i * 2.1) * 12;
          const fy = v.y - 70 - ft * 34;
          ctx.globalAlpha = 1 - ft;
          circle(ctx, fx, fy, 6 * (1 - ft * 0.5), i % 2 === 0 ? "#FF8A3D" : "#FFE066");
        }
        ctx.globalAlpha = 1;
      }
      if (p.stunned) {
        for (let i = 0; i < 3; i++) {
          const a = this.time * 5 + (i * Math.PI * 2) / 3;
          const sx = v.x + Math.cos(a) * 22;
          const sy = v.y - 96 + Math.sin(a) * 6;
          ctx.fillStyle = "#FFE066";
          ctx.strokeStyle = OUT;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const rr2 = k % 2 === 0 ? 5 : 2.2;
            const ang = (k * Math.PI) / 4 - Math.PI / 2;
            const px = sx + Math.cos(ang) * rr2;
            const py = sy + Math.sin(ang) * rr2;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Shots: stuck ones first, then flying ones on top
    for (const a of this.projectileVis.values()) {
      if (!a.stuck) continue;
      const alpha = a.ttl < 0.5 ? clamp01(a.ttl / 0.5) : 1;
      drawProjectile(ctx, a.kind, a.x, a.y, a.angle, a.color, a.size, true, a.charge, this.time, alpha);
    }
    for (const a of this.projectileVis.values()) {
      if (a.stuck) continue;
      drawProjectile(ctx, a.kind, a.x, a.y, a.angle, a.color, a.size, false, a.charge, this.time, 1);
    }

    // Chain lightning, explosions and melee swing arcs on top of the shots
    for (const f of this.chains) {
      const k = clamp01(f.t / f.life);
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const nx = -(f.y1 - f.y0);
      const ny = f.x1 - f.x0;
      const len = Math.hypot(nx, ny) || 1;
      for (const pass of [
        [OUT, 9],
        [f.color, 4.5],
      ] as const) {
        ctx.strokeStyle = pass[0];
        ctx.lineWidth = pass[1];
        ctx.beginPath();
        ctx.moveTo(f.x0, f.y0);
        for (let i = 1; i < 5; i++) {
          const t = i / 5;
          const off = (i % 2 === 0 ? 1 : -1) * 10 * (1 - k);
          ctx.lineTo(f.x0 + (f.x1 - f.x0) * t + (nx / len) * off, f.y0 + (f.y1 - f.y0) * t + (ny / len) * off);
        }
        ctx.lineTo(f.x1, f.y1);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const f of this.booms) drawExplosion(ctx, f.x, f.y, f.radius, f.color, f.t / f.life);
    for (const f of this.slashes) drawSwingArc(ctx, f.x, f.y, f.angle, f.arc, f.range, f.color, f.t / f.life);

    this.particles.draw(ctx);

    // Name plates and health bars
    for (const l of labels) {
      drawNamePlate(ctx, l.x, l.y, l.p, l.isMe);
    }

    // Respawn countdown ring over own dead archer
    const me = state.players.get(this.meId);
    const mv = this.visuals.get(this.meId);
    if (me && mv && !me.alive && playing && !me.eliminated) {
      const total = Math.max(0.1, me.respawnIn);
      const frac = clamp01(1 - total / (respawnMsFor(me.perk) / 1000));
      ctx.save();
      circle(ctx, mv.x, mv.y - 118, 21, "rgba(20,44,64,0.6)");
      circle(ctx, mv.x, mv.y - 118, 21, undefined, "rgba(255,255,255,0.35)", 5);
      ctx.strokeStyle = "#FFE066";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(mv.x, mv.y - 118, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 15px Fredoka, 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${Math.max(0, total).toFixed(1)}`, mv.x, mv.y - 117);
      ctx.restore();
    }

    ctx.restore();

    // ---------------------------------------------------------- screen space
    this.drawOffscreenHints(ctx, state);
    this.drawCrosshair(ctx, me ?? null);
    this.drawTouchUi(ctx);
  }

  /** Draw an archer; the story boss is drawn a little bigger. */
  private drawFighter(ctx: CanvasRenderingContext2D, p: PlayerView, v: Visual, dead: number): void {
    if (!p.boss) {
      drawArcher(ctx, v.x, v.y, this.makePose(p, v, dead));
      return;
    }
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.scale(1.32, 1.32);
    drawArcher(ctx, 0, 0, this.makePose(p, v, dead));
    ctx.restore();
  }

  private makePose(p: PlayerView, v: Visual, dead: number): ArcherPose {
    const wpn = weaponOf(p.weapon);
    const drawing = p.drawing && p.alive && isCharge(wpn);
    return {
      skin: p.skin,
      aim: v.aim,
      time: this.time,
      phase: v.phase,
      move: v.move,
      charge: clamp01(v.chargeVis),
      drawing,
      recoil: v.recoil,
      hit: p.alive ? clamp01(p.hitFlash) : 0,
      dead,
      spawn: clamp01((this.time - v.spawnAt) / (SPAWN_ANIM_MS / 1000)),
      blink: blinkAt(this.time, v.phase),
      weapon: p.weapon,
    };
  }

  private drawOffscreenHints(ctx: CanvasRenderingContext2D, state: StateView): void {
    const cx = this.vw / 2;
    const cy = this.vh / 2;
    const others: Array<{ p: PlayerView; sx: number; sy: number; d: number }> = [];
    for (const [id, p] of state.players) {
      if (id === this.meId || !p.alive) continue;
      const sx = (p.x - this.cam.x) * this.scale + cx;
      const sy = (p.y - this.cam.y) * this.scale + cy;
      const margin = 46;
      if (sx > margin && sx < this.vw - margin && sy > margin && sy < this.vh - margin) continue;
      others.push({ p, sx, sy, d: Math.hypot(p.x - this.pred.x, p.y - this.pred.y) });
    }
    others.sort((a, b) => a.d - b.d);
    ctx.save();
    for (const o of others.slice(0, 4)) {
      const dx = o.sx - cx;
      const dy = o.sy - cy;
      const ang = Math.atan2(dy, dx);
      const tx = clamp(cx + Math.cos(ang) * 4000, 40, this.vw - 40);
      const ty = clamp(cy + Math.sin(ang) * 4000, 40, this.vh - 40);
      // Move the marker to the screen edge along the direction to the target
      const k = Math.min(
        Math.abs((this.vw / 2 - 44) / (Math.cos(ang) || 1e-6)),
        Math.abs((this.vh / 2 - 44) / (Math.sin(ang) || 1e-6)),
      );
      const px = clamp(cx + Math.cos(ang) * k, 34, this.vw - 34);
      const py = clamp(cy + Math.sin(ang) * k, 34, this.vh - 34);
      void tx;
      void ty;
      const sk = skinOf(o.p.skin);
      const fade = clamp01(1 - o.d / 1100) * 0.7 + 0.3;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(px, py);
      circle(ctx, 0, 0, 20, "rgba(20,44,64,0.72)");
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(2, -9);
      ctx.lineTo(6, 0);
      ctx.lineTo(2, 9);
      ctx.closePath();
      ctx.fillStyle = sk.trim;
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.rotate(-ang);
      circle(ctx, -6, 0, 0, undefined);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D, me: PlayerView | null): void {
    const touch = this.input.touchMode;
    const target = me && me.drawing ? clamp01(me.charge) : 0;
    this.crossCharge += (target - this.crossCharge) * 0.28;
    const charge = clamp01(this.crossCharge);
    let hx: number;
    let hy: number;

    if (touch) {
      hx = this.vw / 2 + 46;
      hy = this.vh / 2 - 58;
    } else {
      hx = this.input.mouseX;
      hy = this.input.mouseY;
      const gap = 7 + charge * 6;
      const len = 8;
      ctx.save();
      ctx.lineCap = "round";
      const marks = (color: string, width: number): void => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(hx + Math.cos(a) * gap, hy + Math.sin(a) * gap);
          ctx.lineTo(hx + Math.cos(a) * (gap + len), hy + Math.sin(a) * (gap + len));
          ctx.stroke();
        }
      };
      marks("rgba(16,40,58,0.85)", 5.6);
      marks(charge >= 0.99 ? "#FFD34E" : "#FFFFFF", 2.8);
      circle(ctx, hx, hy, 4.8, "rgba(16,40,58,0.85)");
      circle(ctx, hx, hy, 2.7, charge >= 0.99 ? "#FFD34E" : "#FFFFFF");
      ctx.restore();
    }

    if (this.hitMarker.t > 0) {
      const k = this.hitMarker.t / 0.26;
      const d = 11 + (1 - k) * 8;
      ctx.save();
      ctx.lineCap = "round";
      ctx.globalAlpha = Math.min(1, k * 1.7 + 0.15);
      const col = this.hitMarker.ko ? "#FFD34E" : "#FFFFFF";
      for (const pass of [
        ["rgba(16,40,58,0.9)", 7],
        [col, 3.6],
      ] as const) {
        ctx.strokeStyle = pass[0];
        ctx.lineWidth = pass[1];
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(hx + sx * d, hy + sy * d);
            ctx.lineTo(hx + sx * (d + 9), hy + sy * (d + 9));
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  private drawTouchUi(ctx: CanvasRenderingContext2D): void {
    if (!this.input.touchMode) return;
    const inp = this.input;
    ctx.save();
    ctx.lineCap = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 12px Fredoka, 'Trebuchet MS', sans-serif";

    // Move stick
    if (inp.joyId !== null) {
      const bx = inp.joyOX;
      const by = inp.joyOY;
      circle(ctx, bx, by, 54, "rgba(20,44,64,0.28)", "rgba(255,255,255,0.8)", 3.5);
      circle(ctx, bx + inp.joyX, by + inp.joyY, 24, "rgba(255,224,102,0.95)", OUT, 3.5);
    } else {
      const bx = 84;
      const by = this.vh - 104;
      circle(ctx, bx, by, 46, "rgba(20,44,64,0.24)", "rgba(255,255,255,0.55)", 3);
      circle(ctx, bx, by, 19, "rgba(255,255,255,0.45)", "rgba(255,255,255,0.65)", 2.5);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillText("MOVE", bx, by + 66);
    }

    // Aim + draw zone
    if (inp.aimId !== null) {
      const ox = inp.aimOX;
      const oy = inp.aimOY;
      const dx = inp.aimCX - ox;
      const dy = inp.aimCY - oy;
      const d = Math.hypot(dx, dy);
      const ang = d > 4 ? Math.atan2(dy, dx) : this.aim;
      circle(ctx, ox, oy, 46, "rgba(20,44,64,0.24)", "rgba(255,255,255,0.8)", 3.5);
      if (inp.attack) {
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const reach = Math.min(130, Math.max(58, d));
        const ex = ox + ux * reach;
        const ey = oy + uy * reach;
        ctx.strokeStyle = "rgba(24,56,79,0.85)";
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(ox + ux * 18, oy + uy * 18);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = "#FFE066";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(ox + ux * 18, oy + uy * 18);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-4, -11);
        ctx.lineTo(2, 0);
        ctx.lineTo(-4, 11);
        ctx.closePath();
        ctx.fillStyle = "#FFE066";
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
        const ch = clamp01(this.crossCharge);
        ctx.strokeStyle = "rgba(24,56,79,0.55)";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(ox, oy, 46, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = mixColor("#FFE066", "#FF7A3D", ch);
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(ox, oy, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ch);
        ctx.stroke();
      }
    } else {
      const bx = this.vw - 84;
      const by = this.vh - 104;
      circle(ctx, bx, by, 46, "rgba(20,44,64,0.24)", "rgba(255,255,255,0.55)", 3);
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(bx - 6, by, 17, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx - 1, by - 14);
      ctx.lineTo(bx - 9, by);
      ctx.lineTo(bx - 1, by + 14);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 12, by);
      ctx.lineTo(bx + 18, by);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillText("HOLD TO ATTACK", bx, by + 66);
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------- HUD

  private updateHud(state: StateView, me: PlayerView | null, dt: number): void {
    const c = this.hudCache;
    const playing = state.phase === "playing";

    // Pickup spawn sound when a new pickup appears on the field.
    for (const key of state.pickups.keys()) {
      if (!this.seenPickups.has(key)) {
        this.seenPickups.add(key);
        this.sfx.spawnDing();
      }
    }
    for (const key of [...this.seenPickups]) {
      if (!state.pickups.has(key)) this.seenPickups.delete(key);
    }

    // Rules line (timer, lives, spawns, bots, difficulty or the story goal)
    const rulesText = state.rulesText || "";
    if (rulesText !== c.rules) {
      c.rules = rulesText;
      this.elRulesLine.textContent = rulesText;
      this.elRulesLine.classList.toggle("hidden", !rulesText);
    }

    // Timer and round chip
    const timer = state.timerInfinite ? "∞" : fmtTime(state.timeLeft);
    if (timer !== c.timer) {
      c.timer = timer;
      this.elTimerText.textContent = timer;
    }
    const low = !state.timerInfinite && state.timeLeft <= 10 && playing;
    this.elTimerChip.classList.toggle("low", low);
    this.elTimerChip.classList.toggle("intermission", !playing);
    const roundTxt = `ROUND ${state.round}`;
    if (roundTxt !== c.round) {
      c.round = roundTxt;
      this.elRoundChip.textContent = roundTxt;
    }

    // Own perk chip (name + one line of what it does)
    const myPerk = me ? me.perk : 0;
    if (myPerk !== c.perk) {
      c.perk = myPerk;
      const pk = perkOf(myPerk);
      this.elPerkChipName.textContent = pk.name;
      this.elPerkChipDesc.textContent = pk.blurb;
      this.elPerkDot.style.background = pk.color;
      this.elPerkChip.style.setProperty("--pk", pk.color);
    }

    // Own weapon chip (name + short mechanic tags)
    const myWeapon = me ? me.weapon : 0;
    if (myWeapon !== c.weapon) {
      c.weapon = myWeapon;
      const wd = weaponOf(myWeapon);
      this.elWeaponChipName.textContent = wd.name;
      this.elWeaponChipDesc.textContent = describeWeaponShort(wd);
      this.elWeaponDot.style.background = wd.color;
      this.elWeaponChip.style.setProperty("--wc", wd.color);
    }

    // Skill button (keyboard hint or cooldown)
    const mySkillIdx = me ? me.skill : 0;
    const skDef = skillOf(mySkillIdx);
    const cd = me ? Math.max(0, me.skillCooldown) : 0;
    const cdKey = `${mySkillIdx}:${this.input.touchMode ? "t" : "d"}:${cd <= 0 ? "ready" : Math.ceil(cd)}`;
    if (cdKey !== c.skill) {
      c.skill = cdKey;
      this.elSkillName.textContent = skDef.short;
      this.elSkillBtn.style.setProperty("--sk", skDef.color);
      this.elSkillBtn.classList.toggle("cooling", cd > 0);
      this.elSkillBtn.setAttribute("aria-label", `${skDef.name}: ${skDef.blurb}`);
      if (cd > 0) {
        this.elSkillCd.textContent = `${Math.ceil(cd)}`;
        this.elSkillBtn.style.setProperty("--cd", `${clamp01(cd / (skDef.cooldownMs / 1000))}`);
      } else {
        this.elSkillCd.textContent = this.input.touchMode ? "" : "Q";
        this.elSkillBtn.style.setProperty("--cd", "0");
      }
    }

    // Stock lives chip (hidden when the match uses infinite lives)
    const livesKey = !me ? "none" : me.lives < 0 ? "inf" : `n${me.lives}:${me.eliminated ? "out" : "in"}`;
    if (livesKey !== c.lives) {
      c.lives = livesKey;
      const showLives = !!me && me.lives >= 0;
      this.elLivesChip.classList.toggle("hidden", !showLives);
      this.elLivesChip.classList.toggle("out", !!me && me.eliminated);
      if (showLives && me) {
        this.elLivesText.textContent = me.eliminated ? "OUT" : "♥".repeat(Math.min(5, Math.max(0, me.lives))) + (me.lives > 5 ? `×${me.lives}` : "");
      }
    }

    // Health and KOs
    const maxHp = maxHpForPlayer(me?.perk ?? 0, !!me?.boss);
    const hp = me ? Math.round(me.hp) : 0;
    if (hp !== c.hp) {
      c.hp = hp;
      this.elHpFill.style.width = `${clamp((hp / maxHp) * 100, 0, 100)}%`;
      this.elHpText.textContent = String(hp);
    }
    const hpFrac = hp / maxHp;
    const hpColor = hpFrac > 0.55 ? "linear-gradient(180deg,#8BE05F,#4FB53C)" : hpFrac > 0.28 ? "linear-gradient(180deg,#FFE066,#F2B02E)" : "linear-gradient(180deg,#FF8A6B,#E2483C)";
    if (hpColor !== c.hpColor) {
      c.hpColor = hpColor;
      this.elHpFill.style.background = hpColor;
    }
    const ko = me ? me.score : 0;
    if (ko !== c.ko) {
      c.ko = ko;
      this.elKoCount.textContent = String(ko);
    }

    // Leaderboard
    const rows = [...state.players.entries()]
      .map(([id, p]) => ({ id, name: p.name, score: p.score, skin: p.skin, weapon: p.weapon }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    let shown = rows.slice(0, 6);
    const myIndex = rows.findIndex((r) => r.id === this.meId);
    if (myIndex >= 6) shown = [...shown.slice(0, 5), rows[myIndex]];
    const board = shown
      .map((r) => {
        const rank = rows.indexOf(r) + 1;
        const sk = skinOf(r.skin);
        const wd = weaponOf(r.weapon);
        return `<li class="${r.id === this.meId ? "me" : ""}"><span class="rk">${rank}</span><i style="background:${sk.tunic}"></i><span class="nm">${escapeHtml(r.name)}</span><span class="pk" style="color:${wd.color}" title="${escapeHtml(wd.name)}">${escapeHtml(shortWeaponName(wd.name))}</span><span class="sc">${r.score}</span></li>`;
      })
      .join("");
    if (board !== c.board) {
      c.board = board;
      this.elBoardList.innerHTML = board;
    }

    // Respawn message (or "out of lives" when stock lives ran out)
    const dead = !!me && !me.alive && playing;
    const outOfLives = dead && !!me && me.eliminated;
    this.elRespawn.classList.toggle("hidden", !dead);
    this.elRespawn.classList.toggle("out", outOfLives);
    this.elRespawnWait.classList.toggle("hidden", outOfLives);
    this.elRespawnOut.classList.toggle("hidden", !outOfLives);
    if (dead && me && !outOfLives) {
      const sec = Math.max(0, me.respawnIn).toFixed(1);
      if (sec !== c.respawn) {
        c.respawn = sec;
        this.elRespawnSec.textContent = sec;
      }
    }

    // Control hints (first seconds of a round)
    const showHints = this.time < this.hintUntil && playing;
    const hintKey = `${showHints ? 1 : 0}${this.input.touchMode ? "t" : "d"}`;
    if (hintKey !== c.hints) {
      c.hints = hintKey;
      this.elKeyHint.classList.toggle("show", showHints && !this.input.touchMode);
      this.elTouchHint.classList.toggle("show", showHints && this.input.touchMode);
    }

    // Banner timeout
    if (this.bannerUntil > 0 && this.time > this.bannerUntil) {
      this.bannerUntil = 0;
      this.elBanner.classList.add("hidden");
    }

    // Round end overlay countdown
    if (!this.elRoundEnd.classList.contains("hidden")) {
      const nxt = String(Math.max(0, Math.ceil(state.timeLeft)));
      if (nxt !== c.next) {
        c.next = nxt;
        this.elReNext.textContent = nxt;
      }
    }

    // Hurt vignette
    this.elHurt.style.opacity = String(clamp01(this.hurt));

    // Minimap
    if (this.mmCtx) {
      const mm = this.mmCtx;
      mm.setTransform(2, 0, 0, 2, 0, 0);
      const players = [...state.players.entries()].map(([id, p]) => ({ id, x: p.x, y: p.y, alive: p.alive, skin: p.skin }));
      drawMinimap(mm, 180, 135, this.meId, players, this.view, this.map);
    }
    void dt;
  }
}

function drawNamePlate(ctx: CanvasRenderingContext2D, x: number, y: number, p: PlayerView, isMe: boolean): void {
  const top = y - 116;
  ctx.save();
  ctx.font = "700 13px Fredoka, 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = p.name.length > 14 ? `${p.name.slice(0, 13)}…` : p.name;
  const w = Math.max(34, ctx.measureText(label).width + 16);
  fillRR(ctx, x - w / 2, top - 11, w, 21, 10.5, isMe ? "rgba(24,56,79,0.9)" : "rgba(24,56,79,0.62)");
  if (p.boss) {
    // Gold crown for the story boss.
    const cy = top - 26;
    ctx.fillStyle = "#FFD34E";
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x - 12, cy + 8);
    ctx.lineTo(x - 14, cy - 4);
    ctx.lineTo(x - 5, cy + 2);
    ctx.lineTo(x, cy - 8);
    ctx.lineTo(x + 5, cy + 2);
    ctx.lineTo(x + 14, cy - 4);
    ctx.lineTo(x + 12, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (isMe) {
    ctx.strokeStyle = "#FFE066";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, top - 11, w, 21, 10.5);
    ctx.stroke();
  }
  ctx.fillStyle = isMe ? "#FFE066" : "#FFFFFF";
  ctx.fillText(label, x, top + 0.5);

  // Mini health bar for everyone
  const bw = p.boss ? 72 : 46;
  const bh = p.boss ? 8 : 6.5;
  const by = top + 13;
  fillRR(ctx, x - bw / 2 - 1.5, by - 1.5, bw + 3, bh + 3, 4.5, "rgba(24,56,79,0.8)");
  const frac = clamp01(p.hp / maxHpForPlayer(p.perk, p.boss));
  if (frac > 0) {
    const col = frac > 0.55 ? "#7FE05A" : frac > 0.28 ? "#FFD34E" : "#FF6B5A";
    fillRR(ctx, x - bw / 2, by, Math.max(2, bw * frac), bh, 3.2, col);
  }
  ctx.restore();
}

function shortWeaponName(name: string): string {
  const first = name.split(" ")[0];
  return first.length > 9 ? first.slice(0, 8) + "…" : first;
}

function describeWeaponShort(w: WeaponDef): string {
  const parts: string[] = [];
  if (w.chargeMs > 0) parts.push("Hold to charge");
  else if (w.meleeRange > 0) parts.push("Hold to swing");
  else parts.push("Hold to fire");
  if (w.explodeRadius > 0) parts.push("splash");
  if (w.chain > 0) parts.push("chain");
  if (w.returnToOwner) parts.push("returns");
  if (w.burnDps > 0) parts.push("burn");
  if (w.freezeMs > 0) parts.push("freeze");
  return parts.join(" · ");
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

// Silence an unused import in some bundlers; ellipse is used by type-only helpers above.
void ellipse;
