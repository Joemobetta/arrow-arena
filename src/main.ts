// Entry point: title screen, look + weapon + skill + perk pickers, join flow and reconnect overlay.
import "./style.css";
import { Sfx } from "./audio";
import { Game } from "./game";
import { TOUCH_MODE_KEY } from "./input";
import type { NetStatus } from "./net";
import { drawArcher } from "./render/character";
import { SKINS, skinOf } from "./render/skins";
import { drawTitleScene } from "./render/title";
import { drawWeaponIcon } from "./render/weapons";
import { NAME_MAX, SKIN_COUNT, clamp } from "./shared/constants";
import { PERKS, PERK_COUNT, wrapPerk } from "./shared/perks";
import { SKILLS, SKILL_COUNT, skillOf, wrapSkill } from "./shared/skills";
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
const skillGrid = el("skillGrid");
const weaponTabs = el("weaponTabs");
const weaponGrid = el("weaponGrid");
const weaponBlurb = el("weaponBlurb");
const weaponCount = el("weaponCount");

let game: Game | null = null;
let joining = false;
let selectedSkin = 0;
let selectedPerk = 0;
let selectedWeapon = 0;
let selectedSkill = 0;
let activeClass: WeaponClass = "bow";
let preferredTouch = false;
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

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => (ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : "&quot;"));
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
  lastJoin = { name, skin, perk, weapon, skill };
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
    await game.join(name, skin, perk, weapon, skill);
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
  lastJoin = { name, skin: selectedSkin, perk: selectedPerk, weapon: selectedWeapon, skill: selectedSkill };
  void startJoin(name, selectedSkin, selectedPerk, selectedWeapon, selectedSkill, false);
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
};

resizeTitle();
refreshLook();
requestAnimationFrame(titleLoop);
requestAnimationFrame(previewLoop);
