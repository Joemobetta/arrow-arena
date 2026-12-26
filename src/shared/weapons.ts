// Weapon definitions. Shared by the server simulation, the client and the tests.
// Every weapon has its own mix of mechanics (speed, rate, range, arc, splash, piercing,
// bounce, spread, charge, burn, knockback, lifesteal, stun, freeze, chain, return).
import {
  ARROW_COOLDOWN_MS,
  ARROW_RADIUS,
  FULL_DRAW_MS,
  MAX_ARROW_RANGE,
  MAX_ARROW_SPEED,
  MAX_DAMAGE,
  MIN_ARROW_RANGE,
  MIN_ARROW_SPEED,
  MIN_DAMAGE,
} from "./constants";

export type WeaponClass =
  | "bow"
  | "melee"
  | "pistol"
  | "rifle"
  | "smg"
  | "shotgun"
  | "sniper"
  | "launcher"
  | "elemental"
  | "thrown";

/** How the projectile looks on screen (drawn in code by src/render/weapons.ts). */
export type WeaponKind =
  | "arrow"
  | "bolt"
  | "bullet"
  | "pellet"
  | "rocket"
  | "grenade"
  | "orb"
  | "flame"
  | "knife"
  | "boomerang"
  | "chakram"
  | "ball"
  | "axe"
  | "spike";

export interface WeaponDef {
  key: string;
  name: string;
  cls: WeaponClass;
  /** Short line shown on the pick card. */
  blurb: string;
  color: string;
  /** 0 = fire while the button is held. More than 0 = hold to charge, release to fire. */
  chargeMs: number;
  /** Time between attacks in ms. */
  cooldownMs: number;
  /** Melee swing arc in radians (0 = not melee). */
  meleeArc: number;
  /** Melee reach in world units (0 = not melee). */
  meleeRange: number;
  kind: WeaponKind;
  /** Projectile speed in world units per second (launch speed for lobbed shots). */
  speed: number;
  /** Projectile travel distance in world units (or fuse range for lobbed shots). */
  range: number;
  /** Damage at full charge (or the only damage for instant weapons). */
  damage: number;
  /** Damage at zero charge for charge weapons. */
  minDamage: number;
  pellets: number;
  /** Total random spread cone in radians. */
  spread: number;
  /** Projectile collision size in world units. */
  radius: number;
  /** Extra foes a projectile passes through. */
  pierce: number;
  /** Wall bounces before the shot dies. */
  bounce: number;
  /** Explosion radius in world units (0 = no explosion). */
  explodeRadius: number;
  /** Damage at the centre of the explosion. */
  splashDamage: number;
  /** Max share of the splash damage the shooter can take from their own explosion. */
  selfDamageCap: number;
  /** Push given to a hit foe, in world units. */
  knockback: number;
  /** Share of damage dealt that heals the attacker. */
  lifesteal: number;
  /** Stun time in ms (target cannot move or attack). */
  stunMs: number;
  /** Freeze (slow) time in ms. */
  freezeMs: number;
  /** Burn damage per second after a hit. */
  burnDps: number;
  /** Burn time in ms. */
  burnMs: number;
  /** Extra foes hit by a chain (lightning). */
  chain: number;
  /** Chain jump distance in world units. */
  chainRange: number;
  /** Downward acceleration for lobbed shots (0 = straight flight). */
  gravity: number;
  /** Fuse time in ms (0 = explodes on the first impact). */
  fuseMs: number;
  /** Sticks to the first thing it hits, then runs its fuse. */
  sticky: boolean;
  /** Flies back to the shooter (boomerang). */
  returnToOwner: boolean;
  /** Bomblets spawned when this shot explodes (cluster launcher). */
  childCount: number;
}

const BASE: WeaponDef = {
  key: "",
  name: "",
  cls: "bow",
  blurb: "",
  color: "#FFD34E",
  chargeMs: 0,
  cooldownMs: 500,
  meleeArc: 0,
  meleeRange: 0,
  kind: "bullet",
  speed: 2000,
  range: 1000,
  damage: 10,
  minDamage: 0,
  pellets: 1,
  spread: 0,
  radius: 6,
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
  returnToOwner: false,
  childCount: 0,
};

function w(key: string, name: string, cls: WeaponClass, color: string, blurb: string, opts: Partial<WeaponDef>): WeaponDef {
  const def: WeaponDef = { ...BASE, key, name, cls, color, blurb, ...opts };
  if (def.chargeMs > 0 && def.minDamage === 0) def.minDamage = Math.round(def.damage * 0.36);
  return def;
}

export const WEAPONS: WeaponDef[] = [
  // ------------------------------------------------------------------ bows and crossbows
  w("recurve", "Recruit Bow", "bow", "#FFD34E", "Hold to draw. Release to loose a fast, true arrow.", {
    kind: "arrow",
    chargeMs: FULL_DRAW_MS,
    cooldownMs: 460,
    speed: MAX_ARROW_SPEED,
    range: MAX_ARROW_RANGE,
    damage: MAX_DAMAGE,
    minDamage: MIN_DAMAGE,
    spread: 0.012,
    radius: ARROW_RADIUS,
  }),
  w("longbow", "Longbow", "bow", "#A6E36B", "Slow draw. A heavy arrow that pierces one foe.", {
    kind: "arrow",
    chargeMs: 1050,
    cooldownMs: 560,
    speed: 2500,
    range: 1900,
    damage: 46,
    minDamage: 15,
    pierce: 1,
    spread: 0.008,
    radius: 6,
  }),
  w("twinbow", "Twin Bow", "bow", "#FF9E7A", "Loose two arrows in a fan.", {
    kind: "arrow",
    chargeMs: 700,
    cooldownMs: 560,
    speed: 2100,
    range: 1400,
    damage: 21,
    minDamage: 8,
    pellets: 2,
    spread: 0.16,
    radius: 6,
  }),
  w("crossbow", "Crossbow", "bow", "#7FD8F5", "Instant bolt that punches through one foe.", {
    kind: "bolt",
    cooldownMs: 540,
    speed: 2600,
    range: 1650,
    damage: 19,
    pierce: 1,
    radius: 6,
  }),
  w("repeater", "Repeating Crossbow", "bow", "#C9AEFF", "Fast little bolts. Hold to keep firing.", {
    kind: "bolt",
    cooldownMs: 250,
    speed: 2300,
    range: 1300,
    damage: 11,
    spread: 0.05,
    radius: 5,
  }),

  // ------------------------------------------------------------------ melee
  w("shortsword", "Wooden Sword", "melee", "#F0D393", "A quick swing in a wide arc.", {
    kind: "knife",
    cooldownMs: 460,
    damage: 6,
    meleeArc: 1.8,
    meleeRange: 88,
  }),
  w("broadsword", "Broadsword", "melee", "#E6F0F7", "A heavy arc that knocks foes back.", {
    kind: "knife",
    cooldownMs: 700,
    damage: 9,
    meleeArc: 2.2,
    meleeRange: 100,
    knockback: 140,
  }),
  w("daggers", "Twin Daggers", "melee", "#FF9E7A", "Very fast stabs. Heals a little on hit.", {
    kind: "knife",
    cooldownMs: 205,
    damage: 3,
    meleeArc: 1.3,
    meleeRange: 76,
    lifesteal: 0.12,
  }),
  w("spear", "Spear", "melee", "#A6E36B", "A long, narrow thrust that hits every foe in line.", {
    kind: "knife",
    cooldownMs: 640,
    damage: 7,
    meleeArc: 0.45,
    meleeRange: 168,
    pierce: 99,
  }),
  w("battleaxe", "Battle Axe", "melee", "#FFD34E", "A broad chop with a strong knockback.", {
    kind: "knife",
    cooldownMs: 760,
    damage: 9,
    meleeArc: 1.7,
    meleeRange: 96,
    knockback: 220,
  }),
  w("warhammer", "War Hammer", "melee", "#C9AEFF", "Slow slam. Stuns the foe and throws them back.", {
    kind: "knife",
    cooldownMs: 980,
    damage: 14,
    meleeArc: 1.5,
    meleeRange: 92,
    knockback: 260,
    stunMs: 700,
  }),
  w("katana", "Katana", "melee", "#FFD8E8", "Fast, clean cuts that heal a little.", {
    kind: "knife",
    cooldownMs: 360,
    damage: 4,
    meleeArc: 1.7,
    meleeRange: 100,
    lifesteal: 0.12,
  }),
  w("scythe", "Scythe", "melee", "#F5A6E3", "A huge sweep that drains life from every foe it hits.", {
    kind: "knife",
    cooldownMs: 700,
    damage: 8,
    meleeArc: 2.7,
    meleeRange: 118,
    lifesteal: 0.2,
  }),

  // ------------------------------------------------------------------ pistols
  w("peashooter", "Pea Pistol", "pistol", "#A6E36B", "A light, quick pistol with a small spread.", {
    kind: "bullet",
    cooldownMs: 230,
    speed: 1950,
    range: 820,
    damage: 13,
    spread: 0.04,
    radius: 5,
  }),
  w("twinpistols", "Twin Pistols", "pistol", "#FFD34E", "Each shot throws two bullets in a small fan.", {
    kind: "bullet",
    cooldownMs: 300,
    speed: 1950,
    range: 780,
    damage: 8,
    pellets: 2,
    spread: 0.11,
    radius: 5,
  }),
  w("handcannon", "Hand Cannon", "pistol", "#FF7A5C", "A slow, loud shot with a heavy kick.", {
    kind: "bullet",
    cooldownMs: 620,
    speed: 2150,
    range: 1000,
    damage: 27,
    spread: 0.02,
    radius: 7,
    knockback: 120,
    selfDamageCap: 0,
  }),

  // ------------------------------------------------------------------ rifles
  w("assault", "Assault Rifle", "rifle", "#7FD8F5", "A steady stream of bullets with a light spread.", {
    kind: "bullet",
    cooldownMs: 115,
    speed: 2350,
    range: 950,
    damage: 9,
    spread: 0.055,
    radius: 5,
  }),
  w("carbine", "Burst Carbine", "rifle", "#FFD34E", "Each pull fires a tight group of three bullets.", {
    kind: "bullet",
    cooldownMs: 360,
    speed: 2400,
    range: 1000,
    damage: 9,
    pellets: 3,
    spread: 0.035,
    radius: 5,
  }),
  w("battlerifle", "Battle Rifle", "rifle", "#FFA47D", "Slow, strong shots that pierce one foe.", {
    kind: "bullet",
    cooldownMs: 300,
    speed: 2500,
    range: 1200,
    damage: 17,
    pierce: 1,
    spread: 0.02,
    radius: 6,
  }),

  // ------------------------------------------------------------------ SMGs
  w("beesmg", "Bee SMG", "smg", "#FFE066", "A buzzing hose of tiny bullets. Loose spread.", {
    kind: "bullet",
    cooldownMs: 82,
    speed: 2050,
    range: 680,
    damage: 7,
    spread: 0.1,
    radius: 4,
  }),
  w("popsmg", "Pop SMG", "smg", "#F5A6E3", "A tight little SMG that heals a sliver on hit.", {
    kind: "bullet",
    cooldownMs: 98,
    speed: 2150,
    range: 740,
    damage: 8,
    spread: 0.075,
    lifesteal: 0.05,
    radius: 4,
  }),

  // ------------------------------------------------------------------ shotguns
  w("scatter", "Scatter Shotgun", "shotgun", "#FFD34E", "A wide spray of pellets. Strong up close.", {
    kind: "pellet",
    cooldownMs: 720,
    speed: 1850,
    range: 520,
    damage: 7,
    pellets: 6,
    spread: 0.3,
    radius: 5,
    knockback: 100,
  }),
  w("doublebarrel", "Double Barrel", "shotgun", "#FF9E7A", "A huge blast of pellets with a big kick.", {
    kind: "pellet",
    cooldownMs: 1020,
    speed: 1900,
    range: 540,
    damage: 9,
    pellets: 9,
    spread: 0.36,
    radius: 5,
    knockback: 200,
  }),
  w("dragonbreath", "Dragon Breath", "shotgun", "#FF7A3D", "A short cone of fire that sets foes burning.", {
    kind: "pellet",
    cooldownMs: 780,
    speed: 1650,
    range: 440,
    damage: 4,
    pellets: 5,
    spread: 0.28,
    burnDps: 3,
    burnMs: 1200,
    radius: 6,
  }),

  // ------------------------------------------------------------------ snipers
  w("hunting", "Hunting Rifle", "sniper", "#A6E36B", "A very fast shot that pierces one foe.", {
    kind: "bullet",
    cooldownMs: 1100,
    speed: 3400,
    range: 1900,
    damage: 33,
    pierce: 1,
    radius: 6,
  }),
  w("railgun", "Railgun", "sniper", "#7FD8F5", "A blinding line shot that pierces every foe in line.", {
    kind: "bolt",
    cooldownMs: 1550,
    speed: 4400,
    range: 2300,
    damage: 43,
    pierce: 99,
    radius: 6,
  }),
  w("bubblesniper", "Bubble Sniper", "sniper", "#9FE8FF", "A long shot that freezes the foe and slows them.", {
    kind: "orb",
    cooldownMs: 980,
    speed: 3100,
    range: 1700,
    damage: 25,
    pierce: 1,
    freezeMs: 900,
    radius: 8,
  }),

  // ------------------------------------------------------------------ launchers
  w("bazooka", "Bazooka", "launcher", "#FF7A5C", "A rocket that bursts on impact. Mind the splash.", {
    kind: "rocket",
    cooldownMs: 1300,
    speed: 1000,
    range: 1200,
    damage: 26,
    radius: 10,
    explodeRadius: 105,
    splashDamage: 48,
    selfDamageCap: 0.4,
    knockback: 160,
  }),
  w("grenadelauncher", "Grenade Launcher", "launcher", "#A6E36B", "Lobs a grenade that bounces, then bursts.", {
    kind: "grenade",
    cooldownMs: 1100,
    speed: 900,
    range: 1500,
    damage: 16,
    radius: 8,
    gravity: 900,
    fuseMs: 900,
    bounce: 2,
    explodeRadius: 105,
    splashDamage: 60,
    selfDamageCap: 0.4,
    knockback: 180,
  }),
  w("cluster", "Cluster Launcher", "launcher", "#FFD34E", "A shell that bursts into four small bombs.", {
    kind: "rocket",
    cooldownMs: 1500,
    speed: 950,
    range: 1250,
    damage: 16,
    radius: 10,
    explodeRadius: 90,
    splashDamage: 46,
    selfDamageCap: 0.3,
    knockback: 80,
    childCount: 4,
  }),
  w("stickybomb", "Sticky Bomber", "launcher", "#F5A6E3", "Sticks to what it hits, then blows up.", {
    kind: "grenade",
    cooldownMs: 1300,
    speed: 1700,
    range: 1300,
    damage: 12,
    radius: 8,
    fuseMs: 700,
    sticky: true,
    explodeRadius: 100,
    splashDamage: 62,
    selfDamageCap: 0.4,
    knockback: 180,
  }),
  w("mortar", "Mortar", "launcher", "#C9AEFF", "A high lob with a big blast. Slow to reload.", {
    kind: "grenade",
    cooldownMs: 1700,
    speed: 760,
    range: 1900,
    damage: 10,
    radius: 10,
    gravity: 1300,
    fuseMs: 1450,
    explodeRadius: 130,
    splashDamage: 70,
    selfDamageCap: 0.25,
    knockback: 200,
  }),

  // ------------------------------------------------------------------ elemental
  w("flamethrower", "Flamethrower", "elemental", "#FF7A3D", "A short jet of flame that burns foes over time.", {
    kind: "flame",
    cooldownMs: 70,
    speed: 980,
    range: 350,
    damage: 4,
    spread: 0.18,
    radius: 16,
    pierce: 99,
    burnDps: 5,
    burnMs: 1500,
  }),
  w("frostwand", "Frost Wand", "elemental", "#9FE8FF", "A frosty shot that slows the foe for a while.", {
    kind: "orb",
    cooldownMs: 360,
    speed: 1850,
    range: 1000,
    damage: 11,
    freezeMs: 1500,
    radius: 8,
  }),
  w("frostorb", "Frost Orb", "elemental", "#7FD8F5", "A slow orb that bursts and freezes all it splashes.", {
    kind: "orb",
    cooldownMs: 900,
    speed: 800,
    range: 1100,
    damage: 22,
    radius: 10,
    explodeRadius: 105,
    splashDamage: 34,
    freezeMs: 1300,
    selfDamageCap: 0.15,
  }),
  w("lightningrod", "Lightning Rod", "elemental", "#FFE066", "A bolt that jumps to two more foes.", {
    kind: "bolt",
    cooldownMs: 640,
    speed: 2700,
    range: 1300,
    damage: 17,
    chain: 2,
    chainRange: 230,
    radius: 6,
  }),
  w("stormstaff", "Storm Staff", "elemental", "#C9AEFF", "A storm orb that chains to three foes and stuns.", {
    kind: "orb",
    cooldownMs: 950,
    speed: 2500,
    range: 1400,
    damage: 21,
    chain: 3,
    chainRange: 260,
    stunMs: 250,
    radius: 8,
  }),

  // ------------------------------------------------------------------ thrown
  w("knives", "Throwing Knives", "thrown", "#E6F0F7", "Fast knives that pierce one foe.", {
    kind: "knife",
    cooldownMs: 260,
    speed: 2500,
    range: 760,
    damage: 11,
    pierce: 1,
    spread: 0.02,
    radius: 5,
  }),
  w("boomerang", "Boomerang", "thrown", "#F0A05A", "Flies out, then comes back. Hits on both paths.", {
    kind: "boomerang",
    cooldownMs: 900,
    speed: 1250,
    range: 640,
    damage: 27,
    pierce: 99,
    radius: 9,
    returnToOwner: true,
  }),
  w("chakram", "Chakram", "thrown", "#FFD34E", "A spinning ring that pierces three foes and bounces twice.", {
    kind: "chakram",
    cooldownMs: 600,
    speed: 1750,
    range: 820,
    damage: 17,
    pierce: 3,
    bounce: 2,
    radius: 9,
  }),
  w("bouncyball", "Bouncy Ball", "thrown", "#FF9EC4", "Bounces off walls four times before it pops.", {
    kind: "ball",
    cooldownMs: 520,
    speed: 1500,
    range: 1400,
    damage: 20,
    bounce: 4,
    radius: 9,
  }),
  w("throwingaxe", "Throwing Axe", "thrown", "#A6E36B", "A heavy axe that pierces one foe and knocks them back.", {
    kind: "axe",
    cooldownMs: 800,
    speed: 1750,
    range: 800,
    damage: 29,
    pierce: 1,
    knockback: 160,
    radius: 8,
  }),
  w("spikebomb", "Spike Bomb", "thrown", "#C9AEFF", "Lobs a spiky bomb that bursts after a short fuse.", {
    kind: "grenade",
    cooldownMs: 850,
    speed: 920,
    range: 1400,
    damage: 14,
    radius: 8,
    gravity: 800,
    fuseMs: 1000,
    explodeRadius: 95,
    splashDamage: 58,
    selfDamageCap: 0.4,
    knockback: 220,
  }),
  w("shuriken", "Storm Shuriken", "thrown", "#7FD8F5", "Each throw fans out three spinning blades.", {
    kind: "knife",
    cooldownMs: 340,
    speed: 2200,
    range: 720,
    damage: 6,
    pellets: 3,
    spread: 0.18,
    radius: 5,
  }),
];

export const WEAPON_COUNT = WEAPONS.length;

export const WEAPON_CLASSES: Array<{ key: WeaponClass; name: string; blurb: string }> = [
  { key: "bow", name: "Bows", blurb: "Charge up and loose fast arrows and bolts." },
  { key: "melee", name: "Melee", blurb: "Swing arcs with reach. Get close to hit." },
  { key: "pistol", name: "Pistols", blurb: "Quick sidearms with a small kick." },
  { key: "rifle", name: "Rifles", blurb: "Steady mid-range fire." },
  { key: "smg", name: "SMGs", blurb: "Spray lots of light bullets." },
  { key: "shotgun", name: "Shotguns", blurb: "Big bursts of pellets up close." },
  { key: "sniper", name: "Snipers", blurb: "Long, hard-hitting single shots." },
  { key: "launcher", name: "Launchers", blurb: "Rockets, grenades and splash damage." },
  { key: "elemental", name: "Elemental", blurb: "Burn, freeze, chain and stun." },
  { key: "thrown", name: "Thrown", blurb: "Knives, boomerangs, chakrams and bombs." },
];

export const DEFAULT_WEAPON = "recurve";

/** Accept a weapon index or key and return a valid index. Bad input falls back to DEFAULT_WEAPON. */
export function wrapWeapon(raw: unknown): number {
  if (typeof raw === "string") {
    const s = raw.toLowerCase();
    const byKey = WEAPONS.findIndex((wp) => wp.key === s);
    if (byKey >= 0) return byKey;
    const n = Number(s);
    if (!Number.isFinite(n)) return Math.max(0, WEAPONS.findIndex((wp) => wp.key === DEFAULT_WEAPON));
    raw = n;
  }
  const n = Number(raw);
  if (!Number.isFinite(n)) return Math.max(0, WEAPONS.findIndex((wp) => wp.key === DEFAULT_WEAPON));
  return ((Math.floor(n) % WEAPON_COUNT) + WEAPON_COUNT) % WEAPON_COUNT;
}

export function weaponOf(index: number): WeaponDef {
  return WEAPONS[wrapWeapon(index)];
}

export function weaponIndex(key: string): number {
  const i = WEAPONS.findIndex((wp) => wp.key === key);
  return i >= 0 ? i : 0;
}

export function isMelee(wp: WeaponDef): boolean {
  return wp.meleeRange > 0;
}

export function isCharge(wp: WeaponDef): boolean {
  return wp.chargeMs > 0;
}

/** Text tags for the pick cards, based on the real mechanics of the weapon. */
export function weaponTags(wp: WeaponDef): string[] {
  const tags: string[] = [];
  if (wp.chargeMs > 0) tags.push("Charge");
  if (wp.kind === "flame") tags.push("Stream");
  if (wp.cooldownMs <= 260 && !isMelee(wp) && wp.kind !== "flame") tags.push("Rapid fire");
  if (isMelee(wp)) tags.push("Melee arc");
  if (wp.pellets > 1) tags.push(`${wp.pellets} shots`);
  if (wp.spread >= 0.1 && wp.pellets === 1) tags.push("Loose spread");
  if (wp.pierce > 0 && !isMelee(wp)) tags.push(wp.pierce > 3 ? "Pierces all" : wp.pierce === 1 ? "Pierces 1" : `Pierces ${wp.pierce}`);
  if (wp.bounce > 0) tags.push(`Bounces ${wp.bounce}`);
  if (wp.explodeRadius > 0) tags.push("Splash");
  if (wp.selfDamageCap > 0) tags.push("Self-splash");
  if (wp.gravity > 0) tags.push("Lob");
  if (wp.fuseMs > 0) tags.push("Fuse");
  if (wp.sticky) tags.push("Sticks");
  if (wp.returnToOwner) tags.push("Returns");
  if (wp.childCount > 0) tags.push("Cluster");
  if (wp.chain > 0) tags.push(`Chains ${wp.chain}`);
  if (wp.burnDps > 0) tags.push("Burn");
  if (wp.freezeMs > 0) tags.push("Freeze");
  if (wp.stunMs > 0) tags.push("Stun");
  if (wp.knockback > 0) tags.push("Knockback");
  if (wp.lifesteal > 0) tags.push("Lifesteal");
  return tags;
}

/** Damage shown on cards: "34", "6 x 6 pellets", "42 + splash". */
export function weaponDamageLabel(wp: WeaponDef): string {
  let s = String(wp.damage);
  if (wp.pellets > 1) s = `${wp.damage} x ${wp.pellets}`;
  if (wp.splashDamage > 0) s += wp.damage > 0 ? ` + ${wp.splashDamage}` : ` ${wp.splashDamage}`;
  return s;
}

/** Nominal attacks (or swings) per second, including charge time. */
export function weaponRate(wp: WeaponDef): number {
  const ms = wp.cooldownMs + (wp.chargeMs > 0 ? wp.chargeMs : 0);
  return 1000 / Math.max(1, ms);
}

export function weaponRateLabel(wp: WeaponDef): string {
  const r = weaponRate(wp);
  return `${r >= 2 ? r.toFixed(1) : r.toFixed(1)}/s`;
}

/** Reach as a rough word and the distance in world units. */
export function weaponRangeWord(wp: WeaponDef): string {
  const r = isMelee(wp) ? wp.meleeRange : wp.range;
  if (isMelee(wp)) return "Melee";
  if (r <= 520) return "Close";
  if (r <= 950) return "Mid";
  if (r <= 1500) return "Long";
  return "Very long";
}
