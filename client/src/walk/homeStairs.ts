/** The winding stairs of a home: whoever walks into them goes up or down by themselves, forwards and backwards, without a button. */
import { STAIRS, UP, WALL_H } from "../../../shared/src/index.ts";

/** From floor to floor. */
export const LIFT = WALL_H + 0.36;
export const STEPS = 14;
/** Direction of a step seen from the post. */
export const stepTurn = (i: number): number => -0.9 + i * 0.42;
export const stepHeight = (i: number): number => ((i + 1) * LIFT) / (STEPS + 1);
/** Half the side of the opening in the ceiling. */
export const WELL = 0.75;
const WAY = 0.42;
const PACE = 1.25;
/** Where the walker stands in front of the stairs, below and above. */
const [POST] = STAIRS;
const FRONT = POST!.z - WELL - 0.3;

interface Spot { x: number; y: number; z: number; s: number }
const path: Spot[] = (() => {
  const points = [[POST!.x + 0.55, 0, FRONT], ...Array.from({ length: STEPS }, (_, i) => [POST!.x + Math.cos(stepTurn(i)) * WAY, stepHeight(i), POST!.z + Math.sin(stepTurn(i)) * WAY]), [POST!.x - 0.06, LIFT, FRONT]] as [number, number, number][];
  let s = 0;
  return points.map(([x, y, z], i) => {
    if (i) s += Math.hypot(x - points[i - 1]![0], z - points[i - 1]![2]);
    return { x, y, z, s };
  });
})();
const LONG = path[path.length - 1]!.s;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** A place on the way up, as on the plan of the ground floor, and the direction there. */
export function onStairs(s: number): { x: number; y: number; z: number; dx: number; dz: number } {
  const at = Math.max(0, Math.min(LONG, s));
  const i = Math.max(1, path.findIndex((p) => p.s >= at));
  const [a, b] = [path[i - 1]!, path[i]!];
  const k = (at - a.s) / (b.s - a.s);
  const mix = (p: number, q: number): number => p + (q - p) * k;
  // The direction turns on between two steps instead of jumping
  const c = path[Math.min(path.length - 1, i + 1)]!;
  const way = (p: Spot, q: Spot): number => Math.atan2(q.x - p.x, q.z - p.z);
  const turn = c === b ? way(a, b) : way(a, b) + wrap(way(b, c) - way(a, b)) * k;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), dx: Math.sin(turn), dz: Math.cos(turn) };
}

export class HomeStairs {
  private s: number | null = null;
  /** Where the walker came from, so the first step is no jump. */
  private off = { x: 0, z: 0 };

  get climbing(): boolean {
    return this.s !== null;
  }

  leave(): void {
    this.s = null;
  }

  /** `go`: where the player wants to, in the directions of the room. Null = not on the stairs. */
  step(dt: number, at: { x: number; z: number; yaw: number }, go: { x: number; z: number; run: boolean }): { x: number; y: number; z: number; yaw: number; moving: boolean } | null {
    const up = at.x > UP / 2;
    const push = Math.hypot(go.x, go.z);
    if (this.s === null) {
      const x = at.x - (up ? UP : 0);
      if (push < 0.3 || go.z / push < 0.55 || Math.abs(at.z - FRONT) > 0.22 || Math.abs(x - (up ? POST!.x - 0.06 : POST!.x + 0.2)) > (up ? 0.5 : 0.85)) return null;
      this.s = up ? LONG - 0.01 : 0.01;
      const start = onStairs(this.s);
      this.off = { x: x - start.x, z: at.z - start.z };
    }
    let { yaw } = at;
    const here = onStairs(this.s);
    if (push > 0.15) {
      // The stick means: on in this direction, seen from where one looks
      const looks = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
      const back = (go.x * looks.x + go.z * looks.z) / push < -0.35;
      const climb = looks.x * here.dx + looks.z * here.dz >= 0 ? 1 : -1;
      this.s += climb * (back ? -1 : 1) * Math.min(1, push) * PACE * (go.run ? 1.5 : 1) * dt;
      const want = Math.atan2(-here.dx * climb, -here.dz * climb);
      yaw += wrap(want - yaw) * (1 - Math.exp(-dt * 7));
      const fade = Math.exp(-dt * 6);
      this.off.x *= fade;
      this.off.z *= fade;
    }
    const done = this.s <= 0 || this.s >= LONG;
    const now = onStairs(this.s);
    const high = now.y > LIFT * 0.5;
    if (done) this.s = null;
    return { x: now.x + this.off.x + (high ? UP : 0), y: high ? now.y - LIFT : now.y, z: now.z + this.off.z, yaw, moving: push > 0.15 };
  }
}
