/** Behind the snowmobile on snowboard or skis: the rope, and the driver who comes when nobody else is around. No drawing here. */
import { RUN_HALF, pisteDownYaw, pisteNear, pistePoint, type SkiRunRoute } from "../../../shared/src/index.ts";

export const TOW_ROPE = 8;
/** One can take hold this far from the sled; the rope tightens by itself then. */
export const TOW_REACH = 18;
/** Hook of the rope behind the middle of the sled. */
export const TOW_HOOK = 1.45;
const TEAR = 11;
const LANE = -RUN_HALF * 0.5;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export interface TowSled { x: number; z: number; yaw: number }
export interface Towed { x: number; z: number; vx: number; vz: number; yaw: number }

/** The rope between hook and hands. It can only pull, so swinging out to the side is free. */
export class TowRope {
  long = TOW_ROPE;
  hookX = 0;
  hookZ = 0;
  private leadX = 0;
  private leadZ = 0;
  /** 1 = tight. */
  tight = 0;
  gap = 0;

  take(sled: TowSled, me: { x: number; z: number }): void {
    this.hook(sled);
    this.leadX = this.leadZ = 0;
    this.long = Math.max(TOW_ROPE, Math.hypot(this.hookX - me.x, this.hookZ - me.z));
  }

  private hook(sled: TowSled): void {
    this.hookX = sled.x - Math.sin(sled.yaw) * TOW_HOOK;
    this.hookZ = sled.z - Math.cos(sled.yaw) * TOW_HOOK;
  }

  /** False = torn: too far behind. `steer` turns the nose out of the line, without it the nose comes back by itself. */
  pull(dt: number, sled: TowSled, me: Towed, steer: number, ground: boolean): boolean {
    const [ox, oz] = [this.hookX, this.hookZ];
    this.hook(sled);
    const ease = Math.min(1, dt * 10);
    this.leadX += ((this.hookX - ox) / dt - this.leadX) * ease;
    this.leadZ += ((this.hookZ - oz) / dt - this.leadZ) * ease;
    this.long = Math.max(TOW_ROPE, this.long - dt * 5);
    const dx = this.hookX - me.x;
    const dz = this.hookZ - me.z;
    const far = (this.gap = Math.hypot(dx, dz) || 0.01);
    if (far > this.long + TEAR) return false;
    const nx = dx / far;
    const nz = dz / far;
    const over = far - this.long;
    this.tight += ((over > -0.5 ? 1 : 0) - this.tight) * Math.min(1, dt * 7);
    if (over > 0) {
      const lack = this.leadX * nx + this.leadZ * nz + over * 2.4 - (me.vx * nx + me.vz * nz);
      if (lack > 0) {
        // Soft at first, so taking hold does not tear the arms out
        const k = lack * (1 - Math.exp(-7 * dt));
        me.vx += nx * k;
        me.vz += nz * k;
      }
    } else if (far < this.long * 0.55) {
      // Rolling up to the sled from behind
      const brake = Math.exp(-1.8 * dt);
      me.vx *= brake;
      me.vz *= brake;
    }
    if (ground && far > 2.5) {
      const off = wrap(Math.atan2(dx, dz) - me.yaw);
      const loose = 1 - Math.min(1, Math.abs(steer) * 1.4);
      me.yaw += off * Math.min(1, dt * 3.2 * loose);
      // Across at most: nobody gets pulled along backwards
      if (Math.abs(off) > 1.15) me.yaw += (off - Math.sign(off) * 1.15) * Math.min(1, dt * 6);
    }
    return true;
  }
}

/** Where the snowmobile is told to go: up, down (turning at the ends), or to the summit, where it lets go. */
export type TowGoal = "up" | "down" | "top";

/** Drives the run on the free side, turns at the ends, and so on. */
export class TowDriver implements TowSled {
  x = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  /** 1 up, -1 down. */
  way: 1 | -1 = 1;
  /** Told to stop at the summit, and it is there. */
  arrived = false;
  private toTop = false;
  private along = 0;
  private rest = 0;

  /** `snow`: is there enough of it for the sled? */
  constructor(private readonly route: SkiRunRoute, private readonly snow: (x: number, z: number) => boolean, me: { x: number; z: number }, goal?: TowGoal) {
    const near = pisteNear(route, me.x, me.z).along;
    this.way = goal ? (goal === "down" ? -1 : 1) : near < route.path.length * 0.6 ? 1 : -1;
    this.toTop = goal === "top";
    this.along = Math.max(4, Math.min(route.path.length - 4, near - this.way * 24));
    const at = pistePoint(route, this.along, LANE);
    this.x = at.x;
    this.z = at.z;
    this.yaw = pisteDownYaw(route, this.along) + (this.way > 0 ? Math.PI : 0);
    this.speed = 9;
  }

  /** A new wish on the way: it turns around if it has to. */
  steer(goal: TowGoal): void {
    this.way = goal === "down" ? -1 : 1;
    this.toTop = goal === "top";
    this.arrived = false;
    this.rest = 1.2;
  }

  /** `gap`: metres to the one on the rope, null = still on the way to them. */
  step(dt: number, me: { x: number; z: number }, gap: number | null, slack = false): void {
    const { path } = this.route;
    this.along = pisteNear(this.route, this.x, this.z, this.along).along;
    this.rest -= dt;
    let goalX: number;
    let goalZ: number;
    let want: number;
    const place = (along: number): { x: number; z: number } => pistePoint(this.route, along, LANE);
    if (gap === null) {
      // Just past the waiting one, then stand still until the rope is taken
      const mine = pisteNear(this.route, me.x, me.z).along;
      const spot = place(Math.max(3, Math.min(path.length - 3, mine + this.way * 7)));
      const far = Math.hypot(spot.x - this.x, spot.z - this.z);
      ({ x: goalX, z: goalZ } = far > 12 ? place(this.along + this.way * 9) : spot);
      want = far < 2.5 ? 0 : Math.min(26, 2.5 + far * 0.9);
    } else {
      const ahead = this.along + this.way * 9;
      if (this.rest <= 0) {
        this.rest = 0.3;
        const next = place(this.along + this.way * 12);
        if ((this.way > 0 ? ahead > path.length - 3 : ahead < 3) || !this.snow(next.x, next.z)) {
          if (this.toTop && ahead > path.length - 3) this.arrived = true;
          this.toTop = false;
          this.way = this.way > 0 ? -1 : 1;
          this.rest = 4;
        }
      }
      ({ x: goalX, z: goalZ } = place(this.along + this.way * 9));
      want = this.way > 0 ? 14 : slack ? 24 : 17;
    }
    const off = wrap(Math.atan2(goalX - this.x, goalZ - this.z) - this.yaw);
    if (want > 0) this.yaw = wrap(this.yaw + Math.max(-1.5 * dt, Math.min(1.5 * dt, off * dt * 4)));
    if (Math.abs(off) > 0.7) want = Math.min(want, 8);
    this.speed += Math.max(-9 * dt, Math.min(5.5 * dt, want - this.speed));
    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;
  }
}
