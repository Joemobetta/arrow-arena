// Animated title background: the sunny island with a few archers hanging out.
import { drawArcher } from "./character";
import { drawIsland, drawSea } from "./world";

interface Extra {
  x: number;
  y: number;
  skin: number;
  aim: number;
  phase: number;
  charging: boolean;
}

// Two archers on each side of the title card.
const TRIO: Extra[] = [
  { x: 250, y: 715, skin: 0, aim: 0.05, phase: 0.3, charging: true },
  { x: 360, y: 815, skin: 3, aim: -0.2, phase: 1.9, charging: false },
  { x: 1250, y: 815, skin: 4, aim: -0.1, phase: 3.1, charging: false },
  { x: 1350, y: 715, skin: 2, aim: -3.04, phase: 4.4, charging: false },
];

function blinkAt(t: number, phase: number): number {
  const c = ((t * 0.34 + phase * 0.71) % 1 + 1) % 1;
  return c > 0.955 ? 0.1 : 1;
}

export function drawTitleScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  if (w <= 0 || h <= 0) return;
  // Fit the whole island, plus a ring of sea, on any screen shape.
  const scale = Math.max(w / 2050, h / 1500);
  const cx = 800;
  const cy = 560;
  const hw = w / 2 / scale;
  const hh = h / 2 / scale;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  ctx.beginPath();
  ctx.rect(cx - hw - 2, cy - hh - 2, hw * 2 + 4, hh * 2 + 4);
  ctx.clip();

  drawSea(ctx, { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh }, t);
  drawIsland(ctx, t);

  for (const a of [...TRIO].sort((p, q) => p.y - q.y)) {
    const cycle = ((t * 0.42 + a.phase * 0.37) % 1 + 1) % 1;
    const drawing = a.charging && cycle < 0.62;
    const charge = drawing ? Math.min(1, cycle / 0.46) : 0;
    drawArcher(ctx, a.x, a.y, {
      skin: a.skin,
      aim: a.aim,
      time: t,
      phase: a.phase,
      move: 0,
      charge,
      drawing,
      recoil: drawing ? 0 : Math.max(0, 1 - cycle * 14),
      hit: 0,
      dead: 0,
      spawn: 1,
      blink: blinkAt(t, a.phase),
    });
  }
  ctx.restore();
}
