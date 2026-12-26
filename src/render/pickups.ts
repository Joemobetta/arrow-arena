// Original code-drawn pickups: power-up orbs and health packs that drop on the map.
import { BUFF_INFO, type BuffKey } from "../shared/rules";
import { OUT, circle, ellipse } from "./draw";

/** Small filled and stroked rounded box for the icons. */
function fillRR2(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  lw: number,
): void {
  ctx.fillStyle = fill;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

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
  } else if (buff === "guard") {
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
  } else if (buff === "shield") {
    // Shield Charge: an instant round bubble.
    circle(ctx, x, cy, 11.5, "#CFEFFF", OUT, 2.6);
    circle(ctx, x, cy, 11.5, undefined, color, 3);
    circle(ctx, x - 4.5, cy - 4.5, 2.8, "#FFFFFF");
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(x, cy, 5.5, Math.PI * 0.15, Math.PI * 1.15);
    ctx.stroke();
  } else if (buff === "haste") {
    // Haste Burst: speed lines with an arrow head.
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5.5;
    for (const dy of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(x - 11, cy + dy);
      ctx.lineTo(x + (dy === 0 ? 5 : 1), cy + dy);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    for (const dy of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(x - 11, cy + dy);
      ctx.lineTo(x + (dy === 0 ? 5 : 1), cy + dy);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 12, cy);
    ctx.lineTo(x + 3, cy - 6.5);
    ctx.lineTo(x + 3, cy + 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (buff === "vamp") {
    // Vampiric Tip: a blood drop with a fang glint.
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, cy - 12);
    ctx.bezierCurveTo(x + 10, cy - 1, x + 9, cy + 10, x, cy + 11);
    ctx.bezierCurveTo(x - 9, cy + 10, x - 10, cy - 1, x, cy - 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.moveTo(x - 3, cy + 1);
    ctx.lineTo(x - 0.5, cy + 8);
    ctx.lineTo(x + 2, cy + 1);
    ctx.closePath();
    ctx.fill();
  } else if (buff === "bouncy") {
    // Bouncy Shot: an arrow zig-zagging off a wall.
    ctx.fillStyle = "#FFFFFF";
    fillRR2(ctx, x - 11, cy + 8, 22, 4, 2, color, 2);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 10, cy - 9);
    ctx.lineTo(x - 1, cy + 5);
    ctx.lineTo(x + 9, cy - 10);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x - 10, cy - 9);
    ctx.lineTo(x - 1, cy + 5);
    ctx.lineTo(x + 9, cy - 10);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 12, cy - 12);
    ctx.lineTo(x + 3, cy - 10);
    ctx.lineTo(x + 8, cy - 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (buff === "twin") {
    // Twin Shot: two arrows side by side.
    for (const dy of [-5, 5]) {
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 10, cy + dy);
      ctx.lineTo(x + 6, cy + dy);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x - 10, cy + dy);
      ctx.lineTo(x + 6, cy + dy);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 13, cy + dy);
      ctx.lineTo(x + 5, cy + dy - 4.2);
      ctx.lineTo(x + 5, cy + dy + 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (buff === "heavy") {
    // Heavy Tip: a big weight.
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, cy - 5, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x, cy - 5, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - 9, cy - 4);
    ctx.lineTo(x + 9, cy - 4);
    ctx.lineTo(x + 11, cy + 10);
    ctx.lineTo(x - 11, cy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 10px Fredoka, 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("KG", x, cy + 3.5);
  } else {
    // Golden Orb: a shining gold star.
    ctx.fillStyle = "#FFD34E";
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? 12 : 5.2;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = x + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    circle(ctx, x - 3, cy - 3, 2.2, "#FFF7C2");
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
