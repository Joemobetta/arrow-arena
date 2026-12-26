// Active skill definitions (one per player, on its own button with a cooldown).
// Shared by the server simulation, the client and the tests.

export type SkillKey = "dash" | "shield" | "reflect" | "heal" | "turret";

export interface SkillDef {
  key: SkillKey;
  name: string;
  /** Short line shown on the pick card and the HUD. */
  blurb: string;
  /** Two or three word name for the touch button. */
  short: string;
  color: string;
  cooldownMs: number;
  /** Dash: speed (world units/s) and time (ms). */
  dashSpeed: number;
  dashMs: number;
  /** Invulnerable time in ms (dash i-frames). */
  invulnMs: number;
  /** Shield: soak points and time. */
  shieldHp: number;
  shieldMs: number;
  /** Reflect window in ms. */
  reflectMs: number;
  /** Instant heal amount. */
  heal: number;
  /** Sentry: life, shot cooldown, range and damage. */
  turretMs: number;
  turretCooldownMs: number;
  turretRange: number;
  turretDamage: number;
}

function s(
  key: SkillKey,
  name: string,
  short: string,
  color: string,
  blurb: string,
  cooldownMs: number,
  opts: Partial<SkillDef>,
): SkillDef {
  return {
    key,
    name,
    short,
    color,
    blurb,
    cooldownMs,
    dashSpeed: 0,
    dashMs: 0,
    invulnMs: 0,
    shieldHp: 0,
    shieldMs: 0,
    reflectMs: 0,
    heal: 0,
    turretMs: 0,
    turretCooldownMs: 0,
    turretRange: 0,
    turretDamage: 0,
    ...opts,
  };
}

export const SKILLS: SkillDef[] = [
  s("dash", "Dash", "Dash", "#7FD8F5", "Dart forward. You cannot be hurt for a moment.", 4500, {
    dashSpeed: 950,
    dashMs: 170,
    invulnMs: 280,
  }),
  s("shield", "Bubble Shield", "Shield", "#A6E36B", "A bubble soaks 60 damage for 4 seconds.", 12000, {
    shieldHp: 60,
    shieldMs: 4000,
  }),
  s("reflect", "Reflect", "Reflect", "#FFD34E", "Shots that hit you fly back at the shooter.", 14000, {
    reflectMs: 1500,
  }),
  s("heal", "Mend", "Mend", "#F5A6E3", "Heal 45 HP right away.", 15000, {
    heal: 45,
  }),
  s("turret", "Sentry", "Sentry", "#FFA47D", "Drop a small sentry that shoots foes for 6 seconds.", 16000, {
    turretMs: 6000,
    turretCooldownMs: 460,
    turretRange: 540,
    turretDamage: 9,
  }),
];

export const SKILL_COUNT = SKILLS.length;

/** Accept a skill index or key and return a valid index. Bad input falls back to Dash. */
export function wrapSkill(raw: unknown): number {
  if (typeof raw === "string") {
    const st = raw.toLowerCase();
    const byKey = SKILLS.findIndex((sk) => sk.key === st);
    if (byKey >= 0) return byKey;
    const n = Number(st);
    if (!Number.isFinite(n)) return 0;
    raw = n;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return ((Math.floor(n) % SKILL_COUNT) + SKILL_COUNT) % SKILL_COUNT;
}

export function skillOf(index: number): SkillDef {
  return SKILLS[wrapSkill(index)];
}
