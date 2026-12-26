// Original cartoon weapon art: held weapons, flying shots, slash arcs, bursts, sentries and
// the little icons on the weapon picker cards. Everything is drawn with canvas paths.
import type { WeaponDef, WeaponKind } from "../shared/weapons";
import { OUT, circle, ellipse, fillRR, mixColor, seededRandom, strokeRR } from "./draw";
import type { Skin } from "./skins";

const TAU = Math.PI * 2;

/** Draw the arm and the held weapon at the archer's shoulder, pointing along aim. */
export function drawHeldWeapon(
  ctx: CanvasRenderingContext2D,
  sk: Skin,
  aim: number,
  wp: WeaponDef,
  drawing: boolean,
  charge: number,
  recoil: number,
): void {
  const c = Math.cos(aim);
  const s = Math.sin(aim);
  const sx = c * 10;
  const sy = s * 10;
  const back = recoil * 7;
  const ax = c * (25 - back);
  const ay = s * (25 - back) - 2;

  // Arm from shoulder to the grip
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ax - c * 4, ay - s * 4);
  ctx.stroke();
  ctx.strokeStyle = sk.skin;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ax - c * 4, ay - s * 4);
  ctx.stroke();

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(aim - recoil * 0.2);
  drawWeaponShape(ctx, wp, drawing, charge, recoil);
  // Hand on the grip
  circle(ctx, 0, 0, 6.6, sk.skin, OUT, 3);
  ctx.restore();
}

/** The weapon itself, in local space, pointing toward +x. Roughly 60 units long. */
export function drawWeaponShape(ctx: CanvasRenderingContext2D, wp: WeaponDef, drawing = false, charge = 0, recoil = 0): void {
  const col = wp.color;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const swing = (1 - Math.max(0, Math.min(1, recoil))) * 1.1 - 0.55;

  switch (wp.cls) {
    case "melee": {
      // Blade weapons: grip, guard and a bright blade. Swing sweeps the blade through an arc.
      ctx.save();
      ctx.rotate(swing);
      const long = wp.meleeRange >= 140 ? 1.55 : wp.meleeRange >= 100 ? 1.2 : wp.meleeRange >= 90 ? 1.0 : 0.8;
      fillRR(ctx, -6, -3, 18, 6, 3, "#A0653A");
      strokeRR(ctx, -6, -3, 18, 6, 3, OUT, 2.6);
      if (wp.key === "warhammer" || wp.key === "battleaxe") {
        // Axe or hammer head at the end of a long handle
        fillRR(ctx, 6, -2.6, 30 * long, 5.2, 2.6, "#B57B45");
        strokeRR(ctx, 6, -2.6, 30 * long, 5.2, 2.6, OUT, 2.6);
        const hx = 10 + 26 * long;
        if (wp.key === "warhammer") {
          fillRR(ctx, hx, -11, 13, 22, 4, col);
          strokeRR(ctx, hx, -11, 13, 22, 4, OUT, 3);
          circle(ctx, hx + 6.5, 0, 3, "#FFE27A", OUT, 2);
        } else {
          ctx.beginPath();
          ctx.moveTo(hx, -3);
          ctx.quadraticCurveTo(hx + 6, -17, hx + 17, -11);
          ctx.quadraticCurveTo(hx + 9, 0, hx + 17, 11);
          ctx.quadraticCurveTo(hx + 6, 17, hx, 3);
          ctx.closePath();
          ctx.fillStyle = col;
          ctx.fill();
          ctx.strokeStyle = OUT;
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      } else if (wp.key === "scythe") {
        fillRR(ctx, -4, -2.6, 34, 5.2, 2.6, "#B57B45");
        strokeRR(ctx, -4, -2.6, 34, 5.2, 2.6, OUT, 2.6);
        ctx.beginPath();
        ctx.moveTo(28, -2);
        ctx.quadraticCurveTo(46, -16, 50, 10);
        ctx.quadraticCurveTo(38, 0, 26, 3);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (wp.key === "spear") {
        fillRR(ctx, -8, -2.4, 58, 4.8, 2.4, "#B57B45");
        strokeRR(ctx, -8, -2.4, 58, 4.8, 2.4, OUT, 2.6);
        ctx.beginPath();
        ctx.moveTo(66, 0);
        ctx.lineTo(50, -8);
        ctx.lineTo(53, 0);
        ctx.lineTo(50, 8);
        ctx.closePath();
        ctx.fillStyle = "#E6F0F7";
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 2.8;
        ctx.stroke();
      } else if (wp.key === "daggers") {
        for (const dy of [-6, 6]) {
          ctx.beginPath();
          ctx.moveTo(6, dy - 3);
          ctx.lineTo(30, dy);
          ctx.lineTo(6, dy + 3);
          ctx.closePath();
          ctx.fillStyle = "#E6F0F7";
          ctx.fill();
          ctx.strokeStyle = OUT;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      } else {
        // Sword: wide blade with a bright edge and a guard
        const len = 40 * long;
        ctx.beginPath();
        ctx.moveTo(6, -5.5);
        ctx.lineTo(6 + len - 8, -5.5);
        ctx.lineTo(6 + len, 0);
        ctx.lineTo(6 + len - 8, 5.5);
        ctx.lineTo(6, 5.5);
        ctx.closePath();
        ctx.fillStyle = wp.key === "katana" ? "#F4FAFF" : col;
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 3;
        ctx.stroke();
        fillRR(ctx, 2, -9, 6, 18, 3, "#FFE27A");
        strokeRR(ctx, 2, -9, 6, 18, 3, OUT, 2.4);
      }
      ctx.restore();
      return;
    }
    case "launcher": {
      // Fat tube with a dark mouth and a coloured band
      fillRR(ctx, -8, -8, 46, 16, 7, col);
      strokeRR(ctx, -8, -8, 46, 16, 7, OUT, 3.4);
      fillRR(ctx, 30, -9.5, 9, 19, 4, "#3A5266");
      strokeRR(ctx, 30, -9.5, 9, 19, 4, OUT, 3);
      fillRR(ctx, 4, -9, 7, 18, 3, "#FFE27A");
      strokeRR(ctx, 4, -9, 7, 18, 3, OUT, 2.4);
      if (wp.kind === "rocket") {
        // Rocket nose peeking out
        ctx.beginPath();
        ctx.moveTo(38, -4);
        ctx.lineTo(46, 0);
        ctx.lineTo(38, 4);
        ctx.closePath();
        ctx.fillStyle = "#FF7A3D";
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        circle(ctx, 34, 0, 4.2, "#FFE066", OUT, 2);
      }
      return;
    }
    case "elemental": {
      if (wp.key === "flamethrower") {
        fillRR(ctx, -8, -5, 34, 10, 5, "#FF8A5C");
        strokeRR(ctx, -8, -5, 34, 10, 5, OUT, 3);
        fillRR(ctx, 24, -4, 14, 8, 4, "#FFD34E");
        strokeRR(ctx, 24, -4, 14, 8, 4, OUT, 2.6);
        fillRR(ctx, 2, 3, 12, 10, 3, "#A0653A");
        strokeRR(ctx, 2, 3, 12, 10, 3, OUT, 2.4);
      } else {
        // Staff with a glowing crystal on top
        fillRR(ctx, -8, -2.6, 44, 5.2, 2.6, "#B57B45");
        strokeRR(ctx, -8, -2.6, 44, 5.2, 2.6, OUT, 2.6);
        ctx.beginPath();
        ctx.moveTo(38, -10);
        ctx.lineTo(46, 0);
        ctx.lineTo(38, 10);
        ctx.lineTo(30, 0);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 2.8;
        ctx.stroke();
        circle(ctx, 38, 0, 3.2, "#FFFFFF");
      }
      return;
    }
    case "bow": {
      // Crossbows: a short bow on a stock
      fillRR(ctx, -8, -3, 34, 6, 3, "#B57B45");
      strokeRR(ctx, -8, -3, 34, 6, 3, OUT, 2.6);
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(22, -17);
      ctx.quadraticCurveTo(34, 0, 22, 17);
      ctx.stroke();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(22, -17);
      ctx.quadraticCurveTo(34, 0, 22, 17);
      ctx.stroke();
      ctx.strokeStyle = "#FFF6DC";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(22, -17);
      ctx.lineTo(14, 0);
      ctx.lineTo(22, 17);
      ctx.stroke();
      return;
    }
    case "thrown": {
      if (wp.key === "boomerang") {
        ctx.rotate(0.2);
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(-6, -14);
        ctx.quadraticCurveTo(16, 0, -6, 14);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-6, -14);
        ctx.quadraticCurveTo(16, 0, -6, 14);
        ctx.stroke();
      } else if (wp.key === "bouncyball") {
        circle(ctx, 14, 0, 9, col, OUT, 3);
        circle(ctx, 11, -3, 2.6, "rgba(255,255,255,0.8)");
      } else {
        // A knife in the hand
        fillRR(ctx, -6, -2.6, 16, 5.2, 2.4, "#A0653A");
        strokeRR(ctx, -6, -2.6, 16, 5.2, 2.4, OUT, 2.4);
        ctx.beginPath();
        ctx.moveTo(9, -4.5);
        ctx.lineTo(30, 0);
        ctx.lineTo(9, 4.5);
        ctx.closePath();
        ctx.fillStyle = "#E6F0F7";
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
      return;
    }
    default: {
      // Pistols, rifles, SMGs, shotguns, snipers: a barrel, a body and a grip
      const long = wp.cls === "sniper" ? 52 : wp.cls === "rifle" || wp.cls === "shotgun" ? 44 : wp.cls === "smg" ? 30 : 24;
      const thick = wp.cls === "pistol" ? 8 : wp.cls === "sniper" ? 7 : 10;
      const bodyCol = wp.cls === "pistol" ? col : "#5B7C93";
      // Grip
      ctx.save();
      ctx.translate(4, thick / 2);
      ctx.rotate(0.35);
      fillRR(ctx, 0, 0, 8, 14, 3, "#3A5266");
      strokeRR(ctx, 0, 0, 8, 14, 3, OUT, 2.4);
      ctx.restore();
      // Barrel
      fillRR(ctx, 2, -thick / 2, long, thick, thick / 2, bodyCol);
      strokeRR(ctx, 2, -thick / 2, long, thick, thick / 2, OUT, 3);
      // Accent band at the muzzle
      fillRR(ctx, 2 + long - 9, -thick / 2 - 1, 7, thick + 2, 3, col);
      strokeRR(ctx, 2 + long - 9, -thick / 2 - 1, 7, thick + 2, 3, OUT, 2.2);
      if (wp.cls === "sniper") {
        fillRR(ctx, 12, -thick / 2 - 7, 16, 5, 2.5, "#FFD34E");
        strokeRR(ctx, 12, -thick / 2 - 7, 16, 5, 2.5, OUT, 2);
      }
      if (wp.cls === "shotgun") {
        fillRR(ctx, 4, thick / 2 - 1, long - 10, 4, 2, "#B57B45");
        strokeRR(ctx, 4, thick / 2 - 1, long - 10, 4, 2, OUT, 2);
      }
      if (wp.cls === "pistol" && wp.key === "twinpistols") {
        fillRR(ctx, 4, 4, 16, 6, 3, bodyCol);
        strokeRR(ctx, 4, 4, 16, 6, 3, OUT, 2.4);
      }
      void drawing;
      void charge;
    }
  }
}

/** Small icon for a picker card, centred at (cx, cy) in a size x size box. */
export function drawWeaponIcon(ctx: CanvasRenderingContext2D, wp: WeaponDef, cx: number, cy: number, size: number): void {
  const s = size / 80;
  ctx.save();
  ctx.translate(cx, cy);
  // Soft round badge behind the weapon
  circle(ctx, 0, 0, size * 0.48, "rgba(255,255,255,0.55)", mixColor(wp.color, "#18384F", 0.35), 2);
  ctx.scale(s, s);
  if (wp.cls === "bow" && wp.chargeMs > 0) {
    // Simple bow with a string and arrow
    ctx.rotate(-0.5);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.quadraticCurveTo(18, 0, -14, 26);
    ctx.stroke();
    ctx.strokeStyle = wp.color;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.quadraticCurveTo(18, 0, -14, 26);
    ctx.stroke();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-14, 26);
    ctx.stroke();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.strokeStyle = "#EBCD8E";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(27, -6);
    ctx.lineTo(30, 0);
    ctx.lineTo(27, 6);
    ctx.closePath();
    ctx.fillStyle = "#E6F0F7";
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  } else {
    ctx.rotate(-0.42);
    ctx.translate(-10, 6);
    drawWeaponShape(ctx, wp, false, 0, 0);
  }
  ctx.restore();
}

/** Draw one flying or stuck shot. Called in world space. */
export function drawProjectile(
  ctx: CanvasRenderingContext2D,
  kind: WeaponKind,
  x: number,
  y: number,
  angle: number,
  color: string,
  size: number,
  stuck: boolean,
  charge: number,
  time: number,
  alpha = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  switch (kind) {
    case "arrow":
    case "bolt": {
      ctx.rotate(angle);
      const s = Math.max(0.8, size / 6);
      ctx.scale(s, s);
      const bolt = kind === "bolt";
      // Speed trail
      ctx.strokeStyle = mixColor(color, "#FFFFFF", 0.3);
      ctx.globalAlpha = alpha * 0.45;
      ctx.lineWidth = bolt ? 5 : 4;
      ctx.beginPath();
      ctx.moveTo(-34 - (stuck ? 0 : charge * 14), 0);
      ctx.lineTo(-12, 0);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      // Shaft
      ctx.strokeStyle = OUT;
      ctx.lineWidth = bolt ? 6 : 5;
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      ctx.strokeStyle = bolt ? "#BFD3E2" : "#F0D393";
      ctx.lineWidth = bolt ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(-15, 0);
      ctx.lineTo(10, 0);
      ctx.stroke();
      // Head
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(10, -6);
      ctx.lineTo(13, 0);
      ctx.lineTo(10, 6);
      ctx.closePath();
      ctx.fillStyle = bolt ? color : "#E6F0F7";
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // Fletching or bolt fins
      ctx.fillStyle = bolt ? color : "#FF9E7A";
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      for (const sy of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-7, 0);
        ctx.lineTo(-18, sy * (bolt ? 8 : 7));
        ctx.lineTo(-6, sy * 4.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case "bullet":
    case "pellet": {
      ctx.rotate(angle);
      const len = kind === "bullet" ? 16 : 8;
      const w = Math.max(3, size * 0.9);
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * 0.5;
      ctx.lineWidth = w + 2;
      ctx.beginPath();
      ctx.moveTo(-len * 2.2, 0);
      ctx.lineTo(-len, 0);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      fillRR(ctx, -len / 2, -w / 2, len, w, w / 2, mixColor(color, "#FFE27A", 0.4));
      strokeRR(ctx, -len / 2, -w / 2, len, w, w / 2, OUT, 1.8);
      break;
    }
    case "rocket": {
      ctx.rotate(angle);
      // Flame tail
      const wob = Math.sin(time * 40 + x) * 2;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-28 - wob, 0);
      ctx.lineTo(-10, 4);
      ctx.closePath();
      ctx.fillStyle = "#FFB347";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, -2);
      ctx.lineTo(-20 + wob, 0);
      ctx.lineTo(-10, 2);
      ctx.closePath();
      ctx.fillStyle = "#FFF1A8";
      ctx.fill();
      // Body
      fillRR(ctx, -11, -5.5, 20, 11, 4, "#E6F0F7");
      strokeRR(ctx, -11, -5.5, 20, 11, 4, OUT, 2.6);
      ctx.beginPath();
      ctx.moveTo(9, -5.5);
      ctx.lineTo(18, 0);
      ctx.lineTo(9, 5.5);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-11, -5.5);
      ctx.lineTo(-17, -11);
      ctx.lineTo(-8, -5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-11, 5.5);
      ctx.lineTo(-17, 11);
      ctx.lineTo(-8, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "grenade":
    case "spike": {
      ctx.rotate(time * 6);
      const r = Math.max(6, size);
      if (kind === "spike") {
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rr = i % 2 === 0 ? r + 4.5 : r - 1.5;
          const a = (i / 10) * TAU;
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        circle(ctx, 0, 0, r * 0.45, "#FFE27A", OUT, 2);
      } else {
        circle(ctx, 0, 0, r, "#3E5B70", OUT, 3);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0.4, 2.4);
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.stroke();
        fillRR(ctx, -3, -r - 4, 6, 6, 2, "#FFE27A");
        strokeRR(ctx, -3, -r - 4, 6, 6, 2, OUT, 2);
        circle(ctx, r * 0.4, -r - 7, 2.6 + Math.sin(time * 24) * 1.2, "#FFB347", OUT, 1.6);
      }
      break;
    }
    case "orb": {
      const r = Math.max(6, size) + Math.sin(time * 10 + x * 0.1) * 1.2;
      circle(ctx, 0, 0, r + 3, color, undefined);
      ctx.globalAlpha = alpha * 0.4;
      circle(ctx, 0, 0, r + 8 + Math.sin(time * 8) * 1.5, color);
      ctx.globalAlpha = alpha;
      circle(ctx, 0, 0, r, color, OUT, 2.6);
      circle(ctx, -r * 0.3, -r * 0.3, r * 0.32, "rgba(255,255,255,0.8)");
      break;
    }
    case "flame": {
      ctx.rotate(angle);
      const r = size * (0.9 + Math.sin(time * 30 + x) * 0.15);
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r + 6);
      grad.addColorStop(0, "rgba(255,241,168,0.95)");
      grad.addColorStop(0.45, "rgba(255,138,60,0.8)");
      grad.addColorStop(1, "rgba(255,90,40,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, TAU);
      ctx.fill();
      break;
    }
    case "knife": {
      ctx.rotate(angle + (stuck ? 0 : time * 14));
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.strokeStyle = "#EBCD8E";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, -6);
      ctx.lineTo(24, 0);
      ctx.lineTo(8, 6);
      ctx.closePath();
      ctx.fillStyle = "#E6F0F7";
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      if (kind === "knife" && color !== "#E6F0F7") circle(ctx, -10, 0, 3.4, color, OUT, 2);
      break;
    }
    case "boomerang": {
      ctx.rotate(time * 12 + angle);
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.quadraticCurveTo(18, 0, -14, 14);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.quadraticCurveTo(18, 0, -14, 14);
      ctx.stroke();
      ctx.strokeStyle = "#FFF1C9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -11);
      ctx.quadraticCurveTo(10, 0, -10, 11);
      ctx.stroke();
      break;
    }
    case "chakram": {
      ctx.rotate(time * 18);
      const r = Math.max(8, size);
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 8;
      circle(ctx, 0, 0, r, undefined, OUT, 8);
      circle(ctx, 0, 0, r, undefined, color, 4.6);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 2, Math.sin(a) * 2);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.strokeStyle = OUT;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      circle(ctx, 0, 0, 3, "#FFF1C9", OUT, 2);
      break;
    }
    case "ball": {
      ctx.rotate(time * 8 + angle);
      const r = Math.max(7, size);
      circle(ctx, 0, 0, r, color, OUT, 3);
      circle(ctx, -r * 0.3, -r * 0.3, r * 0.3, "rgba(255,255,255,0.75)");
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0.6, 2.2);
      ctx.stroke();
      break;
    }
    case "axe": {
      ctx.rotate(time * 16 + angle);
      fillRR(ctx, -14, -2.6, 30, 5.2, 2.4, "#B57B45");
      strokeRR(ctx, -14, -2.6, 30, 5.2, 2.4, OUT, 2.4);
      ctx.beginPath();
      ctx.moveTo(8, -3);
      ctx.quadraticCurveTo(14, -16, 24, -10);
      ctx.quadraticCurveTo(16, 0, 24, 10);
      ctx.quadraticCurveTo(14, 16, 8, 3);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      break;
    }
    default:
      circle(ctx, 0, 0, 6, color, OUT, 2.4);
  }
  ctx.restore();
}

/** Bright crescent for a melee swing. progress goes 0 -> 1. */
export function drawSwingArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  arc: number,
  range: number,
  color: string,
  progress: number,
): void {
  const fade = Math.max(0, 1 - progress);
  if (fade <= 0) return;
  const half = arc / 2;
  const sweep = Math.min(1, progress * 2.6);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = fade * 0.9;
  // Arc band
  ctx.beginPath();
  ctx.arc(0, 0, range, angle - half, angle - half + arc * sweep);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 15;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.strokeStyle = mixColor(color, "#FFFFFF", 0.35);
  ctx.lineWidth = 9;
  ctx.stroke();
  // Bright leading tip
  const tipA = angle - half + arc * sweep;
  const tx = Math.cos(tipA) * range;
  const ty = Math.sin(tipA) * range;
  ctx.globalAlpha = fade;
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, range * 0.86, tipA - 0.22, tipA);
  ctx.stroke();
  circle(ctx, tx, ty, 5, "#FFFFFF", OUT, 2);
  ctx.restore();
}

/** Cartoon burst for an explosion. progress goes 0 -> 1. */
export function drawExplosion(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  progress: number,
): void {
  const p = Math.max(0, Math.min(1, progress));
  if (p >= 1) return;
  const grow = Math.min(1, p * 2.4);
  const fade = 1 - Math.max(0, (p - 0.35) / 0.65);
  const r = radius * (0.3 + 0.7 * grow);
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = fade;
  // Glow
  const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
  grad.addColorStop(0, "rgba(255,241,168,0.95)");
  grad.addColorStop(0.5, "rgba(255,150,60,0.8)");
  grad.addColorStop(1, "rgba(255,90,40,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  // Puffy cloud ring (deterministic puffs)
  const rnd = seededRandom(Math.round(x * 13 + y * 7));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + rnd() * 0.4;
    const d = r * (0.35 + rnd() * 0.45) * (0.6 + 0.4 * grow);
    const pr = (6 + rnd() * 8) * (0.8 + 0.6 * grow) * (radius / 100);
    circle(ctx, Math.cos(a) * d, Math.sin(a) * d, pr, i % 2 === 0 ? color : "#FFE27A", OUT, 2.2);
  }
  // Shock ring
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 4 * (1 - p) + 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

/** A little sentry turret that shoots for its owner. */
export function drawTurret(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: string,
  ttl: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  // Shadow + tripod
  ellipse(ctx, 0, 6, 20, 8, "rgba(16,48,66,0.22)");
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  for (const dx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(dx, 8);
    ctx.stroke();
  }
  ctx.strokeStyle = "#B57B45";
  ctx.lineWidth = 3;
  for (const dx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(dx, 8);
    ctx.stroke();
  }
  // Body
  circle(ctx, 0, -14, 15, color, OUT, 3.4);
  circle(ctx, 0, -14, 8, "#FFF6DC", OUT, 2.4);
  // Barrel
  ctx.save();
  ctx.translate(0, -14);
  ctx.rotate(angle);
  fillRR(ctx, 4, -4.5, 28, 9, 4.5, "#5B7C93");
  strokeRR(ctx, 4, -4.5, 28, 9, 4.5, OUT, 2.8);
  fillRR(ctx, 24, -5.5, 8, 11, 3, color);
  strokeRR(ctx, 24, -5.5, 8, 11, 3, OUT, 2.4);
  ctx.restore();
  // Little light on top
  const blink = Math.sin(time * 8) > 0 ? "#FF6B5A" : "#FFE066";
  circle(ctx, 0, -31, 4, blink, OUT, 2.2);
  // Fade out in the last second
  if (ttl < 1) {
    ctx.globalAlpha = Math.max(0.35, ttl);
    ctx.fillStyle = `rgba(255,255,255,${(1 - ttl) * 0.35})`;
    ctx.beginPath();
    ctx.arc(0, -14, 18, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
