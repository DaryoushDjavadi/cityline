/**
 * Procedural body animation for board riders (snowboard, wakeboard, surf).
 *
 * Nothing here is keyframed. Each frame:
 *  1. The board follows snow or water. The body is a mass on two spring legs, so a bump pushes the
 *     board up while the hips lag behind: the knees bend by themselves. Landings work the same way.
 *  2. Hips, spine, head and hands chase targets through damped springs, which gives overlap and follow-through.
 *  3. Two-bone IK puts the feet on the bindings and the hands on the board edge or the tow handle.
 */
import * as THREE from "three";
import { RIDER_JOINTS } from "./avatarBuilder.ts";

export type RiderGrab = "none" | "indy" | "melon" | "nose" | "tail";
export type RiderMode = "ride" | "seated" | "prone" | "crash";

export interface RiderSignals {
  mode: RiderMode;
  /** World height of the board. Bumps and landings are read from this. */
  boardY: number;
  /** Terrain height a short way ahead minus the height here (world units). Lets the rider brace early. */
  aheadRise?: number;
  /** -1..1, positive = leaning to the board's left (+X) edge. */
  lean: number;
  /** Board roll in radians that is already applied to the parent. */
  roll: number;
  /** 0..1 how fast the ride is. */
  speed: number;
  /** -1..1, positive = pushing forward, negative = braking. */
  throttle?: number;
  airborne: boolean;
  /** Seconds in the air. */
  airTime?: number;
  /** Vertical speed in world units per second. */
  vy?: number;
  /** Spin speed around the body axis in radians per second. */
  spinRate?: number;
  /** 0..1 crouching down for a jump. */
  load?: number;
  /** 0..1 progress of a flip, 0 = none. */
  flip?: number;
  grab?: RiderGrab;
  grinding?: boolean;
  /** Riding backwards (after a 180): the rider looks over the other shoulder. */
  switchStance?: boolean;
  /** Tow handle in avatar space. Hands go there when set. */
  handle?: THREE.Vector3 | null;
  /** 0 = lying on the board, 1 = standing. Surf only. */
  stand?: number;
  /** Crawl stroke phase while lying. Surf only. */
  paddle?: number;
  paddling?: boolean;
  /** Board turned across under the feet, radians: the shoulders stay open against it. */
  across?: number;
  /** Skateboard: phase 0..1 of a push with the rear foot, undefined = both feet on the board. */
  push?: number;
}

export interface RiderRigOptions {
  /** Which foot points to the nose: -1 = left (regular), 1 = right (goofy). */
  front: -1 | 1;
  /** Height of the binding surface in avatar units. */
  footY: number;
  /** Half distance between the feet in avatar units. */
  stance: number;
  /** World size of one avatar unit. */
  scale: number;
  /** Two skis instead of a board: the body faces the nose, both feet point forward. */
  skis?: boolean;
}

/** Critically damped spring that stays stable for any time step. */
export function springStep(pos: number, vel: number, target: number, freq: number, damping: number, dt: number): [number, number] {
  const w = freq;
  const f = 1 + 2 * dt * damping * w;
  const ww = w * w;
  const hww = dt * ww;
  const hhww = dt * hww;
  const det = 1 / (f + hhww);
  const x = (f * pos + dt * vel + hhww * target) * det;
  const v = (vel + hww * (target - pos)) * det;
  return [x, v];
}

class Spring {
  v = 0;
  constructor(public x: number, private freq: number, private damp = 1) {}
  step(target: number, dt: number, freq = this.freq): number {
    [this.x, this.v] = springStep(this.x, this.v, target, freq, this.damp, dt);
    return this.x;
  }
  set(x: number): void {
    this.x = x;
    this.v = 0;
  }
}

class Spring3 {
  readonly p: THREE.Vector3;
  readonly v = new THREE.Vector3();
  constructor(x: number, y: number, z: number, private freq: number, private damp: number) {
    this.p = new THREE.Vector3(x, y, z);
  }
  step(t: THREE.Vector3, dt: number, freq = this.freq): THREE.Vector3 {
    [this.p.x, this.v.x] = springStep(this.p.x, this.v.x, t.x, freq, this.damp, dt);
    [this.p.y, this.v.y] = springStep(this.p.y, this.v.y, t.y, freq, this.damp, dt);
    [this.p.z, this.v.z] = springStep(this.p.z, this.v.z, t.z, freq, this.damp, dt);
    return this.p;
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const vD = new THREE.Vector3();
const vX = new THREE.Vector3();
const vY = new THREE.Vector3();
const vZ = new THREE.Vector3();
const vK = new THREE.Vector3();
const mB = new THREE.Matrix4();
const qA = new THREE.Quaternion();
const qB = new THREE.Quaternion();

/** Rotation whose -Y axis runs along `dir` and whose +Z axis faces `pole` as well as possible. */
function limbQuat(dir: THREE.Vector3, pole: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  vY.copy(dir).negate().normalize();
  vX.crossVectors(vY, pole);
  if (vX.lengthSq() < 1e-8) vX.set(1, 0, 0);
  vX.normalize();
  vZ.crossVectors(vX, vY);
  mB.makeBasis(vX, vY, vZ);
  return out.setFromRotationMatrix(mB);
}

/**
 * Two-bone IK. `origin` and `target` are in the parent space of `upper`; the joint bends toward `pole`.
 * Returns how far the target was out of reach (0 = reached).
 */
export function solveLimb(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  origin: THREE.Vector3,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  a: number,
  b: number,
): number {
  vD.copy(target).sub(origin);
  const raw = Math.max(1e-4, vD.length());
  const len = clamp(raw, Math.abs(a - b) + 0.02, (a + b) * 0.998);
  vD.divideScalar(raw);
  const along = (a * a + len * len - b * b) / (2 * len);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  // Part of the pole that is perpendicular to the limb
  vK.copy(pole).addScaledVector(vD, -pole.dot(vD));
  if (vK.lengthSq() < 1e-8) vK.set(0, 0, 1).addScaledVector(vD, -vD.z);
  vK.normalize();
  const kx = vD.x * along + vK.x * off;
  const ky = vD.y * along + vK.y * off;
  const kz = vD.z * along + vK.z * off;
  const ex = vD.x * len - kx;
  const ey = vD.y * len - ky;
  const ez = vD.z * len - kz;
  const px = vK.x;
  const py = vK.y;
  const pz = vK.z;
  limbQuat(vD.set(kx, ky, kz), vK, qA);
  upper.quaternion.copy(qA);
  limbQuat(vD.set(ex, ey, ez), vK.set(px, py, pz), qB);
  lower.quaternion.copy(qA.invert().multiply(qB));
  return Math.max(0, raw - (a + b));
}

/** How far the hips turn towards the nose for a push (radians). */
const STRIDE_TURN = 1.12;
const REST_HIP = RIDER_JOINTS.rest;
const LEG = RIDER_JOINTS.thigh + RIDER_JOINTS.shin;

export class RiderAnimator {
  private readonly hips: THREE.Object3D;
  private readonly spine: THREE.Object3D;
  private readonly head: THREE.Object3D;
  private readonly legs: { hip: THREE.Object3D; knee: THREE.Object3D; ankle: THREE.Object3D; side: -1 | 1 }[];
  private readonly arms: { shoulder: THREE.Object3D; elbow: THREE.Object3D; hand: THREE.Object3D; side: -1 | 1; pos: Spring3 }[];
  private readonly mouth: THREE.Mesh;
  private readonly eyes: THREE.Object3D[] = [];

  /** Hip height above the board (avatar units), driven by a real mass on springs. */
  private hipWorld = 0;
  private hipVel = 0;
  private started = false;
  private readonly hipSide = new Spring(0, 9);
  private readonly hipFwd = new Spring(0, 9);
  private readonly bend = new Spring(0.3, 8, 0.8);
  private readonly tilt = new Spring(0, 8, 0.75);
  private readonly twist = new Spring(0, 9, 0.75);
  private readonly look = new Spring(0, 10, 0.9);
  private readonly nod = new Spring(0, 10, 0.9);
  private readonly openMouth = new Spring(0, 12);
  private readonly tuck = new Spring(0, 9, 0.8);
  private readonly loose = new Spring(0, 7, 0.6);
  /** 0..1 body turned towards the nose for pushing a skateboard, weight over the front foot. */
  private readonly stride = new Spring(0, 13);
  /** Where the ride goes along the board (avatar X). */
  private nose = -1;
  private time = 0;
  private blinkIn = 1.7;
  private blink = 0;
  private seed = 1;

  private readonly t1 = new THREE.Vector3();
  private readonly t2 = new THREE.Vector3();
  private readonly t3 = new THREE.Vector3();
  private readonly pole = new THREE.Vector3();
  private readonly q1 = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly e1 = new THREE.Euler();

  static supports(avatar: THREE.Object3D): boolean {
    return Boolean(avatar.userData.hips && avatar.userData.leftKnee && avatar.userData.leftElbow);
  }

  constructor(readonly avatar: THREE.Object3D, private readonly opt: RiderRigOptions) {
    const u = avatar.userData as Record<string, THREE.Object3D>;
    this.hips = u.hips!;
    this.spine = u.spine!;
    this.head = u.head!;
    this.legs = ([-1, 1] as const).map((side) => {
      const k = side === -1 ? "left" : "right";
      return { hip: u[k + "Leg"]!, knee: u[k + "Knee"]!, ankle: u[k + "Ankle"]!, side };
    });
    this.arms = ([-1, 1] as const).map((side) => {
      const k = side === -1 ? "left" : "right";
      return { shoulder: u[k + "Arm"]!, elbow: u[k + "Elbow"]!, hand: u[k + "Hand"]!, side, pos: new Spring3(side * 0.42, 0.86, 0.1, 9, 0.62) };
    });
    // Small open mouth that only shows in the air or while crashing
    this.mouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0x5b211c, roughness: 0.8 }),
    );
    this.mouth.position.set(0, -0.078, 0.176);
    this.mouth.visible = false;
    this.head.add(this.mouth);
    for (const o of (u.eyes as unknown as THREE.Object3D[] | undefined) ?? []) this.eyes.push(o);
    this.seed = (avatar.id * 7919) % 97;
  }

  private readonly holdTarget = new THREE.Vector3();
  private readonly holdPole = new THREE.Vector3();

  /** Both hands on the cross bar of a drag lift; targets are world positions for the avatar's left and right hand. */
  holdBar(left: THREE.Vector3, right: THREE.Vector3): void {
    if (!this.avatar) return;
    // Turn the chest back towards the bar so both hands reach it
    this.hips.rotation.y *= 0.35;
    this.spine.rotation.y *= 0.35;
    this.head.rotation.y *= 0.5;
    this.avatar.updateWorldMatrix(true, true);
    for (const arm of this.arms) {
      const parent = arm.shoulder.parent;
      if (!parent) continue;
      this.holdTarget.copy(arm.side === -1 ? left : right);
      parent.worldToLocal(this.holdTarget);
      this.holdPole.set(arm.side * 0.8, -0.45, -0.2);
      solveLimb(arm.shoulder, arm.elbow, arm.shoulder.position, this.holdTarget, this.holdPole, RIDER_JOINTS.upperArm, RIDER_JOINTS.forearm);
    }
  }

  /** Current hip height above the board in avatar units (for tests and the camera). */
  get hipHeight(): number {
    return this.hipWorld;
  }

  /** Forget motion, for example after a teleport to the summit. */
  reset(): void {
    this.started = false;
  }

  update(dt: number, s: RiderSignals): void {
    const h = clamp(dt, 0.0005, 0.05);
    this.time += h;
    if (s.mode === "seated") {
      this.poseSeated(h);
      return;
    }
    if (this.opt.skis) {
      this.updateSkis(h, s);
      return;
    }
    const stand = s.stand ?? 1;
    const lean = clamp(s.lean, -1, 1);
    const spin = s.spinRate ?? 0;
    const flip = s.flip ?? 0;
    const crash = s.mode === "crash";
    const vy = s.vy ?? 0;

    this.stepHips(h, s);
    const crouch = clamp((this.standHeight() - this.hipWorld) / 0.24, -0.2, 1.25);

    // --- Hips: move into the turn, sit back while braking -------------------------------------------------
    const face = -this.opt.front; // +1: rider faces the board's +X side
    const toe = lean * face; // > 0 pressing the toe edge, < 0 sitting on the heel edge
    const noise = Math.sin(this.time * 2.1 + this.seed) * 0.5 + Math.sin(this.time * 3.7 + this.seed * 2) * 0.5;
    const grab = !!s.grab && s.grab !== "none" && s.airborne;
    const nose = this.opt.front * (s.switchStance ? -1 : 1); // avatar X direction that points where the ride goes
    const throttle = s.throttle ?? 0;
    this.nose = nose;
    const W = clamp(this.stride.step(s.push !== undefined ? 1 : 0, h), 0, 1);
    // Swinging against the pushing leg: forward while the foot sweeps back
    const swing = s.push !== undefined ? -Math.cos((s.push - 0.12) * Math.PI * 2) * W : 0;
    this.hipSide.step(nose * (throttle * 0.05 - (s.handle ? 0.1 : 0) + W * (this.opt.stance - 0.05)) + noise * 0.008, h);
    this.hipFwd.step((toe > 0 ? toe * 0.11 : toe * 0.15) - crouch * 0.07, h);

    // --- Spine: fold with the knees, stay upright against the board roll, wind up before and in a spin ----
    const counter = clamp(toe > 0 ? -toe * 0.42 : -toe * 0.34, -0.42, 0.42);
    this.bend.step(0.14 + crouch * 0.5 + counter + (grab ? 0.5 : 0) + (flip > 0 ? 0.45 : 0) - (s.handle ? 0.2 : 0) + W * 0.2, h);
    this.tilt.step(grab ? -nose * 0.42 : -nose * throttle * 0.06 + noise * 0.025, h);
    const lead = clamp(spin * 0.085, -0.75, 0.75);
    this.twist.step(nose * (s.handle ? 0.62 : mix(0.42, 0.1, W)) + swing * 0.22 + lead + lean * 0.22 - clamp((s.across ?? 0) * 0.5, -0.8, 0.8), h, Math.abs(spin) > 0.5 ? 15 : 9);
    const lookTurn = nose * mix(0.72, 0.1, W) + clamp(spin * 0.06, -0.6, 0.6) + lean * 0.28 - (s.across ?? 0) * 0.35;
    this.look.step(clamp(lookTurn, -1.15, 1.15), h);
    // The head stays level: undo the fold of the spine
    this.nod.step(-this.bend.x * 0.72 + (s.airborne && vy < -2 ? 0.28 : 0) + (flip > 0 ? -0.5 : 0), h);
    this.loose.step(crash ? 1 : 0, h);

    const L = this.loose.x;
    const T = this.time;
    this.hips.position.set(this.hipSide.x, this.opt.footY + this.hipWorld, this.hipFwd.x);
    this.hips.rotation.set(
      this.bend.x * 0.32 + L * Math.sin(T * 9) * 0.5,
      this.twist.x * 0.38 + nose * W * STRIDE_TURN,
      L * Math.sin(T * 7.3) * 0.4,
    );
    this.spine.rotation.set(
      this.bend.x * 0.78 + L * Math.sin(T * 8.1 + 1) * 0.4,
      this.twist.x * 0.62,
      this.tilt.x + L * Math.sin(T * 6.7) * 0.4,
    );
    this.head.rotation.set(this.nod.x + L * Math.sin(T * 9.7) * 0.4, this.look.x - this.twist.x * 0.55, -this.tilt.x * 0.6);

    if (stand < 0.999) this.poseProne(s, stand);

    this.hips.updateMatrix();
    this.solveLegs(s, stand, L);
    this.solveArms(h, s, stand, { swing, stride: W, lean, spin, flip, crouch, grab, crash, vy, noise });
    this.updateFace(h, s, crash);
  }

  /** 0..1 tips together to brake. */
  private readonly plow = new Spring(0, 9);
  private readonly pushing = new Spring(0, 8);

  /** On skis: hips move into the turn, the upper body stays upright and looks down the slope, the poles swing along. */
  private updateSkis(h: number, s: RiderSignals): void {
    const J = RIDER_JOINTS;
    const lean = clamp(s.lean, -1, 1);
    const spin = s.spinRate ?? 0;
    const flip = (s.flip ?? 0) > 0;
    const crash = s.mode === "crash";
    const grab = !!s.grab && s.grab !== "none" && s.airborne;
    const throttle = s.throttle ?? 0;
    const across = s.across ?? 0;
    this.stepHips(h, s);
    const crouch = clamp((this.standHeight() - this.hipWorld) / 0.24, -0.2, 1.25);
    const noise = Math.sin(this.time * 2.1 + this.seed) * 0.5 + Math.sin(this.time * 3.7 + this.seed * 2) * 0.5;
    const braking = !s.airborne && !s.grinding && !s.switchStance && throttle < 0 ? -throttle : 0;
    const tuck = !s.airborne && throttle > 0 ? throttle * clamp(s.speed * 1.6, 0, 1) : 0;
    const P = clamp(this.plow.step(braking, h), 0, 1);
    const poling = clamp(this.pushing.step(!s.airborne && !s.grinding && !crash && throttle > 0.2 && s.speed < 0.22 ? 1 : 0, h), 0, 1);
    const stroke = Math.sin(this.time * 6.2);
    const L = this.loose.step(crash ? 1 : 0, h);
    const T = this.time;

    this.hipSide.step(lean * 0.12 + noise * 0.008, h);
    this.hipFwd.step(-0.03 - crouch * 0.1 + throttle * 0.03, h);
    this.bend.step(0.26 + crouch * 0.5 + tuck * 0.34 + (grab ? 0.4 : 0) + (flip ? 0.45 : 0) + poling * (0.18 + stroke * 0.16), h);
    this.tilt.step(lean * 0.4 + (grab ? -0.35 : 0) + noise * 0.02, h);
    this.twist.step(clamp(spin * 0.085, -0.75, 0.75) - lean * 0.2 - clamp(across * 0.6, -0.95, 0.95) + (s.switchStance ? 0.5 : 0), h, Math.abs(spin) > 0.5 ? 15 : 9);
    this.look.step(clamp(lean * 0.3 + clamp(spin * 0.06, -0.6, 0.6) - across * 0.7 + (s.switchStance ? 1.35 : 0), -1.5, 1.5), h);
    this.nod.step(-this.bend.x * 0.78 + (s.airborne && (s.vy ?? 0) < -2 ? 0.28 : 0) + (flip ? -0.5 : 0), h);
    this.hips.position.set(this.hipSide.x, this.opt.footY + this.hipWorld, this.hipFwd.x);
    this.hips.rotation.set(this.bend.x * 0.34 + L * Math.sin(T * 9) * 0.5, this.twist.x * 0.3, L * Math.sin(T * 7.3) * 0.4);
    this.spine.rotation.set(this.bend.x * 0.76 + L * Math.sin(T * 8.1 + 1) * 0.4, this.twist.x * 0.7, this.tilt.x + L * Math.sin(T * 6.7) * 0.4);
    this.head.rotation.set(this.nod.x + L * Math.sin(T * 9.7) * 0.4, clamp(this.look.x - this.twist.x, -1.25, 1.25), -this.tilt.x * 0.7);

    const skis = this.avatar.userData.skis as THREE.Object3D[] | undefined;
    for (const leg of this.legs) {
      const x = leg.side * (this.opt.stance + P * 0.13 + L * 0.1);
      // The ski inside the turn runs a little ahead
      const z = s.airborne ? 0 : leg.side * lean * 0.08;
      const yaw = -leg.side * P * 0.3 + leg.side * L * 0.3;
      const ski = skis?.[leg.side === -1 ? 0 : 1];
      ski?.position.set(x, 0, z);
      ski?.rotation.set(0, yaw, 0);
      const q = this.q1.copy(this.hips.quaternion).invert();
      const foot = this.t1.set(x, this.opt.footY + J.ankleY, z).sub(this.hips.position).applyQuaternion(q);
      const origin = this.t2.set(leg.side * J.hipX, J.hipY - J.hipsY, 0);
      this.pole.set(lean * 0.35 + leg.side * (grab ? 0.35 : 0.08 - P * 0.12), 0.1, 1).applyQuaternion(q);
      solveLimb(leg.hip, leg.knee, origin, foot, this.pole, J.thigh, J.shin);
      this.q2.copy(this.hips.quaternion).multiply(leg.hip.quaternion).multiply(leg.knee.quaternion).invert();
      leg.ankle.quaternion.copy(this.q2).multiply(this.q1.setFromEuler(this.e1.set(0, yaw, 0, "YXZ")));
    }

    this.q1.copy(this.hips.quaternion).multiply(this.spine.quaternion).invert();
    const pivot = this.t3.set(0, J.spineY - J.hipsY, 0).applyQuaternion(this.hips.quaternion).add(this.hips.position);
    const spinPull = clamp(Math.abs(spin) / 9, 0, 1);
    const low = this.hipWorld - this.standHeight();
    for (const arm of this.arms) {
      const want = this.t1;
      let freq = 10;
      if (grab && arm.side === 1) {
        // Down to the outer edge right under the boot
        want.set(this.opt.stance + 0.09, this.opt.footY + 0.07, -0.02);
        freq = 17;
      } else {
        // Hands in front where one can see them, the outer one a little higher in a turn
        want.set(arm.side * (0.35 + (s.airborne ? 0.1 : 0)), 0.84 + low * 0.7 + lean * arm.side * -0.05 + Math.sin(T * 2.6 + arm.side) * 0.01 + (s.airborne ? 0.1 : 0), 0.27);
        want.x = mix(want.x, arm.side * 0.14, tuck);
        want.y = mix(want.y, 0.8 + low * 0.7, tuck);
        want.z = mix(want.z, 0.42, tuck);
        want.y = mix(want.y, 0.8 + stroke * 0.1, poling);
        want.z = mix(want.z, 0.1 + stroke * 0.32, poling);
        if (spinPull > 0.02) {
          want.x = mix(want.x, arm.side * (Math.sign(spin) === -arm.side ? 0.3 : 0.12), spinPull);
          want.z = mix(want.z, 0.24, spinPull);
        }
        if (grab) want.set(arm.side * 0.45, 1.2, -0.1);
        if (flip) want.set(arm.side * 0.24, 0.7, 0.28);
        if (crash) want.set(arm.side * (0.3 + 0.16 * Math.sin(T * 13 + arm.side)), 1.1 + 0.3 * Math.sin(T * 11 + arm.side * 2), 0.16 * Math.cos(T * 12));
        if (s.handle && !crash && !grab) {
          want.copy(s.handle);
          want.x += arm.side * 0.075;
          freq = 18;
        }
      }
      want.sub(pivot).applyQuaternion(this.q1);
      want.y += J.spineY;
      arm.pos.step(want, h, freq);
      this.pole.set(arm.side * 0.6, -0.6, -0.6);
      solveLimb(arm.shoulder, arm.elbow, this.t2.set(arm.side * J.shoulderX, J.shoulderY, 0), arm.pos.p, this.pole, J.upperArm, J.forearm);
      // Tips behind the boots, never through the snow
      this.aimPole(arm.side, arm.side * (0.16 + (s.airborne ? 0.12 : 0)), -1 + tuck * 0.75 + clamp(-low, 0, 0.3) * 0.8, -0.62 - tuck * 0.5 + poling * stroke * 0.3);
    }
    this.updateFace(h, s, crash);
  }

  /** Ski pole in the hand along a direction in avatar space, whatever the arm does. */
  private aimPole(side: -1 | 1, x: number, y: number, z: number): void {
    const stick = (this.avatar.userData.poles as THREE.Object3D[] | undefined)?.[side === -1 ? 0 : 1];
    if (!stick) return;
    const arm = this.arms[side === -1 ? 0 : 1]!;
    this.q2.copy(this.hips.quaternion).multiply(this.spine.quaternion).multiply(arm.shoulder.quaternion).multiply(arm.elbow.quaternion).multiply(arm.hand.quaternion).invert();
    stick.quaternion.setFromUnitVectors(vK.set(0, -1, 0), vD.set(x, y, z).normalize()).premultiply(this.q2);
  }

  private standHeight(): number {
    return LEG + (REST_HIP - RIDER_JOINTS.hipY) + RIDER_JOINTS.ankleY - 0.055;
  }

  /**
   * Hips as a mass above the board. While riding, stiff-ish legs hold it at a target height.
   * A sudden rise of the board shortens the legs first and only then lifts the body.
   */
  private stepHips(dt: number, s: RiderSignals): void {
    const top = this.standHeight();
    const k = 1 / this.opt.scale;
    const board = s.boardY * k;
    if (!this.started) {
      this.started = true;
      this.hipWorld = top - 0.09;
      this.hipVel = 0;
      this.prevBoard = board;
      this.boardVel = 0;
    }
    const newVel = clamp((board - this.prevBoard) / dt, -40, 40);
    this.prevBoard = board;
    // Relative motion: a change of the board speed is what the legs have to absorb
    const jolt = clamp(newVel - this.boardVel, -14, 14);
    this.boardVel = newVel;
    const lean = Math.abs(s.lean);
    const ahead = clamp((s.aheadRise ?? 0) * k, -0.6, 0.6);
    this.tuck.step(s.airborne ? (s.grab && s.grab !== "none" ? 1 : s.flip ? 0.95 : Math.abs(s.spinRate ?? 0) > 1 ? 0.5 : 0.34) : 0, dt);
    let target = top - 0.09 - lean * 0.06 - s.speed * 0.045 - (s.grinding ? 0.08 : 0) - (s.throttle && s.throttle < 0 ? -s.throttle * 0.07 : 0) - (s.load ?? 0) * 0.15 - (s.push !== undefined ? 0.05 + 0.07 * Math.sin(Math.PI * clamp((s.push - 0.12) / 0.6, 0, 1)) : 0);
    if (s.airborne) {
      // Legs reach for the ground shortly before touch down
      const falling = clamp(-(s.vy ?? 0) / 9, 0, 1);
      target = top - 0.06 - this.tuck.x * 0.24 * ((s.grab && s.grab !== "none") || s.flip ? 1 : 1 - falling * 0.75);
    } else {
      // Bend before a bump, stretch before a dip
      target -= clamp(ahead * 0.55, -0.05, 0.14);
    }
    if (s.mode === "crash") target = top - 0.27;
    this.hipVel -= jolt * (s.airborne ? 0.06 : 0.58);
    const stiff = s.airborne ? 12 : 13.5;
    [this.hipWorld, this.hipVel] = springStep(this.hipWorld, this.hipVel, target, stiff, 0.62, dt);
    const lo = top - 0.31;
    const hi = top;
    if (this.hipWorld < lo) {
      this.hipWorld = lo;
      this.hipVel = Math.max(0, this.hipVel);
    } else if (this.hipWorld > hi) {
      this.hipWorld = hi;
      this.hipVel = Math.min(0, this.hipVel);
    }
  }
  private prevBoard = 0;
  private boardVel = 0;

  private solveLegs(s: RiderSignals, stand: number, loose: number): void {
    const J = RIDER_JOINTS;
    this.q1.copy(this.hips.quaternion).invert();
    for (const leg of this.legs) {
      // Feet stay on the bindings, whatever the body does
      const foot = this.t1.set(leg.side * this.opt.stance, this.opt.footY + J.ankleY, 0);
      const W = clamp(this.stride.x, 0, 1);
      const pushing = leg.side === -this.nose;
      let heel = 0;
      if (s.push !== undefined && pushing) heel = this.pushFoot(foot, s.push);
      if (stand < 0.999) {
        // Lying: legs stretched back, one after the other tucked under the body during the pop-up
        const lie = this.t2.set(leg.side * 0.11, this.hips.position.y + 0.02 + (s.paddling ? Math.sin((s.paddle ?? 0) * 1.4 + leg.side) * 0.05 : 0), 0);
        lie.y -= LEG * 0.97;
        foot.lerp(lie, 1 - stand);
      }
      foot.sub(this.hips.position).applyQuaternion(this.q1);
      const origin = this.t2.set(leg.side * J.hipX, J.hipY - J.hipsY, 0);
      // Knees go forward and slightly out over the toes
      const turn = this.nose * W * STRIDE_TURN;
      const out = leg.side * (0.42 + (s.grab && s.grab !== "none" ? 0.35 : 0)) * (1 - W * 0.8);
      this.pole.set(out * Math.cos(turn) + Math.sin(turn), 0.1, Math.cos(turn) - out * Math.sin(turn)).applyQuaternion(this.q1);
      solveLimb(leg.hip, leg.knee, origin, foot, this.pole, J.thigh, J.shin);
      // Sole flat on the board with a small duck angle
      this.q2.copy(this.hips.quaternion).multiply(leg.hip.quaternion).multiply(leg.knee.quaternion).invert();
      // Pushing: the front foot turns towards the nose, the other one rolls off over the toes
      this.e1.set(stand < 0.999 ? (1 - stand) * 1.15 : heel, mix(leg.side * 0.2 * stand, turn, pushing ? (s.push !== undefined ? W : 0) : W * 0.8), 0, "YXZ");
      leg.ankle.quaternion.copy(this.q2).multiply(this.q1.setFromEuler(this.e1));
      this.q1.copy(this.hips.quaternion).invert();
      if (loose > 0.01) leg.ankle.rotation.x += loose * 0.1;
    }
  }

  /** One push: step off beside the front foot, sweep back along the ground, swing through and step on again. Returns how far the heel lifts. */
  private pushFoot(foot: THREE.Vector3, t: number): number {
    const tail = foot.x;
    const deck = foot.y;
    const ground = deck - this.opt.footY + 0.01;
    const side = 0.21;
    const ahead = this.nose * 0.22;
    const behind = -this.nose * 0.46;
    const ease = (k: number): number => k * k * (3 - 2 * k);
    if (t < 0.24) {
      const k = ease(t / 0.24);
      foot.set(mix(tail, ahead, k), mix(deck, ground, k * k) + Math.sin(Math.PI * k) * 0.07, side * Math.min(1, k * 1.8));
      return 0;
    }
    if (t < 0.62) {
      const k = (t - 0.24) / 0.38;
      const lift = Math.max(0, (k - 0.6) / 0.4);
      foot.set(mix(ahead, behind, k), ground + lift * 0.05, side);
      return lift * 0.75;
    }
    const k = ease((t - 0.62) / 0.38);
    foot.set(mix(behind, tail, k), mix(ground + 0.05, deck, k) + Math.sin(Math.PI * k) * 0.13, side * (1 - Math.max(0, (k - 0.35) / 0.65)));
    return 0.75 * (1 - k);
  }

  private solveArms(
    dt: number,
    s: RiderSignals,
    stand: number,
    c: { swing: number; stride: number; lean: number; spin: number; flip: number; crouch: number; grab: boolean; crash: boolean; vy: number; noise: number },
  ): void {
    const J = RIDER_JOINTS;
    const T = this.time;
    // Avatar space -> body space (the spine carries the shoulders)
    this.q1.copy(this.hips.quaternion).multiply(this.spine.quaternion).invert();
    const pivot = this.t3.set(0, J.spineY - J.hipsY, 0).applyQuaternion(this.hips.quaternion).add(this.hips.position);
    const toBody = (v: THREE.Vector3): THREE.Vector3 => {
      v.sub(pivot).applyQuaternion(this.q1);
      v.y += J.spineY;
      return v;
    };
    const spinPull = clamp(Math.abs(c.spin) / 9, 0, 1);
    for (const arm of this.arms) {
      const front = arm.side === this.opt.front;
      const want = this.t1;
      let freq = 9;
      if (s.handle) {
        // Both hands on the bar; the free hand lets go in a fast spin or for a grab
        want.copy(s.handle);
        want.x += arm.side * 0.075;
        toBody(want);
        freq = 26;
        if ((!front && (spinPull > 0.4 || c.grab)) || c.crash) want.set(arm.side * 0.5, 1.05 + c.crouch * 0.1, 0.05);
      } else if (c.grab && !front) {
        // Rear hand really reaches the toe edge between the bindings
        want.set(-this.opt.front * 0.1, this.opt.footY + 0.05, 0.2);
        toBody(want);
        freq = 17;
      } else {
        // Balance: wide and low when calm, higher with load, the outer arm counters the turn
        const load = clamp(Math.abs(c.lean) * 0.5 + Math.max(0, c.crouch) * 0.55, 0, 1.2);
        const rise = s.airborne ? 0.16 + clamp(-c.vy * 0.022, -0.05, 0.24) : 0;
        want.set(
          arm.side * (0.48 + load * 0.06),
          0.87 + load * 0.13 + rise + c.lean * arm.side * -0.1 + Math.sin(T * 2.6 + arm.side) * 0.012,
          0.14 + (front ? 0.08 : -0.02) + load * 0.05 + c.noise * 0.02,
        );
        if (c.stride > 0.01) {
          // Like walking: the arm on the pushing side comes forward as the foot goes back
          want.x = mix(want.x, arm.side * 0.32, c.stride);
          want.y = mix(want.y, 0.82, c.stride);
          want.z = mix(want.z, 0.12 + (arm.side === -this.nose ? 0.26 : -0.26) * c.swing, c.stride);
        }
        if (spinPull > 0.02) {
          // Arms close to the chest make the spin look fast; the leading arm opens the shoulder line
          const leading = Math.sign(c.spin) === -arm.side;
          want.x = mix(want.x, arm.side * (leading ? 0.34 : 0.1), spinPull);
          want.y = mix(want.y, leading ? 0.98 : 0.93, spinPull);
          want.z = mix(want.z, leading ? -0.06 : 0.27, spinPull);
        }
        if (c.grab) want.set(arm.side * 0.42, 1.3, -0.12);
        if (c.flip > 0) want.set(arm.side * 0.2, 0.72, 0.3);
        if (c.crash) want.set(arm.side * (0.3 + 0.16 * Math.sin(T * 13 + arm.side)), 1.1 + 0.3 * Math.sin(T * 11 + arm.side * 2), 0.16 * Math.cos(T * 12));
      }
      if (stand < 0.999) {
        const ph = (s.paddle ?? 0) + (arm.side === 1 ? Math.PI : 0);
        const on = s.paddling ? 1 : 0;
        // Crawl stroke next to the board: body space, "up" along the spine is toward the nose
        const lie = this.t2.set(arm.side * 0.3, 1.1 + Math.cos(ph) * 0.34 * on, 0.24 - Math.sin(ph) * 0.24 * on);
        const push = clamp(1 - Math.abs(stand - 0.3) / 0.3, 0, 1);
        lie.lerp(vK.set(arm.side * 0.2, 0.9, 0.34), push);
        want.lerp(lie, 1 - stand);
        freq = mix(20, freq, stand);
      }
      arm.pos.step(want, dt, freq);
      const origin = this.t2.set(arm.side * J.shoulderX, J.shoulderY, 0);
      // Elbows point back, down and out
      this.pole.set(arm.side * 0.55, -0.45, -0.8);
      solveLimb(arm.shoulder, arm.elbow, origin, arm.pos.p, this.pole, J.upperArm, J.forearm);
    }
  }

  private poseProne(s: RiderSignals, stand: number): void {
    const k = 1 - stand;
    // Mid pop-up the body is compact; lying it stretches out with the chest up
    this.hips.rotation.x = mix(this.hips.rotation.x, 0, k);
    this.hips.rotation.y *= stand;
    this.hips.position.y = mix(this.hips.position.y, REST_HIP, k);
    this.hips.position.z *= stand;
    const roll = s.paddling ? Math.sin(s.paddle ?? 0) * 0.12 : 0;
    this.spine.rotation.set(mix(this.spine.rotation.x, -0.3, k), this.spine.rotation.y * stand + roll * k, this.spine.rotation.z * stand);
    this.head.rotation.set(mix(this.head.rotation.x, -0.62, k), this.head.rotation.y * stand - roll * k, 0);
  }

  private poseSeated(dt: number): void {
    this.started = false;
    // Legs hang over the edge of the bench, both boots stay strapped to the board
    poseSitting(this.avatar, LIFT_SEAT);
    const sway = Math.sin(this.time * 1.7 + this.seed);
    this.spine.rotation.x += sway * 0.015;
    this.spine.rotation.y = sway * 0.04;
    this.head.rotation.set(-0.05, Math.sin(this.time * 0.6 + this.seed) * 0.45, 0);
    if (this.opt.skis) for (const side of [-1, 1] as const) this.aimPole(side, side * 0.1, -1, 0.35);
    this.updateFace(dt, null, false);
  }

  private updateFace(dt: number, s: RiderSignals | null, crash: boolean): void {
    const thrill = s?.airborne ? clamp(((s.airTime ?? 0) - 0.22) * 2.6, 0, 1) : 0;
    const open = this.openMouth.step(crash ? 1.15 : thrill * 0.85, dt);
    this.mouth.visible = open > 0.06;
    this.mouth.scale.set(0.8 + open * 0.35, Math.max(0.05, open) * 1.05, 0.45);
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blink = 0.13;
      this.blinkIn = 1.6 + ((this.time * 37 + this.seed) % 1) * 3.2;
    }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - dt);
    const lid = crash ? 0.16 : this.blink > 0 ? 0.12 : 1 + open * 0.12;
    for (const e of this.eyes) e.scale.y = lid;
  }
}

export interface SittingPose {
  /** Avatar space, right side; the left side is mirrored. */
  foot: [number, number, number];
  /** Left foot, if it stands somewhere else (x still counts to the outside). */
  footLeft?: [number, number, number];
  hand: [number, number, number];
  /** Left hand, if it does something else (x still counts to the outside). */
  handLeft?: [number, number, number];
  /** Forward lean of the upper body in radians. */
  bend: number;
  kneesOut?: number;
}

/** Chairlift: hands on the safety bar, shins straight down, feet as wide as the bindings. */
export const LIFT_SEAT: SittingPose = { foot: [0.23, 0.19, 0.27], hand: [0.2, 0.8, 0.37], bend: 0.1, kneesOut: 0.1 };
/** Where the board hangs below a seated rider (avatar space, crosswise under both boots). */
export const LIFT_BOARD_Y = 0.08;
export const LIFT_BOARD_Z = 0.3;

/** Player on the bench: facing uphill, hips on the seat, the board hangs crosswise from both boots, skis straight ahead. */
export function seatOnLift(rig: THREE.Object3D, board: THREE.Object3D | null): void {
  rig.rotation.set(0, 0, 0);
  rig.position.set(0, -0.06, 0.12);
  board?.position.set(0, -0.06 + LIFT_BOARD_Y, 0.12 + LIFT_BOARD_Z);
  const skis = board?.userData.skis as THREE.Object3D[] | undefined;
  board?.rotation.set(0, skis ? 0 : Math.PI * 0.5, 0);
  skis?.forEach((ski, i) => {
    ski.position.set((i === 0 ? -1 : 1) * LIFT_SEAT.foot[0], 0, 0);
    ski.rotation.set(0, 0, 0);
  });
}

/** One-time IK pose for people on a seat (chairlift, boat helm, pitbike). */
export function poseSitting(avatar: THREE.Object3D, pose: SittingPose): void {
  if (!RiderAnimator.supports(avatar)) return;
  const J = RIDER_JOINTS;
  const u = avatar.userData as Record<string, THREE.Object3D>;
  const hips = u.hips!;
  const spine = u.spine!;
  // Seats, saddles and handlebars are measured from here
  hips.position.y = J.hipsY;
  hips.rotation.set(pose.bend * 0.3, 0, 0);
  spine.rotation.set(pose.bend * 0.7, 0, 0);
  u.head!.rotation.set(-pose.bend * 0.8, 0, 0);
  const inv = hips.quaternion.clone().invert();
  const bodyInv = hips.quaternion.clone().multiply(spine.quaternion).invert();
  const pivot = new THREE.Vector3(0, J.spineY - J.hipsY, 0).applyQuaternion(hips.quaternion).add(hips.position);
  for (const side of [-1, 1] as const) {
    const k = side === -1 ? "left" : "right";
    const step = side === -1 && pose.footLeft ? pose.footLeft : pose.foot;
    const foot = new THREE.Vector3(side * step[0], step[1] + J.ankleY, step[2]).sub(hips.position).applyQuaternion(inv);
    const pole = new THREE.Vector3(side * (pose.kneesOut ?? 0.15), 0.5, 1).applyQuaternion(inv);
    solveLimb(u[k + "Leg"]!, u[k + "Knee"]!, new THREE.Vector3(side * J.hipX, J.hipY - J.hipsY, 0), foot, pole, J.thigh, J.shin);
    u[k + "Ankle"]!.quaternion.copy(hips.quaternion).multiply(u[k + "Leg"]!.quaternion).multiply(u[k + "Knee"]!.quaternion).invert();
    const grip = side === -1 && pose.handLeft ? pose.handLeft : pose.hand;
    const hand = new THREE.Vector3(side * grip[0], grip[1], grip[2]).sub(pivot).applyQuaternion(bodyInv);
    hand.y += J.spineY;
    solveLimb(u[k + "Arm"]!, u[k + "Elbow"]!, new THREE.Vector3(side * J.shoulderX, J.shoulderY, 0), hand, new THREE.Vector3(side * 0.8, -0.5, -0.5), J.upperArm, J.forearm);
  }
}
