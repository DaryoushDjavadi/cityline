/**
 * Where a car is on its way from road cell to road cell: right-hand lane, round corners, U-turn at dead ends.
 * Pure geometry, no state — CityRenderer keeps the cars.
 */
export interface Flat {
  x: number;
  z: number;
}

/** Distance of the lane from the centre line (same as the construction vans). */
export const LANE = 1.65;
/** Share of an edge before and after a cell centre in which a turn happens. */
export const TURN = 0.27;

const right = (u: Flat): Flat => ({ x: -u.z, z: u.x });

function unit(a: Flat, b: Flat): Flat & { len: number } {
  const x = b.x - a.x;
  const z = b.z - a.z;
  const len = Math.hypot(x, z);
  return len < 1e-6 ? { x: 0, z: 1, len: 0 } : { x: x / len, z: z / len, len };
}

/** Bézier around cell B from direction u to direction v; s 0..1. */
function corner(B: Flat, u: Flat, v: Flat, reach: number, s: number, out: { x: number; z: number; yaw: number }): void {
  const ru = right(u);
  const rv = right(v);
  const ax = B.x - u.x * reach + ru.x * LANE;
  const az = B.z - u.z * reach + ru.z * LANE;
  const cx = B.x + v.x * reach + rv.x * LANE;
  const cz = B.z + v.z * reach + rv.z * LANE;
  const back = u.x * v.x + u.z * v.z < -0.5;
  // Turning back: swing out ahead; a corner: through the crossing point of both lanes.
  const mx = back ? B.x + u.x * reach : B.x + ru.x * LANE + rv.x * LANE;
  const mz = back ? B.z + u.z * reach : B.z + ru.z * LANE + rv.z * LANE;
  const k = 1 - s;
  out.x = k * k * ax + 2 * k * s * mx + s * s * cx;
  out.z = k * k * az + 2 * k * s * mz + s * s * cz;
  const dx = k * (mx - ax) + s * (cx - mx);
  const dz = k * (mz - az) + s * (cz - mz);
  out.yaw = Math.hypot(dx, dz) < 1e-4 ? Math.atan2(v.x, v.z) : Math.atan2(dx, dz);
}

/** Car at share `t` of the edge A→B; `before` = the cell it came from, `after` = the cell it goes to next. */
export function lanePose(A: Flat, B: Flat, t: number, before: Flat | null, after: Flat | null, out: { x: number; z: number; yaw: number }): void {
  const u = unit(A, B);
  const reach = u.len * TURN;
  if (before && t < TURN) {
    const p = unit(before, A);
    if (p.len > 0 && p.x * u.x + p.z * u.z < 0.9) return corner(A, p, u, reach, 0.5 + (t / TURN) * 0.5, out);
  }
  if (after && t > 1 - TURN) {
    const n = unit(B, after);
    if (n.len > 0 && n.x * u.x + n.z * u.z < 0.9) return corner(B, u, n, reach, ((t - 1 + TURN) / TURN) * 0.5, out);
  }
  const r = right(u);
  out.x = A.x + (B.x - A.x) * t + r.x * LANE;
  out.z = A.z + (B.z - A.z) * t + r.z * LANE;
  out.yaw = Math.atan2(u.x, u.z);
}
