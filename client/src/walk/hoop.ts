/** Basketball in the garden: the flight of the ball, rim, board and bounces. */
import type { HomePiece } from "../../../shared/src/index.ts";

export const BALL_R = 0.12;
const RIM_R = 0.21;
const RIM_Y = 2.56;
const G = 9.8;
export interface V3 { x: number; y: number; z: number }
export interface Hoop { x: number; y: number; z: number; yaw: number }

/** The ring of a basket that stands there. */
export function hoopOf(piece: HomePiece): Hoop {
  const yaw = (piece.r * Math.PI) / 2;
  return { x: piece.x + Math.sin(yaw) * 0.16, y: RIM_Y, z: piece.z + Math.cos(yaw) * 0.16, yaw };
}

/** Speed of a throw; `power` 0 = exactly right, −1 far too weak, 1 far too strong; `side` turns it (radians). */
export function throwSpeed(from: V3, hoop: Hoop, power: number, side: number): V3 {
  const [dx, dz] = [hoop.x - from.x, hoop.z - from.z];
  const d = Math.max(0.35, Math.hypot(dx, dz));
  const h = hoop.y - from.y;
  // Steep enough on the way down to clear the front of the ring
  const tan = Math.max(1.4, 1.45 + (2 * h) / d);
  const cos2 = 1 / (1 + tan * tan);
  const v = Math.sqrt((G * d * d) / (2 * cos2 * (d * tan - h))) * (1 + power * 0.16);
  const flat = v * Math.sqrt(cos2);
  const way = Math.atan2(dx, dz) + side;
  return { x: Math.sin(way) * flat, y: flat * tan, z: Math.cos(way) * flat };
}

export type BallEvent = "rim" | "board" | "bounce" | "score";
export class Ball {
  readonly pos: V3;
  readonly vel: V3;
  time = 0;
  scored = false;
  /** Touched ring or board on the way: no clean shot. */
  touched = false;
  readonly events: BallEvent[] = [];
  private rest = 0;

  constructor(from: V3, speed: V3, private readonly hoop: Hoop, private readonly blocked: (x: number, z: number) => boolean) {
    this.pos = { ...from };
    this.vel = { ...speed };
  }

  get done(): boolean { return this.time > 5 || (this.rest > 5 && this.time > 1.6); }

  step(dt: number): void {
    // Short steps: the ring is thin
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) this.move(Math.min(left, 1 / 240));
  }

  private move(dt: number): void {
    const { pos, vel, hoop } = this;
    this.time += dt;
    const above = pos.y;
    vel.y -= G * dt;
    pos.x += vel.x * dt;
    pos.y += vel.y * dt;
    pos.z += vel.z * dt;
    const [rx, rz] = [pos.x - hoop.x, pos.z - hoop.z];
    const out = Math.hypot(rx, rz);
    if (!this.scored && above >= hoop.y && pos.y < hoop.y && out < RIM_R - 0.03) {
      this.scored = true;
      this.events.push("score");
      // The net brakes it
      vel.x *= 0.25;
      vel.z *= 0.25;
      vel.y *= 0.55;
    }
    if (out > 0.001 && Math.abs(pos.y - hoop.y) < BALL_R) this.push(hoop.x + (rx / out) * RIM_R, hoop.y, hoop.z + (rz / out) * RIM_R, BALL_R + 0.012, 0.55, "rim");
    // Board: across the way the basket looks
    const [s, c] = [Math.sin(hoop.yaw), Math.cos(hoop.yaw)];
    const across = rx * c - rz * s;
    const deep = rx * s + rz * c + 0.26;
    if (Math.abs(across) < 0.49 + BALL_R && pos.y > 2.44 - BALL_R && pos.y < 3.16 + BALL_R && Math.abs(deep) < 0.02 + BALL_R) {
      const bx = Math.max(-0.49, Math.min(0.49, across));
      const by = Math.max(2.44, Math.min(3.16, pos.y));
      const bd = Math.max(-0.02, Math.min(0.02, deep));
      this.push(hoop.x + bx * c + (bd - 0.26) * s, by, hoop.z - bx * s + (bd - 0.26) * c, BALL_R, 0.62, "board");
    }
    if (pos.y < BALL_R) {
      pos.y = BALL_R;
      if (vel.y < -0.7) this.events.push("bounce");
      vel.y = Math.abs(vel.y) * 0.7;
      if (vel.y < 0.4) vel.y = 0;
      vel.x *= 0.82;
      vel.z *= 0.82;
      this.rest += 1;
    }
    if (pos.y < 2 && this.blocked(pos.x, pos.z)) {
      pos.x -= vel.x * dt;
      pos.z -= vel.z * dt;
      vel.x *= -0.45;
      vel.z *= -0.45;
    }
  }

  /** Bounces off the nearest point of something. */
  private push(x: number, y: number, z: number, reach: number, spring: number, what: BallEvent): void {
    const { pos, vel } = this;
    const [nx, ny, nz] = [pos.x - x, pos.y - y, pos.z - z];
    const d = Math.hypot(nx, ny, nz) || 1e-6;
    if (d >= reach) return;
    const into = (vel.x * nx + vel.y * ny + vel.z * nz) / d;
    const [ux, uy, uz] = [nx / d, ny / d, nz / d];
    pos.x = x + ux * reach;
    pos.y = y + uy * reach;
    pos.z = z + uz * reach;
    if (into >= 0) return;
    if (into < -0.6) this.events.push(what);
    if (!this.scored) this.touched = true;
    vel.x -= ux * into * (1 + spring);
    vel.y -= uy * into * (1 + spring);
    vel.z -= uz * into * (1 + spring);
  }
}

/** The bar runs up and down; in the green part the throw is right. */
export const SWEET = 0.7;
export const barAt = (time: number, streak: number): number => {
  const run = time * (0.62 + Math.min(streak, 10) * 0.035);
  const part = run % 2;
  return part < 1 ? part : 2 - part;
};
export const barWidth = (distance: number, streak: number): number => Math.max(0.05, 0.11 - Math.max(0, distance - 3) * 0.006 - Math.min(streak, 10) * 0.003);
export function barPower(at: number, width: number): number {
  const off = at - SWEET;
  return Math.abs(off) <= width ? 0 : Math.max(-1.6, Math.min(1.6, (off - Math.sign(off) * width) * 3.4 + Math.sign(off) * 0.22));
}
