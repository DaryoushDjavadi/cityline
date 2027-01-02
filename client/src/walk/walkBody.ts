/** The own figure while walking in third person, and the camera that follows it. */
import * as THREE from "three";
import { RIDER_JOINTS, buildAvatarRig } from "../render/avatarBuilder.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { armStep, legStep } from "../render/gait.ts";
import { SKATE_SCALE } from "../render/skateRider.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { gesturePose, type GestureId } from "./gestures.ts";
import { MANTLE_TIME, type ParkourMode } from "./parkour.ts";

const STEP = 0.25;
export const WALK_CAM_MIN = 2.2;
export const WALK_CAM_MAX = 9;

export interface Gait {
  stride: number;
  pace: number;
}

const LEG = RIDER_JOINTS.thigh + RIDER_JOINTS.shin;
const FOOT = RIDER_JOINTS.ankleY;

/** Walks and runs the way that was really covered (`speed` in world units per second): the standing foot holds the ground. */
export function walkGait(rig: THREE.Group, gait: Gait, speed: number, dt: number): void {
  const joints = rig.userData as Record<string, THREE.Object3D | undefined>;
  gait.pace += (Math.min(1, speed / 2.2) - gait.pace) * Math.min(1, dt * 8);
  const k = gait.pace;
  const run = THREE.MathUtils.smoothstep(speed, 6.4, 9.5);
  const size = rig.scale.y;
  // Half a turn is one step; running adds the way through the air
  const step = 2 * LEG * size * Math.sin(0.44 + 0.36 * run) * (1.25 + run * 0.75);
  gait.stride += dt * Math.min(15, speed > 0.05 ? Math.max(3.2, (speed / step) * Math.PI) : 0);
  const breath = Math.sin(performance.now() / 600) * 0.02;
  const lean = (0.05 + 0.19 * run) * k;
  const twist = -Math.sin(gait.stride) * (0.09 + 0.07 * run) * k;
  joints.hips?.rotation.set(0, twist, Math.cos(gait.stride) * 0.035 * k);
  joints.spine?.rotation.set(lean + breath * 0.4, -twist * 2.1, -Math.cos(gait.stride) * 0.045 * k);
  joints.head?.rotation.set(-lean * 0.75, twist * 1.1, 0);
  let reach = 0;
  for (const [side, s] of [["left", -1], ["right", 1]] as const) {
    const phase = gait.stride + (s === 1 ? 0 : Math.PI);
    const leg = legStep(phase, run, k);
    const arm = armStep(phase, run, k);
    joints[`${side}Leg`]?.rotation.set(-leg.hip, -twist, s * 0.035);
    joints[`${side}Knee`]?.rotation.set(leg.knee, 0, 0);
    joints[`${side}Ankle`]?.rotation.set(leg.ankle, 0, -s * 0.035);
    joints[`${side}Arm`]?.rotation.set(-0.03 - arm.swing, 0, s * (0.13 + 0.06 * run + breath));
    joints[`${side}Elbow`]?.rotation.set(-arm.bend, 0, -s * (0.05 + 0.3 * run * k));
    // How far down this foot comes: ball or heel, whichever is lower
    const sole = FOOT * Math.cos(leg.foot) + Math.max(0.14 * Math.sin(leg.foot), -0.07 * Math.sin(leg.foot));
    reach = Math.max(reach, RIDER_JOINTS.thigh * Math.cos(leg.hip) + RIDER_JOINTS.shin * Math.cos(leg.knee - leg.hip) + sole);
  }
  rig.position.y = (reach - LEG - FOOT + run * k * 0.06 * Math.sin(gait.stride) ** 2) * size;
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
  set("hips", 0);
  set("head", mode === "climb" || mode === "hang" ? -0.3 : 0);
  both("Ankle", mode === "hang" || mode === "air" ? 0.45 : mode === "climb" ? 0.2 : 0);
  if (mode === "hang") {
    // Long arms, the legs swing out and settle
    const sway = Math.exp(-time * 1.6) * Math.sin(time * 6.5);
    set("spine", 0.06 + sway * 0.12, Math.sin(time * 1.7) * 0.03);
    both("Arm", -2.92, 0.12);
    both("Elbow", -0.22);
    set("leftLeg", -0.16 - sway * 0.5, -0.05);
    set("rightLeg", -0.05 - sway * 0.42, 0.05);
    set("leftKnee", 0.42 + Math.max(0, sway) * 0.4);
    set("rightKnee", 0.24);
  } else if (mode === "mantle") {
    const t = Math.min(1, time / MANTLE_TIME);
    if (t < 0.38) {
      // Pulls the chest up to the edge
      set("spine", 0.22);
      both("Arm", -2.35, 0.35);
      both("Elbow", -1.75);
      set("leftLeg", -0.95, -0.1);
      set("leftKnee", 1.35);
      set("rightLeg", 0.12, 0.06);
      set("rightKnee", 0.35);
    } else if (t < 0.74) {
      // Presses down on straight arms, one knee over the edge
      set("spine", 0.72);
      both("Arm", -0.62, 0.14);
      both("Elbow", -0.18);
      set("leftLeg", -1.95, -0.18);
      set("leftKnee", 2.05);
      set("rightLeg", 0.1, 0.05);
      set("rightKnee", 0.5);
    } else {
      set("spine", 0.3);
      both("Arm", 0.1, 0.25);
      both("Elbow", -0.5);
      set("leftLeg", -0.75);
      set("leftKnee", 0.95);
      set("rightLeg", -0.35);
      set("rightKnee", 0.9);
      low = 0.1 * (1 - (t - 0.74) / 0.26);
    }
  } else if (mode === "climb") {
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
  /** Carrying a surfboard tucked under the right arm (for walking on the pier & Caveman jumps). */
  carryBoard = false;
  private boardMesh: THREE.Group | null = null;
  /** Carrying the hunting rifle (Phase 1 Jagen, uses the resident character model). */
  carryRifle = false;
  /** Looking through the rifle scope (hides own body so the scope view is clear). */
  scoped = false;
  /** Sneaking crouch posture for quiet forest stalking. */
  sneaking = false;
  private rifleMesh: THREE.Group | null = null;
  /** 1 right after a shot, then back to 0: the gun jumps back. */
  kick = 0;

  /** Front end of the barrel in the world. */
  muzzle(out: THREE.Vector3): THREE.Vector3 | null {
    return this.rifleMesh?.visible ? this.rifleMesh.localToWorld(out.set(0, 0.03, 0.78)) : null;
  }

  private back = 0.4;
  /** How high the camera may go at a place: below the ceiling of a room. */
  roof: ((x: number, z: number) => number) | null = null;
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
    // A teleport is no step; when holding the rifle, aim along the camera look yaw
    if (move) this.facing = move.facing;
    else if (this.carryRifle) {
      const want = yaw + Math.PI;
      const turn = want - this.facing;
      this.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 16);
    } else if (speed > 0.3 && way < 2) {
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
    if (this.carryBoard) {
      if (!this.boardMesh) {
        const b = new THREE.Group();
        const deck = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 1.95), new THREE.MeshStandardMaterial({ color: 0xfaf6ee, roughness: 0.45 }));
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 1.78), new THREE.MeshStandardMaterial({ color: 0x2f9c9c, roughness: 0.45 }));
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.36, 4), new THREE.MeshStandardMaterial({ color: 0xd9482c, roughness: 0.45 }));
        nose.rotation.x = Math.PI / 2;
        nose.scale.set(0.32, 1, 1);
        nose.position.set(0, 0, 1.12);
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.24), new THREE.MeshStandardMaterial({ color: 0xf5b83a, roughness: 0.5 }));
        fin.position.set(0.1, 0, -0.72);
        b.add(deck, stripe, nose, fin);
        b.position.set(0.29, 0.86, 0.08);
        b.rotation.set(0.12, 0.06, -0.18);
        this.rig.add(b);
        this.boardMesh = b;
      }
      this.boardMesh.visible = true;
      const joints = this.rig.userData as Record<string, THREE.Object3D | undefined>;
      joints.rightArm?.rotation.set(-0.32, 0, 0.26);
      joints.rightElbow?.rotation.set(-1.18, 0, -0.16);
    } else if (this.boardMesh) {
      this.boardMesh.visible = false;
    }
    if (this.carryRifle) {
      if (!this.rifleMesh) {
        const r = new THREE.Group();
        const wood = new THREE.MeshStandardMaterial({ color: 0x8c5a36, roughness: 0.72 });
        const barrelMat = new THREE.MeshStandardMaterial({ color: 0x5b4c58, roughness: 0.45, metalness: 0.3 });
        const brass = new THREE.MeshStandardMaterial({ color: 0xf5b83a, roughness: 0.4, metalness: 0.4 });
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.56), wood);
        stock.position.set(0, -0.02, -0.18);
        const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.78), barrelMat);
        barrel.position.set(0, 0.03, 0.34);
        const scope = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.28), barrelMat);
        scope.position.set(0, 0.09, 0.14);
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, 0.04), brass);
        ring.position.set(0, 0.09, 0.24);
        r.add(stock, barrel, scope, ring);
        r.position.set(0.22, 1.18, 0.34);
        this.rig.add(r);
        this.rifleMesh = r;
      }
      this.rifleMesh.visible = true;
      this.kick = Math.max(0, this.kick - dt * 6);
      this.rifleMesh.rotation.x = -Math.max(-0.55, Math.min(0.55, pitch)) - this.kick * 0.22;
      this.rifleMesh.position.z = 0.34 - this.kick * 0.15;
      const joints = this.rig.userData as Record<string, THREE.Object3D | undefined>;
      joints.rightArm?.rotation.set(-1.15 - pitch * 0.45, 0, 0.14);
      joints.rightElbow?.rotation.set(-0.65, 0, -0.18);
      joints.leftArm?.rotation.set(-1.22 - pitch * 0.45, 0.28, -0.18);
      joints.leftElbow?.rotation.set(-0.58, 0, 0.22);
      if (this.sneaking) {
        this.rig.position.y -= 0.16;
      }
    } else if (this.rifleMesh) {
      this.rifleMesh.visible = false;
    }
    this.root.visible = !this.scoped;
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
      const cy = this.below(cx, top + by * d, cz);
      if (blocked(cx, cz, cy) || cy < groundY(cx, cz) + 0.3) break;
      free = d;
    }
    this.back = free < this.back ? free : this.back + (free - this.back) * Math.min(1, dt * 5);
    this.eye.x = x + bx * this.back;
    this.eye.z = z + bz * this.back;
    // Under a ceiling the camera slides along it instead of going through
    this.eye.y = this.below(this.eye.x, top + by * this.back, this.eye.z);
    // Too close there is only the inside of the head to see
    this.root.visible = this.back > 0.7;
  }

  private below(x: number, y: number, z: number): number { return this.roof ? Math.min(y, this.roof(x, z)) : y; }

  dispose(): void {
    this.root.removeFromParent();
    disposeObject3D(this.root);
  }
}
