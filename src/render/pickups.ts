// Original code-drawn pickups: power-up orbs and health packs that drop on the map.
import { BUFF_INFO, type BuffKey } from "../shared/rules";
import { OUT, circle, ellipse } from "./draw";

function star(ctx: CanvasRenderingContext2D, x: number, y: number, outer: number, inner: number, points: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Draw one pickup at a world position. `ttl` is seconds left on the ground. */
export function drawPickup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  kind: "item" | "health",
  buffRaw: string,
  t: number,
  ttl: number,
): void {
  const buff = (BUFF_INFO[buffRaw as BuffKey] ? buffRaw : "power") as BuffKey;
  const color = kind === "health" ? "#7FE05A" : BUFF_INFO[buff].color;
  const bob = Math.sin(t * 3 + x * 0.01) * 4;
  const cy = y + bob;
  // Blink in the last three seconds before it fades away.
  const fading = ttl < 3;
  const alpha = fading ? 0.45 + 0.55 * Math.abs(Math.sin(t * 9)) : 1;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Ground shadow and glow ring
  ellipse(ctx, x, y + 10, 20, 7, "rgba(24,56,79,0.22)");
  const pulse = 0.5 + 0.5 * Math.sin(t * 4 + x * 0.02);
  circle(ctx, x, cy, 27 + pulse * 3, "rgba(255,255,255,0.22)");
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 7]);
  ctx.lineDashOffset = -t * 26;
  ctx.beginPath();
  ctx.arc(x, cy, 27 + pulse * 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bubble body
  circle(ctx, x, cy, 20, "#FFF7E0", OUT, 3.5);
  circle(ctx, x - 6, cy - 7, 5.5, "rgba(255,255,255,0.8)");
  circle(ctx, x, cy, 16, undefined, color, 3);

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (kind === "health") {
    // A red heart on a green badge.
    ctx.fillStyle = "#FF5C6C";
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, cy + 9);
    ctx.bezierCurveTo(x - 16, cy - 2, x - 9, cy - 12, x, cy - 5);
    ctx.bezierCurveTo(x + 9, cy - 12, x + 16, cy - 2, x, cy + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (buff === "power") {
    // Lightning bolt: more damage.
    ctx.fillStyle = "#FFB03D";
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + 2, cy - 11);
    ctx.lineTo(x - 7, cy + 1);
    ctx.lineTo(x - 1, cy + 1);
    ctx.lineTo(x - 3, cy + 11);
    ctx.lineTo(x + 8, cy - 2);
    ctx.lineTo(x + 1, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (buff === "rapid") {
    // Double chevron: faster attacks.
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 6;
    for (const dx of [-6, 3]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - 4, cy - 8);
      ctx.lineTo(x + dx + 5, cy);
      ctx.lineTo(x + dx - 4, cy + 8);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (const dx of [-6, 3]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - 4, cy - 8);
      ctx.lineTo(x + dx + 5, cy);
      ctx.lineTo(x + dx - 4, cy + 8);
      ctx.stroke();
    }
  } else if (buff === "swift") {
    // Feather-like wings: faster feet.
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.quadraticCurveTo(11, -10, 16, 1);
      ctx.quadraticCurveTo(10, 7, 2, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Shield: a guard bubble.
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, cy - 11);
    ctx.lineTo(x + 10, cy - 7);
    ctx.quadraticCurveTo(x + 10, cy + 7, x, cy + 12);
    ctx.quadraticCurveTo(x - 10, cy + 7, x - 10, cy - 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 4, cy);
    ctx.lineTo(x - 1, cy + 3);
    ctx.lineTo(x + 5, cy - 4);
    ctx.stroke();
  }

  // Label above the orb (short, clear, readable on a phone)
  ctx.font = "700 12px Fredoka, 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = kind === "health" ? "+HP" : BUFF_INFO[buff].name.toUpperCase();
  const tw = Math.max(38, ctx.measureText(label).width + 14);
  const ly = cy - 40 + Math.sin(t * 3 + x * 0.01) * 2;
  ctx.fillStyle = "rgba(24,56,79,0.82)";
  ctx.beginPath();
  ctx.roundRect(x - tw / 2, ly - 10, tw, 20, 10);
  ctx.fill();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(label, x, ly + 0.5);
  ctx.restore();

  // Small star sparkle so pickups read on a busy field.
  ctx.save();
  ctx.globalAlpha = alpha * (0.35 + 0.4 * pulse);
  ctx.fillStyle = "#FFFFFF";
  star(ctx, x + 18, cy - 16, 5 + pulse * 2, 1.8, 4, t * 1.5);
  ctx.fill();
  ctx.restore();
}
