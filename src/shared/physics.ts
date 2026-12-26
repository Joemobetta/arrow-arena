// Small 2D physics helpers shared by the server simulation and the client prediction.
import { WORLD_W, WORLD_H } from "./constants";
import { WALLS, ROCKS, type Circle, type Rect } from "./map";

export interface RayHit {
  /** Fraction along the segment, 0 at start and 1 at end. */
  t: number;
  x: number;
  y: number;
}

/**
 * Collision set for one map. `water` and `pits` stop walking only; shots fly over them.
 * The default set is the original island map, so callers that do not pass one keep working.
 */
export interface Solids {
  walls: Rect[];
  rocks: Circle[];
  water?: Rect[];
  pits?: Circle[];
}

const DEFAULT_SOLIDS: Solids = { walls: WALLS, rocks: ROCKS };

/** Push a circle out of walls, rocks, water, pits and the arena edge. */
export function resolveCircle(x: number, y: number, r: number, solid: Solids = DEFAULT_SOLIDS): { x: number; y: number } {
  for (let pass = 0; pass < 2; pass++) {
    // Arena bounds
    if (x < r) x = r;
    if (x > WORLD_W - r) x = WORLD_W - r;
    if (y < r) y = r;
    if (y > WORLD_H - r) y = WORLD_H - r;

    // Rectangular walls, water and arena bounds
    const rects: Rect[] = solid.water && solid.water.length ? [...solid.walls, ...solid.water] : solid.walls;
    for (const w of rects) {
      const nx = x < w.x ? w.x : x > w.x + w.w ? w.x + w.w : x;
      const ny = y < w.y ? w.y : y > w.y + w.h ? w.y + w.h : y;
      const dx = x - nx;
      const dy = y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 > 1e-6) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * r;
        y = ny + (dy / d) * r;
      } else {
        // Center is inside the rect: leave through the nearest side.
        const left = x - w.x;
        const right = w.x + w.w - x;
        const top = y - w.y;
        const bottom = w.y + w.h - y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) x = w.x - r;
        else if (m === right) x = w.x + w.w + r;
        else if (m === top) y = w.y - r;
        else y = w.y + w.h + r;
      }
    }

    // Round rocks and pits
    const circles: Circle[] = solid.pits && solid.pits.length ? [...solid.rocks, ...solid.pits] : solid.rocks;
    for (const c of circles) {
      const dx = x - c.x;
      const dy = y - c.y;
      const min = r + c.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d > 1e-6) {
        x = c.x + (dx / d) * min;
        y = c.y + (dy / d) * min;
      } else {
        x = c.x + min;
      }
    }
  }
  return { x, y };
}

/** Move a circle by (dx, dy) and slide along the solids of the map. */
export function moveCircle(
  x: number,
  y: number,
  r: number,
  dx: number,
  dy: number,
  solid: Solids = DEFAULT_SOLIDS,
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 8));
  let px = x;
  let py = y;
  for (let i = 0; i < steps; i++) {
    const p = resolveCircle(px + dx / steps, py + dy / steps, r, solid);
    px = p.x;
    py = p.y;
  }
  return { x: px, y: py };
}

/** True when a point is inside a wall, rock (or water/pit when given) with an optional inflation. */
export function pointBlocked(x: number, y: number, inflate = 0, solid: Solids = DEFAULT_SOLIDS): boolean {
  for (const w of solid.walls) {
    if (x > w.x - inflate && x < w.x + w.w + inflate && y > w.y - inflate && y < w.y + w.h + inflate) return true;
  }
  for (const w of solid.water ?? []) {
    if (x > w.x - inflate && x < w.x + w.w + inflate && y > w.y - inflate && y < w.y + w.h + inflate) return true;
  }
  for (const c of solid.rocks) {
    const rr = c.r + inflate;
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  for (const c of solid.pits ?? []) {
    const rr = c.r + inflate;
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  return false;
}

/** Nearest hit of a segment against walls and rocks. Returns null when nothing blocks it. */
export function raycastStatic(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inflate = 0,
  solid: Solids = DEFAULT_SOLIDS,
): RayHit | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let best = Infinity;

  if (pointBlocked(x0, y0, 0, { walls: solid.walls, rocks: solid.rocks })) {
    return { t: 0, x: x0, y: y0 };
  }

  for (const w of solid.walls) {
    const minX = w.x - inflate;
    const maxX = w.x + w.w + inflate;
    const minY = w.y - inflate;
    const maxY = w.y + w.h + inflate;
    let tmin = 0;
    let tmax = 1;
    // X slab
    if (Math.abs(dx) < 1e-9) {
      if (x0 < minX || x0 > maxX) continue;
    } else {
      let t1 = (minX - x0) / dx;
      let t2 = (maxX - x0) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    // Y slab
    if (Math.abs(dy) < 1e-9) {
      if (y0 < minY || y0 > maxY) continue;
    } else {
      let t1 = (minY - y0) / dy;
      let t2 = (maxY - y0) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin < best) best = tmin;
  }

  for (const c of solid.rocks) {
    const t = segmentCircle(x0, y0, x1, y1, c.x, c.y, c.r + inflate);
    if (t !== null && t < best) best = t;
  }

  if (best === Infinity || best < 0 || best > 1) return null;
  return { t: best, x: x0 + dx * best, y: y0 + dy * best };
}

/** First intersection of segment a->b with circle (cx, cy, r). Returns t in 0..1 or null. */
export function segmentCircle(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  r: number,
): number | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const a = dx * dx + dy * dy;
  if (a < 1e-9) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  if (t1 >= 0 && t1 <= 1) return t1;
  if (t2 >= 0 && t2 <= 1) return t2;
  return null;
}

/** True when nothing solid sits between the two points. */
export function hasLineOfSight(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  solid: Solids = DEFAULT_SOLIDS,
): boolean {
  const hit = raycastStatic(x0, y0, x1, y1, 0, solid);
  return hit === null || hit.t >= 0.985;
}
