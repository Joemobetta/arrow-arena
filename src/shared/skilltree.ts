// Skill tree: four short branches. Each level gives one skill point.
// The client sends the spent node ranks with its join request. The server cleans them (sanitizeNodes)
// and the simulation applies the bonuses to that fighter only. Bots never get nodes, so bots keep
// their baseline numbers.

export type BranchKey = "offense" | "mobility" | "survival" | "utility";

export interface SkillNodeDef {
  id: string;
  branch: BranchKey;
  name: string;
  /** One short line of what the node does. */
  blurb: string;
  /** The numbers on the card. */
  effect: string;
  maxRank: number;
  /** A node that needs at least `rank` points first (always in the same branch). */
  requires: { id: string; rank: number } | null;
  color: string;
}

export interface BranchDef {
  key: BranchKey;
  name: string;
  blurb: string;
  color: string;
}

export const BRANCHES: BranchDef[] = [
  { key: "offense", name: "Offense", blurb: "More damage and faster attacks.", color: "#FF7A5C" },
  { key: "mobility", name: "Mobility", blurb: "Move faster, dash sooner, come back faster.", color: "#7FD8F5" },
  { key: "survival", name: "Survivability", blurb: "More health, stronger heals and shields.", color: "#A6E36B" },
  { key: "utility", name: "Utility", blurb: "Stronger pick-ups, longer buffs, more XP.", color: "#FFD34E" },
];

/** Every node, in branch order. A node can only require a node that comes before it. */
export const SKILL_NODES: SkillNodeDef[] = [
  // ---- Offense
  {
    id: "sharp",
    branch: "offense",
    name: "Sharpened Tips",
    blurb: "All your shots and swings hit harder.",
    effect: "+6% damage per rank",
    maxRank: 3,
    requires: null,
    color: "#FF7A5C",
  },
  {
    id: "quick",
    branch: "offense",
    name: "Quick Hands",
    blurb: "Weapons come back sooner after each attack.",
    effect: "-7% attack cooldown per rank",
    maxRank: 2,
    requires: { id: "sharp", rank: 1 },
    color: "#FF9E7A",
  },
  {
    id: "draw",
    branch: "offense",
    name: "Steady Draw",
    blurb: "Charge bows reach full draw sooner.",
    effect: "-12% draw time per rank",
    maxRank: 2,
    requires: { id: "quick", rank: 1 },
    color: "#FFC06B",
  },
  {
    id: "heavy",
    branch: "offense",
    name: "Heavy Hitter",
    blurb: "Melee swings and explosions hit harder.",
    effect: "+12% melee and blast damage per rank",
    maxRank: 2,
    requires: { id: "draw", rank: 1 },
    color: "#E2483C",
  },
  // ---- Mobility
  {
    id: "fleet",
    branch: "mobility",
    name: "Light Feet",
    blurb: "You move faster.",
    effect: "+5% move speed per rank",
    maxRank: 3,
    requires: null,
    color: "#7FD8F5",
  },
  {
    id: "dash",
    branch: "mobility",
    name: "Swift Dash",
    blurb: "Dash recharges sooner. Other skills are unchanged.",
    effect: "-12% Dash cooldown per rank",
    maxRank: 2,
    requires: { id: "fleet", rank: 1 },
    color: "#5FC9F0",
  },
  {
    id: "revive",
    branch: "mobility",
    name: "Quick Recovery",
    blurb: "You respawn sooner after a knockout.",
    effect: "-12% respawn time per rank",
    maxRank: 2,
    requires: { id: "fleet", rank: 2 },
    color: "#8FE3B0",
  },
  {
    id: "guard",
    branch: "mobility",
    name: "Ready Guard",
    blurb: "Your spawn protection lasts longer.",
    effect: "+0.4 s spawn protection per rank",
    maxRank: 2,
    requires: { id: "revive", rank: 1 },
    color: "#B6E8FF",
  },
  // ---- Survivability
  {
    id: "tough",
    branch: "survival",
    name: "Thick Skin",
    blurb: "You start with more HP.",
    effect: "+8 max HP per rank",
    maxRank: 3,
    requires: null,
    color: "#A6E36B",
  },
  {
    id: "mend",
    branch: "survival",
    name: "Better Mend",
    blurb: "The Mend skill heals more.",
    effect: "+15% Mend healing per rank",
    maxRank: 2,
    requires: { id: "tough", rank: 1 },
    color: "#F5A6E3",
  },
  {
    id: "bubble",
    branch: "survival",
    name: "Sturdy Bubble",
    blurb: "The Bubble Shield skill soaks more damage.",
    effect: "+12% Bubble Shield points per rank",
    maxRank: 2,
    requires: { id: "tough", rank: 2 },
    color: "#7FCB55",
  },
  // ---- Utility
  {
    id: "greed",
    branch: "utility",
    name: "Strong Pick-ups",
    blurb: "Power-up buffs, health packs and the Guard Bubble are stronger.",
    effect: "+10% pick-up strength per rank",
    maxRank: 2,
    requires: null,
    color: "#FFD34E",
  },
  {
    id: "linger",
    branch: "utility",
    name: "Long Buffs",
    blurb: "Power-up buffs and the Guard Bubble last longer.",
    effect: "+15% buff time per rank",
    maxRank: 2,
    requires: { id: "greed", rank: 1 },
    color: "#FFE38A",
  },
  {
    id: "scholar",
    branch: "utility",
    name: "Fast Learner",
    blurb: "You earn more XP from every match and stage.",
    effect: "+10% XP gain per rank",
    maxRank: 2,
    requires: { id: "greed", rank: 1 },
    color: "#FFB93D",
  },
];

export const SKILL_NODE_COUNT = SKILL_NODES.length;
/** Total skill points a level 20 player has earned (1 per level from 2 to 20). */
export const MAX_SKILL_POINTS = 19;

export type NodeRanks = Record<string, number>;

export function nodeById(id: string): SkillNodeDef | null {
  return SKILL_NODES.find((n) => n.id === id) ?? null;
}

export function branchNodes(branch: BranchKey): SkillNodeDef[] {
  return SKILL_NODES.filter((n) => n.branch === branch);
}

/** The numbers the simulation reads for one fighter. All 1 (and 0 for the added values) = no nodes. */
export interface SkillBonuses {
  /** Multiplier on shot and swing damage. */
  damage: number;
  /** Multiplier on attack cooldown (smaller is faster). */
  cooldown: number;
  /** Multiplier on charge draw time (smaller is faster). */
  draw: number;
  /** Multiplier on melee and explosion damage. */
  heavy: number;
  /** Multiplier on move speed. */
  speed: number;
  /** Multiplier on the Dash skill cooldown. */
  dashCooldown: number;
  /** Multiplier on respawn time. */
  respawn: number;
  /** Extra spawn protection in ms. */
  protectMs: number;
  /** Extra max HP. */
  hp: number;
  /** Multiplier on Mend healing. */
  healPower: number;
  /** Multiplier on Bubble Shield points. */
  shieldPower: number;
  /** Multiplier on pick-up strength (buffs, Guard Bubble, health packs). */
  pickup: number;
  /** Multiplier on buff time. */
  buffMs: number;
  /** Multiplier on XP gain (used by the save, not the simulation). */
  xp: number;
}

export const EMPTY_BONUS: SkillBonuses = {
  damage: 1,
  cooldown: 1,
  draw: 1,
  heavy: 1,
  speed: 1,
  dashCooldown: 1,
  respawn: 1,
  protectMs: 0,
  hp: 0,
  healPower: 1,
  shieldPower: 1,
  pickup: 1,
  buffMs: 1,
  xp: 1,
};

/** Turn cleaned node ranks into the real numbers the simulation uses. */
export function skillBonusesFor(ranks: NodeRanks | null | undefined): SkillBonuses {
  const r = (id: string): number => {
    const n = Number(ranks?.[id]);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  };
  return {
    damage: 1 + 0.06 * r("sharp"),
    cooldown: 1 - 0.07 * r("quick"),
    draw: 1 - 0.12 * r("draw"),
    heavy: 1 + 0.12 * r("heavy"),
    speed: 1 + 0.05 * r("fleet"),
    dashCooldown: 1 - 0.12 * r("dash"),
    respawn: 1 - 0.12 * r("revive"),
    protectMs: 400 * r("guard"),
    hp: 8 * r("tough"),
    healPower: 1 + 0.15 * r("mend"),
    shieldPower: 1 + 0.12 * r("bubble"),
    pickup: 1 + 0.1 * r("greed"),
    buffMs: 1 + 0.15 * r("linger"),
    xp: 1 + 0.1 * r("scholar"),
  };
}

/** Points spent on the tree (sum of all node ranks). */
export function spentPoints(ranks: NodeRanks | null | undefined): number {
  let sum = 0;
  for (const n of SKILL_NODES) {
    const v = Number(ranks?.[n.id]);
    if (Number.isFinite(v) && v > 0) sum += Math.min(n.maxRank, Math.floor(v));
  }
  return sum;
}

/** Points spent in one branch. */
export function spentInBranch(ranks: NodeRanks | null | undefined, branch: BranchKey): number {
  let sum = 0;
  for (const n of branchNodes(branch)) {
    const v = Number(ranks?.[n.id]);
    if (Number.isFinite(v) && v > 0) sum += Math.min(n.maxRank, Math.floor(v));
  }
  return sum;
}

export function nodeRank(ranks: NodeRanks | null | undefined, id: string): number {
  const n = nodeById(id);
  if (!n) return 0;
  const v = Number(ranks?.[id]);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(n.maxRank, Math.floor(v));
}

/** True when the requirement of a node is met by the current ranks. */
export function requirementMet(node: SkillNodeDef, ranks: NodeRanks | null | undefined): boolean {
  if (!node.requires) return true;
  return nodeRank(ranks, node.requires.id) >= node.requires.rank;
}

/** Can the next rank of this node be bought with `available` unspent points? */
export function canBuyNode(id: string, ranks: NodeRanks | null | undefined, available: number): boolean {
  const n = nodeById(id);
  if (!n) return false;
  if (!(available > 0)) return false;
  if (nodeRank(ranks, id) >= n.maxRank) return false;
  return requirementMet(n, ranks);
}

/**
 * Clean any client input into valid node ranks. Accepts an object of id -> rank or a list of ids
 * (each entry adds one rank). Ranks are clamped to the node maximum, a node without its
 * requirement is dropped, and the total spent never passes `maxPoints` (or MAX_SKILL_POINTS).
 */
export function sanitizeNodes(raw: unknown, maxPoints: number = MAX_SKILL_POINTS): NodeRanks {
  const limit = Math.max(0, Math.min(MAX_SKILL_POINTS, Math.floor(Number(maxPoints) || 0)));
  const list = Array.isArray(raw) ? raw : null;
  const src = !list && raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const out: NodeRanks = {};
  let left = limit;
  for (const n of SKILL_NODES) {
    if (left <= 0) break;
    let want = 0;
    if (list) {
      for (const item of list) if (typeof item === "string" && item === n.id) want++;
    } else if (src && n.id in src) {
      const v = Number(src[n.id]);
      want = Number.isFinite(v) ? Math.floor(v) : 0;
    }
    if (want <= 0) continue;
    want = Math.min(n.maxRank, want);
    if (!requirementMet(n, out)) continue;
    want = Math.min(want, left);
    if (want <= 0) continue;
    out[n.id] = want;
    left -= want;
  }
  return out;
}
