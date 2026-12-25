// The playable game: loop, net sync, prediction, camera, rendering and HUD.
import type { Room } from "@colyseus/sdk";
import {
  DRAW_SLOW,
  FULL_DRAW_MS,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  SPAWN_ANIM_MS,
  WORLD_H,
  WORLD_W,
  clamp,
} from "./shared/constants";
import { BUSHES, ROCKS, WALLS } from "./shared/map";
import { moveCircle } from "./shared/physics";
import { moveSpeedFor, perkOf, respawnMsFor } from "./shared/perks";
import type { RankingRow } from "./shared/sim";
import { Sfx } from "./audio";
import { Input } from "./input";
import { Net, type NetEventName, type NetStatus } from "./net";
import { drawArcher, type ArcherPose } from "./render/character";
import { OUT, circle, clamp01, ellipse, fillRR, mixColor } from "./render/draw";
import { Particles } from "./render/particles";
import { skinOf } from "./render/skins";
import {
  drawArrow,
  drawBush,
  drawIsland,
  drawMinimap,
  drawRock,
  drawSea,
  drawWall,
  type View,
} from "./render/world";

interface PlayerView {
  name: string;
  skin: number;
  perk: number;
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
}

interface ArrowView {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  skin: number;
  chargePct: number;
  stuck: boolean;
  ttl: number;
}

interface StateView {
  phase: string;
  round: number;
  timeLeft: number;
  phaseTotal: number;
  humans: number;
  players: Map<string, PlayerView>;
  arrows: Map<string, ArrowView>;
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

interface ArrowVisual {
  x: number;
  y: number;
  tx: number;
  ty: number;
  angle: number;
  skin: number;
  charge: number;
  stuck: boolean;
  stuckAt: number;
  ttl: number;
}

export interface GameUi {
  onStatus(status: NetStatus): void;
}

interface RoundEndPayload {
  round: number;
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
  private lastSentAt = 0;
  private aim = 0;
  private lastAim = 0;
  private drawingNow = false;

  // prediction and camera
  private pred = { x: 800, y: 600 };
  private predReady = false;
  private needSnap = true;
  private cam = { x: 800, y: 600 };
  private view: View = { x0: 0, y0: 0, x1: WORLD_W, y1: WORLD_H };

  // visuals
  private visuals = new Map<string, Visual>();
  private arrowVis = new Map<string, ArrowVisual>();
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

  // HUD caches
  private hudCache = { timer: "", round: "", hp: -1, hpColor: "", ko: -1, board: "", respawn: "", hints: "", next: "", perk: -1, touch: false };

  // DOM
  private elHud = byId("hud");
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
    this.input.mouseX = window.innerWidth / 2 + 120;
    this.input.mouseY = window.innerHeight / 2;

    this.net = new Net({
      onRoom: (room) => this.attach(room),
      onEvent: (type, payload) => this.onEvent(type, payload),
      onStatus: (status) => this.onStatus(status),
    });

    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  async join(name: string, skin: number, perk: number): Promise<void> {
    this.sfx.unlock();
    await this.net.join(name, skin, perk);
  }

  async leave(): Promise<void> {
    this.attached = false;
    this.input.setEnabled(false);
    await this.net.leave();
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
    this.arrowVis.clear();
    this.particles.clear();
    this.predReady = false;
    this.needSnap = true;
    this.lastSent = { draw: false, mx: 0, my: 0 };
    this.hitMarker.t = 0;
    this.hurt = 0;
    this.shake = 0;
    this.hudCache.perk = -1;
    this.stateReady = false;
    this.hideRoundEnd();
    this.input.setEnabled(true);
    this.elHud.classList.remove("hidden");
    document.getElementById("title")?.classList.add("hidden");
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
    this.showBanner(
      `Round ${state.round}`,
      state.phase === "playing" ? "Draw your bow!" : "Next round is starting soon",
      2200,
    );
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
        this.sfx.twang(clamp(Number(p.charge) || 0, 0, 1), own);
        if (!own) this.particles.dust(p.x, p.y);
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
            this.toast(`${shooterName} (${shooterPerk}) knocked out ${victimName}`, "grey");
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
      case "roundStart": {
        const round = Number(p.round) || 1;
        this.hideRoundEnd();
        this.showBanner(`Round ${round}`, "Draw your bow!", 1900);
        this.sfx.roundStart();
        this.particles.clear();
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
    const medals = ["🥇", "🥈", "🥉"];
    this.elReList.innerHTML = ranking
      .map((r, i) => {
        const cls = r.id === this.meId ? "me" : r.bot ? "bot" : "";
        const badge = i < 3 ? medals[i] : `${i + 1}`;
        const pk = perkOf(r.perk ?? 0);
        return `<li class="${cls}"><span class="rk">${badge}</span><span class="nm">${escapeHtml(r.name)}${r.id === this.meId ? " (you)" : ""}</span><span class="pk" style="color:${pk.color}">${escapeHtml(pk.name)}</span><span class="sc">${r.score}</span></li>`;
      })
      .join("");
    this.elRoundEnd.classList.remove("hidden");
  }

  private hideRoundEnd(): void {
    this.elRoundEnd.classList.add("hidden");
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

    const me = state.players.get(this.meId) ?? null;
    this.applyTouchClass(false);
    this.updateInputAndSend(me, state, dt);
    this.updateOwnPrediction(me, state, dt);
    this.updateVisuals(state, dt);
    this.updateArrows(state, dt);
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
    this.drawingNow = alive && inp.drawing;

    const payload = {
      seq: ++this.seq,
      mx: alive ? inp.moveX : 0,
      my: alive ? inp.moveY : 0,
      aim: this.aim,
      draw: this.drawingNow,
    };
    this.sendAcc += dt;
    const changed = payload.draw !== this.lastSent.draw || payload.mx !== this.lastSent.mx || payload.my !== this.lastSent.my;
    const stale = (performance.now() - this.lastSentAt) / 1000 > 0.25;
    if (this.sendAcc >= 1 / 32 || changed || stale) {
      this.net.sendInput(payload);
      this.sendAcc = 0;
      this.lastSent = { draw: payload.draw, mx: payload.mx, my: payload.my };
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
    const speed = PLAYER_SPEED * moveSpeedFor(me.perk) * (this.drawingNow ? DRAW_SLOW : 1);
    const pos = moveCircle(this.pred.x, this.pred.y, PLAYER_RADIUS, mx * speed * dt, my * speed * dt);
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

  private updateArrows(state: StateView, dt: number): void {
    const seen = new Set<string>();
    const k = 1 - Math.exp(-dt * 32);
    for (const [key, a] of state.arrows) {
      seen.add(key);
      let va = this.arrowVis.get(key);
      if (!va) {
        va = {
          x: a.x,
          y: a.y,
          tx: a.x,
          ty: a.y,
          angle: a.angle,
          skin: a.skin,
          charge: a.chargePct / 100,
          stuck: a.stuck,
          stuckAt: this.time,
          ttl: a.ttl,
        };
        this.arrowVis.set(key, va);
      }
      if (a.stuck) {
        if (!va.stuck) {
          va.stuck = true;
          va.stuckAt = this.time;
          va.x = a.x;
          va.y = a.y;
        }
        va.ttl = a.ttl;
      } else {
        va.stuck = false;
        va.angle = a.angle;
        va.skin = a.skin;
        va.charge = a.chargePct / 100;
        va.tx = a.x + a.vx * 0.03;
        va.ty = a.y + a.vy * 0.03;
        va.x += (va.tx - va.x) * k;
        va.y += (va.ty - va.y) * k;
      }
    }
    for (const key of [...this.arrowVis.keys()]) {
      if (!seen.has(key)) this.arrowVis.delete(key);
    }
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

    drawSea(ctx, view, this.time);
    drawIsland(ctx, this.time);

    type Ent = { y: number; draw: () => void };
    const ents: Ent[] = [];
    for (const w of WALLS) ents.push({ y: w.y + w.h, draw: () => drawWall(ctx, w) });
    for (const c of ROCKS) ents.push({ y: c.y + c.r * 0.55, draw: () => drawRock(ctx, c) });
    for (const c of BUSHES) ents.push({ y: c.y + c.r * 0.3, draw: () => drawBush(ctx, c, this.time) });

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
          draw: () => drawArcher(ctx, v.x, v.y, this.makePose(p, v, dead)),
        });
      } else {
        ents.push({ y: v.y + 6, draw: () => drawArcher(ctx, v.x, v.y, this.makePose(p, v, 0)) });
        labels.push({ x: v.x, y: v.y, p, isMe });
      }
    }
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) e.draw();

    // Shield bubble for spawn protection
    for (const [id, p] of state.players) {
      const v = this.visuals.get(id);
      if (!v || !p.alive || !p.shielded) continue;
      ctx.save();
      ctx.strokeStyle = "rgba(170,236,255,0.85)";
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 9]);
      ctx.lineDashOffset = -this.time * 30;
      ctx.beginPath();
      ctx.arc(v.x, v.y - 38, 46, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Arrows: stuck ones first, then flying ones on top
    for (const a of this.arrowVis.values()) {
      if (!a.stuck) continue;
      const grow = clamp01((this.time - a.stuckAt) / 0.12);
      const alpha = a.ttl < 0.5 ? clamp01(a.ttl / 0.5) : 1;
      drawArrow(ctx, a.x + (1 - grow) * 5 * Math.cos(a.angle), a.y + (1 - grow) * 5 * Math.sin(a.angle), a.angle, a.skin, a.charge, true, alpha);
    }
    for (const a of this.arrowVis.values()) {
      if (a.stuck) continue;
      drawArrow(ctx, a.x, a.y, a.angle, a.skin, a.charge, false, 1);
    }

    this.particles.draw(ctx);

    // Name plates and health bars
    for (const l of labels) {
      drawNamePlate(ctx, l.x, l.y, l.p, l.isMe);
    }

    // Respawn countdown ring over own dead archer
    const me = state.players.get(this.meId);
    const mv = this.visuals.get(this.meId);
    if (me && mv && !me.alive && playing) {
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

  private makePose(p: PlayerView, v: Visual, dead: number): ArcherPose {
    const drawing = p.drawing && p.alive;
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
      if (inp.drawing) {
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
      ctx.fillText("DRAG TO AIM", bx, by + 66);
    }
    ctx.restore();
  }

  // --------------------------------------------------------------------- HUD

  private updateHud(state: StateView, me: PlayerView | null, dt: number): void {
    const c = this.hudCache;
    const playing = state.phase === "playing";

    // Timer and round chip
    const timer = fmtTime(state.timeLeft);
    if (timer !== c.timer) {
      c.timer = timer;
      this.elTimerText.textContent = timer;
    }
    const low = state.timeLeft <= 10 && playing;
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

    // Health and KOs
    const hp = me ? Math.round(me.hp) : 0;
    if (hp !== c.hp) {
      c.hp = hp;
      this.elHpFill.style.width = `${clamp(hp, 0, 100)}%`;
      this.elHpText.textContent = String(hp);
    }
    const hpColor = hp > 55 ? "linear-gradient(180deg,#8BE05F,#4FB53C)" : hp > 28 ? "linear-gradient(180deg,#FFE066,#F2B02E)" : "linear-gradient(180deg,#FF8A6B,#E2483C)";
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
      .map(([id, p]) => ({ id, name: p.name, score: p.score, skin: p.skin, perk: p.perk }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    let shown = rows.slice(0, 6);
    const myIndex = rows.findIndex((r) => r.id === this.meId);
    if (myIndex >= 6) shown = [...shown.slice(0, 5), rows[myIndex]];
    const board = shown
      .map((r) => {
        const rank = rows.indexOf(r) + 1;
        const sk = skinOf(r.skin);
        const pk = perkOf(r.perk);
        return `<li class="${r.id === this.meId ? "me" : ""}"><span class="rk">${rank}</span><i style="background:${sk.tunic}"></i><span class="nm">${escapeHtml(r.name)}</span><span class="pk" style="color:${pk.color}">${escapeHtml(pk.short)}</span><span class="sc">${r.score}</span></li>`;
      })
      .join("");
    if (board !== c.board) {
      c.board = board;
      this.elBoardList.innerHTML = board;
    }

    // Respawn message
    const dead = !!me && !me.alive && playing;
    this.elRespawn.classList.toggle("hidden", !dead);
    if (dead && me) {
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
      drawMinimap(mm, 180, 135, this.meId, players, this.view);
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
  const bw = 46;
  const bh = 6.5;
  const by = top + 13;
  fillRR(ctx, x - bw / 2 - 1.5, by - 1.5, bw + 3, bh + 3, 4.5, "rgba(24,56,79,0.8)");
  const frac = clamp01(p.hp / 100);
  if (frac > 0) {
    const col = frac > 0.55 ? "#7FE05A" : frac > 0.28 ? "#FFD34E" : "#FF6B5A";
    fillRR(ctx, x - bw / 2, by, Math.max(2, bw * frac), bh, 3.2, col);
  }
  ctx.restore();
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
