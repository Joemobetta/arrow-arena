// The arena layout. Shared by the server (collision) and the client (rendering, minimap).

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface Spawn {
  x: number;
  y: number;
}

/** Solid stone blocks. They stop players and arrows. */
export const WALLS: Rect[] = [
  // Left and right tall slabs
  { x: 120, y: 560, w: 64, h: 180 },
  { x: 1420, y: 440, w: 64, h: 180 },
  // Top-left L block
  { x: 300, y: 220, w: 56, h: 190 },
  { x: 356, y: 220, w: 150, h: 56 },
  // Bottom-right L block
  { x: 1240, y: 920, w: 200, h: 56 },
  { x: 1384, y: 760, w: 56, h: 160 },
  // Long blocks top-center and bottom-center
  { x: 620, y: 180, w: 210, h: 56 },
  { x: 770, y: 964, w: 210, h: 56 },
  // Center shrine pillars
  { x: 684, y: 462, w: 70, h: 70 },
  { x: 846, y: 462, w: 70, h: 70 },
  { x: 684, y: 668, w: 70, h: 70 },
  { x: 846, y: 668, w: 70, h: 70 },
  // Corner cover
  { x: 380, y: 880, w: 150, h: 56 },
  { x: 1080, y: 260, w: 150, h: 56 },
];

/** Solid boulders. They stop players and arrows. */
export const ROCKS: Circle[] = [
  { x: 520, y: 620, r: 30 },
  { x: 1080, y: 610, r: 30 },
  { x: 940, y: 110, r: 26 },
  { x: 800, y: 1100, r: 26 },
  { x: 480, y: 340, r: 24 },
  { x: 1120, y: 860, r: 24 },
  { x: 200, y: 1020, r: 24 },
  { x: 1400, y: 200, r: 24 },
];

/** Soft bushes. Decoration and light cover for the eyes. Arrows pass over them. */
export const BUSHES: Circle[] = [
  { x: 170, y: 150, r: 36 },
  { x: 250, y: 1080, r: 34 },
  { x: 1360, y: 1080, r: 36 },
  { x: 1460, y: 330, r: 30 },
  { x: 530, y: 800, r: 30 },
  { x: 1070, y: 420, r: 30 },
  { x: 800, y: 600, r: 24 },
  { x: 650, y: 1080, r: 28 },
  { x: 960, y: 1050, r: 26 },
  { x: 1460, y: 100, r: 26 },
];

export const SPAWNS: Spawn[] = [
  { x: 110, y: 110 },
  { x: 800, y: 90 },
  { x: 1490, y: 110 },
  { x: 1490, y: 1090 },
  { x: 800, y: 1120 },
  { x: 110, y: 1090 },
  { x: 80, y: 600 },
  { x: 1520, y: 600 },
  { x: 560, y: 560 },
  { x: 1150, y: 700 },
];
