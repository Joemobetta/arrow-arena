// All arena maps in one shared place. The server owns collisions for every player.
// Walls and rocks stop players and shots. Water and pits stop players only. Bridges, ramps and
// ice are walkable; ice makes players slide.
import { BUSHES, ROCKS, SPAWNS, WALLS, type Circle, type Rect, type Spawn } from "./map";
import type { Solids } from "./physics";

export type MapId = "island" | "lagoon" | "ruins" | "frost" | "spire";

export interface MapDef {
  id: MapId;
  name: string;
  /** One short line for the map picker. */
  blurb: string;
  walls: Rect[];
  rocks: Circle[];
  bushes: Circle[];
  spawns: Spawn[];
  /** Water: blocks walking, shots fly over it. */
  water: Rect[];
  /** Deep pits: block walking, shots fly over them. */
  pits: Circle[];
  /** Wooden bridges over water (drawn only; the ground under them is free). */
  bridges: Rect[];
  /** Stone ramps and walkways (drawn only; they are free ground between pits). */
  ramps: Rect[];
  /** Slippery ice patches: players slide on them. */
  ice: Circle[];
}

const lagoon: MapDef = {
  id: "lagoon",
  name: "Lagoon Lanes",
  blurb: "Sandy islets joined by wooden bridges, with water in the way.",
  walls: [
    { x: 200, y: 420, w: 60, h: 150 },
    { x: 200, y: 780, w: 60, h: 150 },
    { x: 760, y: 220, w: 140, h: 50 },
    { x: 760, y: 900, w: 140, h: 50 },
    { x: 1260, y: 420, w: 60, h: 150 },
    { x: 1260, y: 780, w: 60, h: 150 },
    { x: 1340, y: 180, w: 150, h: 50 },
    { x: 1340, y: 980, w: 150, h: 50 },
  ],
  rocks: [
    { x: 330, y: 540, r: 26 },
    { x: 800, y: 420, r: 28 },
    { x: 800, y: 800, r: 28 },
    { x: 1060, y: 250, r: 24 },
    { x: 1060, y: 980, r: 24 },
    { x: 1400, y: 620, r: 26 },
  ],
  bushes: [
    { x: 120, y: 300, r: 32 },
    { x: 120, y: 900, r: 32 },
    { x: 700, y: 110, r: 28 },
    { x: 900, y: 1090, r: 28 },
    { x: 1440, y: 360, r: 28 },
    { x: 1440, y: 860, r: 28 },
  ],
  spawns: [
    { x: 110, y: 120 },
    { x: 110, y: 600 },
    { x: 110, y: 1080 },
    { x: 360, y: 600 },
    { x: 800, y: 110 },
    { x: 800, y: 600 },
    { x: 800, y: 1090 },
    { x: 1180, y: 600 },
    { x: 1530, y: 120 },
    { x: 1500, y: 880 },
  ],
  // Two water channels. The gaps between segments are the bridges.
  water: [
    { x: 480, y: 0, w: 120, h: 300 },
    { x: 480, y: 380, w: 120, h: 440 },
    { x: 480, y: 900, w: 120, h: 300 },
    { x: 1000, y: 0, w: 120, h: 460 },
    { x: 1000, y: 540, w: 120, h: 120 },
    { x: 1000, y: 740, w: 120, h: 460 },
  ],
  pits: [],
  bridges: [
    { x: 462, y: 300, w: 156, h: 80 },
    { x: 462, y: 820, w: 156, h: 80 },
    { x: 982, y: 460, w: 156, h: 80 },
    { x: 982, y: 660, w: 156, h: 80 },
  ],
  ramps: [],
  ice: [],
};

const ruins: MapDef = {
  id: "ruins",
  name: "Ruined Courtyard",
  blurb: "Tight ruined walls and short sight lines for close fights.",
  walls: [
    // Outer courtyard walls with gates at the four sides
    { x: 80, y: 260, w: 60, h: 220 },
    { x: 80, y: 720, w: 60, h: 220 },
    { x: 1460, y: 260, w: 60, h: 220 },
    { x: 1460, y: 720, w: 60, h: 220 },
    { x: 400, y: 80, w: 280, h: 60 },
    { x: 920, y: 80, w: 280, h: 60 },
    { x: 400, y: 1060, w: 280, h: 60 },
    { x: 920, y: 1060, w: 280, h: 60 },
    // Inner broken walls
    { x: 420, y: 300, w: 56, h: 220 },
    { x: 420, y: 680, w: 56, h: 220 },
    { x: 1124, y: 300, w: 56, h: 220 },
    { x: 1124, y: 680, w: 56, h: 220 },
    { x: 580, y: 400, w: 170, h: 56 },
    { x: 850, y: 400, w: 170, h: 56 },
    { x: 580, y: 744, w: 170, h: 56 },
    { x: 850, y: 744, w: 170, h: 56 },
    // Short pillars around the middle
    { x: 660, y: 560, w: 56, h: 84 },
    { x: 884, y: 560, w: 56, h: 84 },
  ],
  rocks: [
    { x: 250, y: 420, r: 24 },
    { x: 1350, y: 420, r: 24 },
    { x: 250, y: 780, r: 24 },
    { x: 1350, y: 780, r: 24 },
    { x: 700, y: 230, r: 26 },
    { x: 900, y: 970, r: 26 },
  ],
  bushes: [
    { x: 150, y: 140, r: 30 },
    { x: 1450, y: 140, r: 30 },
    { x: 150, y: 1060, r: 30 },
    { x: 1450, y: 1060, r: 30 },
    { x: 800, y: 600, r: 26 },
    { x: 800, y: 1090, r: 24 },
  ],
  spawns: [
    { x: 110, y: 110 },
    { x: 800, y: 200 },
    { x: 1490, y: 110 },
    { x: 1490, y: 1090 },
    { x: 800, y: 1000 },
    { x: 110, y: 1090 },
    { x: 210, y: 600 },
    { x: 1390, y: 600 },
    { x: 620, y: 600 },
    { x: 980, y: 600 },
  ],
  water: [],
  pits: [],
  bridges: [],
  ramps: [],
  ice: [],
};

const frost: MapDef = {
  id: "frost",
  name: "Frostbite Ridge",
  blurb: "A snowy slope with slick ice patches that make you slide.",
  walls: [
    { x: 180, y: 300, w: 170, h: 56 },
    { x: 180, y: 844, w: 170, h: 56 },
    { x: 1250, y: 300, w: 170, h: 56 },
    { x: 1250, y: 844, w: 170, h: 56 },
    { x: 700, y: 140, w: 200, h: 56 },
    { x: 700, y: 1004, w: 200, h: 56 },
    { x: 330, y: 540, w: 56, h: 160 },
    { x: 1214, y: 500, w: 56, h: 160 },
  ],
  rocks: [
    { x: 620, y: 330, r: 26 },
    { x: 980, y: 870, r: 26 },
    { x: 980, y: 330, r: 24 },
    { x: 620, y: 870, r: 24 },
    { x: 800, y: 600, r: 30 },
  ],
  bushes: [
    { x: 200, y: 150, r: 34 },
    { x: 1400, y: 150, r: 34 },
    { x: 200, y: 1050, r: 34 },
    { x: 1400, y: 1050, r: 34 },
    { x: 560, y: 1090, r: 26 },
    { x: 1040, y: 110, r: 26 },
  ],
  spawns: [
    { x: 110, y: 110 },
    { x: 800, y: 320 },
    { x: 1490, y: 110 },
    { x: 1490, y: 1090 },
    { x: 800, y: 880 },
    { x: 110, y: 1090 },
    { x: 110, y: 600 },
    { x: 1490, y: 600 },
    { x: 520, y: 620 },
    { x: 1080, y: 620 },
  ],
  water: [],
  pits: [],
  bridges: [],
  ramps: [
    // Snow slope bands (drawn as going downhill).
    { x: 360, y: 380, w: 150, h: 34 },
    { x: 1090, y: 790, w: 150, h: 34 },
  ],
  ice: [
    { x: 520, y: 470, r: 96 },
    { x: 800, y: 760, r: 84 },
    { x: 1080, y: 470, r: 96 },
    { x: 430, y: 960, r: 78 },
    { x: 1170, y: 950, r: 78 },
    { x: 800, y: 210, r: 70 },
  ],
};

const spire: MapDef = {
  id: "spire",
  name: "Tower Spire",
  blurb: "High ground on a central tower, four ramps and a deep pit around it.",
  walls: [
    // Battlements around the rim
    { x: 300, y: 260, w: 56, h: 170 },
    { x: 1244, y: 260, w: 56, h: 170 },
    { x: 300, y: 770, w: 56, h: 170 },
    { x: 1244, y: 770, w: 56, h: 170 },
    { x: 600, y: 120, w: 170, h: 56 },
    { x: 830, y: 120, w: 170, h: 56 },
    { x: 600, y: 1024, w: 170, h: 56 },
    { x: 830, y: 1024, w: 170, h: 56 },
    { x: 150, y: 460, w: 56, h: 140 },
    { x: 150, y: 600, w: 56, h: 140 },
    { x: 1394, y: 460, w: 56, h: 140 },
    { x: 1394, y: 600, w: 56, h: 140 },
  ],
  rocks: [
    { x: 520, y: 270, r: 24 },
    { x: 1080, y: 270, r: 24 },
    { x: 520, y: 930, r: 24 },
    { x: 1080, y: 930, r: 24 },
    { x: 240, y: 760, r: 22 },
    { x: 1360, y: 440, r: 22 },
  ],
  bushes: [
    { x: 110, y: 140, r: 30 },
    { x: 1490, y: 140, r: 30 },
    { x: 110, y: 1070, r: 30 },
    { x: 1490, y: 1070, r: 30 },
    { x: 440, y: 600, r: 26 },
    { x: 1160, y: 600, r: 26 },
  ],
  spawns: [
    { x: 110, y: 110 },
    { x: 800, y: 280 },
    { x: 1490, y: 110 },
    { x: 1490, y: 1090 },
    { x: 800, y: 960 },
    { x: 110, y: 1090 },
    { x: 90, y: 600 },
    { x: 1510, y: 600 },
    { x: 420, y: 360 },
    { x: 1180, y: 840 },
  ],
  water: [],
  // Deep pits in a ring around the central tower; the gaps between them are the ramps.
  pits: [
    { x: 660, y: 470, r: 82 },
    { x: 940, y: 470, r: 82 },
    { x: 660, y: 730, r: 82 },
    { x: 940, y: 730, r: 82 },
  ],
  bridges: [],
  ramps: [
    { x: 580, y: 556, w: 440, h: 88 },
    { x: 756, y: 360, w: 88, h: 480 },
  ],
  ice: [],
};

export const MAPS: MapDef[] = [
  {
    id: "island",
    name: "Sunny Island",
    blurb: "Open lawn, a stone shrine and wide sight lines.",
    walls: WALLS,
    rocks: ROCKS,
    bushes: BUSHES,
    spawns: SPAWNS,
    water: [],
    pits: [],
    bridges: [],
    ramps: [],
    ice: [],
  },
  lagoon,
  ruins,
  frost,
  spire,
];

export const MAP_IDS: MapId[] = MAPS.map((m) => m.id);
export const DEFAULT_MAP_ID: MapId = "island";

/** Solids that stop walking: walls, rocks, water and pits. */
export function mapWalkSolids(m: MapDef): Solids {
  return { walls: m.walls, rocks: m.rocks, water: m.water, pits: m.pits };
}

/** Solids that stop shots: walls and rocks only. */
export function mapSightSolids(m: MapDef): Solids {
  return { walls: m.walls, rocks: m.rocks };
}

export function isMapId(raw: unknown): raw is MapId {
  return typeof raw === "string" && (MAP_IDS as string[]).includes(raw);
}

export function mapById(id: unknown): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}

export function randomMapId(rng: () => number = Math.random): MapId {
  const i = Math.min(MAPS.length - 1, Math.max(0, Math.floor(rng() * MAPS.length)));
  return MAPS[i].id;
}
