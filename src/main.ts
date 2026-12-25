// Entry point: title screen, archer look picker, join flow and reconnect overlay.
import "./style.css";
import { Sfx } from "./audio";
import { Game } from "./game";
import { TOUCH_MODE_KEY } from "./input";
import type { NetStatus } from "./net";
import { drawArcher } from "./render/character";
import { SKINS, skinOf } from "./render/skins";
import { drawTitleScene } from "./render/title";
import { NAME_MAX, SKIN_COUNT, clamp } from "./shared/constants";
import { PERKS, PERK_COUNT, wrapPerk } from "./shared/perks";

const NAME_KEY = "arrow-arena-name";
const SKIN_KEY = "arrow-arena-skin";
const PERK_KEY = "arrow-arena-perk";

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const sfx = new Sfx();
const gameCanvas = el<HTMLCanvasElement>("game");
const titleCanvas = el<HTMLCanvasElement>("titleScene");
const titleEl = el("title");
const nameInput = el<HTMLInputElement>("nameInput");
const playBtn = el<HTMLButtonElement>("playBtn");
const joinError = el("joinError");
const lookPrev = el<HTMLButtonElement>("lookPrev");
const lookNext = el<HTMLButtonElement>("lookNext");
const lookName = el("lookName");
const previewCanvas = el<HTMLCanvasElement>("skinPreview");
const touchToggle = el<HTMLButtonElement>("touchToggle");
const titleMute = el<HTMLButtonElement>("titleMute");
const muteBtn = el<HTMLButtonElement>("muteBtn");
const connOverlay = el("connOverlay");
const connTitle = el("connTitle");
const connSub = el("connSub");
const rejoinBtn = el<HTMLButtonElement>("rejoinBtn");
const perkGrid = el("perkGrid");

let game: Game | null = null;
let joining = false;
let selectedSkin = 0;
let selectedPerk = 0;
let preferredTouch = false;
let lastJoin = { name: "Archer", skin: 0, perk: 0 };

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be blocked; the game still works */
  }
}

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function sanitizeName(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

function defaultTouch(): boolean {
  const saved = load(TOUCH_MODE_KEY);
  if (saved === "1") return true;
  if (saved === "0") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

function refreshSoundButtons(): void {
  titleMute.textContent = `Sound: ${sfx.muted ? "off" : "on"}`;
  muteBtn.textContent = sfx.muted ? "🔇" : "🔊";
}

function refreshTouchButtons(): void {
  touchToggle.textContent = `Touch controls: ${preferredTouch ? "on" : "off"}`;
  document.body.classList.toggle("touch", preferredTouch);
}

function refreshLook(): void {
  const sk = skinOf(selectedSkin);
  lookName.textContent = sk.name;
  store(SKIN_KEY, String(selectedSkin));
  drawPreview(performance.now() / 1000);
}

// One card per perk: name and one short line of what it does.
function buildPerkGrid(): void {
  perkGrid.innerHTML = PERKS.map(
    (p, i) =>
      `<button type="button" class="perk-card" role="radio" aria-checked="false" data-perk="${i}" style="--pk:${p.color}"><b>${escapeHtml(p.name)}</b><span>${escapeHtml(p.blurb)}</span></button>`,
  ).join("");
}

function refreshPerks(): void {
  for (const card of Array.from(perkGrid.querySelectorAll<HTMLButtonElement>(".perk-card"))) {
    const on = Number(card.dataset.perk) === selectedPerk;
    card.classList.toggle("sel", on);
    card.setAttribute("aria-checked", on ? "true" : "false");
    card.tabIndex = on ? 0 : -1;
  }
  store(PERK_KEY, String(selectedPerk));
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => (ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : "&quot;"));
}

// ------------------------------------------------------------- preview loop

const previewCtx = previewCanvas.getContext("2d");

function drawPreview(t: number): void {
  if (!previewCtx) return;
  const ctx = previewCtx;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 132, 150);
  const blinkWave = (t * 0.36 + selectedSkin * 0.37) % 1;
  ctx.save();
  ctx.translate(63, 138);
  ctx.scale(1.42, 1.42);
  drawArcher(ctx, 0, 0, {
    skin: selectedSkin,
    aim: -0.2 + Math.sin(t * 0.9) * 0.12,
    time: t,
    phase: selectedSkin * 1.3,
    move: 0,
    charge: 0,
    drawing: false,
    recoil: 0,
    hit: 0,
    dead: 0,
    spawn: 1,
    blink: blinkWave > 0.94 ? 0.1 : 1,
  });
  ctx.restore();
}

function previewLoop(nowMs: number): void {
  requestAnimationFrame(previewLoop);
  if (titleEl.classList.contains("hidden")) return;
  drawPreview(nowMs / 1000);
}

// ------------------------------------------------------------- title scene

const titleCtx = titleCanvas.getContext("2d");
let titleDpr = 1;

function resizeTitle(): void {
  titleDpr = Math.min(2, window.devicePixelRatio || 1);
  titleCanvas.width = Math.max(1, Math.round(window.innerWidth * titleDpr));
  titleCanvas.height = Math.max(1, Math.round(window.innerHeight * titleDpr));
}

function titleLoop(nowMs: number): void {
  requestAnimationFrame(titleLoop);
  if (!titleCtx || titleEl.classList.contains("hidden")) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  titleCtx.setTransform(titleDpr, 0, 0, titleDpr, 0, 0);
  drawTitleScene(titleCtx, w, h, nowMs / 1000);
}

window.addEventListener("resize", resizeTitle);

// ------------------------------------------------------------------ joining

function hideConn(): void {
  connOverlay.classList.add("hidden");
}

function showConn(title: string, sub: string, withRejoin: boolean): void {
  connTitle.textContent = title;
  connSub.textContent = sub;
  rejoinBtn.classList.toggle("hidden", !withRejoin);
  connOverlay.classList.remove("hidden");
}

function onStatus(status: NetStatus): void {
  if (status === "reconnecting") {
    showConn("Connection lost", "Holding your seat… trying to reconnect.", false);
  } else if (status === "reconnected") {
    hideConn();
  } else if (status === "failed") {
    showConn("Connection lost", "We could not reconnect in time. Press Rejoin to jump back in.", true);
  }
}

async function startJoin(name: string, skin: number, perk: number, fromRejoin: boolean): Promise<void> {
  if (joining) return;
  joining = true;
  sfx.unlock();
  lastJoin = { name, skin, perk };
  playBtn.disabled = true;
  playBtn.textContent = "JOINING…";
  joinError.classList.add("hidden");
  if (fromRejoin) {
    rejoinBtn.disabled = true;
    rejoinBtn.textContent = "REJOINING…";
    connSub.textContent = "Jumping back into the arena…";
  }
  try {
    if (!game) game = new Game(gameCanvas, sfx, { onStatus });
    game.setTouchMode(preferredTouch);
    await game.join(name, skin, perk);
    titleEl.classList.add("hidden");
    hideConn();
  } catch (err) {
    console.error("Join failed", err);
    if (fromRejoin) {
      connSub.textContent = "Still cannot reach the server. Try again in a moment.";
    } else {
      joinError.textContent = "Could not reach the game server. Please try again.";
      joinError.classList.remove("hidden");
    }
  } finally {
    joining = false;
    playBtn.disabled = false;
    playBtn.textContent = "PLAY";
    rejoinBtn.disabled = false;
    rejoinBtn.textContent = "REJOIN";
  }
}

function play(): void {
  if (joining) return;
  sfx.unlock();
  sfx.click();
  const name = sanitizeName(nameInput.value) || "Archer";
  nameInput.value = name;
  store(NAME_KEY, name);
  lastJoin = { name, skin: selectedSkin, perk: selectedPerk };
  void startJoin(name, selectedSkin, selectedPerk, false);
}

// -------------------------------------------------------------------- wiring

nameInput.value = load(NAME_KEY) ?? "";
const savedSkin = Number(load(SKIN_KEY));
selectedSkin = Number.isFinite(savedSkin) ? clamp(Math.round(savedSkin), 0, SKIN_COUNT - 1) : Math.floor(Math.random() * SKIN_COUNT);
const savedPerk = load(PERK_KEY);
selectedPerk = savedPerk !== null && Number.isFinite(Number(savedPerk)) ? wrapPerk(Number(savedPerk)) : Math.floor(Math.random() * PERK_COUNT);
preferredTouch = defaultTouch();

lookName.textContent = skinOf(selectedSkin).name;
buildPerkGrid();
refreshPerks();
refreshSoundButtons();
refreshTouchButtons();

perkGrid.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".perk-card");
  if (!card) return;
  const next = wrapPerk(card.dataset.perk);
  if (next === selectedPerk) return;
  sfx.unlock();
  sfx.click();
  selectedPerk = next;
  refreshPerks();
});

lookPrev.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  selectedSkin = (selectedSkin - 1 + SKIN_COUNT) % SKIN_COUNT;
  refreshLook();
});
lookNext.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  selectedSkin = (selectedSkin + 1) % SKIN_COUNT;
  refreshLook();
});
playBtn.addEventListener("click", play);
nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") play();
});
nameInput.addEventListener("pointerdown", (e) => e.stopPropagation());
titleMute.addEventListener("click", () => {
  sfx.unlock();
  sfx.toggleMute();
  refreshSoundButtons();
});
muteBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.toggleMute();
  refreshSoundButtons();
});
touchToggle.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  preferredTouch = !preferredTouch;
  store(TOUCH_MODE_KEY, preferredTouch ? "1" : "0");
  refreshTouchButtons();
  if (game) game.setTouchMode(preferredTouch);
});
rejoinBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  void startJoin(lastJoin.name, lastJoin.skin, lastJoin.perk, true);
});

// Debug handle for tests and screenshots (read-only helpers).
(window as unknown as { __arrowArena?: unknown }).__arrowArena = {
  get skin() {
    return selectedSkin;
  },
  get game() {
    return game;
  },
  get skins() {
    return SKINS.length;
  },
  get perk() {
    return selectedPerk;
  },
  get perks() {
    return PERKS;
  },
};

resizeTitle();
refreshLook();
requestAnimationFrame(titleLoop);
requestAnimationFrame(previewLoop);
