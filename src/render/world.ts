// Wind-Waker-flavoured arena art: bright sea, sandy island, grassy field, stone blocks,
// boulders, bushes and arrows. All shapes are drawn in code.
import { WORLD_H, WORLD_W } from "../shared/constants";
import type { Circle, Rect } from "../shared/map";
import { MAPS, type MapDef, type MapId } from "../shared/maps";
import { OUT, circle, ellipse, fillRR, rr, seededRandom, strokeRR } from "./draw";
import { skinOf } from "./skins";

const SEA = "#3AA9E0";
const SEA_BAND = "rgba(255,255,255,0.06)";
const SAND = "#F5E0A8";
const SAND_SIDE = "#E0BE77";
const SAND_LINE = "#C2974E";
const GRASS = "#7FCB55";
const GRASS_LIGHT = "#98DC6C";
const GRASS_DARK = "#69B848";
const STONE = "#F7EAC6";
const STONE_TOP = "#FFF6DE";
const STONE_SIDE = "#DFC894";
const STONE_LINE = "#7E6238";
const ROCK = "#BCCAD8";
const ROCK_SHADE = "#90A4B8";
const ROCK_LIGHT = "#E6EFF6";
const BUSH = "#5FBB4A";
const BUSH_DARK = "#3E9840";
const BUSH_LIGHT = "#8AD964";
const ISLAND_MARGIN = 74;

const rnd = seededRandom(20261225);

interface Patch {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
  light: boolean;
}
const PATCHES: Patch[] = [];
for (let i = 0; i < 30; i++) {
  PATCHES.push({
    x: 60 + rnd() * 1480,
    y: 60 + rnd() * 1080,
    rx: 70 + rnd() * 110,
    ry: 40 + rnd() * 60,
    rot: rnd() * Math.PI,
    light: i % 2 === 0,
  });
}
const FLOWERS: Array<{ x: number; y: number; c: string; s: number }> = [];
{
  const cols = ["#FFFFFF", "#FFE066", "#FF9E7A", "#BDEBFF"];
  for (let i = 0; i < 64; i++) {
    FLOWERS.push({ x: 30 + rnd() * 1540, y: 30 + rnd() * 1140, c: cols[i % cols.length], s: 2.4 + rnd() * 2.2 });
  }
}
const TUFTS: Array<{ x: number; y: number; s: number }> = [];
for (let i = 0; i < 90; i++) {
  TUFTS.push({ x: 30 + rnd() * 1540, y: 30 + rnd() * 1140, s: 3 + rnd() * 3 });
}

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Animated cartoon sea. Fills the visible world rectangle. */
export function drawSea(ctx: CanvasRenderingContext2D, view: View, t: number): void {
  ctx.fillStyle = SEA;
  ctx.fillRect(view.x0 - 4, view.y0 - 4, view.x1 - view.x0 + 8, view.y1 - view.y0 + 8);

  // Slow light bands
  ctx.fillStyle = SEA_BAND;
  const bandStart = Math.floor(view.y0 / 240) * 240;
  for (let y = bandStart; y < view.y1 + 240; y += 240) {
    const off = Math.sin(t * 0.25 + y * 0.01) * 46;
    ctx.fillRect(view.x0 - 10, y + off, view.x1 - view.x0 + 20, 58);
  }

  // Little wave humps, one or two per grid cell
  const cell = 150;
  const gx0 = Math.floor(view.x0 / cell) * cell;
  const gy0 = Math.floor(view.y0 / cell) * cell;
  ctx.lineCap = "round";
  for (let gy = gy0; gy < view.y1 + cell; gy += cell) {
    for (let gx = gx0; gx < view.x1 + cell; gx += cell) {
      for (let k = 0; k < 2; k++) {
        const h1 = hash(gx + k * 37, gy + k * 91);
        if (k === 1 && h1 < 0.45) continue;
        const h2 = hash(gx + 11, gy + k * 53);
        const h3 = hash(gx + k * 71, gy + 5);
        const px = gx + h1 * cell + Math.sin(t * 0.9 + h2 * 6.28) * 12;
        const py = gy + h3 * cell + Math.cos(t * 0.7 + h1 * 6.28) * 6;
        const r = 13 + h2 * 9;
        ctx.strokeStyle = k === 0 ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.32)";
        ctx.lineWidth = k === 0 ? 4.5 : 3.5;
        ctx.beginPath();
        ctx.arc(px, py, r, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
        if (k === 0) {
          ctx.beginPath();
          ctx.arc(px + r * 1.9, py + 5, r * 0.6, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        }
      }
    }
  }
}

/** The island: sand ring, foam, grass field, plaza and flowers. */
export function drawIsland(ctx: CanvasRenderingContext2D, t: number): void {
  const M = ISLAND_MARGIN;
  const W = WORLD_W;
  const H = WORLD_H;

  // Foam rings around the island
  ctx.save();
  ctx.setLineDash([24, 20]);
  ctx.lineDashOffset = -t * 12;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 6;
  rr(ctx, -M - 15, -M - 15, W + 2 * M + 30, H + 2 * M + 30, 104);
  ctx.stroke();
  ctx.setLineDash([10, 36]);
  ctx.lineDashOffset = -t * 8;
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 4.5;
  rr(ctx, -M - 31, -M - 31, W + 2 * M + 62, H + 2 * M + 62, 116);
  ctx.stroke();
  ctx.restore();

  // Sand side (gives the island a little 2.5D thickness) then the sand top
  fillRR(ctx, -M - 2, -M + 18, W + 2 * M + 4, H + 2 * M, 100, SAND_SIDE);
  strokeRR(ctx, -M - 2, -M + 18, W + 2 * M + 4, H + 2 * M, 100, SAND_LINE, 6);
  fillRR(ctx, -M, -M, W + 2 * M, H + 2 * M, 100, SAND);
  strokeRR(ctx, -M, -M, W + 2 * M, H + 2 * M, 100, SAND_LINE, 6);
  // Wet sand sheen near the water
  strokeRR(ctx, -M + 14, -M + 14, W + 2 * M - 28, H + 2 * M - 28, 90, "rgba(255,255,255,0.4)", 5);

  // Grass field
  fillRR(ctx, 0, 0, W, H, 46, GRASS);
  ctx.save();
  rr(ctx, 0, 0, W, H, 46);
  ctx.clip();

  for (const p of PATCHES) {
    ellipse(ctx, p.x, p.y, p.rx, p.ry, p.light ? "rgba(152,220,108,0.75)" : "rgba(96,176,66,0.42)", undefined, 0, p.rot);
  }

  // Central shrine plaza and two sandy trails
  ellipse(ctx, 800, 600, 178, 158, "#F2E0AA");
  ellipse(ctx, 800, 600, 178, 158, undefined, "#D9B96D", 6);
  ellipse(ctx, 800, 600, 126, 112, undefined, "rgba(217,185,109,0.75)", 4);
  ellipse(ctx, 800, 600, 64, 56, "#F7E9BF");
  ellipse(ctx, 800, 300, 58, 105, "rgba(242,224,170,0.7)");
  ellipse(ctx, 800, 900, 58, 105, "rgba(242,224,170,0.7)");
  ellipse(ctx, 400, 600, 95, 46, "rgba(242,224,170,0.5)", undefined, 0, 0.1);
  ellipse(ctx, 1200, 600, 95, 46, "rgba(242,224,170,0.5)", undefined, 0, -0.1);

  // Grass tufts
  ctx.strokeStyle = "rgba(64,145,58,0.7)";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  for (const tf of TUFTS) {
    ctx.beginPath();
    ctx.moveTo(tf.x - tf.s, tf.y - tf.s * 1.1);
    ctx.lineTo(tf.x, tf.y);
    ctx.lineTo(tf.x + tf.s, tf.y - tf.s * 1.2);
    ctx.stroke();
  }
  // Flowers
  for (const f of FLOWERS) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      circle(ctx, f.x + Math.cos(a) * f.s * 0.75, f.y + Math.sin(a) * f.s * 0.75, f.s * 0.62, f.c);
    }
    circle(ctx, f.x, f.y, f.s * 0.45, "#FFC94A");
  }
  ctx.restore();

  // Soft outline between grass and sand
  strokeRR(ctx, 0, 0, W, H, 46, "#4C9A3E", 6);
}

export function drawWall(ctx: CanvasRenderingContext2D, w: Rect): void {
  const H = 18;
  // drop shadow
  fillRR(ctx, w.x + 7, w.y + 9, w.w, w.h, 12, "rgba(14,52,72,0.18)");
  // side face
  fillRR(ctx, w.x, w.y, w.w, w.h, 11, STONE_SIDE);
  strokeRR(ctx, w.x, w.y, w.w, w.h, 11, STONE_LINE, 5);
  // top face
  fillRR(ctx, w.x, w.y - H, w.w, w.h, 11, STONE);
  strokeRR(ctx, w.x, w.y - H, w.w, w.h, 11, STONE_LINE, 5);
  // top highlight
  fillRR(ctx, w.x + 8, w.y - H + 7, Math.max(8, w.w - 16), 8, 4, STONE_TOP);
  // moss blobs
  const m1x = w.x + w.w * 0.2;
  const m1y = w.y - H + w.h * 0.72;
  const m2x = w.x + w.w * 0.8;
  const m2y = w.y - H + w.h * 0.28;
  ellipse(ctx, m1x, m1y, 11, 6, "#8AD964");
  ellipse(ctx, m1x + 10, m1y + 2, 6, 4, "#6CC24A");
  ellipse(ctx, m2x, m2y, 8, 5, "#8AD964");
  // carved rune
  ctx.strokeStyle = "rgba(160,128,74,0.8)";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  const cx = w.x + w.w / 2;
  const cy = w.y - H + w.h / 2;
  ctx.beginPath();
  ctx.moveTo(cx - 7, cy + 5);
  ctx.lineTo(cx, cy - 6);
  ctx.lineTo(cx + 7, cy + 5);
  ctx.stroke();
}

export function drawRock(ctx: CanvasRenderingContext2D, c: Circle): void {
  const r = c.r;
  ellipse(ctx, c.x + 5, c.y + 5, r * 1.08, r * 0.56, "rgba(14,52,72,0.2)");
  // base skirt
  ellipse(ctx, c.x, c.y + 2, r * 1.04, r * 0.6, ROCK_SHADE, OUT, 4);
  // boulder top
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.28, r * 0.95, 0, Math.PI * 2);
  ctx.fillStyle = ROCK;
  ctx.fill();
  ctx.clip();
  circle(ctx, c.x + r * 0.28, c.y - r * 0.05, r * 0.9, ROCK_SHADE);
  ellipse(ctx, c.x - r * 0.34, c.y - r * 0.62, r * 0.36, r * 0.22, ROCK_LIGHT, undefined, 0, -0.5);
  ctx.restore();
  circle(ctx, c.x, c.y - r * 0.28, r * 0.95, undefined, OUT, 4);
}

export function drawBush(ctx: CanvasRenderingContext2D, c: Circle, t: number): void {
  const r = c.r;
  const sway = Math.sin(t * 1.6 + c.x * 0.02) * 1.6;
  ellipse(ctx, c.x + 4, c.y + 5, r * 1.15, r * 0.48, "rgba(14,52,72,0.2)");
  const blobs: Array<[number, number, number]> = [
    [c.x - r * 0.55, c.y - r * 0.3, r * 0.72],
    [c.x + r * 0.58, c.y - r * 0.28, r * 0.68],
    [c.x + sway * 0.3, c.y - r * 0.68, r * 0.82],
  ];
  // Outline pass, then fill pass: gives one clean silhouette.
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 9;
  for (const [bx, by, br] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [bx, by, br] of blobs) circle(ctx, bx, by, br, BUSH);
  // Shade at the bottom, light on top
  for (const [bx, by, br] of blobs) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.clip();
    ellipse(ctx, bx + r * 0.3, by + r * 0.55, br * 0.9, br * 0.55, BUSH_DARK);
    ctx.restore();
  }
  for (const [bx, by, br] of blobs) {
    ellipse(ctx, bx - br * 0.3, by - br * 0.38, br * 0.34, br * 0.2, BUSH_LIGHT, undefined, 0, -0.5);
  }
  // Berries / blossoms
  circle(ctx, c.x - r * 0.28 + sway, c.y - r * 0.86, r * 0.13, "#FF8A5C", OUT, 2.4);
  circle(ctx, c.x + r * 0.36 + sway, c.y - r * 0.62, r * 0.11, "#FFE066", OUT, 2.2);
  circle(ctx, c.x - r * 0.72, c.y - r * 0.2, r * 0.1, "#FFE066", OUT, 2.2);
}

/** Flying or stuck arrow. (x, y) is the middle of the shaft. */
export function drawArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  skinId: number,
  charge: number,
  stuck: boolean,
  alpha = 1,
): void {
  const sk = skinOf(skinId);
  const k = 0.86 + 0.28 * charge;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(k, k);
  ctx.globalAlpha = alpha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (!stuck) {
    // Soft speed trail
    const grad = ctx.createLinearGradient(-64, 0, -14, 0);
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(1, sk.fletch);
    ctx.strokeStyle = grad;
    ctx.globalAlpha = alpha * 0.55;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-64 - charge * 16, 0);
    ctx.lineTo(-14, 0);
    ctx.stroke();
    ctx.globalAlpha = alpha;
  }

  // Shaft
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 5.2;
  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.strokeStyle = "#F0D393";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.lineTo(12, 0);
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.moveTo(25, 0);
  ctx.lineTo(11.5, -6.2);
  ctx.lineTo(14.5, 0);
  ctx.lineTo(11.5, 6.2);
  ctx.closePath();
  ctx.fillStyle = "#E6F0F7";
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Fletching
  ctx.fillStyle = sk.fletch;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-20, -7);
  ctx.lineTo(-6, -4.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-20, 7);
  ctx.lineTo(-6, 4.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export interface MinimapPlayer {
  id: string;
  x: number;
  y: number;
  alive: boolean;
  skin: number;
}

/** Draws the minimap in a 180 x 135 logical box. */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  meId: string,
  players: Iterable<MinimapPlayer>,
  view: View,
  map: MapDef = MAPS[0],
): void {
  const th = MAP_THEME[map.id];
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.clearRect(0, 0, w, h);
  fillRR(ctx, 0, 0, w, h, 10, th.sand);
  fillRR(ctx, 2 + 4 * sx, 2 + 4 * sy, w - 4 - 8 * sx, h - 4 - 8 * sy, 8, th.ground);
  if (map.id === "island") ellipse(ctx, 800 * sx, 600 * sy, 178 * sx, 158 * sy, "#F2E0AA");
  for (const r of map.water) fillRR(ctx, r.x * sx, r.y * sy, Math.max(2, r.w * sx), Math.max(2, r.h * sy), 1.5, th.water);
  for (const c of map.pits) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx), th.pit);
  for (const c of map.ice) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx), th.ice);
  for (const r of map.bridges) fillRR(ctx, r.x * sx, r.y * sy, Math.max(2, r.w * sx), Math.max(2, r.h * sy), 1, "#C0854A");
  for (const r of map.ramps) fillRR(ctx, r.x * sx, r.y * sy, Math.max(2, r.w * sx), Math.max(2, r.h * sy), 1, "#E9DEC4");

  for (const wall of map.walls) {
    fillRR(ctx, wall.x * sx, wall.y * sy, Math.max(2, wall.w * sx), Math.max(2, wall.h * sy), 1.5, STONE_SIDE);
    strokeRR(ctx, wall.x * sx, wall.y * sy, Math.max(2, wall.w * sx), Math.max(2, wall.h * sy), 1.5, "rgba(126,98,56,0.6)", 1);
  }
  for (const c of map.bushes) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx * 0.8), "rgba(62,152,64,0.75)");
  for (const c of map.rocks) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx * 0.8), ROCK_SHADE);

  for (const p of players) {
    if (!p.alive) continue;
    const px = p.x * sx;
    const py = p.y * sy;
    if (p.id === meId) {
      circle(ctx, px, py, 5.6, OUT);
      circle(ctx, px, py, 4.2, "#FFE066");
      circle(ctx, px, py, 1.7, "#FFFFFF");
    } else {
      circle(ctx, px, py, 4, OUT);
      circle(ctx, px, py, 2.8, skinOf(p.skin).tunic);
    }
  }

  // Current screen view
  ctx.save();
  const vx = Math.max(0, view.x0 * sx);
  const vy = Math.max(0, view.y0 * sy);
  const vw = Math.min(w - vx, (view.x1 - view.x0) * sx);
  const vh = Math.min(h - vy, (view.y1 - view.y0) * sy);
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(vx + 0.5, vy + 0.5, Math.max(2, vw - 1), Math.max(2, vh - 1));
  ctx.restore();
}

// ---------------------------------------------------------------- maps (piece 4)

export interface MapTheme {
  sand: string;
  sandSide: string;
  sandLine: string;
  ground: string;
  groundAlt: string;
  groundEdge: string;
  path: string;
  water: string;
  pit: string;
  ice: string;
}

export const MAP_THEME: Record<MapId, MapTheme> = {
  island: { sand: SAND, sandSide: SAND_SIDE, sandLine: SAND_LINE, ground: GRASS, groundAlt: GRASS_LIGHT, groundEdge: "#4C9A3E", path: "#F2E0AA", water: "#2E93CF", pit: "#1E2F45", ice: "#9FE3FF" },
  lagoon: { sand: "#F7E6B8", sandSide: "#E2C482", sandLine: "#C2974E", ground: "#86CE62", groundAlt: "#A0DF78", groundEdge: "#4C9A3E", path: "#F2E0AA", water: "#2E93CF", pit: "#1E2F45", ice: "#9FE3FF" },
  ruins: { sand: "#E3D2A6", sandSide: "#C6B183", sandLine: "#9C875B", ground: "#BDB7A6", groundAlt: "#CBC5B4", groundEdge: "#756D5C", path: "#D6CBAA", water: "#2E93CF", pit: "#1E2F45", ice: "#9FE3FF" },
  frost: { sand: "#DCEBF2", sandSide: "#B5CFDC", sandLine: "#8CA9B8", ground: "#EAF4FA", groundAlt: "#D8E9F4", groundEdge: "#93B6C9", path: "#CBE0EE", water: "#2E93CF", pit: "#1E2F45", ice: "#9FE3FF" },
  spire: { sand: "#CFC8BA", sandSide: "#A8A294", sandLine: "#7E786C", ground: "#C6C0B2", groundAlt: "#D6D0C2", groundEdge: "#7E786C", path: "#E9DEC4", water: "#2E93CF", pit: "#1E2F45", ice: "#9FE3FF" },
};

/** Animated sea plus the ground of one map. Walls, rocks and bushes are drawn as entities. */
export function drawArena(ctx: CanvasRenderingContext2D, t: number, map: MapDef, view: View): void {
  drawSea(ctx, view, t);
  const th = MAP_THEME[map.id];
  switch (map.id) {
    case "island":
      drawIsland(ctx, t);
      break;
    case "lagoon":
      drawLagoon(ctx, map, t, th);
      break;
    case "ruins":
      drawRuins(ctx, map, t, th);
      break;
    case "frost":
      drawFrost(ctx, map, t, th);
      break;
    case "spire":
      drawSpire(ctx, map, t, th);
      break;
  }
}

/** Foam, sand ring and the grassy/stone ground of a map island. */
function drawMapBase(ctx: CanvasRenderingContext2D, t: number, th: MapTheme): void {
  const M = ISLAND_MARGIN;
  const W = WORLD_W;
  const H = WORLD_H;
  ctx.save();
  ctx.setLineDash([24, 20]);
  ctx.lineDashOffset = -t * 12;
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 6;
  rr(ctx, -M - 15, -M - 15, W + 2 * M + 30, H + 2 * M + 30, 104);
  ctx.stroke();
  ctx.setLineDash([10, 36]);
  ctx.lineDashOffset = -t * 8;
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 4.5;
  rr(ctx, -M - 31, -M - 31, W + 2 * M + 62, H + 2 * M + 62, 116);
  ctx.stroke();
  ctx.restore();
  fillRR(ctx, -M - 2, -M + 18, W + 2 * M + 4, H + 2 * M, 100, th.sandSide);
  strokeRR(ctx, -M - 2, -M + 18, W + 2 * M + 4, H + 2 * M, 100, th.sandLine, 6);
  fillRR(ctx, -M, -M, W + 2 * M, H + 2 * M, 100, th.sand);
  strokeRR(ctx, -M, -M, W + 2 * M, H + 2 * M, 100, th.sandLine, 6);
  strokeRR(ctx, -M + 14, -M + 14, W + 2 * M - 28, H + 2 * M - 28, 90, "rgba(255,255,255,0.35)", 5);
  fillRR(ctx, 0, 0, W, H, 46, th.ground);
}

/** Clip to the arena ground, draw inside `fn`, then erase the clip. */
function inGround(ctx: CanvasRenderingContext2D, fn: () => void): void {
  ctx.save();
  rr(ctx, 0, 0, WORLD_W, WORLD_H, 46);
  ctx.clip();
  fn();
  ctx.restore();
}

function waveMarks(ctx: CanvasRenderingContext2D, r: Rect, t: number): void {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  const n = Math.max(2, Math.floor(r.h / 170));
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < 2; j++) {
      const hx = hash(r.x + 3 + j * 17, r.y + k * 29);
      const hy = hash(r.y + 7 + j * 11, r.x + k * 41);
      const px = r.x + r.w * (0.28 + 0.44 * hx) + Math.sin(t * 0.9 + k + j) * 5;
      const py = r.y + 60 + ((r.h - 120) * (k + 0.15 + 0.6 * hy)) / Math.max(1, n);
      ctx.beginPath();
      ctx.arc(px, py, 12, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBridge(ctx: CanvasRenderingContext2D, r: Rect): void {
  ellipse(ctx, r.x + r.w / 2, r.y + r.h / 2 + 8, r.w * 0.56, r.h * 0.56, "rgba(14,52,72,0.22)");
  fillRR(ctx, r.x, r.y, r.w, r.h, 9, "#C0854A");
  strokeRR(ctx, r.x, r.y, r.w, r.h, 9, "#6E4520", 5);
  ctx.save();
  rr(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 7);
  ctx.clip();
  ctx.strokeStyle = "rgba(110,69,32,0.5)";
  ctx.lineWidth = 2.6;
  if (r.w >= r.h) {
    for (let x = r.x + 14; x < r.x + r.w; x += 17) {
      ctx.beginPath();
      ctx.moveTo(x, r.y);
      ctx.lineTo(x, r.y + r.h);
      ctx.stroke();
    }
    fillRR(ctx, r.x, r.y, r.w, 9, 3, "#8A5A2B");
    fillRR(ctx, r.x, r.y + r.h - 9, r.w, 9, 3, "#8A5A2B");
  } else {
    for (let y = r.y + 14; y < r.y + r.h; y += 17) {
      ctx.beginPath();
      ctx.moveTo(r.x, y);
      ctx.lineTo(r.x + r.w, y);
      ctx.stroke();
    }
    fillRR(ctx, r.x, r.y, 9, r.h, 3, "#8A5A2B");
    fillRR(ctx, r.x + r.w - 9, r.y, 9, r.h, 3, "#8A5A2B");
  }
  ctx.restore();
}

function drawLagoon(ctx: CanvasRenderingContext2D, map: MapDef, t: number, th: MapTheme): void {
  drawMapBase(ctx, t, th);
  inGround(ctx, () => {
    for (const p of PATCHES) ellipse(ctx, p.x, p.y, p.rx, p.ry, p.light ? "rgba(160,223,120,0.6)" : "rgba(104,180,72,0.4)", undefined, 0, p.rot);
    ctx.strokeStyle = "rgba(64,145,58,0.6)";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    for (const tf of TUFTS) {
      ctx.beginPath();
      ctx.moveTo(tf.x - tf.s, tf.y - tf.s * 1.1);
      ctx.lineTo(tf.x, tf.y);
      ctx.lineTo(tf.x + tf.s, tf.y - tf.s * 1.2);
      ctx.stroke();
    }
    // Water channels
    for (const r of map.water) {
      ellipse(ctx, r.x + r.w / 2, r.y + r.h / 2, r.w / 2 + 16, r.h / 2 + 10, "rgba(224,190,119,0.9)");
      fillRR(ctx, r.x, r.y, r.w, r.h, 18, th.water);
      fillRR(ctx, r.x + 22, r.y - 10, r.w - 44, r.h + 20, 14, "rgba(90,200,240,0.35)");
      strokeRR(ctx, r.x + 5, r.y - 6, r.w - 10, r.h + 12, 16, "rgba(255,255,255,0.65)", 4);
      waveMarks(ctx, r, t);
    }
  });
  strokeRR(ctx, 0, 0, WORLD_W, WORLD_H, 46, th.groundEdge, 6);
  for (const b of map.bridges) drawBridge(ctx, b);
}

function drawRuins(ctx: CanvasRenderingContext2D, map: MapDef, t: number, th: MapTheme): void {
  drawMapBase(ctx, t, th);
  inGround(ctx, () => {
    const tile = 96;
    for (let gy = 0; gy < WORLD_H / tile; gy++) {
      for (let gx = 0; gx < WORLD_W / tile; gx++) {
        if ((gx + gy) % 2 === 0) fillRR(ctx, gx * tile + 3, gy * tile + 3, tile - 6, tile - 6, 6, "rgba(214,207,190,0.5)");
      }
    }
    ctx.strokeStyle = "rgba(117,109,92,0.42)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_W; x += tile) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_H);
    }
    for (let y = 0; y <= WORLD_H; y += tile) {
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y);
    }
    ctx.stroke();
    // Gate paths through the four sides
    fillRR(ctx, 768, 0, 64, WORLD_H, 0, "rgba(214,203,170,0.5)");
    fillRR(ctx, 0, 568, WORLD_W, 64, 0, "rgba(214,203,170,0.5)");
    // Moss and rubble
    for (let i = 0; i < 26; i++) {
      const x = 80 + hash(i, 3) * 1440;
      const y = 80 + hash(i, 7) * 1040;
      ellipse(ctx, x, y, 26 + hash(i, 11) * 38, 14 + hash(i, 13) * 18, i % 2 === 0 ? "rgba(120,170,92,0.35)" : "rgba(104,98,84,0.28)", undefined, 0, hash(i, 17) * 3);
    }
    // Central rosette
    ellipse(ctx, 800, 600, 150, 130, undefined, "rgba(140,130,110,0.45)", 6);
    ellipse(ctx, 800, 600, 96, 82, undefined, "rgba(140,130,110,0.35)", 4);
    ctx.strokeStyle = "rgba(104,98,84,0.35)";
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 7; i++) {
      const x = 140 + hash(i, 23) * 1320;
      const y = 140 + hash(i, 29) * 920;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 22, y + 14);
      ctx.lineTo(x + 38, y + 8);
      ctx.lineTo(x + 54, y + 28);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(70,64,52,0.08)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = 110 + i * 140;
      ellipse(ctx, 800, y, 200 + i * 160, 60, "rgba(70,64,52,0.06)");
    }
    void t;
  });
  strokeRR(ctx, 0, 0, WORLD_W, WORLD_H, 46, th.groundEdge, 6);
}

function drawFrost(ctx: CanvasRenderingContext2D, map: MapDef, t: number, th: MapTheme): void {
  drawMapBase(ctx, t, th);
  inGround(ctx, () => {
    for (const p of PATCHES) ellipse(ctx, p.x, p.y, p.rx, p.ry, p.light ? "rgba(255,255,255,0.7)" : "rgba(200,224,238,0.65)", undefined, 0, p.rot);
    // Slope bands with downhill chevrons
    for (const r of map.ramps) {
      fillRR(ctx, r.x, r.y, r.w, r.h, 10, "rgba(180,210,228,0.6)");
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      for (let x = r.x + 22; x < r.x + r.w - 8; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, r.y + 8);
        ctx.lineTo(x + 12, r.y + r.h / 2);
        ctx.lineTo(x, r.y + r.h - 8);
        ctx.stroke();
      }
    }
    // Snow sparkle dots
    for (let i = 0; i < 60; i++) {
      const x = 30 + hash(i, 41) * 1540;
      const y = 30 + hash(i, 43) * 1140;
      circle(ctx, x, y, 1.8 + hash(i, 47) * 1.8, "rgba(255,255,255,0.8)");
    }
    // Ice patches
    for (const c of map.ice) {
      ellipse(ctx, c.x + 4, c.y + 6, c.r * 1.02, c.r * 0.92, "rgba(90,140,170,0.28)");
      circle(ctx, c.x, c.y, c.r, "rgba(150,222,250,0.9)", "#FFFFFF", 5);
      ctx.save();
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r - 4, 0, Math.PI * 2);
      ctx.clip();
      ellipse(ctx, c.x - c.r * 0.25, c.y - c.r * 0.32, c.r * 0.55, c.r * 0.3, "rgba(255,255,255,0.55)", undefined, 0, -0.5);
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      for (const off of [-0.4, 0.15, 0.5]) {
        ctx.beginPath();
        ctx.moveTo(c.x - c.r * 0.7, c.y + c.r * (off + 0.35));
        ctx.lineTo(c.x + c.r * 0.25, c.y + c.r * (off - 0.55));
        ctx.stroke();
      }
      ctx.restore();
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + c.x * 0.03);
      ctx.fillStyle = `rgba(255,255,255,${(0.45 + 0.45 * tw).toFixed(2)})`;
      for (const [dx, dy] of [
        [-0.45, -0.15],
        [0.3, 0.25],
      ]) {
        ctx.beginPath();
        const sx = c.x + dx * c.r;
        const sy = c.y + dy * c.r;
        ctx.moveTo(sx - 6, sy);
        ctx.lineTo(sx + 6, sy);
        ctx.moveTo(sx, sy - 6);
        ctx.lineTo(sx, sy + 6);
        ctx.stroke();
      }
    }
  });
  strokeRR(ctx, 0, 0, WORLD_W, WORLD_H, 46, th.groundEdge, 6);
}

function drawSpire(ctx: CanvasRenderingContext2D, map: MapDef, t: number, th: MapTheme): void {
  drawMapBase(ctx, t, th);
  inGround(ctx, () => {
    for (const p of PATCHES) ellipse(ctx, p.x, p.y, p.rx, p.ry, p.light ? "rgba(222,216,202,0.55)" : "rgba(150,144,130,0.3)", undefined, 0, p.rot);
    // Stone rings and faint paving
    for (const r of [640, 480, 330, 210]) {
      ellipse(ctx, 800, 600, r * 1.08, r * 0.94, undefined, "rgba(126,120,108,0.35)", 5);
    }
    ctx.strokeStyle = "rgba(126,120,108,0.28)";
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(800 + Math.cos(a) * 190, 600 + Math.sin(a) * 190);
      ctx.lineTo(800 + Math.cos(a) * 900, 600 + Math.sin(a) * 900);
      ctx.stroke();
    }
    // Corner towers
    for (const [x, y] of [
      [110, 110],
      [1490, 110],
      [1490, 1090],
      [110, 1090],
    ]) {
      circle(ctx, x, y, 62, "rgba(150,144,130,0.35)", "rgba(126,120,108,0.45)", 5);
      circle(ctx, x, y, 36, "rgba(222,216,202,0.6)", "rgba(126,120,108,0.4)", 4);
    }
    // The deep pit around the tower
    for (const c of map.pits) {
      circle(ctx, c.x, c.y, c.r + 12, "rgba(104,98,86,0.75)");
      circle(ctx, c.x, c.y, c.r, th.pit, "#5E5646", 8);
      circle(ctx, c.x, c.y, c.r * 0.8, "#15223A");
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r * 0.62, Math.PI * 1.1, Math.PI * 1.55);
      ctx.stroke();
      void t;
    }
    // Ramps and the tower platform on the high ground
    for (const r of map.ramps) {
      fillRR(ctx, r.x, r.y + 7, r.w, r.h, 12, "rgba(60,54,44,0.28)");
      fillRR(ctx, r.x, r.y, r.w, r.h, 12, "#E4DAC3");
      strokeRR(ctx, r.x, r.y, r.w, r.h, 12, "#8B7B5C", 6);
      ctx.strokeStyle = "rgba(139,123,92,0.45)";
      ctx.lineWidth = 3;
      if (r.w >= r.h) {
        for (let x = r.x + 26; x < r.x + r.w - 10; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, r.y + 10);
          ctx.lineTo(x, r.y + r.h - 10);
          ctx.stroke();
        }
      } else {
        for (let y = r.y + 26; y < r.y + r.h - 10; y += 36) {
          ctx.beginPath();
          ctx.moveTo(r.x + 10, y);
          ctx.lineTo(r.x + r.w - 10, y);
          ctx.stroke();
        }
      }
    }
    fillRR(ctx, 742, 546, 128, 128, 16, "rgba(60,54,44,0.28)");
    fillRR(ctx, 738, 538, 124, 124, 16, "#F3E8CF");
    strokeRR(ctx, 738, 538, 124, 124, 16, "#8B7B5C", 6);
    fillRR(ctx, 762, 562, 76, 76, 12, "#E9D9B4");
    strokeRR(ctx, 762, 562, 76, 76, 12, "#B49B6B", 4);
    ctx.fillStyle = "#8B7B5C";
    ctx.beginPath();
    ctx.moveTo(800, 574);
    ctx.lineTo(826, 600);
    ctx.lineTo(800, 626);
    ctx.lineTo(774, 600);
    ctx.closePath();
    ctx.fill();
    circle(ctx, 800, 600, 8, "#F3E8CF");
  });
  strokeRR(ctx, 0, 0, WORLD_W, WORLD_H, 46, th.groundEdge, 6);
}

/** Small top-down preview of a map for the picker cards. Fits any w x h box (4:3 looks best). */
export function drawMapThumb(ctx: CanvasRenderingContext2D, map: MapDef, w: number, h: number): void {
  const th = MAP_THEME[map.id];
  const k = Math.min(w / WORLD_W, h / WORLD_H);
  const ox = (w - WORLD_W * k) / 2;
  const oy = (h - WORLD_H * k) / 2;
  const X = (v: number): number => ox + v * k;
  const Y = (v: number): number => oy + v * k;
  ctx.clearRect(0, 0, w, h);
  fillRR(ctx, 0, 0, w, h, 8, th.water);
  if (map.id === "island") {
    fillRR(ctx, X(-40), Y(-40), (WORLD_W + 80) * k, (WORLD_H + 80) * k, 8, th.sand);
    fillRR(ctx, X(0), Y(0), WORLD_W * k, WORLD_H * k, 6, th.ground);
    ellipse(ctx, X(800), Y(600), 178 * k, 158 * k, th.path);
  } else {
    fillRR(ctx, X(-60), Y(-60), (WORLD_W + 120) * k, (WORLD_H + 120) * k, 8, th.sand);
    fillRR(ctx, X(0), Y(0), WORLD_W * k, WORLD_H * k, 6, th.ground);
  }
  for (const r of map.water) fillRR(ctx, X(r.x), Y(r.y), r.w * k, r.h * k, 2, th.water);
  for (const c of map.ice) circle(ctx, X(c.x), Y(c.y), c.r * k, th.ice);
  for (const c of map.pits) circle(ctx, X(c.x), Y(c.y), c.r * k, th.pit);
  for (const c of map.ice) circle(ctx, X(c.x), Y(c.y), c.r * k, undefined, "rgba(255,255,255,0.8)", 1.2);
  for (const r of map.bridges) fillRR(ctx, X(r.x), Y(r.y), r.w * k, r.h * k, 2, "#C0854A");
  for (const r of map.ramps) fillRR(ctx, X(r.x), Y(r.y), r.w * k, r.h * k, 2, "#E4DAC3");
  for (const c of map.bushes) circle(ctx, X(c.x), Y(c.y), Math.max(2, c.r * k * 0.9), "rgba(62,152,64,0.8)");
  for (const c of map.rocks) circle(ctx, X(c.x), Y(c.y), Math.max(2, c.r * k), "#90A4B8");
  for (const r of map.walls) fillRR(ctx, X(r.x), Y(r.y), Math.max(2, r.w * k), Math.max(2, r.h * k), 1.2, "#7E6238");
  if (map.id === "spire") {
    fillRR(ctx, X(738), Y(538), 124 * k, 124 * k, 2, "#F3E8CF");
    fillRR(ctx, X(762), Y(562), 76 * k, 76 * k, 2, "#B49B6B");
  }
}
