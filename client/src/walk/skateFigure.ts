/** Draws a skater on a board from the state of a SkateBody: slope, flips, balance, pushing, falling. */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { RiderAnimator } from "../render/riderRig.ts";
import { buildSkateboard, buildSkater, SKATE_RIDER, SKATE_SCALE } from "../render/skateRider.ts";
import { CRASH_SECONDS, type SkateBody, type SkateInput } from "./skatePhysics.ts";

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class SkateFigure {
  readonly root = new THREE.Group();
  readonly up = new THREE.Vector3(0, 1, 0);
  /** Way the board points in the picture. */
  yaw = 0;
  readonly figure = new THREE.Group();
  private readonly tiltGroup = new THREE.Group();
  private readonly boardHold = new THREE.Group();
  private readonly rider: RiderAnimator;
  private readonly shade: THREE.Mesh;
  private readonly upWant = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private yawErr = 0;
  private push = 0;
  private pushRest = 0;
  private popTime = 9;
  private lean = 0;
  private nose = 0;
  private slid = 0;

  constructor(look: AvatarConfig, yaw: number, detail?: number) {
    this.yaw = yaw;
    const avatar = buildSkater(look, detail);
    this.rider = new RiderAnimator(avatar, SKATE_RIDER);
    this.figure.add(avatar);
    this.figure.scale.setScalar(SKATE_SCALE);
    this.boardHold.add(buildSkateboard());
    this.boardHold.scale.setScalar(SKATE_SCALE);
    this.tiltGroup.add(this.figure, this.boardHold);
    this.shade = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a2028, transparent: true, opacity: 0.34, depthWrite: false }));
    this.root.add(this.tiltGroup, this.shade);
    this.tiltGroup.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }

  /** The tail hits the ground. */
  pop(): void {
    this.popTime = 0;
  }

  /** Moves the body on. After landing the picture goes on from where the board pointed. */
  step(dt: number, b: SkateBody, input: SkateInput): void {
    const before = this.target(b);
    b.step(dt, input);
    if (b.mode !== "crash" && b.mode !== "air") {
      const jump = wrap(before - this.target(b));
      if (Math.abs(jump) > 0.15 && Math.abs(jump) < 1.75) this.yawErr = wrap(this.yawErr + jump);
    }
    this.yawErr *= Math.exp(-11 * dt);
  }

  private target(b: SkateBody): number {
    return b.yaw + (b.fakie ? Math.PI : 0) + b.spin.angle + b.turn.angle;
  }

  /** loaded: knees bent for the next jump. */
  update(dt: number, b: SkateBody, input: SkateInput, loaded: boolean, ground: number): void {
    const crash = b.mode === "crash";
    this.root.position.set(b.x, b.y, b.z);
    this.popTime += dt;
    if (!crash) this.yaw = this.target(b) + this.yawErr;

    // Upwards: off the surface, in the air slowly straight
    if (b.mode === "ground") {
      const s = Math.sin(b.yaw);
      const c = Math.cos(b.yaw);
      this.upWant.set(-(s * b.rise + c * b.tilt), 1, -(c * b.rise - s * b.tilt)).normalize();
      this.up.lerp(this.upWant, 1 - Math.exp(-20 * dt)).normalize();
    } else if (b.mode === "air") {
      // Out of a steep ramp the board keeps facing the wall, so it fits again on the way down
      if (!b.vert) this.up.lerp(this.upWant.set(0, 1, 0), 1 - Math.exp(-3.4 * dt)).normalize();
    } else if (b.mode === "grind") this.up.lerp(this.upWant.set(0, 1, 0), 1 - Math.exp(-16 * dt)).normalize();
    else this.up.lerp(this.upWant.set(0, 1, 0), 1 - Math.exp(-7 * dt)).normalize();
    this.fwd.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    // Turn around the board's own axis: the heading is measured on the slope
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up));
    if (this.fwd.lengthSq() < 0.02) this.fwd.set(0, -1, 0).addScaledVector(this.up, this.up.y);
    this.fwd.normalize();
    this.side.crossVectors(this.up, this.fwd);
    this.tiltGroup.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.side, this.up, this.fwd));

    const lean = b.mode === "ground" ? input.steer * Math.min(1, b.speed / 4) : 0;
    this.lean += (lean - this.lean) * Math.min(1, dt * 9);
    // Nose up: at the pop, on two wheels, on the back axle
    const back = b.fakie ? -1 : 1;
    const pop = this.popTime < 0.34 ? Math.sin((this.popTime / 0.34) * Math.PI) * 0.5 : 0;
    const grind = b.grind && !b.grind.stall ? b.grind.name : "";
    const tail = grind === "5-0 Grind" || grind === "Smith Grind";
    const onNose = grind === "Nosegrind" || grind === "Crooked Grind";
    // Nose- and tailslide: the edge is under one end of the board
    const end = grind === "Noseslide" ? -0.3 : grind === "Tailslide" ? 0.3 : 0;
    this.slid += (end * back - this.slid) * Math.min(1, dt * 12);
    const manual = b.manual ? 0.3 - b.balance * 0.14 : tail ? 0.24 : b.grind?.name === "Tail Stall" ? 0.3 : b.grind?.name === "Blunt Stall" ? 0.5 : onNose ? -0.24 : 0;
    this.nose += (manual * back + pop - this.nose) * Math.min(1, dt * 18);
    const flip = b.flip;
    const p = flip ? Math.min(1, flip.at) : 0;
    const ease = p * p * (3 - 2 * p);
    const free = flip ? Math.sin(Math.PI * p) : 0;
    const board = this.boardHold;
    if (crash) this.tumble(b);
    else {
      board.position.set(0, (b.mode === "grind" ? -0.03 - 0.03 * Math.abs(Math.sin(b.turn.angle)) : 0) - free * 0.04, this.slid);
      board.rotation.set(-this.nose * (1 - free), (flip ? flip.trick.shove * Math.PI * ease : 0), (flip ? flip.trick.roll * Math.PI * 2 * ease : 0) + this.lean * 0.1, "YXZ");
      this.figure.position.set(0, free * 0.2 + (b.mode === "grind" ? -0.03 : 0), (b.manual ? -0.06 * back : 0) + this.slid);
      const sway = b.mode === "grind" || b.manual ? b.balance : 0;
      this.figure.rotation.set(b.manual ? -0.1 * back - sway * 0.2 : 0, 0, b.mode === "grind" ? sway * 0.5 : this.lean * 0.16);
    }

    // Pushing with the rear foot whenever the board gets faster on the flat
    const flat = b.mode === "ground" && Math.abs(b.rise) < 0.12 && !b.manual && !loaded;
    const wants = flat && input.push > -0.25 && b.speed < (input.push > 0.25 ? 8.4 : 4.9);
    if (this.push > 0 || (wants && (this.pushRest -= dt) <= 0)) {
      this.push += dt / 0.9;
      if (this.push >= 1 || !flat) {
        this.push = 0;
        this.pushRest = input.push > 0.25 ? 0.05 : 0.45;
      }
    }
    this.rider.update(dt, {
      mode: crash ? "crash" : "ride",
      boardY: b.y,
      lean: this.lean,
      roll: 0,
      speed: Math.min(1, b.speed / 14),
      airborne: b.mode === "air",
      airTime: b.airTime,
      vy: b.vy,
      spinRate: b.spin.rate,
      load: Math.max(loaded && b.mode !== "air" ? 1 : 0, input.crouch && Math.abs(b.rise) > 0.25 && b.mode === "ground" ? 0.6 : 0),
      grab: b.grabbing ? "indy" : "none",
      grinding: b.mode === "grind",
      across: b.turn.angle,
      switchStance: b.fakie,
      ...(this.push > 0 ? { push: this.push } : {}),
    });
    // A dark spot on the ground shows where the flight ends
    const shade = this.shade;
    shade.visible = b.mode !== "ground" && b.y - ground > 0.08;
    shade.position.set(0, ground - b.y + 0.04, 0);
    shade.scale.setScalar(1 + Math.min(1.2, (b.y - ground) * 0.3));
  }

  /** Lying on the ground, the board rolls away; at the end the rider gets up again. */
  private tumble(b: SkateBody): void {
    const t = b.crashTime;
    const down = Math.min(1, t / 0.28) * (1 - Math.max(0, Math.min(1, (t - CRASH_SECONDS + 0.42) / 0.36)));
    this.figure.rotation.set(down * 1.32, Math.sin(t * 5) * 0.25 * down, 0);
    this.figure.position.set(0, 0.16 * down, 0);
    const board = this.boardHold;
    const away = Math.max(0, 1 - Math.max(0, (t - CRASH_SECONDS + 0.4) / 0.35));
    const roll = Math.min(1, t / 0.7);
    board.position.set((0.9 * roll + 0.2) * away, Math.abs(Math.sin(Math.min(Math.PI * 2, t * 8))) * 0.32 * (1 - roll), 1.5 * roll * away);
    board.rotation.set(0, roll * 2.4 * away, (roll < 1 ? t * 11 : Math.PI) * (away > 0.5 ? 1 : 0), "YXZ");
  }
}
