// Wind-Waker-flavoured arena art: bright sea, sandy island, grassy field, stone blocks,
// boulders, bushes and arrows. All shapes are drawn in code.
import { WORLD_H, WORLD_W } from "../shared/constants";
import { BUSHES, ROCKS, WALLS, type Circle, type Rect } from "../shared/map";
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
): void {
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  ctx.clearRect(0, 0, w, h);
  fillRR(ctx, 0, 0, w, h, 10, SAND);
  fillRR(ctx, 2 + 4 * sx, 2 + 4 * sy, w - 4 - 8 * sx, h - 4 - 8 * sy, 8, GRASS);
  ellipse(ctx, 800 * sx, 600 * sy, 178 * sx, 158 * sy, "#F2E0AA");

  for (const wall of WALLS) {
    fillRR(ctx, wall.x * sx, wall.y * sy, Math.max(2, wall.w * sx), Math.max(2, wall.h * sy), 1.5, STONE_SIDE);
    strokeRR(ctx, wall.x * sx, wall.y * sy, Math.max(2, wall.w * sx), Math.max(2, wall.h * sy), 1.5, "rgba(126,98,56,0.6)", 1);
  }
  for (const c of BUSHES) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx * 0.8), "rgba(62,152,64,0.75)");
  for (const c of ROCKS) circle(ctx, c.x * sx, c.y * sy, Math.max(1.4, c.r * sx * 0.8), ROCK_SHADE);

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
