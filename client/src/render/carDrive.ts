/** How cars drive: distance to the one in front, who goes first at a junction, soft braking. Pure rules, no state. */
import { lanePose, type Flat } from "./carLane.ts";

/** Before a junction cars wait here (share of the road cell to cell). */
export const HALT = 0.33;
/** From here on the junction behind the car is free again. */
export const CLEAR = 0.5;
/** Soft braking and pulling away, units per second². */
const BRAKE = 7;
const PULL = 5;
/** Slower through a corner. */
export const CORNER_SPEED = 0.62;

export interface Way { /** Direction driven when coming in and going out, each 0..3 clockwise. */ in: number; out: number }

/** Direction 0..3 from one cell to its neighbour. */
export function heading(from: Flat, to: Flat): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : dz > 0 ? 2 : 0;
}

/** Do two ways over the same junction meet? Everybody drives on the right. */
export function waysMeet(a: Way, b: Way): boolean {
  if (a.in === b.in) return false;
  if (a.out === b.out) return true;
  const turn = (way: Way): number => (way.out - way.in + 4) % 4; // 0 straight on, 1 right, 2 back, 3 left
  const [ta, tb] = [turn(a), turn(b)];
  if (ta === 1 || tb === 1) return false;
  if ((a.in - b.in + 4) % 4 === 2) return !(ta === tb && ta !== 2);
  return true;
}

/** The speed for the next moment: never faster than what still stops within `room`, changed softly. */
export function driveSpeed(now: number, wish: number, room: number, dt: number): number {
  const most = Math.min(wish, Math.sqrt(2 * BRAKE * Math.max(0, room)));
  if (most >= now) return Math.min(most, now + PULL * dt);
  // Something stepped out right in front: hit the brakes
  return Math.max(most, now - (room < 0.6 ? 4 : 1.6) * BRAKE * dt);
}

const here = { x: 0, z: 0, yaw: 0 };
const ahead = { x: 0, z: 0, yaw: 0 };
/** World units per share of the edge at this spot: a tight right-hand bend is short, a left-hand one long. */
export function laneLength(A: Flat, B: Flat, t: number, before: Flat | null, after: Flat | null): number {
  lanePose(A, B, t, before, after, here);
  lanePose(A, B, t + 0.02, before, after, ahead);
  return Math.max(2.5, Math.hypot(ahead.x - here.x, ahead.z - here.z) / 0.02);
}
