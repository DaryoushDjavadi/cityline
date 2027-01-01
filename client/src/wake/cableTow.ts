/** The carrier of a cable park in place of the boat: it runs along the rope and pulls from high above. */
import * as THREE from "three";
import { CABLE_HEIGHT, CABLE_LINE, pathNear, pathPoint, type SmoothPath } from "../../../shared/src/index.ts";
import { WAKE_WATER_Y, type WakeBoatController, type WakeBoatState } from "../walk/wakeboardBoat.ts";

export interface CableRide {
  path: SmoothPath;
  /** Metres along the rope where the dock is, and how far beside the rope the rider stands there. */
  start: number;
  side: number;
  speed: number;
  /** Jump start instead of sitting. */
  jump: boolean;
  ski: boolean;
  /** A friend to share the carrier with. */
  mate: { name: string; at: () => { x: number; z: number; speed: number } | null } | null;
  /** Next carrier on its way to the dock. */
  next: () => number;
  /** Tells the map where the own carrier is; null = not on the rope. */
  tell: (s: number | null) => void;
}

const wrap = (v: number, length: number): number => ((v % length) + length) % length;

export class CableTow implements WakeBoatController {
  readonly freeDrive = true;
  readonly state: WakeBoatState;
  s = 0;
  laps = 0;
  /** Extra pull out of a bend, share of the speed. */
  boost = 0;

  constructor(readonly ride: CableRide) {
    this.state = { x: 0, y: WAKE_WATER_Y, z: 0, yaw: 0, speed: ride.speed, turnRate: 0, roll: 0, pitch: 0, towerWorld: new THREE.Vector3() };
    this.fetch();
  }

  /** The next carrier comes to the dock. */
  fetch(): void {
    this.s = this.ride.next();
    this.laps = 0;
    this.boost = 0;
    this.place(0);
  }

  /** Metres past the dock, negative on the way to it. */
  get past(): number {
    const { length } = this.ride.path;
    return wrap(this.s - this.ride.start + length / 2, length) - length / 2;
  }

  /** So far past the dock the line is tight. */
  get tight(): number { return Math.sqrt(CABLE_LINE ** 2 - this.ride.side ** 2); }

  /** Where the carrier of the friend has to be, null = not on the rope. */
  mateS(): number | null {
    const at = this.ride.mate?.at();
    if (!at || at.speed < 3) return null;
    const near = pathNear(this.ride.path, at.x, at.z);
    return near.dist < 15 ? wrap(near.s + CABLE_LINE * 0.94, this.ride.path.length) : null;
  }

  step(dt: number): WakeBoatState {
    const before = this.past;
    this.s = wrap(this.s + this.ride.speed * (1 + this.boost) * dt, this.ride.path.length);
    this.state.speed = this.ride.speed * (1 + this.boost);
    if (before < 0 && before > -20 && this.past >= 0) this.laps += 1;
    this.place(dt);
    return this.state;
  }

  /** Towards the carrier of the friend, without a jerk. */
  join(dt: number): void {
    const s = this.mateS();
    if (s === null) return;
    const { length } = this.ride.path;
    const off = wrap(s - this.s + length / 2, length) - length / 2;
    if (Math.abs(off) < 8) this.s = wrap(this.s + off * Math.min(1, dt * 0.8), length);
  }

  place(dt: number): void {
    const at = pathPoint(this.ride.path, this.s);
    const { state } = this;
    if (dt > 0) {
      const turn = Math.atan2(Math.sin(at.yaw - state.yaw), Math.cos(at.yaw - state.yaw)) / dt;
      state.turnRate += (turn - state.turnRate) * Math.min(1, dt * 8);
    } else state.turnRate = 0;
    state.x = at.x;
    state.z = at.z;
    state.yaw = at.yaw;
    state.towerWorld.set(at.x, CABLE_HEIGHT - 0.4, at.z);
  }
}
