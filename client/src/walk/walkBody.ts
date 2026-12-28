/** The own figure while walking in third person, and the camera that follows it. */
import * as THREE from "three";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { SKATE_SCALE } from "../render/skateRider.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";

const STEP = 0.25;
export const WALK_CAM_MIN = 2.2;
export const WALK_CAM_MAX = 9;

export interface Gait {
  stride: number;
  pace: number;
}

/** Arms and legs swing with the way that was really walked (`speed` in world units per second). */
export function walkGait(rig: THREE.Group, gait: Gait, speed: number, dt: number): void {
  const joints = rig.userData as Record<string, THREE.Object3D | undefined>;
  gait.pace += (Math.min(1, speed / 4.5) - gait.pace) * Math.min(1, dt * 8);
  const k = gait.pace;
  gait.stride += dt * (4 + Math.min(10, speed * 1.5));
  const breath = Math.sin(performance.now() / 600) * 0.02;
  joints.spine?.rotation.set(0.1 * k + breath * 0.4, 0, 0);
  for (const [side, s] of [["left", -1], ["right", 1]] as const) {
    const step = gait.stride + (s === 1 ? 0 : Math.PI);
    const swing = Math.sin(step) * 0.62 * k;
    const back = (0.12 + Math.max(0, Math.cos(step)) * 0.85) * k;
    joints[`${side}Leg`]?.rotation.set(-swing, 0, s * 0.035);
    joints[`${side}Knee`]?.rotation.set(back, 0, 0);
    joints[`${side}Ankle`]?.rotation.set((swing - back) * 0.4, 0, -s * 0.035);
    joints[`${side}Arm`]?.rotation.set(-0.04 + swing * 0.9, 0, s * (0.15 + breath));
    joints[`${side}Elbow`]?.rotation.set(-0.26 - 0.5 * k, 0, -s * 0.05);
  }
  rig.position.y = Math.abs(Math.sin(gait.stride)) * 0.035 * k;
}

export class WalkBody {
  readonly root = new THREE.Group();
  /** Where the camera goes this frame. */
  readonly eye = { x: 0, y: 0, z: 0 };
  /** 0 looks along +z. */
  facing: number;
  private readonly rig: THREE.Group;
  private readonly gait: Gait = { stride: 0, pace: 0 };
  private back = 0.4;
  private lastX: number;
  private lastZ: number;

  constructor(parent: THREE.Object3D, avatar: AvatarConfig, x: number, z: number, yaw: number) {
    this.rig = buildAvatarRig(avatar, { articulated: true });
    this.rig.scale.setScalar(SKATE_SCALE);
    this.root.add(this.rig);
    this.facing = yaw + Math.PI;
    this.lastX = x;
    this.lastZ = z;
    parent.add(this.root);
  }

  /** (x, y, z) are the feet; yaw/pitch is where the player looks. */
  update(dt: number, x: number, y: number, z: number, yaw: number, pitch: number, distance: number, blocked: (x: number, z: number) => boolean, groundY: (x: number, z: number) => number): void {
    const dx = x - this.lastX;
    const dz = z - this.lastZ;
    this.lastX = x;
    this.lastZ = z;
    const way = Math.hypot(dx, dz);
    const speed = way / Math.max(dt, 0.001);
    // A teleport is no step
    if (speed > 0.3 && way < 2) {
      const turn = Math.atan2(dx, dz) - this.facing;
      this.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 11);
    }
    walkGait(this.rig, this.gait, way < 2 ? speed : 0, dt);
    this.root.position.set(x, y, z);
    this.root.rotation.y = this.facing;

    // Behind the right shoulder; walls and hills push the camera closer
    const cp = Math.cos(pitch);
    const bx = Math.sin(yaw) * cp + Math.cos(yaw) * 0.13;
    const bz = Math.cos(yaw) * cp - Math.sin(yaw) * 0.13;
    const by = 0.1 - Math.sin(pitch);
    const top = y + 1.8;
    let free = 0;
    for (let d = STEP; d <= distance; d += STEP) {
      const cx = x + bx * d;
      const cz = z + bz * d;
      if (blocked(cx, cz) || top + by * d < groundY(cx, cz) + 0.3) break;
      free = d;
    }
    this.back = free < this.back ? free : this.back + (free - this.back) * Math.min(1, dt * 5);
    this.eye.x = x + bx * this.back;
    this.eye.y = top + by * this.back;
    this.eye.z = z + bz * this.back;
    // Too close there is only the inside of the head to see
    this.root.visible = this.back > 0.7;
  }

  dispose(): void {
    this.root.removeFromParent();
    disposeObject3D(this.root);
  }
}
