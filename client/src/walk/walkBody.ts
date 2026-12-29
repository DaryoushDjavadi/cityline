/** The own figure while walking in third person, and the camera that follows it. */
import * as THREE from "three";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { SKATE_SCALE } from "../render/skateRider.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { gesturePose, type GestureId } from "./gestures.ts";
import type { ParkourMode } from "./parkour.ts";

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

/** What the figure does besides walking. */
export interface FigureMove {
  mode: ParkourMode;
  flip: number;
  /** Seconds in this mode. */
  time: number;
  vy: number;
  /** Wall on the left (-1) or right (1). */
  side: number;
  /** Climbing quickly. */
  quick: boolean;
}

const HIP = 0.86;

/** Poses for jumping, climbing, wall runs, rolling and falling. Turns the figure about its hips. */
export function parkourPose(rig: THREE.Group, move: FigureMove, dt: number): void {
  const joints = rig.userData as Record<string, THREE.Object3D | undefined>;
  const k = 1 - Math.exp(-dt * 16);
  const set = (name: string, x: number, z = 0): void => {
    const r = joints[name]?.rotation;
    if (!r) return;
    r.x += (x - r.x) * k;
    r.y += -r.y * k;
    r.z += (z - r.z) * k;
  };
  const both = (part: string, x: number, z = 0): void => {
    set(`left${part}`, x, -z);
    set(`right${part}`, x, z);
  };
  const { mode, time } = move;
  let flip = move.flip;
  let low = 0;
  if (mode === "climb") {
    const pace = time * (move.quick ? 15 : 6.5);
    set("spine", 0.1);
    for (const [side, s] of [["left", 0], ["right", Math.PI]] as const) {
      const reach = Math.sin(pace + s);
      set(`${side}Arm`, -2.35 - reach * 0.55, side === "left" ? -0.2 : 0.2);
      set(`${side}Elbow`, -0.75 + reach * 0.6);
      set(`${side}Leg`, -0.85 + reach * 0.6, side === "left" ? -0.2 : 0.2);
      set(`${side}Knee`, 1.25 - reach * 0.6);
    }
  } else if (mode === "wall") {
    const pace = Math.sin(time * 13);
    set("spine", 0.15, 0);
    set("leftLeg", -0.4 - pace * 0.75);
    set("rightLeg", -0.4 + pace * 0.75);
    both("Knee", 0.8);
    set("leftArm", -0.3 + pace * 0.6, move.side < 0 ? -1.4 : -0.5);
    set("rightArm", -0.3 - pace * 0.6, move.side > 0 ? 1.4 : 0.5);
    both("Elbow", -0.6);
  } else if (mode === "roll") {
    flip = Math.min(1, time / 0.45) * Math.PI * 2;
    low = 0.42 * Math.sin(Math.min(1, time / 0.5) * Math.PI);
  } else if (mode === "crash") {
    const down = Math.min(1, time / 0.22);
    flip = down * 1.5;
    low = 0.66 * down;
    set("spine", 0.15);
    both("Leg", 0.1, 0.25);
    both("Knee", 0.35);
    both("Arm", -2.5, 0.5);
    both("Elbow", -0.4);
  } else if (Math.abs(flip % (Math.PI * 2)) < 0.15) {
    // Stretched on the way up, feet forward on the way down
    const up = Math.max(-1, Math.min(1, move.vy / 6));
    set("spine", 0.12);
    set("leftLeg", -0.55 - 0.35 * up);
    set("rightLeg", -0.25 + 0.55 * up);
    set("leftKnee", 0.7 + 0.5 * up);
    set("rightKnee", 0.5);
    both("Arm", -0.7 - 0.7 * up, 0.75);
    both("Elbow", -0.35);
  }
  if (mode === "roll" || (mode === "air" && Math.abs(flip % (Math.PI * 2)) >= 0.15)) {
    set("spine", 0.75);
    both("Leg", -2.1, 0.1);
    both("Knee", 2.2);
    both("Arm", -1.15, 0.12);
    both("Elbow", -1.1);
  }
  rig.rotation.set(flip, 0, mode === "wall" ? move.side * 0.32 : 0);
  const h = HIP * rig.scale.y;
  rig.position.set(0, h - h * Math.cos(flip) - low, -h * Math.sin(flip));
}

export class WalkBody {
  readonly root = new THREE.Group();
  /** Where the camera goes this frame. */
  readonly eye = { x: 0, y: 0, z: 0 };
  /** 0 looks along +z. */
  facing: number;
  private readonly rig: THREE.Group;
  private readonly gait: Gait = { stride: 0, pace: 0 };
  /** Set by the walk while a gesture is shown. */
  gesture: { id: GestureId; time: number } | null = null;
  private back = 0.4;
  /** The camera turns around this point above the feet. */
  head = 1.8;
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
  update(dt: number, x: number, y: number, z: number, yaw: number, pitch: number, distance: number, blocked: (x: number, z: number, y: number) => boolean, groundY: (x: number, z: number) => number, move?: (FigureMove & { facing: number; spin: number }) | null): void {
    const dx = x - this.lastX;
    const dz = z - this.lastZ;
    this.lastX = x;
    this.lastZ = z;
    const way = Math.hypot(dx, dz);
    const speed = way / Math.max(dt, 0.001);
    // A teleport is no step
    if (move) this.facing = move.facing;
    else if (speed > 0.3 && way < 2) {
      const turn = Math.atan2(dx, dz) - this.facing;
      this.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 11);
    }
    if (move) parkourPose(this.rig, move, dt);
    else if (this.gesture) gesturePose(this.rig, this.gesture.id, this.gesture.time, dt);
    else {
      this.rig.rotation.set(0, 0, 0);
      this.rig.position.set(0, 0, 0);
      walkGait(this.rig, this.gait, way < 2 ? speed : 0, dt);
    }
    this.root.position.set(x, y, z);
    this.root.rotation.y = this.facing + (move?.spin ?? 0);

    // Behind the right shoulder; walls and hills push the camera closer
    const cp = Math.cos(pitch);
    const bx = Math.sin(yaw) * cp + Math.cos(yaw) * 0.13;
    const bz = Math.cos(yaw) * cp - Math.sin(yaw) * 0.13;
    const by = 0.1 - Math.sin(pitch);
    const top = y + this.head;
    let free = 0;
    for (let d = STEP; d <= distance; d += STEP) {
      const cx = x + bx * d;
      const cz = z + bz * d;
      if (blocked(cx, cz, top + by * d) || top + by * d < groundY(cx, cz) + 0.3) break;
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
