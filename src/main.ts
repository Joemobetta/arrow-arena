// Entry point: title screen, mode select, mode setup, loadout pickers, join flow and reconnect overlay.
import "./style.css";
import { Sfx } from "./audio";
import { Game, type ReplayKind } from "./game";
import { clearProgress as clearSavedProgress, loadProgress, saveProgress } from "./save";
import { TOUCH_MODE_KEY } from "./input";
import type { JoinExtra, NetStatus } from "./net";
import { drawArcher } from "./render/character";
import { OUT, circle, fillRR } from "./render/draw";
import { SKINS, skinOf } from "./render/skins";
import { drawTitleScene } from "./render/title";
import { drawWeaponIcon } from "./render/weapons";
import { drawMapThumb } from "./render/world";
import { MAPS, isMapId, mapById, type MapId } from "./shared/maps";
import { NAME_MAX, SKIN_COUNT, clamp } from "./shared/constants";
import { PERKS, PERK_COUNT, wrapPerk } from "./shared/perks";
import {
  DEFAULT_CUSTOM,
  DEFAULT_PVE,
  DIFFICULTY_LABEL,
  LIVES_MAX,
  BOTS_MAX,
  PVE_BOTS_MIN,
  SPAWN_RATE_LABEL,
  cleanMapChoice,
  describeRules,
  livesWords,
  rulesForCustom,
  rulesForPve,
  sanitizeCustom,
  sanitizePve,
  timerWords,
  type BotDifficulty,
  type CustomSettings,
  type GameMode,
  type MapChoice,
  type PveSettings,
} from "./shared/rules";
import { SKILLS, SKILL_COUNT, skillOf, wrapSkill } from "./shared/skills";
import {
  addStats,
  addXp,
  freshProgress,
  markStageCleared as markStageInProgress,
  resetSpentNodes,
  sanitizeProgress,
  xpGain,
  xpProgress,
  type AwardInfo,
  type Progress,
  type XpSummary,
} from "./shared/progress";
import {
  BRANCHES,
  SKILL_NODES,
  branchNodes,
  canBuyNode,
  nodeRank,
  requirementMet,
  skillBonusesFor,
  spentInBranch,
} from "./shared/skilltree";
import { STAGES, STORY_COUNT } from "./shared/story";
import {
  WEAPONS,
  WEAPON_CLASSES,
  WEAPON_COUNT,
  weaponDamageLabel,
  weaponOf,
  weaponRangeWord,
  weaponRateLabel,
  weaponTags,
  wrapWeapon,
  type WeaponClass,
} from "./shared/weapons";

const NAME_KEY = "arrow-arena-name";
const SKIN_KEY = "arrow-arena-skin";
const PERK_KEY = "arrow-arena-perk";
const WEAPON_KEY = "arrow-arena-weapon";
const SKILL_KEY = "arrow-arena-skill";
const CUSTOM_KEY = "arrow-arena-custom";
const PVE_KEY = "arrow-arena-pve";
const ONLINE_MAP_KEY = "arrow-arena-map-online";
const STORY_MAP_KEY = "arrow-arena-map-story";

const MODE_INFO: Record<GameMode, { name: string; desc: string; play: string }> = {
  story: { name: "Story", desc: "Play alone through 8 stages in order. A cleared stage stays cleared.", play: "PLAY STAGE" },
  online: { name: "Online", desc: "Play with other people in the public arena. Bots fill empty seats.", play: "PLAY ONLINE" },
  pve: { name: "PvE", desc: "Play alone against bots. Pick the difficulty and bot count.", play: "PLAY PVE" },
  custom: { name: "Custom", desc: "Play a match with your own rules.", play: "PLAY CUSTOM" },
};

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const sfx = new Sfx();
const gameCanvas = el<HTMLCanvasElement>("game");
const titleCanvas = el<HTMLCanvasElement>("titleScene");
const titleEl = el("title");
const modeStep = el("modeStep");
const setupStep = el("setupStep");
const modeGrid = el("modeGrid");
const modeNameEl = el("modeName");
const modeDescEl = el("modeDesc");
const modeOptions = el("modeOptions");
const backBtn = el<HTMLButtonElement>("backBtn");
const storyProgressEl = el("storyProgress");
const nameInput = el<HTMLInputElement>("nameInput");
const playBtn = el<HTMLButtonElement>("playBtn");
const joinError = el("joinError");
const loadingLine = el("loadingLine");
const lookPrev = el<HTMLButtonElement>("lookPrev");
const lookNext = el<HTMLButtonElement>("lookNext");
const lookName = el("lookName");
const previewCanvas = el<HTMLCanvasElement>("skinPreview");
const touchToggles = [el<HTMLButtonElement>("touchToggle"), el<HTMLButtonElement>("touchToggle2")];
const titleMutes = [el<HTMLButtonElement>("titleMute"), el<HTMLButtonElement>("titleMute2")];
const muteBtn = el<HTMLButtonElement>("muteBtn");
const connOverlay = el("connOverlay");
const connTitle = el("connTitle");
const connSub = el("connSub");
const rejoinBtn = el<HTMLButtonElement>("rejoinBtn");
const perkGrid = el("perkGrid");
const skillGrid = el("skillGrid");
const weaponTabs = el("weaponTabs");
const weaponGrid = el("weaponGrid");
const weaponBlurb = el("weaponBlurb");
const weaponCount = el("weaponCount");
// Progression: save bar on the menu and the skill tree step
const treeStep = el("treeStep");
const sbLevel = el("sbLevel");
const sbXpText = el("sbXpText");
const sbXpFill = el<HTMLElement>("sbXpFill");
const sbPoints = el("sbPoints");
const sbStats = el("sbStats");
const treeBtn = el<HTMLButtonElement>("treeBtn");
const resetBtn = el<HTMLButtonElement>("resetBtn");
const treeBackBtn = el<HTMLButtonElement>("treeBackBtn");
const treePts = el("treePts");
const treeXpText = el("treeXpText");
const treeXpFill = el<HTMLElement>("treeXpFill");
const treeBranches = el("treeBranches");
const resetPointsBtn = el<HTMLButtonElement>("resetPointsBtn");

let game: Game | null = null;
let joining = false;
let selectedSkin = 0;
let selectedPerk = 0;
let selectedWeapon = 0;
let selectedSkill = 0;
let activeClass: WeaponClass = "bow";
let preferredTouch = false;

// Mode setup state
let mode: GameMode = "online";
let selectedStage = 0;
let storyCleared: string[] = [];
let progress: Progress = freshProgress();
let custom: CustomSettings = { ...DEFAULT_CUSTOM };
let customStock = false;
let customStockLives = 3;
let pve: PveSettings = { ...DEFAULT_PVE };
/** Online map pick: "random" unless the host chose a map. */
let onlineMap: MapChoice = "random";
/** Story map pick: "stage" = each stage's own map. */
let storyMap: MapChoice | "stage" = "stage";
let lastJoin = { name: "Archer", skin: 0, perk: 0, weapon: 0, skill: 0 };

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

function loadJson<T>(key: string): T | null {
  const raw = load(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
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
  for (const b of titleMutes) b.textContent = `Sound: ${sfx.muted ? "off" : "on"}`;
  muteBtn.textContent = sfx.muted ? "🔇" : "🔊";
}

function refreshTouchButtons(): void {
  for (const b of touchToggles) b.textContent = `Touch controls: ${preferredTouch ? "on" : "off"}`;
  document.body.classList.toggle("touch", preferredTouch);
}

function refreshLook(): void {
  const sk = skinOf(selectedSkin);
  lookName.textContent = sk.name;
  store(SKIN_KEY, String(selectedSkin));
  drawPreview(performance.now() / 1000);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => (ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : "&quot;"));
}

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

// ------------------------------------------------------- story + progression

function stageCleared(i: number): boolean {
  return storyCleared.includes(STAGES[i].id);
}

function stageUnlocked(i: number): boolean {
  return i === 0 || stageCleared(i - 1);
}

function refreshStoryProgress(): void {
  storyProgressEl.textContent = `${storyCleared.length} / ${STORY_COUNT} stages cleared`;
}

/** XP bar width in percent for the current level. */
function xpBarPct(): number {
  const info = xpProgress(progress.xp);
  if (info.maxed) return 100;
  return info.need > 0 ? clamp((info.into / info.need) * 100, 0, 100) : 0;
}

/** Refresh the menu save bar (and the skill tree header when it is open). */
function refreshSaveBar(): void {
  const info = xpProgress(progress.xp);
  const pct = xpBarPct();
  sbLevel.textContent = `Level ${info.level}`;
  sbXpText.textContent = info.maxed ? "Top level reached" : `${info.into} / ${info.need} XP to level ${info.level + 1}`;
  sbXpFill.style.width = `${pct.toFixed(1)}%`;
  const pts = progress.points;
  sbPoints.textContent = pts > 0 ? `${pts} skill ${plural(pts, "point", "points")} to spend` : "No skill points to spend";
  sbPoints.classList.toggle("has", pts > 0);
  treeBtn.classList.toggle("glow", pts > 0);
  const st = progress.stats;
  sbStats.textContent = `KO ${st.knockouts} · Wins ${st.wins} · Best stage ${st.bestStage > 0 ? st.bestStage : "-"}`;
  treePts.textContent = pts > 0 ? `${pts} skill ${plural(pts, "point", "points")} to spend` : "No skill points to spend";
  treePts.classList.toggle("has", pts > 0);
  treeXpText.textContent = info.maxed ? `Level ${info.level} (max)` : `Level ${info.level} · ${info.into} / ${info.need} XP`;
  treeXpFill.style.width = `${pct.toFixed(1)}%`;
}

/**
 * A round or match ended. The XP amount comes from the server's result row; the save adds it
 * (with the Fast Learner bonus), updates the stats and story progress, and returns the summary.
 */
function onAward(info: AwardInfo): XpSummary {
  const gained = xpGain(info.baseXp, progress.nodes);
  let next = addStats(progress, { knockouts: info.knockouts, won: info.won });
  if (info.kind === "match" && info.mode === "story" && info.won) next = markStageInProgress(next, info.stageIndex);
  const res = addXp(next, gained);
  progress = res.progress;
  saveProgress(progress);
  storyCleared = [...progress.storyCleared];
  refreshStoryProgress();
  refreshSaveBar();
  if (mode === "story" && info.kind === "match" && info.won) buildModeOptions();
  return res.summary;
}

/** Two-tap confirm: the first tap arms the button, the second tap within the window runs it. */
function armConfirm(btn: HTMLButtonElement, normal: string, confirm: string, run: () => void): void {
  if (btn.dataset.armed === "1") {
    btn.dataset.armed = "";
    btn.textContent = normal;
    btn.classList.remove("armed");
    run();
    return;
  }
  btn.dataset.armed = "1";
  btn.textContent = confirm;
  btn.classList.add("armed");
  window.setTimeout(() => {
    if (btn.dataset.armed === "1") {
      btn.dataset.armed = "";
      btn.textContent = normal;
      btn.classList.remove("armed");
    }
  }, 3500);
}

// ---------------------------------------------------------------- skill tree

function treeNodeHtml(id: string): string {
  const n = SKILL_NODES.find((x) => x.id === id)!;
  const rank = nodeRank(progress.nodes, n.id);
  const maxed = rank >= n.maxRank;
  const locked = !requirementMet(n, progress.nodes);
  const afford = canBuyNode(n.id, progress.nodes, progress.points);
  const pips = Array.from({ length: n.maxRank }, (_, i) => `<i class="${i < rank ? "on" : ""}"></i>`).join("");
  const reqName = n.requires ? (SKILL_NODES.find((x) => x.id === n.requires!.id)?.name ?? "") : "";
  const state = maxed ? "Maxed" : locked ? `Needs ${reqName} ${n.requires!.rank}` : afford ? "Tap to add +1" : "No points left";
  const cls = ["node", maxed ? "maxed" : "", locked ? "locked" : "", afford ? "afford" : ""].filter(Boolean).join(" ");
  return `<button type="button" class="${cls}" data-node="${n.id}"${afford ? "" : " aria-disabled=\"true\""} style="--nc:${n.color}">
    <span class="n-body">
      <span class="n-top"><b class="n-name">${escapeHtml(n.name)}</b><span class="n-pips" aria-label="${rank} of ${n.maxRank} ranks">${pips}</span></span>
      <span class="n-effect">${escapeHtml(n.effect)}</span>
      <span class="n-what">${escapeHtml(n.blurb)}</span>
    </span>
    <span class="n-side"><span class="n-rank">${rank} / ${n.maxRank}</span><span class="n-state">${escapeHtml(state)}</span></span>
  </button>`;
}

function renderTree(): void {
  refreshSaveBar();
  treeBranches.innerHTML = BRANCHES.map((b) => {
    const spentHere = spentInBranch(progress.nodes, b.key);
    const cards = branchNodes(b.key).map((n) => treeNodeHtml(n.id)).join("");
    return `<section class="branch" data-branch="${b.key}" style="--bc:${b.color}">
      <div class="branch-head"><b>${escapeHtml(b.name)}</b><span class="branch-blurb">${escapeHtml(b.blurb)}</span><span class="branch-pts">${spentHere} ${plural(spentHere, "pt", "pts")} here</span></div>
      <div class="node-list">${cards}</div>
    </section>`;
  }).join("");
}

function showTree(): void {
  modeStep.classList.add("hidden");
  setupStep.classList.add("hidden");
  treeStep.classList.remove("hidden");
  renderTree();
  titleEl.scrollTop = 0;
}

function resetPoints(): void {
  progress = resetSpentNodes(progress);
  saveProgress(progress);
  renderTree();
}

function resetAllProgress(): void {
  progress = clearSavedProgress();
  storyCleared = [...progress.storyCleared];
  selectedStage = 0;
  refreshStoryProgress();
  refreshSaveBar();
  renderTree();
  if (mode === "story") buildModeOptions();
}

// --------------------------------------------------------------- mode select

function drawModeIcon(ctx: CanvasRenderingContext2D, m: GameMode): void {
  // Small original icons, one per mode, drawn in code.
  ctx.clearRect(0, 0, 96, 96);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (m === "story") {
    // A signpost flag with a star.
    fillRR(ctx, 30, 18, 8, 62, 4, "#8A5A32");
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.strokeRect(30, 18, 8, 62);
    ctx.fillStyle = "#FFB03D";
    ctx.strokeStyle = OUT;
    ctx.beginPath();
    ctx.moveTo(38, 22);
    ctx.lineTo(76, 26);
    ctx.lineTo(66, 38);
    ctx.lineTo(76, 50);
    ctx.lineTo(38, 54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFF1C9";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 9 : 4;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = 55 + Math.cos(a) * r;
      const py = 38 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    circle(ctx, 34, 82, 13, "#7FCB55", OUT, 3);
  } else if (m === "online") {
    // Two little archers side by side.
    for (const [cx, col] of [
      [33, "#7FD8F5"],
      [63, "#FFD34E"],
    ] as const) {
      circle(ctx, cx, 46, 17, "#FFE0B8", OUT, 3.5);
      circle(ctx, cx, 30, 17, col, OUT, 3.5);
      ctx.beginPath();
      ctx.arc(cx, 46, 17, 0.15, Math.PI - 0.15);
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      circle(ctx, cx - 6, 46, 2.6, OUT);
      circle(ctx, cx + 6, 46, 2.6, OUT);
      fillRR(ctx, cx - 12, 62, 24, 18, 8, col);
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 12, 62, 24, 18);
    }
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(48, 20, 10, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (m === "pve") {
    // A friendly bot face with an antenna.
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(48, 20);
    ctx.lineTo(48, 10);
    ctx.stroke();
    circle(ctx, 48, 9, 5, "#FF7A5C", OUT, 2.5);
    fillRR(ctx, 22, 22, 52, 44, 14, "#A6E36B");
    ctx.lineWidth = 3.5;
    ctx.strokeRect(22, 22, 52, 44);
    fillRR(ctx, 29, 34, 38, 18, 9, "#18384F");
    circle(ctx, 39, 43, 5, "#7FD8F5", OUT, 2);
    circle(ctx, 57, 43, 5, "#7FD8F5", OUT, 2);
    fillRR(ctx, 38, 74, 20, 10, 4, "#7FD8F5");
    ctx.strokeRect(38, 74, 20, 10);
  } else {
    // Three sliders: your own rules.
    const rows: Array<[string, number]> = [
      ["#F5A6E3", 36],
      ["#7FD8F5", 62],
      ["#FFD34E", 26],
    ];
    rows.forEach(([col, knobX], i) => {
      const y = 24 + i * 22;
      fillRR(ctx, 14, y - 4, 68, 8, 4, "#18384F");
      circle(ctx, knobX, y, 11, col, OUT, 3.5);
    });
  }
}

function drawModeIcons(): void {
  for (const card of Array.from(modeGrid.querySelectorAll<HTMLButtonElement>(".mode-card"))) {
    const cv = card.querySelector<HTMLCanvasElement>(".mode-icon");
    const ctx = cv?.getContext("2d");
    const m = card.dataset.mode as GameMode | undefined;
    if (cv && ctx && m) drawModeIcon(ctx, m);
  }
}

function showModes(): void {
  modeStep.classList.remove("hidden");
  setupStep.classList.add("hidden");
  treeStep.classList.add("hidden");
  refreshStoryProgress();
  refreshSaveBar();
  titleEl.scrollTop = 0;
}

function openMode(m: GameMode): void {
  mode = m;
  modeStep.classList.add("hidden");
  treeStep.classList.add("hidden");
  setupStep.classList.remove("hidden");
  modeNameEl.textContent = MODE_INFO[m].name;
  modeDescEl.textContent = MODE_INFO[m].desc;
  playBtn.textContent = MODE_INFO[m].play;
  joinError.classList.add("hidden");
  buildModeOptions();
  titleEl.scrollTop = 0;
}

// ------------------------------------------------------------------ options

function segButtons(attr: string, values: Array<{ value: string; label: string }>, active: string): string {
  return `<div class="seg" role="group">${values
    .map((v) => `<button type="button" data-${attr}="${v.value}" class="${v.value === active ? "sel" : ""}" aria-pressed="${v.value === active}">${escapeHtml(v.label)}</button>`)
    .join("")}</div>`;
}

function difficultyButtons(attr: string, active: BotDifficulty): string {
  return segButtons(
    attr,
    [
      { value: "easy", label: "Easy" },
      { value: "normal", label: "Normal" },
      { value: "hard", label: "Hard" },
    ],
    active,
  );
}

function botWords(n: number): string {
  if (n === 0) return "No bots";
  return `${n} ${plural(n, "bot", "bots")}`;
}

// ------------------------------------------------------------- map picker

function mapChoiceFor(m: GameMode): string {
  if (m === "story") return storyMap;
  if (m === "pve") return pve.map;
  if (m === "custom") return custom.map;
  return onlineMap;
}

function mapWords(choice: string): string {
  if (choice === "stage") return "Stage map";
  if (choice === "random") return "Random";
  return mapById(choice).name;
}

function mapPickerHtml(m: GameMode): string {
  const cur = mapChoiceFor(m);
  const opts: Array<{ value: string; name: string; blurb: string }> = [];
  if (m === "story") opts.push({ value: "stage", name: "Stage map", blurb: "Each stage plays on its own map." });
  opts.push({ value: "random", name: "Random", blurb: "Random map. The loading line shows which one was picked." });
  for (const map of MAPS) opts.push({ value: map.id, name: map.name, blurb: map.blurb });
  const cards = opts
    .map(
      (o) => `<button type="button" class="map-card${o.value === cur ? " sel" : ""}" role="radio" aria-checked="${o.value === cur}" data-map="${o.value}">
        <canvas class="map-thumb" width="192" height="144" aria-hidden="true"></canvas>
        <span class="map-body"><b>${escapeHtml(o.name)}</b><span>${escapeHtml(o.blurb)}</span></span>
      </button>`,
    )
    .join("");
  return `<div class="map-block"><div class="opt-label">Map <b id="mapPickNow"></b></div><div class="map-row" id="mapPicker" role="radiogroup" aria-label="Map">${cards}</div></div>`;
}

function paintMapPicker(m: GameMode): void {
  const row = modeOptions.querySelector("#mapPicker");
  if (!row) return;
  const cur = mapChoiceFor(m);
  for (const card of Array.from(row.querySelectorAll<HTMLButtonElement>(".map-card"))) {
    const v = card.dataset.map || "random";
    const on = v === cur;
    card.classList.toggle("sel", on);
    card.setAttribute("aria-checked", on ? "true" : "false");
    const cv = card.querySelector<HTMLCanvasElement>(".map-thumb");
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) continue;
    if (v === "stage" || v === "random") {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const g = ctx.createLinearGradient(0, 0, 0, cv.height);
      g.addColorStop(0, "#3AA9E0");
      g.addColorStop(1, "#2B7FB8");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(0, 0, cv.width, cv.height, 16);
      ctx.fill();
      ctx.fillStyle = "#FFE066";
      ctx.strokeStyle = "#173149";
      ctx.lineWidth = 5;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (v === "stage") {
        ctx.font = "800 30px Fredoka, 'Trebuchet MS', sans-serif";
        ctx.strokeText("STAGE", cv.width / 2, cv.height / 2 + 2);
        ctx.fillText("STAGE", cv.width / 2, cv.height / 2 + 2);
      } else {
        ctx.font = "800 86px Fredoka, 'Trebuchet MS', sans-serif";
        ctx.strokeText("?", cv.width / 2, cv.height / 2 + 6);
        ctx.fillText("?", cv.width / 2, cv.height / 2 + 6);
      }
    } else {
      drawMapThumb(ctx, mapById(v), cv.width, cv.height);
    }
  }
  const now = modeOptions.querySelector("#mapPickNow");
  if (now) now.textContent = mapWords(cur);
}

function wireMapPicker(m: GameMode): void {
  paintMapPicker(m);
  const row = modeOptions.querySelector("#mapPicker");
  if (!row) return;
  row.addEventListener("click", (e) => {
    const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".map-card");
    if (!card) return;
    const v = card.dataset.map || "random";
    if (v === mapChoiceFor(m)) return;
    sfx.unlock();
    sfx.click();
    if (m === "story") {
      storyMap = v === "stage" || v === "random" ? v : mapById(v).id;
      store(STORY_MAP_KEY, storyMap);
      paintMapPicker(m);
      refreshStageList();
    } else if (m === "pve") {
      pve = sanitizePve({ ...pve, map: v });
      store(PVE_KEY, JSON.stringify(pve));
      paintMapPicker(m);
      refreshPveSummary();
    } else if (m === "custom") {
      custom = sanitizeCustom({ ...custom, map: v });
      saveCustom();
      paintMapPicker(m);
      refreshCustomUI();
    } else {
      onlineMap = cleanMapChoice(v, "random");
      store(ONLINE_MAP_KEY, onlineMap);
      paintMapPicker(m);
    }
  });
}

function buildModeOptions(): void {
  if (mode === "online") {
    modeOptions.innerHTML = `${mapPickerHtml("online")}
      <div class="opt-note">Public arena: 2 minute rounds, infinite lives, power-up items and health pick-ups on. Random map unless the first player picks one. Bots fill empty seats and other players can join your room.</div>`;
    wireMapPicker("online");
    return;
  }
  if (mode === "pve") {
    modeOptions.innerHTML = `
      ${mapPickerHtml("pve")}
      <div class="opt-row">
        <div class="opt-label">Bot difficulty</div>
        ${difficultyButtons("diff", pve.difficulty)}
      </div>
      <div class="opt-row">
        <div class="opt-label">Bots <b id="pveBotsVal">${botWords(pve.botCount)}</b></div>
        <input type="range" id="pveBots" class="range" min="${PVE_BOTS_MIN}" max="${BOTS_MAX}" step="1" value="${pve.botCount}" aria-label="Bot count" />
      </div>
      <div class="opt-note" id="pveSummary"></div>`;
    refreshPveSummary();
    wireMapPicker("pve");
    const diffWrap = modeOptions.querySelector("button[data-diff]")!.parentElement!;
    diffWrap.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-diff]");
      if (!b) return;
      sfx.unlock();
      sfx.click();
      pve = sanitizePve({ ...pve, difficulty: b.dataset.diff });
      store(PVE_KEY, JSON.stringify(pve));
      for (const x of Array.from(diffWrap.querySelectorAll("button"))) {
        x.classList.toggle("sel", x === b);
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      }
      refreshPveSummary();
    });
    const bots = modeOptions.querySelector<HTMLInputElement>("#pveBots")!;
    bots.addEventListener("input", () => {
      pve = sanitizePve({ ...pve, botCount: bots.value });
      store(PVE_KEY, JSON.stringify(pve));
      modeOptions.querySelector("#pveBotsVal")!.textContent = botWords(pve.botCount);
      refreshPveSummary();
    });
    return;
  }
  if (mode === "custom") {
    const total = customStockLives;
    modeOptions.innerHTML = `
      ${mapPickerHtml("custom")}
      <div class="opt-row">
        <div class="opt-label">Match time <b id="cTimeVal"></b></div>
        <input type="range" id="cTime" class="range" min="0" max="60" step="1" value="${custom.timerMin}" aria-label="Match time in minutes" />
        <div class="opt-ends"><span>Infinite</span><span>1 hour</span></div>
      </div>
      <div class="opt-row">
        <div class="opt-label">Lives <b id="cLivesVal"></b></div>
        ${segButtons("livesmode", [
          { value: "infinite", label: "Infinite lives" },
          { value: "stock", label: "Stock lives" },
        ], customStock ? "stock" : "infinite")}
        <input type="range" id="cLives" class="range hidden" min="1" max="${LIVES_MAX}" step="1" value="${total}" aria-label="Stock lives" />
      </div>
      <div class="opt-row">
        <div class="opt-label">Pick-up timer <b id="cRateVal"></b></div>
        ${segButtons("rate", [
          { value: "off", label: "Off" },
          { value: "slow", label: "Slow" },
          { value: "normal", label: "Normal" },
          { value: "fast", label: "Fast" },
        ], custom.spawnRate)}
      </div>
      <div class="opt-row opt-toggles">
        <label class="toggle"><input type="checkbox" id="cItems" ${custom.spawnItems ? "checked" : ""} /><span class="tui" aria-hidden="true"></span><span class="tlabel">Power-up items <em>random buff orbs</em></span></label>
        <label class="toggle"><input type="checkbox" id="cHealth" ${custom.spawnHealth ? "checked" : ""} /><span class="tui" aria-hidden="true"></span><span class="tlabel">Health pick-ups <em>heal 35 HP</em></span></label>
      </div>
      <div class="opt-row">
        <div class="opt-label">Bots <b id="cBotsVal"></b></div>
        <input type="range" id="cBots" class="range" min="0" max="${BOTS_MAX}" step="1" value="${custom.botCount}" aria-label="Bot count" />
      </div>
      <div class="opt-row">
        <div class="opt-label">Bot difficulty</div>
        ${difficultyButtons("diff", custom.difficulty)}
      </div>
      <div class="opt-note" id="cSummary"></div>`;
    refreshCustomUI();
    wireMapPicker("custom");
    const rateWrap = modeOptions.querySelector("button[data-rate]")!.parentElement!;
    rateWrap.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-rate]");
      if (!b) return;
      sfx.unlock();
      sfx.click();
      const rate = b.dataset.rate as CustomSettings["spawnRate"];
      const off = rate === "off";
      custom = sanitizeCustom({ ...custom, spawnRate: rate, spawnItems: !off, spawnHealth: !off });
      saveCustom();
      refreshCustomUI();
    });
    const time = modeOptions.querySelector<HTMLInputElement>("#cTime")!;
    time.addEventListener("input", () => {
      custom = sanitizeCustom({ ...custom, timerMin: time.value });
      saveCustom();
      refreshCustomUI();
    });
    const livesWrap = modeOptions.querySelector("button[data-livesmode]")!.parentElement!;
    livesWrap.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-livesmode]");
      if (!b) return;
      sfx.unlock();
      sfx.click();
      customStock = b.dataset.livesmode === "stock";
      const next = customStock ? customStockLives : 0;
      custom = sanitizeCustom({ ...custom, lives: next });
      saveCustom();
      for (const x of Array.from(livesWrap.querySelectorAll("button"))) {
        x.classList.toggle("sel", x === b);
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      }
      refreshCustomUI();
    });
    const lives = modeOptions.querySelector<HTMLInputElement>("#cLives")!;
    lives.addEventListener("input", () => {
      customStockLives = clamp(Math.round(Number(lives.value)) || 1, 1, LIVES_MAX);
      custom = sanitizeCustom({ ...custom, lives: customStockLives });
      saveCustom();
      refreshCustomUI();
    });
    const items = modeOptions.querySelector<HTMLInputElement>("#cItems")!;
    items.addEventListener("change", () => {
      custom = sanitizeCustom({ ...custom, spawnItems: items.checked });
      saveCustom();
      refreshCustomUI();
    });
    const health = modeOptions.querySelector<HTMLInputElement>("#cHealth")!;
    health.addEventListener("change", () => {
      custom = sanitizeCustom({ ...custom, spawnHealth: health.checked });
      saveCustom();
      refreshCustomUI();
    });
    const bots = modeOptions.querySelector<HTMLInputElement>("#cBots")!;
    bots.addEventListener("input", () => {
      custom = sanitizeCustom({ ...custom, botCount: bots.value });
      saveCustom();
      refreshCustomUI();
    });
    const diffWrap = modeOptions.querySelector("button[data-diff]")!.parentElement!;
    diffWrap.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("button[data-diff]");
      if (!b) return;
      sfx.unlock();
      sfx.click();
      custom = sanitizeCustom({ ...custom, difficulty: b.dataset.diff });
      saveCustom();
      for (const x of Array.from(diffWrap.querySelectorAll("button"))) {
        x.classList.toggle("sel", x === b);
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      }
      refreshCustomUI();
    });
    return;
  }
  // Story: eight stage cards, in order. A stage opens when the one before it is cleared.
  modeOptions.innerHTML = `
    <div class="stage-list" id="stageList" role="radiogroup" aria-label="Story stages">
      ${STAGES.map((st, i) => {
        const cleared = stageCleared(i);
        const unlocked = stageUnlocked(i);
        const tag = cleared ? "CLEARED" : !unlocked ? "LOCKED" : i === 0 || storyCleared.length === i ? "NEXT" : "OPEN";
        return `<button type="button" class="stage-card${cleared ? " cleared" : ""}${unlocked ? "" : " locked"}" role="radio" aria-checked="false" data-stage="${i}" ${unlocked ? "" : "disabled"}>
          <span class="st-num">${st.num}</span>
          <span class="st-body"><b>${escapeHtml(st.name)}</b><span>${escapeHtml(st.goalText)} · ${escapeHtml(mapById(st.map).name)}</span></span>
          <em class="st-tag">${tag}</em>
        </button>`;
      }).join("")}
    </div>
    ${mapPickerHtml("story")}
    <div class="opt-note" id="stageNote"></div>`;
  refreshStageList();
  wireMapPicker("story");
  modeOptions.querySelector("#stageList")!.addEventListener("click", (e) => {
    const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".stage-card");
    if (!card || card.disabled) return;
    const idx = Number(card.dataset.stage);
    if (!Number.isFinite(idx) || idx === selectedStage) return;
    sfx.unlock();
    sfx.click();
    selectedStage = idx;
    refreshStageList();
  });
}

function refreshPveSummary(): void {
  const sum = modeOptions.querySelector("#pveSummary");
  if (!sum) return;
  sum.textContent = `${describeRules(rulesForPve(pve))} · ${mapWords(pve.map)}`;
}

function saveCustom(): void {
  store(CUSTOM_KEY, JSON.stringify(custom));
}

function refreshCustomUI(): void {
  const q = (sel: string): HTMLElement | null => modeOptions.querySelector(sel);
  const timeVal = q("#cTimeVal");
  if (timeVal) timeVal.textContent = timerWords(custom.timerMin * 60);
  const livesVal = q("#cLivesVal");
  if (livesVal) livesVal.textContent = livesWords(custom.lives);
  const livesRange = q("#cLives") as HTMLInputElement | null;
  if (livesRange) {
    livesRange.classList.toggle("hidden", !customStock);
    if (customStock) livesRange.value = String(customStockLives);
  }
  const botsVal = q("#cBotsVal");
  if (botsVal) botsVal.textContent = botWords(custom.botCount);
  const rateVal = q("#cRateVal");
  if (rateVal) rateVal.textContent = SPAWN_RATE_LABEL[custom.spawnRate];
  const off = custom.spawnRate === "off";
  const itemsBox = q("#cItems") as HTMLInputElement | null;
  if (itemsBox) {
    itemsBox.checked = custom.spawnItems;
    itemsBox.disabled = off;
  }
  const healthBox = q("#cHealth") as HTMLInputElement | null;
  if (healthBox) {
    healthBox.checked = custom.spawnHealth;
    healthBox.disabled = off;
  }
  for (const b of Array.from(modeOptions.querySelectorAll<HTMLButtonElement>("button[data-rate]"))) {
    const on = b.dataset.rate === custom.spawnRate;
    b.classList.toggle("sel", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  }
  const sum = q("#cSummary");
  if (sum) sum.textContent = `${describeRules(rulesForCustom(custom))} · ${mapWords(custom.map)}`;
}

function refreshStageList(): void {
  const list = modeOptions.querySelector("#stageList");
  if (!list) return;
  for (const card of Array.from(list.querySelectorAll<HTMLButtonElement>(".stage-card"))) {
    const on = Number(card.dataset.stage) === selectedStage;
    card.classList.toggle("sel", on);
    card.setAttribute("aria-checked", on ? "true" : "false");
  }
  const note = modeOptions.querySelector("#stageNote");
  const st = STAGES[selectedStage];
  if (note && st) {
    const mapTxt = storyMap === "stage" ? `Stage map: ${mapById(st.map).name}` : `Map: ${mapWords(storyMap)}`;
    note.innerHTML = `<b>${escapeHtml(st.name)}</b> - ${escapeHtml(st.intro)}<br><span>${escapeHtml(st.goalText)} · ${st.lives} ${plural(st.lives, "life", "lives")} · ${timerWords(st.timerSec)} · ${st.bots + (st.bossWeapon ? 1 : 0)} bots (${DIFFICULTY_LABEL[st.difficulty]}) · ${escapeHtml(mapTxt)}</span>`;
  }
}

// ------------------------------------------------------------- weapon picker

function buildWeaponTabs(): void {
  weaponTabs.innerHTML = WEAPON_CLASSES.map((c) => {
    const n = WEAPONS.filter((w) => w.cls === c.key).length;
    return `<button type="button" class="wtab" role="tab" data-class="${c.key}" title="${escapeHtml(c.blurb)}">${escapeHtml(c.name)} <em>${n}</em></button>`;
  }).join("");
}

function refreshWeaponTabs(): void {
  for (const tab of Array.from(weaponTabs.querySelectorAll<HTMLButtonElement>(".wtab"))) {
    const on = tab.dataset.class === activeClass;
    tab.classList.toggle("sel", on);
    tab.setAttribute("aria-selected", on ? "true" : "false");
    tab.tabIndex = on ? 0 : -1;
  }
}

function buildWeaponGrid(): void {
  const list = WEAPONS.map((w, i) => ({ w, i })).filter(({ w }) => w.cls === activeClass);
  weaponGrid.innerHTML = list
    .map(({ w, i }) => {
      const tags = weaponTags(w)
        .slice(0, 3)
        .map((t) => `<em>${escapeHtml(t)}</em>`)
        .join("");
      return `<button type="button" class="weapon-card" role="radio" aria-checked="false" data-weapon="${i}" style="--wc:${w.color}">
        <canvas class="wc-icon" width="96" height="96" aria-hidden="true"></canvas>
        <span class="wc-body">
          <b>${escapeHtml(w.name)}</b>
          <span class="wc-stats"><i>DMG ${escapeHtml(weaponDamageLabel(w))}</i><i>${escapeHtml(weaponRateLabel(w))}</i><i>${escapeHtml(weaponRangeWord(w))}</i></span>
          <span class="wc-tags">${tags}</span>
          <span class="wc-blurb">${escapeHtml(w.blurb)}</span>
        </span>
      </button>`;
    })
    .join("");
  // Draw the original weapon icons in code.
  for (const card of Array.from(weaponGrid.querySelectorAll<HTMLButtonElement>(".weapon-card"))) {
    const cv = card.querySelector<HTMLCanvasElement>(".wc-icon");
    const wp = WEAPONS[Number(card.dataset.weapon)];
    if (cv && wp) {
      const ctx = cv.getContext("2d");
      if (ctx) drawWeaponIcon(ctx, wp, 48, 48, 80);
    }
  }
  refreshWeapons();
}

function refreshWeapons(): void {
  for (const card of Array.from(weaponGrid.querySelectorAll<HTMLButtonElement>(".weapon-card"))) {
    const on = Number(card.dataset.weapon) === selectedWeapon;
    card.classList.toggle("sel", on);
    card.setAttribute("aria-checked", on ? "true" : "false");
    card.tabIndex = on ? 0 : -1;
  }
  const w = weaponOf(selectedWeapon);
  const tags = weaponTags(w)
    .map((t) => `<em>${escapeHtml(t)}</em>`)
    .join("");
  weaponBlurb.innerHTML = `<b style="color:${w.color}">${escapeHtml(w.name)}</b> ${escapeHtml(w.blurb)} <span class="wb-tags">${tags}</span>`;
  store(WEAPON_KEY, String(selectedWeapon));
  drawPreview(performance.now() / 1000);
}

// ----------------------------------------------------------------- skill cards

function buildSkillGrid(): void {
  skillGrid.innerHTML = SKILLS.map(
    (s, i) =>
      `<button type="button" class="perk-card skill-card" role="radio" aria-checked="false" data-skill="${i}" style="--pk:${s.color}"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(s.blurb)}</span><em>${(s.cooldownMs / 1000).toFixed(1).replace(/\.0$/, "")}s cooldown</em></button>`,
  ).join("");
}

function refreshSkills(): void {
  for (const card of Array.from(skillGrid.querySelectorAll<HTMLButtonElement>(".skill-card"))) {
    const on = Number(card.dataset.skill) === selectedSkill;
    card.classList.toggle("sel", on);
    card.setAttribute("aria-checked", on ? "true" : "false");
    card.tabIndex = on ? 0 : -1;
  }
  store(SKILL_KEY, String(selectedSkill));
}

// ---------------------------------------------------------------- perk cards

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
    weapon: selectedWeapon,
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

function buildJoinExtra(): JoinExtra {
  const extra: JoinExtra = { mode };
  if (mode === "story") extra.stage = selectedStage;
  if (mode === "pve") extra.pve = { ...pve };
  if (mode === "custom") extra.custom = { ...custom };
  extra.map = mapChoiceFor(mode);
  // Spent skill tree nodes go with every join. The server cleans them and fixes them for this fighter.
  extra.nodes = { ...progress.nodes };
  return extra;
}

async function startJoin(
  name: string,
  skin: number,
  perk: number,
  weapon: number,
  skill: number,
  fromRejoin: boolean,
): Promise<void> {
  if (joining) return;
  joining = true;
  sfx.unlock();
  const extra = buildJoinExtra();
  lastJoin = { name, skin, perk, weapon, skill };
  playBtn.disabled = true;
  playBtn.textContent = "JOINING…";
  joinError.classList.add("hidden");
  loadingLine.textContent = "Joining…";
  loadingLine.classList.remove("hidden");
  if (fromRejoin) {
    rejoinBtn.disabled = true;
    rejoinBtn.textContent = "REJOINING…";
    connSub.textContent = "Jumping back into the arena…";
  }
  try {
    if (!game) game = new Game(gameCanvas, sfx, { onStatus, onExit: returnToTitle, onReplay: replay, onAward });
    game.setTouchMode(preferredTouch);
    await game.join(name, skin, perk, weapon, skill, extra);
    // Show which map was picked (random maps are rolled by the server) before the arena appears.
    loadingLine.textContent = `Map: ${game.mapName} · starting…`;
    await new Promise((resolve) => window.setTimeout(resolve, 700));
    loadingLine.classList.add("hidden");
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
    loadingLine.classList.add("hidden");
  } finally {
    joining = false;
    playBtn.disabled = false;
    playBtn.textContent = MODE_INFO[mode].play;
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
  void startJoin(name, selectedSkin, selectedPerk, selectedWeapon, selectedSkill, false);
}

/** Back to the title screen after leaving a match through the Menu button. */
function returnToTitle(): void {
  hideConn();
  titleEl.classList.remove("hidden");
  showModes();
  resizeTitle();
}

/** Next / Retry / Play again from the match result screen. */
function replay(kind: ReplayKind): void {
  if (joining || !game) return;
  sfx.unlock();
  sfx.click();
  if (mode === "story" && kind === "next") {
    selectedStage = Math.min(STORY_COUNT - 1, selectedStage + 1);
  }
  void (async () => {
    await game!.leave();
    await startJoin(lastJoin.name, lastJoin.skin, lastJoin.perk, lastJoin.weapon, lastJoin.skill, false);
  })();
}

// -------------------------------------------------------------------- wiring

nameInput.value = load(NAME_KEY) ?? "";
const savedSkin = Number(load(SKIN_KEY));
selectedSkin = Number.isFinite(savedSkin) ? clamp(Math.round(savedSkin), 0, SKIN_COUNT - 1) : Math.floor(Math.random() * SKIN_COUNT);
const savedPerk = load(PERK_KEY);
selectedPerk = savedPerk !== null && Number.isFinite(Number(savedPerk)) ? wrapPerk(Number(savedPerk)) : Math.floor(Math.random() * PERK_COUNT);
const savedWeapon = load(WEAPON_KEY);
selectedWeapon =
  savedWeapon !== null && savedWeapon !== "" && Number.isFinite(Number(savedWeapon))
    ? wrapWeapon(Number(savedWeapon))
    : Math.floor(Math.random() * WEAPON_COUNT);
const savedSkill = load(SKILL_KEY);
selectedSkill =
  savedSkill !== null && savedSkill !== "" && Number.isFinite(Number(savedSkill))
    ? wrapSkill(Number(savedSkill))
    : Math.floor(Math.random() * SKILL_COUNT);
activeClass = weaponOf(selectedWeapon).cls;
preferredTouch = defaultTouch();

progress = loadProgress();
storyCleared = [...progress.storyCleared];
{
  // Start on the first stage that is not cleared yet (or the last stage when all are done).
  const nextOpen = STAGES.findIndex((_, i) => stageUnlocked(i) && !stageCleared(i));
  selectedStage = nextOpen >= 0 ? nextOpen : STORY_COUNT - 1;
}
{
  const rawCustom = loadJson<Partial<CustomSettings>>(CUSTOM_KEY);
  custom = sanitizeCustom(rawCustom ?? DEFAULT_CUSTOM);
  customStock = custom.lives > 0;
  customStockLives = custom.lives > 0 ? custom.lives : 3;
  const rawPve = loadJson<Partial<PveSettings>>(PVE_KEY);
  pve = sanitizePve(rawPve ?? DEFAULT_PVE);
  onlineMap = cleanMapChoice(load(ONLINE_MAP_KEY), "random");
  const rawStoryMap = load(STORY_MAP_KEY);
  storyMap = rawStoryMap === "stage" || rawStoryMap === "random" ? rawStoryMap : rawStoryMap && isMapId(rawStoryMap) ? rawStoryMap : "stage";
}

lookName.textContent = skinOf(selectedSkin).name;
weaponCount.textContent = `Pick one of ${WEAPON_COUNT} weapons for this round`;
buildWeaponTabs();
refreshWeaponTabs();
buildWeaponGrid();
buildSkillGrid();
refreshSkills();
buildPerkGrid();
refreshPerks();
refreshSoundButtons();
refreshTouchButtons();
refreshStoryProgress();
refreshSaveBar();
drawModeIcons();

treeBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  showTree();
});
treeBackBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  showModes();
});
treeBranches.addEventListener("click", (e) => {
  const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".node");
  const id = btn?.dataset.node;
  if (!id) return;
  sfx.unlock();
  sfx.click();
  if (!canBuyNode(id, progress.nodes, progress.points)) return;
  progress = sanitizeProgress({ ...progress, nodes: { ...progress.nodes, [id]: nodeRank(progress.nodes, id) + 1 } });
  saveProgress(progress);
  renderTree();
});
resetPointsBtn.addEventListener("click", () => {
  sfx.unlock();
  armConfirm(resetPointsBtn, "Reset points", "Tap again to refund", () => {
    sfx.click();
    resetPoints();
  });
});
resetBtn.addEventListener("click", () => {
  sfx.unlock();
  armConfirm(resetBtn, "Reset progress", "Tap again to reset ALL", () => {
    sfx.click();
    resetAllProgress();
  });
});

modeGrid.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".mode-card");
  if (!card) return;
  const m = card.dataset.mode as GameMode | undefined;
  if (!m) return;
  sfx.unlock();
  sfx.click();
  openMode(m);
});

backBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  showModes();
});

weaponTabs.addEventListener("click", (e) => {
  const tab = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".wtab");
  if (!tab) return;
  const cls = tab.dataset.class as WeaponClass | undefined;
  if (!cls || cls === activeClass) return;
  sfx.unlock();
  sfx.click();
  activeClass = cls;
  // Keep the current pick if it belongs to the new class; otherwise take the first weapon in it.
  if (weaponOf(selectedWeapon).cls !== activeClass) {
    const first = WEAPONS.findIndex((w) => w.cls === activeClass);
    if (first >= 0) selectedWeapon = first;
  }
  refreshWeaponTabs();
  buildWeaponGrid();
});

weaponGrid.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".weapon-card");
  if (!card) return;
  const next = wrapWeapon(card.dataset.weapon);
  if (next === selectedWeapon) return;
  sfx.unlock();
  sfx.click();
  selectedWeapon = next;
  refreshWeapons();
});

skillGrid.addEventListener("click", (e) => {
  const card = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".skill-card");
  if (!card) return;
  const next = wrapSkill(card.dataset.skill);
  if (next === selectedSkill) return;
  sfx.unlock();
  sfx.click();
  selectedSkill = next;
  refreshSkills();
});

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
for (const b of titleMutes) {
  b.addEventListener("click", () => {
    sfx.unlock();
    sfx.toggleMute();
    refreshSoundButtons();
  });
}
muteBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.toggleMute();
  refreshSoundButtons();
});
for (const b of touchToggles) {
  b.addEventListener("click", () => {
    sfx.unlock();
    sfx.click();
    preferredTouch = !preferredTouch;
    store(TOUCH_MODE_KEY, preferredTouch ? "1" : "0");
    refreshTouchButtons();
    if (game) game.setTouchMode(preferredTouch);
  });
}
rejoinBtn.addEventListener("click", () => {
  sfx.unlock();
  sfx.click();
  void startJoin(lastJoin.name, lastJoin.skin, lastJoin.perk, lastJoin.weapon, lastJoin.skill, true);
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
  get weapon() {
    return selectedWeapon;
  },
  get weapons() {
    return WEAPONS;
  },
  get skill() {
    return selectedSkill;
  },
  get skills() {
    return SKILLS;
  },
  get selectedSkill() {
    return skillOf(selectedSkill);
  },
  get mode() {
    return mode;
  },
  get custom() {
    return custom;
  },
  get pve() {
    return pve;
  },
  get stages() {
    return STAGES;
  },
  get storyCleared() {
    return [...storyCleared];
  },
  get selectedStage() {
    return selectedStage;
  },
  get progress() {
    return JSON.parse(JSON.stringify(progress)) as Progress;
  },
  get skillBonuses() {
    return skillBonusesFor(progress.nodes);
  },
  openMode,
  showModes,
  showTree,
  onAward,
};

showModes();
refreshLook();
resizeTitle();
requestAnimationFrame(titleLoop);
requestAnimationFrame(previewLoop);

// Keep the unused import notice quiet in bundlers; OUT and circle are used by the mode icons.
void OUT;
void circle;
void fillRR;
