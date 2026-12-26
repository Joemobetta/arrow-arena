// Balance guard: bot rounds across every weapon stay within a fair band of their class.
import { describe, expect, it } from "vitest";
import { weaponStats } from "../scripts/balance";
import { WEAPONS, WEAPON_CLASSES } from "../src/shared/weapons";

describe("balance across all weapons", () => {
  it("keeps every weapon close to its class damage mean in bot rounds", () => {
    const stats = weaponStats(2);
    expect(stats.length).toBe(WEAPONS.length);
    for (const s of stats) {
      expect(s.dmgPerBotRound, `${s.name} did no damage`).toBeGreaterThan(80);
      expect(s.koPerBotRound, `${s.name} got no knockouts`).toBeGreaterThan(0.2);
    }
    for (const cls of WEAPON_CLASSES) {
      const rows = stats.filter((s) => s.cls === cls.key);
      expect(rows.length).toBeGreaterThanOrEqual(2);
      const mean = rows.reduce((a, b) => a + b.dmgPerBotRound, 0) / rows.length;
      for (const r of rows) {
        expect(r.dmgPerBotRound, `${r.name} is too weak for ${cls.name}`).toBeGreaterThan(mean * 0.6);
        expect(r.dmgPerBotRound, `${r.name} is too strong for ${cls.name}`).toBeLessThan(mean * 1.45);
      }
    }
  }, 60000);
});
