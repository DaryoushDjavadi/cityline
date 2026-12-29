/** Watching a friend: from their eyes or from behind, whatever they ride. */
import * as THREE from "three";
import { RideViews } from "./rideViews.ts";

export interface MatePlace {
  pos: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  /** Eyes above the feet or the board. */
  eye: number;
  /** How far away the camera stays, 1 = person. */
  size: number;
  airborne: boolean;
}

export type MateView = "ego" | "third" | "top";

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class MateCam {
  readonly views = new RideViews<MateView>("cityline-folgen", [
    { id: "third", name: "3. Person", limits: { zoomMin: 0.5, zoomMax: 5 } },
    { id: "ego", name: "1. Person", limits: { zoomMin: 0.7, zoomMax: 1.3, liftMin: -1, liftMax: 1 } },
    { id: "top", name: "Von oben" },
  ]);
  active = false;
  private fresh = true;
  private yaw = 0;
  private readonly at = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private readonly nowPos = new THREE.Vector3();
  private readonly nowLook = new THREE.Vector3();

  start(): void {
    this.fresh = true;
    if (this.active) return;
    this.active = true;
    this.views.attach();
  }

  stop(): void {
    this.active = false;
    this.views.detach();
  }

  pick(view: MateView): void {
    this.views.pick(view);
    this.fresh = true;
  }

  /** `put` places the picture like walking does: yaw 0 looks along -z. */
  step(dt: number, mate: MatePlace, floor: (x: number, z: number) => number, aspect: number, put: (x: number, y: number, z: number, yaw: number, pitch: number, fov: number, roll: number) => void): void {
    const { cam } = this.views;
    // A jump to another place: cut, do not fly over the island
    const cut = this.fresh || this.at.distanceToSquared(mate.pos) > 900;
    this.fresh = false;
    this.at.copy(mate.pos);
    if (this.views.id === "ego") {
      const yaw = mate.yaw - cam.yaw;
      this.yaw = cut ? yaw : this.yaw + wrap(yaw - this.yaw) * (1 - Math.exp(-dt * 14));
      const x = mate.pos.x + Math.sin(mate.yaw) * 0.12;
      const z = mate.pos.z + Math.cos(mate.yaw) * 0.12;
      put(x, mate.pos.y + mate.eye, z, this.yaw + Math.PI, Math.max(-1.3, Math.min(1.3, -0.08 - mate.pitch * 0.5 - cam.lift)), Math.min(105, (aspect < 0.8 ? 84 : 76) * cam.zoom), -mate.roll * 0.35);
      return;
    }
    this.yaw = cut ? mate.yaw : this.yaw + wrap(mate.yaw - this.yaw) * (1 - Math.exp(-dt * (mate.airborne ? 0.8 : 2.6)));
    const wide = mate.size * (1 + Math.max(0, Math.min(0.45, (1.1 - aspect) * 0.7)));
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    this.pivot.set(mate.pos.x, mate.pos.y + mate.eye * 0.8, mate.pos.z);
    this.pos.set(this.pivot.x - fx * 6.4 * wide, this.pivot.y + 1.9 * wide, this.pivot.z - fz * 6.4 * wide);
    this.look.set(this.pivot.x + fx * 2, this.pivot.y, this.pivot.z + fz * 2);
    cam.apply(this.pos, this.look, this.pivot, -Infinity);
    if (cam.yaw !== 0) this.look.lerp(this.pivot, Math.min(1, Math.abs(cam.yaw)));
    if (cut) {
      this.nowPos.copy(this.pos);
      this.nowLook.copy(this.look);
    } else {
      this.nowPos.lerp(this.pos, 1 - Math.exp(-dt * 7));
      this.nowLook.lerp(this.look, 1 - Math.exp(-dt * 12));
    }
    // Over hills between the two
    let clear = floor(this.nowPos.x, this.nowPos.z) + 0.6;
    for (let t = 0.2; t < 0.8; t += 0.2) {
      const h = floor(this.nowPos.x + (mate.pos.x - this.nowPos.x) * t, this.nowPos.z + (mate.pos.z - this.nowPos.z) * t) + 0.4;
      clear = Math.max(clear, (h - t * this.pivot.y) / (1 - t));
    }
    this.nowPos.y = Math.max(this.nowPos.y, Math.min(clear, this.pivot.y + 14 * wide));
    const dx = this.nowLook.x - this.nowPos.x;
    const dz = this.nowLook.z - this.nowPos.z;
    put(this.nowPos.x, this.nowPos.y, this.nowPos.z, Math.atan2(-dx, -dz), Math.atan2(this.nowLook.y - this.nowPos.y, Math.hypot(dx, dz)), 60, 0);
  }
}
