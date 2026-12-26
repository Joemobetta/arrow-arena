// Balance runner: plays bot rounds across every weapon and prints damage and win stats.
// Run with: npm run balance            (quick: 2 rounds per weapon)
//           npm run balance -- 4       (more rounds for a tighter read)
import { ArenaSim } from "../src/shared/sim";
import { ROUND_MS } from "../src/shared/constants";
import { PERKS, PERK_COUNT, maxHpFor } from "../src/shared/perks";
import { SKILLS } from "../src/shared/skills";
import { WEAPONS, WEAPON_CLASSES, type WeaponClass } from "../src/shared/weapons";

const FRAME = 1000 / 60;
const BOTS = 4;
const roundsPerWeapon = Math.max(1, Math.floor(Number(process.argv[2]) || 2));

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface WeaponStat {
  key: string;
  name: string;
  cls: WeaponClass;
  rounds: number;
  dmgPerBotRound: number;
  koPerBotRound: number;
  winShare: number;
  shots: number;
  hits: number;
}

/** Run one round where every bot uses the same weapon (each bot gets a different perk and skill). */
export function runMirrorRound(weaponIndex: number, seed: number, bots = BOTS): { dmg: number; ko: number; win: number; shots: number; hits: number; winnerIsBot: boolean[] } {
  const sim = new ArenaSim(seededRandom(seed));
  const players = [];
  for (let i = 0; i < bots; i++) {
    const b = sim.addBot();
    if (!b) throw new Error("bot missing");
    b.weapon = weaponIndex;
    b.perk = i % PERK_COUNT;
    b.skill = i % SKILLS.length;
    b.hp = maxHpFor(b.perk);
    players.push(b);
  }
  let shots = 0;
  let hits = 0;
  let left = ROUND_MS + 50;
  while (left > 0) {
    const dt = Math.min(FRAME, left);
    sim.step(dt);
    left -= dt;
    for (const ev of sim.events) {
      if (ev.type === "shot" && !ev.turret) shots++;
      else if (ev.type === "hit") hits++;
    }
    sim.events.length = 0;
  }
  const dmg = players.reduce((s, p) => s + p.damageDealt, 0) / players.length;
  const ko = players.reduce((s, p) => s + p.score, 0) / players.length;
  return {
    dmg,
    ko,
    win: 0,
    shots,
    hits,
    winnerIsBot: players.map((p) => p.score > 0),
  };
}

/** A mixed room where the bots carry different weapons from the same class. Returns each bot's damage, KO and first place. */
export function runClassRound(cls: WeaponClass, weaponIdx: number[], seed: number): { dmgByWeapon: number[]; koByWeapon: number[]; first: boolean[] } {
  const sim = new ArenaSim(seededRandom(seed));
  const bots = weaponIdx.map((wi, i) => {
    const b = sim.addBot();
    if (!b) throw new Error("bot missing");
    b.weapon = wi;
    b.perk = i % PERK_COUNT;
    b.skill = i % SKILLS.length;
    b.hp = maxHpFor(b.perk);
    return b;
  });
  let left = ROUND_MS + 50;
  while (left > 0) {
    const dt = Math.min(FRAME, left);
    sim.step(dt);
    left -= dt;
    sim.events.length = 0;
  }
  void cls;
  const top = Math.max(...bots.map((b) => b.score));
  return {
    dmgByWeapon: bots.map((b) => b.damageDealt),
    koByWeapon: bots.map((b) => b.score),
    first: bots.map((b) => top > 0 && b.score === top),
  };
}

/** Class race rounds: bots with different weapons of the same class share one round. Gives a real first-place share per weapon. */
function raceStats(rounds: number): Map<number, { wins: number; races: number }> {
  const out = new Map<number, { wins: number; races: number }>();
  for (const cls of WEAPON_CLASSES) {
    const ids = WEAPONS.map((w, i) => (w.cls === cls.key ? i : -1)).filter((i) => i >= 0);
    // At least one full rotation of the class, so every weapon gets the same number of races.
    const races = Math.max(rounds, ids.length);
    for (let r = 0; r < races; r++) {
      const lineup = Array.from({ length: BOTS }, (_, i) => ids[(r + i) % ids.length]);
      const res = runClassRound(cls.key, lineup, 50000 + ids[0] * 131 + r * 6007);
      lineup.forEach((wi, i) => {
        const cur = out.get(wi) ?? { wins: 0, races: 0 };
        cur.races += 1;
        if (res.first[i]) cur.wins += 1;
        out.set(wi, cur);
      });
    }
  }
  return out;
}

export function weaponStats(rounds = roundsPerWeapon): WeaponStat[] {
  const races = raceStats(rounds);
  return WEAPONS.map((wp, wi) => {
    let dmg = 0;
    let ko = 0;
    let shots = 0;
    let hits = 0;
    for (let r = 0; r < rounds; r++) {
      const res = runMirrorRound(wi, 1000 + wi * 97 + r * 7919, BOTS);
      dmg += res.dmg;
      ko += res.ko;
      shots += res.shots;
      hits += res.hits;
    }
    const race = races.get(wi) ?? { wins: 0, races: 0 };
    return {
      key: wp.key,
      name: wp.name,
      cls: wp.cls,
      rounds,
      dmgPerBotRound: dmg / rounds,
      koPerBotRound: ko / rounds,
      winShare: race.races > 0 ? race.wins / race.races : 0,
      shots: shots / rounds,
      hits: hits / rounds,
    };
  });
}

function main(): void {
  const t0 = Date.now();
  const stats = weaponStats(roundsPerWeapon);
  console.log(`Arrow Arena balance report - ${roundsPerWeapon} round(s) per weapon, ${BOTS} bots, 2 minute rounds`);
  console.log("dmg/KO/shots/hit% come from mirror rounds (every bot has the same weapon).");
  console.log("win% is the first-place share in class race rounds (bots carry different weapons of the same class).\n");
  const overall = stats.reduce((s, w) => s + w.dmgPerBotRound, 0) / stats.length;
  console.log(`Overall mean damage per bot-round: ${overall.toFixed(1)}\n`);
  let ok = true;
  for (const cls of WEAPON_CLASSES) {
    const rows = stats.filter((s) => s.cls === cls.key);
    const mean = rows.reduce((s, w) => s + w.dmgPerBotRound, 0) / rows.length;
    console.log(`== ${cls.name} (class mean ${mean.toFixed(1)} dmg) ==`);
    console.log("weapon".padEnd(20) + "dmg".padStart(8) + "vs class".padStart(10) + "KO".padStart(7) + "win%".padStart(7) + "shots".padStart(7) + "hit%".padStart(7));
    for (const r of rows) {
      const rel = mean > 0 ? r.dmgPerBotRound / mean : 0;
      const hitPct = r.shots > 0 ? (r.hits / r.shots) * 100 : 0;
      const flag = rel < 0.68 || rel > 1.4 ? "  <-- off target" : "";
      if (flag) ok = false;
      console.log(
        r.name.padEnd(20) +
          r.dmgPerBotRound.toFixed(1).padStart(8) +
          `${(rel * 100).toFixed(0)}%`.padStart(10) +
          r.koPerBotRound.toFixed(2).padStart(7) +
          `${(r.winShare * 100).toFixed(0)}%`.padStart(7) +
          r.shots.toFixed(0).padStart(7) +
          `${hitPct.toFixed(0)}%`.padStart(7) +
          flag,
      );
    }
    console.log("");
  }
  console.log(ok ? "All weapons are within the balance band (68% to 140% of their class mean)." : "Some weapons are outside the balance band (68% to 140% of their class mean).");
  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (!ok && process.argv.includes("--strict")) process.exitCode = 1;
}

const isMain = process.argv[1] && /balance\.(ts|js)$/.test(process.argv[1]);
if (isMain) main();

void PERKS;
