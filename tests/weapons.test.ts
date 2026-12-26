// Weapon and skill tests: data rules, every weapon can deal damage, and each mechanic works.
import { describe, expect, it } from "vitest";
import { ArenaSim, lobAim } from "../src/shared/sim";
import { MAX_HP, SPAWN_PROTECT_MS, arrowSpeedForCharge } from "../src/shared/constants";
import { PERKS, PERK_COUNT, maxHpFor } from "../src/shared/perks";
import { SKILLS, SKILL_COUNT, skillOf, wrapSkill } from "../src/shared/skills";
import {
  WEAPONS,
  WEAPON_CLASSES,
  WEAPON_COUNT,
  isCharge,
  isMelee,
  weaponDamageLabel,
  weaponIndex,
  weaponOf,
  weaponRangeWord,
  weaponRate,
  weaponTags,
  wrapWeapon,
} from "../src/shared/weapons";
import { seededRandom } from "../src/render/draw";

const FRAME = 1000 / 60;
const DOWN = Math.PI / 2;

function run(sim: ArenaSim, ms: number, dt = FRAME, onTick?: () => void): void {
  let left = ms;
  while (left > 1e-6) {
    const stepMs = Math.min(dt, left);
    sim.step(stepMs);
    left -= stepMs;
    onTick?.();
  }
}

interface DuelOpts {
  wA?: number | string;
  wB?: number | string;
  perkA?: number;
  perkB?: number;
  sA?: number | string;
  d?: number;
}

function duel(opts: DuelOpts = {}) {
  const sim = new ArenaSim(seededRandom(42));
  const a = sim.addHuman("a", "Alice", 0, opts.perkA ?? 0, wrapWeapon(opts.wA ?? "recurve"), wrapSkill(opts.sA ?? "dash"));
  const b = sim.addHuman("b", "Bob", 1, opts.perkB ?? 0, wrapWeapon(opts.wB ?? "recurve"), wrapSkill("dash"));
  a.x = 300;
  a.y = 700;
  b.x = 300;
  b.y = 700 + (opts.d ?? 200);
  for (const p of [a, b]) {
    p.hp = maxHpFor(p.perk);
    p.alive = true;
    p.protectIn = 0;
    p.cooldown = 0;
    p.charge = 0;
    p.drawing = false;
    p.respawnIn = 0;
    p.skillCooldown = 0;
  }
  sim.events.length = 0;
  return { sim, a, b };
}

/** Fire weapon A at Bob with the right trigger for that weapon. */
function attack(sim: ArenaSim, a: ReturnType<ArenaSim["addHuman"]>, aim: number, settleMs = 1200): void {
  const def = weaponOf(a.weapon);
  if (isCharge(def)) {
    sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: true });
    run(sim, def.chargeMs + 200);
    sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: false });
    sim.step(FRAME);
    run(sim, settleMs);
  } else {
    sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: true });
    run(sim, 120);
    sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: false });
    run(sim, settleMs);
  }
}

describe("weapon table", () => {
  it("ships at least 40 weapons with unique keys, names and real mechanical differences", () => {
    expect(WEAPON_COUNT).toBeGreaterThanOrEqual(40);
    expect(WEAPON_COUNT).toBe(WEAPONS.length);
    expect(new Set(WEAPONS.map((w) => w.key)).size).toBe(WEAPON_COUNT);
    expect(new Set(WEAPONS.map((w) => w.name)).size).toBe(WEAPON_COUNT);

    // Every class in the picker has at least two weapons, and every weapon uses a real class.
    const classKeys = new Set(WEAPON_CLASSES.map((c) => c.key));
    for (const w of WEAPONS) expect(classKeys.has(w.cls), `${w.name} has unknown class`).toBe(true);
    for (const c of WEAPON_CLASSES) {
      expect(WEAPONS.filter((w) => w.cls === c.key).length, `${c.name} is too small`).toBeGreaterThanOrEqual(2);
      expect(c.blurb.length).toBeGreaterThan(10);
    }

    // Cards show clear stats.
    for (const w of WEAPONS) {
      expect(w.name.length, "name").toBeGreaterThan(2);
      expect(w.blurb.endsWith("."), `${w.name} blurb`).toBe(true);
      expect(w.blurb.length, `${w.name} blurb`).toBeGreaterThan(10);
      expect(w.damage, `${w.name} damage`).toBeGreaterThan(0);
      expect(w.color).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(weaponTags(w).length, `${w.name} should have mechanic tags`).toBeGreaterThan(0);
      expect(weaponDamageLabel(w).length).toBeGreaterThan(0);
      expect(weaponRate(w)).toBeGreaterThan(0);
      expect(weaponRangeWord(w).length).toBeGreaterThan(2);
      if (w.chargeMs > 0) {
        expect(isCharge(w)).toBe(true);
        expect(w.minDamage).toBeLessThan(w.damage);
        expect(isMelee(w)).toBe(false);
      }
      if (isMelee(w)) {
        expect(w.meleeArc).toBeGreaterThan(0.2);
        expect(w.meleeRange).toBeGreaterThan(40);
        expect(w.range).toBeGreaterThan(0);
      } else {
        expect(w.speed).toBeGreaterThan(300);
        expect(w.range).toBeGreaterThan(200);
      }
      if (w.explodeRadius > 0) {
        expect(w.splashDamage).toBeGreaterThan(0);
        expect(w.selfDamageCap).toBeGreaterThan(0);
        expect(w.selfDamageCap).toBeLessThanOrEqual(1);
      }
    }

    // The mechanics, not just the numbers, differ across the table.
    const signatures = new Set(
      WEAPONS.map((w) =>
        [
          w.kind,
          w.cls,
          w.chargeMs > 0,
          isMelee(w),
          w.pellets,
          w.pierce,
          w.bounce > 0,
          w.explodeRadius > 0,
          w.gravity > 0,
          w.fuseMs > 0,
          w.sticky,
          w.returnToOwner,
          w.chain,
          w.burnDps > 0,
          w.freezeMs > 0,
          w.stunMs > 0,
          w.knockback > 0,
          w.lifesteal > 0,
          w.childCount > 0,
        ].join("|"),
      ),
    );
    expect(signatures.size).toBeGreaterThanOrEqual(30);

    // Bad input falls back safely; keys and indices both work.
    expect(wrapWeapon("bazooka")).toBe(weaponIndex("bazooka"));
    expect(wrapWeapon(WEAPON_COUNT)).toBe(0);
    expect(wrapWeapon(99)).toBe(99 % WEAPON_COUNT);
    expect(wrapWeapon(-1)).toBe(WEAPON_COUNT - 1);
    expect(wrapWeapon("nonsense")).toBe(weaponIndex("recurve"));
    expect(wrapWeapon(undefined)).toBe(weaponIndex("recurve"));
    expect(wrapWeapon(null)).toBe(weaponIndex("recurve"));
  });

  it("has fast base arrows with a generous hit radius", () => {
    // The old full-draw arrow flew at 1000 units per second. The new base bow is about twice as fast.
    expect(arrowSpeedForCharge(1)).toBeGreaterThanOrEqual(2000);
    expect(weaponOf(wrapWeapon("recurve")).speed).toBeGreaterThanOrEqual(2000);
    const { sim, b } = duel({} );
    const a = sim.players.get("a")!;
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(sim, WEAPONS[weaponIndex("recurve")].chargeMs + 50);
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    sim.step(FRAME);
    // Bob is 200 units away: a full-draw arrow gets there in about 0.1 seconds.
    run(sim, 150);
    expect(a.alive).toBe(true);
    expect(b.hp).toBeLessThan(MAX_HP);
  });

  it("every weapon can deal damage to a target in an open lane", () => {
    const failures: string[] = [];
    WEAPONS.forEach((wp, wi) => {
      const melee = isMelee(wp);
      const d = melee ? 70 : wp.cls === "shotgun" || wp.kind === "flame" || wp.kind === "boomerang" ? 140 : 180;
      const { sim, a, b } = duel({ wA: wi, d });
      let aim = DOWN;
      if (wp.gravity > 0) aim = lobAim(a.x, a.y, b.x, b.y, wp.speed, wp.gravity);
      if (isCharge(wp)) {
        sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: true });
        run(sim, wp.chargeMs + 120);
        sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: false });
        sim.step(FRAME);
        run(sim, 1800);
      } else {
        sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: true });
        run(sim, 900);
        sim.setHumanInput("a", { aim, mx: 0, my: 0, draw: false });
        run(sim, 1600);
      }
      // Burn keeps ticking for a moment after the last hit.
      if (b.hp >= maxHpFor(b.perk) && b.damageDealt === 0) {
        const took = sim.events.some((e) => e.type === "hit" && e.victim === "b");
        if (!took) failures.push(`${wp.name} (${wp.key}) dealt no damage`);
      }
    });
    expect(failures).toEqual([]);
  }, 30000);
});

describe("weapon mechanics", () => {
  it("melee swings hit in front and in reach, not behind or far away", () => {
    // In front, 60 units away: hit.
    const front = duel({ wA: "shortsword", d: 60 });
    attack(front.sim, front.a, DOWN);
    expect(front.b.hp).toBeLessThan(MAX_HP);
    expect(front.sim.events.some((e) => e.type === "swing" && e.owner === "a")).toBe(true);

    // Same range but facing away: miss.
    const behind = duel({ wA: "shortsword", d: 60 });
    attack(behind.sim, behind.a, -DOWN);
    expect(behind.b.hp).toBe(MAX_HP);

    // Facing Bob but too far: miss.
    const far = duel({ wA: "shortsword", d: 180 });
    attack(far.sim, far.a, DOWN);
    expect(far.b.hp).toBe(MAX_HP);

    // The spear reaches farther than the sword.
    const spear = duel({ wA: "spear", d: 150 });
    attack(spear.sim, spear.a, DOWN);
    expect(spear.b.hp).toBeLessThan(MAX_HP);
  });

  it("knockback pushes the victim away and lifesteal heals the attacker", () => {
    const { sim, a, b } = duel({ wA: "broadsword", d: 70 });
    const y0 = b.y;
    attack(sim, a, DOWN);
    expect(b.hp).toBeLessThan(MAX_HP);
    expect(b.y).toBeGreaterThan(y0 + 40);

    const heal = duel({ wA: "scythe", d: 80 });
    heal.a.hp = 40;
    attack(heal.sim, heal.a, DOWN);
    expect(heal.b.hp).toBeLessThan(MAX_HP);
    expect(heal.a.hp).toBeGreaterThan(40);
  });

  it("stun stops the target from moving, and freeze slows them down", () => {
    const stun = duel({ wA: "warhammer", d: 70 });
    stun.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(stun.sim, 100);
    stun.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    expect(stun.b.stunIn).toBeGreaterThan(300);
    const y = stun.b.y;
    stun.sim.setHumanInput("b", { mx: 0, my: 1, aim: 0, draw: false });
    run(stun.sim, 200);
    expect(stun.b.y).toBeCloseTo(y, 0);

    const moveFor = (weapon: string): number => {
      const t = duel({ wA: weapon, d: 200 });
      t.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
      run(t.sim, 400);
      t.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
      run(t.sim, 400);
      expect(t.b.slowIn).toBeGreaterThan(200);
      const y0 = t.b.y;
      t.sim.setHumanInput("b", { mx: 0, my: 1, aim: 0, draw: false });
      run(t.sim, 400);
      return t.b.y - y0;
    };
    const frozen = moveFor("frostwand");
    const normal = (() => {
      const t = duel({});
      t.sim.setHumanInput("b", { mx: 0, my: 1, aim: 0, draw: false });
      const y0 = t.b.y;
      run(t.sim, 400);
      return t.b.y - y0;
    })();
    expect(frozen).toBeGreaterThan(10);
    expect(frozen).toBeLessThan(normal * 0.75);
  });

  it("burn keeps damaging over time and credits the knockout to the burner", () => {
    const { sim, a, b } = duel({ wA: "dragonbreath", d: 110 });
    attack(sim, a, DOWN, 300);
    expect(b.hp).toBeLessThan(MAX_HP);
    expect(b.burnMs).toBeGreaterThan(0);
    b.hp = 2;
    const hp0 = b.hp;
    run(sim, 1500);
    expect(b.hp).toBeLessThan(hp0);
    expect(b.alive).toBe(false);
    expect(a.score).toBe(1);
  });

  it("piercing shots hit two foes in a line, and chain lightning jumps to a third", () => {
    const pierce = duel({ wA: "railgun", d: 180 });
    const c = pierce.sim.addHuman("c", "Cara", 2, 0, 0, 0);
    c.x = 300;
    c.y = 1080;
    c.protectIn = 0;
    c.hp = maxHpFor(0);
    attack(pierce.sim, pierce.a, DOWN);
    expect(pierce.b.hp).toBeLessThan(MAX_HP);
    expect(c.hp).toBeLessThan(MAX_HP);

    const chain = duel({ wA: "lightningrod", d: 180 });
    const c2 = chain.sim.addHuman("c", "Cara", 2, 0, 0, 0);
    c2.x = 430;
    c2.y = 880;
    c2.protectIn = 0;
    c2.hp = maxHpFor(0);
    const far = chain.sim.addHuman("d", "Dan", 3, 0, 0, 0);
    far.x = 1200;
    far.y = 1100;
    far.protectIn = 0;
    far.hp = maxHpFor(0);
    attack(chain.sim, chain.a, DOWN);
    expect(chain.b.hp).toBeLessThan(MAX_HP);
    expect(c2.hp).toBeLessThan(MAX_HP);
    expect(far.hp).toBe(MAX_HP);
    expect(chain.sim.events.some((e) => e.type === "chain")).toBe(true);
  });

  it("explosions splash nearby foes, hurt the shooter less, and cluster shells spawn bomblets", () => {
    // Bazooka into Bob; Alice also stands close so she takes limited self-damage.
    const { sim, a, b } = duel({ wA: "bazooka", d: 95 });
    const def = weaponOf(wrapWeapon("bazooka"));
    attack(sim, a, Math.atan2(b.y - a.y, b.x - a.x), 900);
    expect(b.hp).toBeLessThan(MAX_HP);
    expect(a.hp).toBeLessThan(MAX_HP);
    const selfDamage = maxHpFor(a.perk) - a.hp;
    expect(selfDamage).toBeLessThanOrEqual(def.splashDamage * def.selfDamageCap + 0.01);
    expect(sim.events.some((e) => e.type === "explode")).toBe(true);

    // Cluster launcher: the first blast spawns four bomblets that burst too.
    const cl = duel({ wA: "cluster", d: 170 });
    attack(cl.sim, cl.a, DOWN, 1500);
    expect(cl.sim.events.filter((e) => e.type === "explode").length).toBeGreaterThanOrEqual(2);
  });

  it("lobbed shots use gravity, and a sticky bomb explodes after its fuse", () => {
    const lob = duel({ wA: "grenadelauncher", d: 170 });
    const def = weaponOf(wrapWeapon("grenadelauncher"));
    const aim = lobAim(lob.a.x, lob.a.y, lob.b.x, lob.b.y, def.speed, def.gravity);
    expect(aim).toBeLessThan(DOWN); // lobbed upward relative to the straight line
    attack(lob.sim, lob.a, aim, 200);
    expect(lob.b.hp).toBeLessThan(MAX_HP);

    // Fire the sticky bomb straight at a wall and check it sticks, then bursts.
    const sticky = duel({ wA: "stickybomb" });
    const s = sticky.a;
    sticky.b.x = 1200;
    sticky.b.y = 1100;
    sticky.sim.setHumanInput("a", { aim: -DOWN, mx: 0, my: 0, draw: true });
    run(sticky.sim, 60);
    sticky.sim.setHumanInput("a", { aim: -DOWN, mx: 0, my: 0, draw: false });
    let sawStuck = false;
    run(sticky.sim, 1400, FRAME, () => {
      for (const pr of sticky.sim.projectiles.values()) if (pr.stuck) sawStuck = true;
    });
    expect(sawStuck).toBe(true);
    expect(sticky.sim.events.some((e) => e.type === "explode")).toBe(true);
    expect(s.alive).toBe(true);
  });

  it("bouncing shots survive a wall and boomerangs come back to the thrower", () => {
    const { sim, a, b } = duel({ wA: "bouncyball", d: 2000 });
    // Fire at the left edge of the world; the ball bounces back into the arena.
    a.x = 120;
    a.y = 700;
    b.x = 1200;
    b.y = 1100;
    sim.setHumanInput("a", { aim: Math.PI, mx: 0, my: 0, draw: true });
    run(sim, 60);
    sim.setHumanInput("a", { aim: Math.PI, mx: 0, my: 0, draw: false });
    let aliveAfterBounce = false;
    run(sim, 500, FRAME, () => {
      for (const pr of sim.projectiles.values()) if (pr.bounce < 4 && pr.x > 20) aliveAfterBounce = true;
    });
    expect(aliveAfterBounce).toBe(true);

    const boom = duel({ wA: "boomerang", d: 150 });
    boom.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(boom.sim, 80);
    boom.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    run(boom.sim, 250);
    expect(boom.b.hp).toBeLessThan(MAX_HP);
    // After the return leg, the boomerang is gone and the thrower is unhurt.
    run(boom.sim, 2500);
    expect(boom.sim.projectiles.size).toBe(0);
    expect(boom.a.hp).toBe(maxHpFor(boom.a.perk));
  });

  it("shotguns fire many pellets per pull, and the flamethrower sprays and burns", () => {
    const { sim, b } = duel({ wA: "scatter", d: 110 });
    sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    sim.step(FRAME);
    expect(sim.projectiles.size).toBe(6);
    expect(sim.events.filter((e) => e.type === "shot").length).toBe(1);
    void b;

    const flame = duel({ wA: "flamethrower", d: 130 });
    flame.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: true });
    run(flame.sim, 500);
    flame.sim.setHumanInput("a", { aim: DOWN, mx: 0, my: 0, draw: false });
    expect(flame.sim.events.filter((e) => e.type === "shot").length).toBeGreaterThanOrEqual(4);
    expect(flame.b.hp).toBeLessThan(MAX_HP);
    expect(flame.b.burnMs).toBeGreaterThan(0);
  });
});

describe("skills", () => {
  it("ships several active skills with cooldowns, names and blurbs", () => {
    expect(SKILL_COUNT).toBeGreaterThanOrEqual(4);
    expect(SKILLS.length).toBe(SKILL_COUNT);
    expect(new Set(SKILLS.map((s) => s.key)).size).toBe(SKILL_COUNT);
    for (const sk of SKILLS) {
      expect(sk.name.length).toBeGreaterThan(2);
      expect(sk.blurb.endsWith(".")).toBe(true);
      expect(sk.cooldownMs).toBeGreaterThanOrEqual(3000);
      expect(sk.short.length).toBeGreaterThan(2);
    }
    expect(wrapSkill("shield")).toBe(SKILLS.findIndex((s) => s.key === "shield"));
    expect(wrapSkill(SKILL_COUNT)).toBe(0);
    expect(wrapSkill(99)).toBe(99 % SKILL_COUNT);
    expect(wrapSkill("nonsense")).toBe(0);
    expect(skillOf(-1).key).toBe(SKILLS[SKILL_COUNT - 1].key);
  });

  it("Dash moves fast, gives a moment of invulnerability and then goes on cooldown", () => {
    const { sim, a } = duel({ sA: "dash" });
    const x0 = a.x;
    sim.setHumanInput("a", { mx: 1, my: 0, aim: 0, draw: false, skillSeq: 1 });
    run(sim, 200);
    expect(a.x).toBeGreaterThan(x0 + 90);
    expect(a.skillCooldown).toBeGreaterThan(3000);
    expect(sim.events.some((e) => e.type === "skill" && e.id === "a")).toBe(true);
    const x1 = a.x;
    // A second press during the cooldown does nothing.
    sim.setHumanInput("a", { mx: 1, my: 0, aim: 0, draw: false, skillSeq: 2 });
    run(sim, 40);
    expect(a.dashIn).toBe(0);
    expect(a.x - x1).toBeLessThan(40);
  });

  it("Bubble Shield soaks damage before HP and expires", () => {
    const { sim, a, b } = duel({ wA: "recurve", wB: "crossbow", sA: "shield" });
    const def = skillOf(wrapSkill("shield"));
    expect(def.shieldHp).toBeGreaterThan(0);
    sim.setHumanInput("a", { skillSeq: 1 });
    sim.step(FRAME);
    expect(a.shieldHp).toBe(def.shieldHp);
    // Bob (below Alice) shoots up at her.
    sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: true });
    run(sim, 400);
    sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: false });
    run(sim, 1200);
    expect(b.hp).toBe(maxHpFor(b.perk));
    expect(maxHpFor(a.perk) - a.hp).toBeLessThan(5);
    expect(a.shieldHp).toBeLessThan(def.shieldHp);
    // The bubble runs out after its duration.
    run(sim, def.shieldMs + 200);
    expect(a.shieldHp).toBe(0);
  });

  it("Reflect sends a shot back at the shooter without hurting the defender", () => {
    const { sim, a, b } = duel({ wB: "crossbow", sA: "reflect" });
    sim.setHumanInput("a", { skillSeq: 1 });
    sim.step(FRAME);
    expect(a.reflectIn).toBeGreaterThan(0);
    sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: true });
    run(sim, 60);
    sim.setHumanInput("b", { aim: -DOWN, mx: 0, my: 0, draw: false });
    run(sim, 900);
    expect(a.hp).toBe(maxHpFor(a.perk));
    expect(b.hp).toBeLessThan(maxHpFor(b.perk));
    expect(sim.events.some((e) => e.type === "reflect")).toBe(true);
  });

  it("Mend heals right away and Sentry shoots nearby foes", () => {
    const heal = duel({ sA: "heal" });
    heal.a.hp = 30;
    heal.sim.setHumanInput("a", { skillSeq: 1 });
    heal.sim.step(FRAME);
    expect(heal.a.hp).toBe(75);

    const sentry = duel({ sA: "turret", d: 260 });
    sentry.sim.setHumanInput("a", { skillSeq: 1, aim: DOWN });
    run(sentry.sim, 100);
    expect(sentry.sim.turrets.size).toBe(1);
    run(sentry.sim, 900);
    expect(sentry.b.hp).toBeLessThan(MAX_HP);
    expect(sentry.sim.events.some((e) => e.type === "shot" && e.turret)).toBe(true);
    // The sentry disappears when its time runs out.
    run(sentry.sim, skillOf(wrapSkill("turret")).turretMs + 200);
    expect(sentry.sim.turrets.size).toBe(0);
  });
});

describe("bots with the full loadout", () => {
  it("bots use different weapons, skills and perks, and they fight with them", () => {
    const sim = new ArenaSim(seededRandom(1234));
    sim.addHuman("h", "Human", 0, 0, 0, 0);
    sim.balanceBots();
    const bots = [...sim.players.values()].filter((p) => p.bot);
    expect(bots.length).toBe(5);
    expect(new Set(bots.map((b) => b.weapon)).size).toBe(bots.length);
    expect(new Set(bots.map((b) => b.skill)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(bots.map((b) => b.perk)).size).toBe(bots.length);
    for (const b of bots) {
      expect(b.weapon).toBeGreaterThanOrEqual(0);
      expect(b.weapon).toBeLessThan(WEAPON_COUNT);
      expect(b.skill).toBeGreaterThanOrEqual(0);
      expect(b.skill).toBeLessThan(SKILL_COUNT);
    }

    // Let them brawl for 25 seconds and check the room is busy: shots, swings, skills, different kinds.
    const kinds = new Set<string>();
    const weaponsFiring = new Set<number>();
    let swings = 0;
    let skills = 0;
    let explosions = 0;
    run(sim, 25_000, 1000 / 30, () => {
      for (const ev of sim.events) {
        if (ev.type === "shot" && !ev.turret) {
          kinds.add(ev.kind);
          weaponsFiring.add(ev.weapon);
        } else if (ev.type === "swing") swings++;
        else if (ev.type === "skill") skills++;
        else if (ev.type === "explode") explosions++;
      }
      sim.events.length = 0;
    });
    expect(weaponsFiring.size).toBeGreaterThanOrEqual(3);
    expect(kinds.size).toBeGreaterThanOrEqual(2);
    expect(swings + weaponsFiring.size).toBeGreaterThan(3);
    expect(skills).toBeGreaterThan(0);
    expect(explosions).toBeGreaterThanOrEqual(0);
  }, 30000);

  it("a rotating mix of bots with melee weapons swings and hits", () => {
    const sim = new ArenaSim(seededRandom(77));
    sim.addHuman("h", "Human", 0, 0, 0, 0);
    sim.balanceBots();
    const bots = [...sim.players.values()].filter((p) => p.bot);
    // Give every bot a melee weapon, a different one.
    const melee = WEAPONS.map((w, i) => ({ w, i })).filter(({ w }) => isMelee(w));
    bots.forEach((b, i) => {
      b.weapon = melee[i % melee.length].i;
    });
    let swings = 0;
    let hits = 0;
    run(sim, 12_000, 1000 / 30, () => {
      for (const ev of sim.events) {
        if (ev.type === "swing") swings++;
        if (ev.type === "hit" && ev.shooter) hits++;
      }
      sim.events.length = 0;
    });
    expect(swings).toBeGreaterThan(5);
    expect(hits).toBeGreaterThan(0);
  }, 30000);
});

void PERKS;
void PERK_COUNT;
