/** Boat controllers for a human at the helm: own input, or a coop partner over the network. */
import * as THREE from "three";
import type { CityState, WakeBoatPose } from "../../../shared/src/index.ts";
import { WAKE_WATER_Y, isSafeOpenWater, type WakeBoatController, type WakeBoatState } from "./wakeboardBoat.ts";

const CRUISE_SPEED = 14;
const FULL_SPEED = 22;
const REVERSE_SPEED = -4;

export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function makeState(from: WakeBoatPose): WakeBoatState {
  const state: WakeBoatState = {
    ...from,
    y: WAKE_WATER_Y,
    roll: 0,
    pitch: 0.04,
    towerWorld: new THREE.Vector3(),
  };
  settleHull(state, 0.001, 0);
  return state;
}

/** Bob, bank and tower point: same look as the computer-driven boat. */
function settleHull(s: WakeBoatState, dt: number, elapsed: number): void {
  s.y = WAKE_WATER_Y + Math.sin(elapsed * 3.1) * 0.05 + Math.cos(elapsed * 1.9) * 0.03;
  const roll = Math.max(-0.26, Math.min(0.26, -s.turnRate * 0.36));
  const pitch = 0.03 + Math.max(0, s.speed / FULL_SPEED) * 0.05 + Math.sin(elapsed * 2.6) * 0.015;
  s.roll += (roll - s.roll) * Math.min(1, dt * 5);
  s.pitch += (pitch - s.pitch) * Math.min(1, dt * 5);
  s.towerWorld.set(s.x - Math.sin(s.yaw) * 0.35, s.y + 2.48, s.z - Math.cos(s.yaw) * 0.35);
}

/** The local player drives freely. Land stops the boat, and the bow turns toward open water by itself. */
export class PlayerBoatController implements WakeBoatController {
  readonly state: WakeBoatState;
  readonly freeDrive = true;
  private steer = 0;
  private throttle = 0;
  /** True while the shore blocks the way. */
  blocked = false;

  constructor(private readonly city: CityState, from: WakeBoatPose) {
    this.state = makeState(from);
  }

  setInput(steer: number, throttle: number): void {
    this.steer = Math.max(-1, Math.min(1, steer));
    this.throttle = Math.max(-1, Math.min(1, throttle));
  }

  private open(yaw: number, dist: number): boolean {
    return isSafeOpenWater(this.city, this.state.x + Math.sin(yaw) * dist, this.state.z + Math.cos(yaw) * dist, 3.2);
  }

  step(dt: number, elapsed: number): WakeBoatState {
    const s = this.state;
    const target = this.throttle >= 0
      ? CRUISE_SPEED + this.throttle * (FULL_SPEED - CRUISE_SPEED)
      : CRUISE_SPEED + this.throttle * (CRUISE_SPEED - REVERSE_SPEED);
    s.speed += (target - s.speed) * Math.min(1, dt * (target < s.speed ? 1.5 : 1.1));

    // Steering right means a smaller yaw
    let turn = -this.steer * (0.5 + 0.55 * Math.min(1, Math.abs(s.speed) / CRUISE_SPEED)) * (s.speed < 0 ? -1 : 1);
    if (s.speed > 0 && !this.open(s.yaw, 6 + s.speed * 0.8)) {
      // Help the bow toward the more open side
      let left = 0;
      let right = 0;
      for (let d = 5; d <= 25; d += 5) {
        if (this.open(s.yaw + 0.7, d)) left += 1;
        if (this.open(s.yaw - 0.7, d)) right += 1;
      }
      turn += (left >= right ? 1 : -1) * 0.9;
    }
    s.turnRate += (turn - s.turnRate) * Math.min(1, dt * 4.5);
    s.yaw += s.turnRate * dt;

    const nx = s.x + Math.sin(s.yaw) * s.speed * dt;
    const nz = s.z + Math.cos(s.yaw) * s.speed * dt;
    this.blocked = !isSafeOpenWater(this.city, nx, nz, 2.4);
    if (this.blocked) {
      s.speed *= Math.exp(-dt * 9);
    } else {
      s.x = nx;
      s.z = nz;
    }
    settleHull(s, dt, elapsed);
    return s;
  }
}

/** The boat of a coop partner: smooth between network updates. */
export class RemoteBoatController implements WakeBoatController {
  readonly state: WakeBoatState;
  readonly freeDrive = true;
  private readonly target: WakeBoatPose;
  private sinceUpdate = 0;

  constructor(from: WakeBoatPose) {
    this.target = { x: from.x, z: from.z, yaw: from.yaw, speed: from.speed, turnRate: from.turnRate };
    this.state = makeState(this.target);
  }

  receive(pose: WakeBoatPose): void {
    Object.assign(this.target, pose);
    this.sinceUpdate = 0;
  }

  step(dt: number, elapsed: number): WakeBoatState {
    const s = this.state;
    const t = this.target;
    this.sinceUpdate += dt;
    // Connection gap: coast to a stop instead of running ashore
    if (this.sinceUpdate > 0.6) {
      t.speed *= Math.exp(-dt * 2);
      t.turnRate *= Math.exp(-dt * 4);
    }
    t.yaw += t.turnRate * dt;
    t.x += Math.sin(t.yaw) * t.speed * dt;
    t.z += Math.cos(t.yaw) * t.speed * dt;
    const far = Math.hypot(t.x - s.x, t.z - s.z) > 30;
    const k = far ? 1 : 1 - Math.exp(-dt * 9);
    s.speed += (t.speed - s.speed) * k;
    s.turnRate += (t.turnRate - s.turnRate) * k;
    s.yaw += s.turnRate * dt;
    s.yaw += wrapAngle(t.yaw - s.yaw) * k;
    s.x += Math.sin(s.yaw) * s.speed * dt;
    s.z += Math.cos(s.yaw) * s.speed * dt;
    s.x += (t.x - s.x) * k;
    s.z += (t.z - s.z) * k;
    settleHull(s, dt, elapsed);
    return s;
  }
}

/** Computer wakeboarder: swings wide, cuts in and uses the wave for tricks. */
export class WakeRiderBrain {
  private side = 1;
  private time = 0;
  private cuts = 0;
  private asked = false;

  step(dt: number, boatSpeed: number, ropeAngle: number, airborne: boolean): { steer: number; trick: "jump" | "spin360" | "grab" | "backflip" | null } {
    this.time += dt;
    // Far out on this side (or stuck too long): cut back to the other side
    if (!airborne && (ropeAngle * this.side > 0.82 || this.time > 5)) {
      this.side = -this.side;
      this.time = 0;
      this.asked = false;
      this.cuts += 1;
    }
    let trick: "jump" | "spin360" | "grab" | "backflip" | null = null;
    // On the way in, shortly before the lip: every second cut is a trick
    if (!this.asked && !airborne && boatSpeed > 9 && ropeAngle * this.side < 0 && Math.abs(ropeAngle) < 0.5) {
      this.asked = true;
      if (this.cuts % 2 === 1) trick = (["spin360", "grab", "backflip", "jump"] as const)[((this.cuts - 1) / 2) % 4]!;
    }
    return { steer: airborne ? 0 : this.side * (this.cuts % 2 === 1 ? 1 : 0.7), trick };
  }
}
