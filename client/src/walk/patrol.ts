/** One policeman on his beat: he walks his way, sees who sprays at a wall, and runs after them. Pure movement, no drawing. */

export interface PatrolWorld {
  /** No way through for a person. */
  blocked(x: number, z: number): boolean;
  ground(x: number, z: number): number;
  /** He sees further by day. */
  night(): boolean;
}
export type PatrolState = "beat" | "startle" | "chase" | "gaveUp" | "caught" | "gone";
export interface Runner { x: number; z: number; /** Feet. */ y: number; /** Just sprayed, or doing it. */ guilty: boolean }

const BEAT = 4;
/** A little slower than somebody running, faster than walking. */
export const CHASE = 10.1;
const GRAB = 1.35;
const SEE_DAY = 34;
const SEE_NIGHT = 23;
const LOST = 46;

export class Patrol {
  state: PatrolState = "beat";
  yaw = 0;
  speed = 0;
  /** Seconds of chase so far. */
  chased = 0;
  private wait = 0;
  private leg = 0;
  private blind = 0;
  private below = 0;
  private readonly crumbs: { x: number; z: number }[] = [];
  private stuck = 0;

  constructor(private readonly world: PatrolWorld, private readonly way: readonly { x: number; z: number }[], public x = way[0]!.x, public z = way[0]!.z) {
    const next = way[1] ?? way[0]!;
    this.yaw = Math.atan2(next.x - x, next.z - z);
  }

  clear(ax: number, az: number, bx: number, bz: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7);
    for (let i = 1; i < n; i += 1) if (this.world.blocked(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  }

  private sees(who: Runner, front: number): boolean {
    const dx = who.x - this.x;
    const dz = who.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d > (this.world.night() ? SEE_NIGHT : SEE_DAY)) return false;
    // Close by he also hears the can
    if (d > 5 && (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d < front) return false;
    return this.clear(this.x, this.z, who.x, who.z);
  }

  private go(x: number, z: number, pace: number, dt: number): boolean {
    const dx = x - this.x;
    const dz = z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const want = Math.atan2(dx, dz);
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += turn * Math.min(1, dt * 9);
    const step = Math.min(d, pace * dt);
    const [ox, oz] = [this.x, this.z];
    const [nx, nz] = [this.x + (dx / d) * step, this.z + (dz / d) * step];
    if (!this.world.blocked(nx, nz)) [this.x, this.z] = [nx, nz];
    else if (!this.world.blocked(nx, this.z)) this.x = nx;
    else if (!this.world.blocked(this.x, nz)) this.z = nz;
    this.speed = dt > 0 ? Math.hypot(this.x - ox, this.z - oz) / dt : 0;
    this.stuck = this.speed < pace * 0.25 && d > 0.3 ? this.stuck + dt : 0;
    return d - step < 0.4;
  }

  step(dt: number, who: Runner): void {
    if (this.state === "gone" || this.state === "caught") return;
    this.speed = 0;
    if (this.state === "startle") {
      this.wait -= dt;
      this.yaw = Math.atan2(who.x - this.x, who.z - this.z);
      if (this.wait <= 0) this.state = "chase";
      this.drop(who);
      return;
    }
    if (this.state === "chase") return this.chase(dt, who);
    if (this.state === "gaveUp") {
      this.wait -= dt;
      if (this.wait <= 0) this.state = "gone";
      return;
    }
    if (who.guilty && this.sees(who, 0.25)) {
      this.state = "startle";
      this.wait = 0.7;
      return;
    }
    const next = this.way[this.leg];
    if (!next) {
      this.state = "gone";
      return;
    }
    if (this.go(next.x, next.z, BEAT, dt) || this.stuck > 1) {
      this.leg += 1;
      this.stuck = 0;
    }
  }

  private drop(who: Runner): void {
    const last = this.crumbs[this.crumbs.length - 1];
    if (!last || Math.hypot(last.x - who.x, last.z - who.z) > 1) this.crumbs.push({ x: who.x, z: who.z });
    if (this.crumbs.length > 160) this.crumbs.shift();
  }

  private chase(dt: number, who: Runner): void {
    this.chased += dt;
    this.drop(who);
    const d = Math.hypot(who.x - this.x, who.z - this.z);
    const up = who.y - this.world.ground(who.x, who.z);
    const open = d < LOST && this.clear(this.x, this.z, who.x, who.z);
    this.blind = open ? 0 : this.blind + dt;
    this.below = up > 1.5 && d < 9 ? this.below + dt : Math.max(0, this.below - dt);
    if (d > LOST || this.blind > 7 || this.below > 7 || this.chased > 75) {
      this.state = "gaveUp";
      this.wait = 3;
      return;
    }
    if (d < GRAB && up < 1.3) {
      this.state = "caught";
      return;
    }
    if (up > 1.5 && d < 3) {
      // Cannot climb: waits below
      this.yaw = Math.atan2(who.x - this.x, who.z - this.z);
      return;
    }
    if (open) {
      this.crumbs.splice(0, Math.max(0, this.crumbs.length - 1));
      this.go(who.x, who.z, CHASE, dt);
    } else {
      // Out of sight: along the way the other one took
      const next = this.crumbs[0]!;
      if (this.go(next.x, next.z, CHASE, dt) && this.crumbs.length > 1) this.crumbs.shift();
      if (this.stuck > 0.8) {
        [this.x, this.z] = [next.x, next.z];
        this.stuck = 0;
      }
    }
  }
}

/** Beat through the streets that leads past a place: starts a few corners away, ends on the other side. */
export function beatPast(roads: ArrayLike<number>, width: number, near: number, steps: number, rand: () => number): number[] | null {
  const from = new Map<number, number>([[near, -1]]);
  const ends: [number, number][] = [];
  let ring = [near];
  for (let step = 1; step <= steps + 5 && ring.length > 0; step += 1) {
    const next: number[] = [];
    for (const at of ring) for (const d of [1, -1, width, -width]) {
      const to = at + d;
      if (to < 0 || to >= roads.length || from.has(to) || !roads[to] || (Math.abs(d) === 1 && Math.floor(to / width) !== Math.floor(at / width))) continue;
      from.set(to, at);
      next.push(to);
    }
    ring = next;
    if (step === steps || (next.length === 0 && step > 2)) for (const cell of next.length > 0 ? next : [...from.keys()].slice(-1)) ends.push([cell, step]);
  }
  if (ends.length === 0) return null;
  const back = (cell: number): number[] => {
    const out: number[] = [];
    for (let at = cell; at >= 0; at = from.get(at) ?? -1) out.push(at);
    return out;
  };
  const start = back(ends[Math.floor(rand() * ends.length)]![0]);
  const other = back([...from.keys()].filter((cell) => !start.includes(cell)).pop() ?? start[0]!).reverse();
  return [...start, ...other.slice(1)];
}
