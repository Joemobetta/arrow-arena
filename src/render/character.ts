// Original 2D archer art: big heads, big eyes, small bodies, flat colours, cel shading,
// soft rounded outlines. Everything here is drawn with canvas paths.
import { OUT, circle, clamp01, easeOutBack, ellipse, fillRR, mixColor, strokeRR } from "./draw";
import { skinOf, type Skin } from "./skins";
import { isCharge, weaponOf } from "../shared/weapons";
import { drawHeldWeapon } from "./weapons";

const TAU = Math.PI * 2;

export interface ArcherPose {
  /** Index into SKINS. */
  skin: number;
  /** Aim angle in radians (world space). */
  aim: number;
  /** Global time in seconds. */
  time: number;
  /** Per-archer phase offset in radians. */
  phase: number;
  /** 0 = standing still, 1 = full run. */
  move: number;
  /** Bow draw charge 0..1. */
  charge: number;
  drawing: boolean;
  /** 0..1 bow snap after a shot. */
  recoil: number;
  /** 0..1 white hit flash. */
  hit: number;
  /** 0..1 fall-over progress while knocked out. */
  dead: number;
  /** 0..1 spawn pop-in progress (1 = done). */
  spawn: number;
  /** 0..1 eye openness (1 = open). */
  blink: number;
  /** Index into WEAPONS. Defaults to the Recruit Bow. */
  weapon?: number;
  /** Optional extra tilt when falling (radians, multiplied by facing). */
  deadTilt?: number;
}

/** Draw a full archer with feet at (x, y). Call in world units. */
export function drawArcher(ctx: CanvasRenderingContext2D, x: number, y: number, pose: ArcherPose): void {
  const sk = skinOf(pose.skin);
  const t = pose.time;
  const face = Math.cos(pose.aim) >= 0 ? 1 : -1;
  const move = clamp01(pose.move);
  const dead = clamp01(pose.dead);
  const deadE = Math.pow(dead, 1.6);
  const spawnS = pose.spawn >= 1 ? 1 : Math.max(0.04, easeOutBack(pose.spawn));
  const bob = Math.sin(t * 2.6 + pose.phase) * 1.7 * (1 - 0.85 * move);
  const runPhase = t * 11.5 + pose.phase;
  const drawK = pose.drawing ? clamp01(pose.charge) : 0;
  const hitFilter = pose.hit > 0.02 && dead <= 0 ? `brightness(${(1 + pose.hit * 1.45).toFixed(2)}) saturate(${(1 - pose.hit * 0.3).toFixed(2)})` : "none";

  // Ground shadow
  ellipse(ctx, x + 2, y + 4, 27 * spawnS * (1 - dead * 0.3), 10 * spawnS * (1 - dead * 0.3), "rgba(16,48,66,0.22)");

  // Bow draw charge ring on the ground
  if (pose.drawing && dead <= 0.01) drawChargeRing(ctx, x, y + 3, pose.charge, t);

  // Little spirit floating up when knocked out
  if (dead > 0.2) drawSpirit(ctx, x, y - 78 - (dead - 0.2) * 46, t);

  // Body (fall over toward the facing side)
  ctx.save();
  ctx.globalAlpha = 1 - 0.3 * deadE;
  ctx.translate(x, y + dead * 5);
  if (dead > 0) ctx.rotate(face * deadE * (pose.deadTilt ?? 1.25));
  ctx.scale(face * spawnS, spawnS);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.filter = hitFilter;
  drawBody(ctx, sk, pose, move, runPhase, bob, drawK);
  ctx.restore();

  // Weapon arm (not flipped: the weapon always points at the aim angle)
  if (dead < 0.2) {
    const wpn = weaponOf(pose.weapon ?? 0);
    ctx.save();
    ctx.translate(x, y - 40);
    ctx.scale(spawnS, spawnS);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.filter = hitFilter;
    if (wpn.cls === "bow" && isCharge(wpn)) drawBowArm(ctx, sk, pose.aim, drawK, pose.drawing, clamp01(pose.recoil));
    else drawHeldWeapon(ctx, sk, pose.aim, wpn, pose.drawing, drawK, clamp01(pose.recoil));
    ctx.restore();
  }
}

// ------------------------------------------------------------------------- body

function drawBody(
  ctx: CanvasRenderingContext2D,
  sk: Skin,
  pose: ArcherPose,
  move: number,
  runPhase: number,
  bob: number,
  drawK: number,
): void {
  // Legs (back leg first)
  const swing = Math.sin(runPhase) * 7.5 * move;
  const liftA = Math.max(0, Math.cos(runPhase)) * 5.5 * move;
  const liftB = Math.max(0, -Math.cos(runPhase)) * 5.5 * move;
  drawLeg(ctx, -7, -6 - swing, liftA, sk, true);
  drawLeg(ctx, 6, 6 + swing, liftB, sk, false);

  // Quiver on the back, with two feather tips
  ctx.save();
  ctx.translate(-11, -35 + bob * 0.4);
  ctx.rotate(-0.48);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.8;
  ctx.fillStyle = sk.fletch;
  ctx.beginPath();
  ctx.moveTo(-4.5, -8);
  ctx.lineTo(-8, -23);
  ctx.lineTo(1, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = sk.trim;
  ctx.beginPath();
  ctx.moveTo(2, -8);
  ctx.lineTo(3, -21);
  ctx.lineTo(9, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  fillRR(ctx, -7, -10, 14, 30, 5, "#A0653A");
  strokeRR(ctx, -7, -10, 14, 30, 5, OUT, 3.6);
  fillRR(ctx, -5.5, -4, 11, 4, 2, sk.trim);
  ctx.restore();

  // Torso (tunic)
  ctx.save();
  ctx.translate(0, bob * 0.35);
  ctx.beginPath();
  ctx.roundRect(-15, -43, 30, 29, 11);
  ctx.fillStyle = sk.tunic;
  ctx.fill();
  // Cel shade along the hem
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-15, -43, 30, 29, 11);
  ctx.clip();
  ctx.fillStyle = sk.tunicShade;
  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.quadraticCurveTo(0, -20, 20, -26);
  ctx.lineTo(20, -8);
  ctx.lineTo(-20, -8);
  ctx.closePath();
  ctx.fill();
  ellipse(ctx, -7, -36, 6.5, 3.4, "rgba(255,255,255,0.3)", undefined, 0, -0.4);
  ctx.restore();
  strokeRR(ctx, -15, -43, 30, 29, 11, OUT, 4);
  // Belt and buckle
  fillRR(ctx, -15.5, -26, 31, 6.5, 3.2, sk.trim);
  strokeRR(ctx, -15.5, -26, 31, 6.5, 3.2, OUT, 2.6);
  fillRR(ctx, 1.5, -27.4, 8.2, 9.2, 2.6, "#FFE27A");
  strokeRR(ctx, 1.5, -27.4, 8.2, 9.2, 2.6, OUT, 2.4);
  ctx.restore();

  // Head
  drawHead(ctx, sk, pose, -57 + bob * 0.6, drawK);
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  footX: number,
  lift: number,
  sk: Skin,
  back: boolean,
): void {
  const hipY = -16;
  const footY = -4.5 - lift;
  const midX = (hipX + footX) / 2 + 1.5;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(midX, hipY + 4, footX, footY);
  ctx.stroke();
  ctx.strokeStyle = back ? sk.tunicShade : sk.tunic;
  ctx.lineWidth = 4.4;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.quadraticCurveTo(midX, hipY + 4, footX, footY);
  ctx.stroke();
  // Boot
  ellipse(ctx, footX + 2.6, footY + 0.6, 7.8, 4.8, back ? sk.boot : sk.boot, OUT, 3);
  ellipse(ctx, footX + 0.8, footY - 0.6, 3.2, 1.6, "rgba(255,255,255,0.22)");
}

function drawHead(ctx: CanvasRenderingContext2D, sk: Skin, pose: ArcherPose, hy: number, drawK: number): void {
  ctx.save();
  ctx.translate(0, hy);

  // Pointed ears
  ear(ctx, -21, -7, -33, -6, -23, 7, sk);
  ear(ctx, 21, -7, 32, -9, 24, 6, sk);

  // Hood back
  if (sk.hat === "hood") {
    circle(ctx, 0, -2, 31, sk.hatColor);
    circle(ctx, 0, -2, 31, undefined, OUT, 4);
    ctx.beginPath();
    ctx.moveTo(-9, -30);
    ctx.quadraticCurveTo(-3, -47, 11, -36);
    ctx.closePath();
    ctx.fillStyle = sk.hatColor;
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.6;
    ctx.stroke();
  }

  // Ponytail behind the head
  if (sk.hairStyle === "pony") {
    ellipse(ctx, -31, -13, 9, 16, sk.hair, OUT, 3.6, 0.5);
    ellipse(ctx, -28, -20, 3.5, 7, sk.hairLight, undefined, 0, 0.5);
  }

  // Head base with cel shade on the lower right
  circle(ctx, 0, 0, 24, sk.skin);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, TAU);
  ctx.clip();
  circle(ctx, 7, 8.5, 23, sk.skinShade);
  ellipse(ctx, -11, -11, 8, 4.6, "rgba(255,255,255,0.3)", undefined, 0, -0.5);
  ctx.restore();
  circle(ctx, 0, 0, 24, undefined, OUT, 4);

  // Eyes: big, glossy, expressive
  const openBase = clamp01(pose.blink);
  const open = Math.max(0.1, 0.08 + 0.92 * (pose.hit > 0.3 ? 1 : openBase));
  for (const [ex, ey] of [
    [2.6, 2.4],
    [15.2, 2.4],
  ] as const) {
    ellipse(ctx, ex, ey, 5.7, Math.max(1.1, 8.6 * open), "#FFFFFF", OUT, 2.6);
    if (open > 0.3) {
      const ix = ex + 0.9;
      const iy = ey + 1.1;
      const iry = Math.min(5.4, 8.6 * open - 1.7);
      ellipse(ctx, ix, iy, 3.8, iry, sk.eyes);
      ellipse(ctx, ix + 0.3, iy + 0.4, 2.1, Math.min(3.1, iry), "#14283A");
      circle(ctx, ix - 1.25, iy - Math.min(2.5, iry * 0.55), 1.5, "#FFFFFF");
    }
  }

  // Eyebrows
  const tense = drawK > 0.05;
  ctx.strokeStyle = sk.hairShade;
  ctx.lineWidth = 2.9;
  ctx.beginPath();
  ctx.moveTo(-3, -9.5 + (tense ? 2.4 : 0));
  ctx.quadraticCurveTo(2.4, -12.6 - (tense ? 0.6 : 0), 7.8, -9.8 + (tense ? -0.2 : 0));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(10.6, -9.8 + (tense ? -0.2 : 0));
  ctx.quadraticCurveTo(15.4, -12.6 - (tense ? 0.6 : 0), 20.4, -9.2 + (tense ? 2.4 : 0));
  ctx.stroke();

  // Mouth
  if (tense || pose.hit > 0.3) {
    ellipse(ctx, 10, 14.4, 2.6 + pose.hit * 1.3, 3 + drawK * 0.8 + pose.hit * 1.5, "#7A3B33", OUT, 2);
  } else {
    ctx.strokeStyle = "#7A3B33";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(6.4, 12.6);
    ctx.quadraticCurveTo(10.2, 16.6, 14.4, 12.7);
    ctx.stroke();
  }
  // Cheek blush
  ellipse(ctx, 20.5, 9.8, 4, 2.3, "rgba(255,110,90,0.32)");

  drawHair(ctx, sk);

  // Hats drawn over the hair
  if (sk.hat === "bandana") drawBandana(ctx, sk);
  else if (sk.hat === "straw") drawStrawHat(ctx, sk);
  else if (sk.hat === "cap") drawCap(ctx, sk);
  else if (sk.hat === "hood") drawHoodBrim(ctx, sk);

  ctx.restore();
}

function ear(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  sk: Skin,
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fillStyle = sk.skin;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3.6;
  ctx.stroke();
}

function capPath(ctx: CanvasRenderingContext2D, style: Skin["hairStyle"]): void {
  ctx.beginPath();
  ctx.moveTo(-25.5, -1);
  ctx.bezierCurveTo(-31, -16, -19, -31, 0, -30.5);
  ctx.bezierCurveTo(19, -31, 31, -16, 26, -1);
  if (style === "bowl") {
    ctx.quadraticCurveTo(16, -13, 4, -7);
    ctx.quadraticCurveTo(-8, -3, -25.5, -1);
  } else if (style === "pony") {
    ctx.quadraticCurveTo(16, -10, 2, -6);
    ctx.quadraticCurveTo(-6, -4, -12, -13);
    ctx.quadraticCurveTo(-18, -6, -25.5, -1);
  } else {
    ctx.quadraticCurveTo(14, -9, 2, -8);
    ctx.quadraticCurveTo(-10, -6, -18, -12);
    ctx.quadraticCurveTo(-22, -6, -25.5, -1);
  }
  ctx.closePath();
}

function drawHair(ctx: CanvasRenderingContext2D, sk: Skin): void {
  ctx.save();
  if (sk.hairStyle === "bun") {
    circle(ctx, -14, -31, 9.5, sk.hair, OUT, 3.6);
    ellipse(ctx, -17, -33, 3.5, 2.4, sk.hairLight);
  }
  capPath(ctx, sk.hairStyle);
  ctx.fillStyle = sk.hair;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3.6;
  ctx.stroke();

  // Style extras on top
  if (sk.hairStyle === "tuft") {
    ctx.beginPath();
    ctx.moveTo(-4, -28);
    ctx.quadraticCurveTo(-4, -43, 10, -38);
    ctx.quadraticCurveTo(6, -32, 9, -27);
    ctx.closePath();
    ctx.fillStyle = sk.hair;
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.4;
    ctx.stroke();
  } else if (sk.hairStyle === "spiky") {
    ctx.fillStyle = sk.hair;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.2;
    const spikes: Array<[number, number, number, number, number, number]> = [
      [-14, -27, -16, -41, -4, -29],
      [-4, -29, 2, -44, 10, -29],
      [8, -29, 19, -40, 20, -25],
    ];
    for (const [a, b, c, d, e, f] of spikes) {
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.quadraticCurveTo((a + c) / 2 - 2, (b + d) / 2 - 2, c, d);
      ctx.quadraticCurveTo((c + e) / 2 + 3, (d + f) / 2, e, f);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Shade stroke under the fringe, highlight on top
  ctx.strokeStyle = sk.hairShade;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(9, -9.5);
  ctx.quadraticCurveTo(17, -12, 23.5, -8);
  ctx.stroke();
  ctx.strokeStyle = sk.hairLight;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-15, -20);
  ctx.quadraticCurveTo(-8, -26.5, 3, -26.5);
  ctx.stroke();
  ctx.restore();
}

function drawBandana(ctx: CanvasRenderingContext2D, sk: Skin): void {
  // Knot tails at the back
  ctx.fillStyle = sk.hatColor;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-24, -9);
  ctx.lineTo(-39, -14);
  ctx.lineTo(-30, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, -6);
  ctx.lineTo(-37, -1);
  ctx.lineTo(-26, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Band
  ctx.beginPath();
  ctx.moveTo(-25.5, -11);
  ctx.quadraticCurveTo(0, -22, 26, -11);
  ctx.lineTo(26, -1.5);
  ctx.quadraticCurveTo(0, -11, -25.5, -1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Little dots on the band
  circle(ctx, -8, -12.5, 1.7, "rgba(255,255,255,0.75)");
  circle(ctx, 6, -13.5, 1.7, "rgba(255,255,255,0.75)");
}

function drawStrawHat(ctx: CanvasRenderingContext2D, sk: Skin): void {
  ctx.save();
  ctx.translate(1, -21);
  ctx.rotate(-0.08);
  // Brim
  ellipse(ctx, 0, 0, 45, 13.5, sk.hatColor, OUT, 4);
  ellipse(ctx, -14, -2, 13, 3.2, "rgba(255,255,255,0.35)");
  // Crown
  ctx.beginPath();
  ctx.moveTo(-21, -2);
  ctx.quadraticCurveTo(-20, -24, 0, -24);
  ctx.quadraticCurveTo(20, -24, 21, -2);
  ctx.quadraticCurveTo(0, 6, -21, -2);
  ctx.closePath();
  ctx.fillStyle = sk.hatColor;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 4;
  ctx.stroke();
  // Ribbon
  ctx.strokeStyle = "#E0663F";
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-20, -5);
  ctx.quadraticCurveTo(0, 3, 20, -5);
  ctx.stroke();
  ctx.restore();
}

function drawCap(ctx: CanvasRenderingContext2D, sk: Skin): void {
  ctx.fillStyle = sk.hatColor;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3.8;
  // Dome
  ctx.beginPath();
  ctx.moveTo(-23, -12);
  ctx.quadraticCurveTo(-24, -37, 0, -37);
  ctx.quadraticCurveTo(24, -37, 23, -12);
  ctx.quadraticCurveTo(0, -19, -23, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Brim
  ctx.save();
  ctx.translate(21, -12);
  ctx.rotate(0.12);
  ellipse(ctx, 2, 0, 11.5, 4.6, sk.hatColor, OUT, 3.6);
  ctx.restore();
  // Button and highlight
  circle(ctx, 0, -35, 3.2, sk.trim, OUT, 2.4);
  ellipse(ctx, -10, -27, 5.5, 2.6, "rgba(255,255,255,0.32)", undefined, 0, -0.5);
}

function drawHoodBrim(ctx: CanvasRenderingContext2D, sk: Skin): void {
  ctx.beginPath();
  ctx.moveTo(-26.5, -3);
  ctx.quadraticCurveTo(-22, -27, 0, -28.5);
  ctx.quadraticCurveTo(22, -27, 26.5, -3);
  ctx.quadraticCurveTo(0, -17, -26.5, -3);
  ctx.closePath();
  ctx.fillStyle = sk.hatColor;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3.8;
  ctx.stroke();
  // Trim edge
  ctx.strokeStyle = sk.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-22, -7);
  ctx.quadraticCurveTo(0, -19, 22, -7);
  ctx.stroke();
}

// -------------------------------------------------------------------- bow arm

function drawBowArm(
  ctx: CanvasRenderingContext2D,
  sk: Skin,
  aim: number,
  drawK: number,
  drawing: boolean,
  recoil: number,
): void {
  const c = Math.cos(aim);
  const s = Math.sin(aim);
  const sx = c * 10;
  const sy = s * 10;
  const ax = c * (25 - recoil * 7);
  const ay = s * (25 - recoil * 7) - 2;

  // Arm from shoulder to the bow grip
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

  // Bow, rotated to the aim angle (with a little snap-back after the shot)
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(aim - recoil * 0.18);

  const tip = 23;
  const pull = drawing ? 4.5 + drawK * 11 : 4;

  // String (dark under-stroke for contrast, then warm white)
  ctx.strokeStyle = "rgba(24,56,79,0.7)";
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(-9, -tip);
  ctx.lineTo(-9 - pull, 0);
  ctx.lineTo(-9, tip);
  ctx.stroke();
  ctx.strokeStyle = "#FFF6DC";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-9, -tip);
  ctx.lineTo(-9 - pull, 0);
  ctx.lineTo(-9, tip);
  ctx.stroke();

  // Limb
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-9, -tip);
  ctx.quadraticCurveTo(9, 0, -9, tip);
  ctx.stroke();
  ctx.strokeStyle = sk.bow;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(-9, -tip);
  ctx.quadraticCurveTo(9, 0, -9, tip);
  ctx.stroke();
  // Grip wrap
  fillRR(ctx, -4.5, -5, 8.5, 10, 3, sk.trim);
  strokeRR(ctx, -4.5, -5, 8.5, 10, 3, OUT, 2.2);
  // Bow tips
  circle(ctx, -9, -tip, 3.3, sk.trim, OUT, 2.4);
  circle(ctx, -9, tip, 3.3, sk.trim, OUT, 2.4);

  // Nocked arrow while drawing
  if (drawing && drawK > 0.03) {
    const tail = -9 - pull;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(tail, 0);
    ctx.lineTo(31, 0);
    ctx.stroke();
    ctx.strokeStyle = "#EBCD8E";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(tail, 0);
    ctx.lineTo(31, 0);
    ctx.stroke();
    // Arrow head
    ctx.beginPath();
    ctx.moveTo(41, 0);
    ctx.lineTo(29.5, -5.6);
    ctx.lineTo(32, 0);
    ctx.lineTo(29.5, 5.6);
    ctx.closePath();
    ctx.fillStyle = "#E6F0F7";
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Fletching
    ctx.fillStyle = sk.fletch;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tail + 4, 0);
    ctx.lineTo(tail - 5, -6);
    ctx.lineTo(tail + 7, -3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tail + 4, 0);
    ctx.lineTo(tail - 5, 6);
    ctx.lineTo(tail + 7, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Hand on the grip
  circle(ctx, 0, 0, 6.8, sk.skin, OUT, 3);
  ctx.restore();
}

// --------------------------------------------------------------- effects/parts

function drawChargeRing(ctx: CanvasRenderingContext2D, x: number, y: number, chargeRaw: number, t: number): void {
  const charge = clamp01(chargeRaw);
  const r = 32;
  const start = -Math.PI / 2;
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(20,44,64,0.32)";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  if (charge > 0.02) {
    const end = start + TAU * charge;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.stroke();
    ctx.strokeStyle = mixColor("#FFE066", "#FF7A3D", charge);
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.arc(x, y, r, start, end);
    ctx.stroke();
  }
  if (charge >= 0.995) {
    for (let i = 0; i < 4; i++) {
      const a = t * 3 + (i * Math.PI) / 2;
      star(ctx, x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10), 4.6, "#FFF1A8");
    }
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.38;
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawSpirit(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  ctx.save();
  const bobY = Math.sin(t * 3.2) * 3;
  const cy = y + bobY;
  // Halo
  ellipse(ctx, x, cy - 25, 11.5, 4.2, undefined, "#FFE066", 3.5);
  // Little ghost body
  ctx.beginPath();
  ctx.moveTo(x - 11, cy + 9);
  ctx.lineTo(x - 11, cy);
  ctx.arc(x, cy, 11, Math.PI, 0);
  ctx.lineTo(x + 11, cy + 9);
  ctx.quadraticCurveTo(x + 6, cy + 4, x, cy + 9);
  ctx.quadraticCurveTo(x - 6, cy + 4, x - 11, cy + 9);
  ctx.closePath();
  ctx.fillStyle = "#EFFBFF";
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  ctx.stroke();
  circle(ctx, x - 4, cy - 2.5, 1.9, OUT);
  circle(ctx, x + 4, cy - 2.5, 1.9, OUT);
  ctx.restore();
}

/** Small archer drawing for menus: feet at (x, y), scaled. */
export function drawArcherPreview(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  pose: ArcherPose,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  drawArcher(ctx, x, y, pose);
  ctx.restore();
}
