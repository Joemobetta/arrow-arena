// Progression: XP, levels, skill points and the saved progress record.
// Shared by the simulation (XP awards on the result payloads), the client save and the tests.
import { clamp } from "./constants";
import { PERK_COUNT } from "./perks";
import type { GameMode } from "./rules";
import { MAX_SKILL_POINTS, sanitizeNodes, skillBonusesFor, spentPoints, type NodeRanks } from "./skilltree";
import { STAGES, STORY_COUNT } from "./story";

export const MAX_LEVEL = 20;

// XP awards. Quick at the start: two knockouts and a finished round reach level 2 (40 XP).
export const XP_KO = 10;
export const XP_FINISH = 20;
export const XP_ROUND_WIN = 10;
export const XP_STORY_WIN = 40;
export const XP_BOSS_BONUS = 20;

function cleanLevel(level: number): number {
  const n = Math.floor(Number(level) || 1);
  return clamp(n, 1, MAX_LEVEL);
}

/** XP needed to go from `level` to the next level. 0 at the level cap. */
export function xpToNext(level: number): number {
  const lv = cleanLevel(level);
  if (lv >= MAX_LEVEL) return 0;
  return Math.round(40 * Math.pow(1.22, lv - 1));
}

/** Total XP needed to reach `level` from level 1. */
export function totalXpForLevel(level: number): number {
  const lv = cleanLevel(level);
  let sum = 0;
  for (let l = 1; l < lv; l++) sum += xpToNext(l);
  return sum;
}

/** The level for a total XP amount (1 to MAX_LEVEL). */
export function levelForXp(xp: number): number {
  return xpProgress(xp).level;
}

/** Level, XP inside the level, XP needed for the next level, and whether the player is at the cap. */
export function xpProgress(xp: number): { level: number; into: number; need: number; maxed: boolean } {
  let left = Math.max(0, Math.floor(Number(xp) || 0));
  let lv = 1;
  while (lv < MAX_LEVEL) {
    const need = xpToNext(lv);
    if (left < need) return { level: lv, into: left, need, maxed: false };
    left -= need;
    lv++;
  }
  return { level: MAX_LEVEL, into: 0, need: 0, maxed: true };
}

/** XP for one Online round (knockouts, the finished round, and a small bonus for topping the board). */
export function xpForRound(knockouts: number, won: boolean): number {
  const ko = Math.max(0, Math.floor(Number(knockouts) || 0));
  return ko * XP_KO + XP_FINISH + (won ? XP_ROUND_WIN : 0);
}

/** XP for a finished Story, PvE or Custom match. A story win pays more, and the boss pays extra. */
export function xpForMatch(mode: GameMode, outcome: "win" | "lose", knockouts: number, reason: string): number {
  const ko = Math.max(0, Math.floor(Number(knockouts) || 0));
  let xp = ko * XP_KO + XP_FINISH;
  if (mode === "story" && outcome === "win") {
    xp += XP_STORY_WIN;
    if (reason === "boss") xp += XP_BOSS_BONUS;
  }
  return xp;
}

/** XP actually added to the save: the base award times the Fast Learner node bonus. */
export function xpGain(baseXp: number, nodes: NodeRanks | null | undefined): number {
  const base = Math.max(0, Math.round(Number(baseXp) || 0));
  return Math.round(base * skillBonusesFor(nodes).xp);
}

// ---- the saved progress record ----

export interface ProgressStats {
  /** Total knockouts across all modes. */
  knockouts: number;
  /** Matches and rounds won (top score in Online, or a win in Story, PvE, Custom). */
  wins: number;
  /** Finished matches and rounds. */
  matches: number;
  /** Highest cleared story stage number (0 = none yet). */
  bestStage: number;
}

export interface Progress {
  v: 1;
  /** Total XP earned. Level is derived from this. */
  xp: number;
  /** Level for the XP (1 to MAX_LEVEL). Kept in the save so it is easy to read. */
  level: number;
  /** Unspent skill points. */
  points: number;
  /** Spent skill tree nodes: id -> rank. */
  nodes: NodeRanks;
  /** Unlocked perk indices. All 6 are unlocked today. */
  unlockedPerks: number[];
  /** Cleared story stage ids, in order. */
  storyCleared: string[];
  stats: ProgressStats;
}

export interface XpSummary {
  /** XP added (after the Fast Learner bonus). */
  gained: number;
  oldLevel: number;
  level: number;
  leveledUp: boolean;
  levelsGained: number;
  /** Unspent skill points after the award. */
  points: number;
  /** XP inside the current level and XP needed for the next one. */
  into: number;
  need: number;
  maxed: boolean;
}

/** What the game hands the save when a round or match ends. */
export interface AwardInfo {
  kind: "round" | "match";
  mode: GameMode;
  /** Story stage index (0-based) or -1 outside story mode. */
  stageIndex: number;
  /** Knockouts in the round or match. */
  knockouts: number;
  /** XP the server put on this player's result row. */
  baseXp: number;
  won: boolean;
  reason: string;
}

export function freshProgress(): Progress {
  return {
    v: 1,
    xp: 0,
    level: 1,
    points: 0,
    nodes: {},
    unlockedPerks: Array.from({ length: PERK_COUNT }, (_, i) => i),
    storyCleared: [],
    stats: { knockouts: 0, wins: 0, matches: 0, bestStage: 0 },
  };
}

function whole(v: unknown, fallback = 0, lo = 0, hi = Number.MAX_SAFE_INTEGER): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, lo, hi);
}

/** Clean any stored or received save and make level and points agree with the XP and the nodes. */
export function sanitizeProgress(raw: unknown): Progress {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const base = freshProgress();
  const xp = whole(src.xp, 0);
  const { level } = xpProgress(xp);
  const nodes = sanitizeNodes(src.nodes, level - 1);
  const points = Math.max(0, level - 1 - spentPoints(nodes));
  const perksRaw = Array.isArray(src.unlockedPerks) ? src.unlockedPerks : [];
  const unlockedPerks: number[] = [];
  for (const p of perksRaw) {
    const n = Number(p);
    if (Number.isInteger(n) && n >= 0 && n < PERK_COUNT && !unlockedPerks.includes(n)) unlockedPerks.push(n);
  }
  if (unlockedPerks.length === 0) unlockedPerks.push(...base.unlockedPerks);
  unlockedPerks.sort((a, b) => a - b);
  const clearedRaw = Array.isArray(src.storyCleared) ? src.storyCleared : [];
  const storyCleared: string[] = [];
  for (const id of clearedRaw) {
    if (typeof id === "string" && STAGES.some((s) => s.id === id) && !storyCleared.includes(id)) storyCleared.push(id);
  }
  const st = (src.stats && typeof src.stats === "object" ? src.stats : {}) as Record<string, unknown>;
  const bestStage = Math.max(
    whole(st.bestStage, 0, 0, STORY_COUNT),
    ...storyCleared.map((id) => STAGES.find((s) => s.id === id)?.num ?? 0),
  );
  return {
    v: 1,
    xp,
    level,
    points,
    nodes,
    unlockedPerks,
    storyCleared,
    stats: {
      knockouts: whole(st.knockouts, 0),
      wins: whole(st.wins, 0),
      matches: whole(st.matches, 0),
      bestStage,
    },
  };
}

/** Add XP to the save. Each new level gives one skill point. */
export function addXp(progress: Progress, gained: number): { progress: Progress; summary: XpSummary } {
  const before = sanitizeProgress(progress);
  const g = Math.max(0, Math.round(Number(gained) || 0));
  const after = sanitizeProgress({ ...before, xp: before.xp + g });
  const info = xpProgress(after.xp);
  const levelsGained = Math.max(0, after.level - before.level);
  return {
    progress: after,
    summary: {
      gained: g,
      oldLevel: before.level,
      level: after.level,
      leveledUp: levelsGained > 0,
      levelsGained,
      points: after.points,
      into: info.into,
      need: info.need,
      maxed: info.maxed,
    },
  };
}

/** Refund every spent point. The level, the XP and the stats stay. */
export function resetSpentNodes(progress: Progress): Progress {
  const p = sanitizeProgress(progress);
  return sanitizeProgress({ ...p, nodes: {} });
}

/** Record a finished match or round in the stats. */
export function addStats(
  progress: Progress,
  info: { knockouts: number; won: boolean },
): Progress {
  const p = sanitizeProgress(progress);
  return sanitizeProgress({
    ...p,
    stats: {
      knockouts: p.stats.knockouts + Math.max(0, Math.round(Number(info.knockouts) || 0)),
      wins: p.stats.wins + (info.won ? 1 : 0),
      matches: p.stats.matches + 1,
      bestStage: p.stats.bestStage,
    },
  });
}

/** Mark a story stage as cleared and keep the best stage number. */
export function markStageCleared(progress: Progress, stageIndex: number): Progress {
  const p = sanitizeProgress(progress);
  const st = STAGES[stageIndex];
  if (!st) return p;
  const storyCleared = p.storyCleared.includes(st.id) ? p.storyCleared : [...p.storyCleared, st.id];
  return sanitizeProgress({
    ...p,
    storyCleared,
    stats: { ...p.stats, bestStage: Math.max(p.stats.bestStage, st.num) },
  });
}

export const LEVEL_MAX_POINTS = MAX_SKILL_POINTS;
