/** The two at the arch, petals and hearts, and where the camera of the ceremony is. The rest of the place stands in festLayer.ts. */
import * as THREE from "three";
import { CEREMONY, type Couple } from "../../../shared/src/index.ts";
import { sanitizeAvatarConfig, type AvatarConfig } from "../ui/avatarConfig.ts";
import { gesturePose } from "../walk/gestures.ts";
import { walkGait, type Gait } from "../walk/walkBody.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { Yard } from "./shipyard.ts";
import { SKATE_SCALE } from "./skateRider.ts";

type Ground = (x: number, z: number) => number;
const PETALS = 160;
const AISLE = { from: 7.4, to: -4.3 } as const;
const WALK = 9;
/** Still at the arch for a while, then they are off to dance somewhere else. */
const GONE = CEREMONY + 14;
const smooth = (t: number): number => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Suit or dress, whichever is closer to what somebody wears anyway. */
export function weddingLook(raw: Record<string, string | number> | null, seed: string, white: boolean): AvatarConfig {
  const look = sanitizeAvatarConfig(raw, seed);
  const dress = look.bottomStyle === "skirt" || look.shirtStyle === "dress";
  return { ...look, shirtStyle: dress ? "dress" : "suit", shirtColor: dress || white ? 4 : 7, pantsColor: white && !dress ? 6 : 1, bottomStyle: dress ? "skirt" : "jeans", accessory: look.accessory === "glasses" ? "glasses" : "none" };
}

const BLOOMS = [0xd9482c, 0xf6ebd9, 0xf5b83a, 0xe88d78] as const;
const LEAF = [0x5f8f52, 0x739f5c, 0x4f7f4a] as const;

/** Arch, carpet, posts with flowers and the cake. */
function decor(ground: Ground): THREE.Group {
  const yard = new Yard();
  const leaf = (x: number, y: number, z: number, size: number, i: number): void => { yard.geo(new THREE.IcosahedronGeometry(size, 1).scale(1, 0.72, 1), LEAF[i % 3]!, [x, y, z], [i, i * 2.1, 0]); };
  /** Five round petals and a yellow middle, facing `yaw`. */
  const bloom = (x: number, y: number, z: number, size: number, yaw: number, i: number): void => {
    const color = BLOOMS[i % 4]!;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2 + i;
      const side = Math.cos(a) * size * 0.62;
      yard.geo(new THREE.IcosahedronGeometry(size * 0.5, 1), color, [x + side * cos, y + Math.sin(a) * size * 0.62, z - side * sin]);
    }
    yard.geo(new THREE.IcosahedronGeometry(size * 0.36, 1), color === 0xf5b83a ? 0xe8652d : 0xf5b83a, [x + sin * size * 0.36, y, z + cos * size * 0.36]);
  };
  const base = ground(0, -5.6);
  for (const s of [-1, 1]) yard.bar([s * 1.75, ground(s * 1.75, -5.6) - 0.3, -5.6], [s * 1.75, base + 2.1, -5.6], 0.07, 0x8a5a3c, 8);
  for (let i = 0; i <= 34; i += 1) {
    const t = i / 34;
    const straight = t < 0.3 || t > 0.7;
    const a = ((t - 0.3) / 0.4) * Math.PI;
    const x = straight ? (t < 0.5 ? -1.75 : 1.75) : -Math.cos(a) * 1.75;
    const y = base + (straight ? (Math.min(t, 1 - t) / 0.3) * 2.1 : 2.1 + Math.sin(a) * 1.45);
    leaf(x, y, -5.6, 0.24, i);
    const out = Math.sin(i * 2.4) * 0.12;
    bloom(x + out, y + Math.cos(i * 1.7) * 0.08, -5.4, 0.15, 0, i);
    if (i % 2) bloom(x - out, y, -5.8, 0.13, Math.PI, i + 1);
  }
  for (let i = 0; i < 4; i += 1) for (const s of [-1, 1]) {
    const z = 6.6 - i * 1.9;
    const y = ground(s * 1.2, z);
    yard.bar([s * 1.2, y - 0.3, z], [s * 1.2, y + 0.86, z], 0.045, 0x8a5a3c, 8);
    leaf(s * 1.2, y + 0.94, z, 0.2, i);
    for (let k = 0; k < 3; k += 1) bloom(s * 1.2 + Math.sin(k * 2.1) * 0.11, y + 1.05, z + Math.cos(k * 2.1) * 0.11, 0.1, k * 2.1, i + k + (s > 0 ? 1 : 0));
    if (i === 3) continue;
    // A ribbon that hangs through
    const next = ground(s * 1.2, z - 1.9);
    for (let k = 0; k < 6; k += 1) {
      const at = (t: number): [number, number, number] => [s * 1.2, y + (next - y) * t + 0.82 - Math.sin(Math.PI * t) * 0.26, z - 1.9 * t];
      yard.bar(at(k / 6), at((k + 1) / 6), 0.03, 0xe88d78, 6);
    }
  }
  const [cx, cz] = [4.6, -4.6];
  const table = ground(cx, cz);
  yard.cyl([cx, table + 0.4, cz], 0.82, 1.0, 0xf6ebd9, [0, 0, 0], 28).cyl([cx, table + 0.92, cz], 0.88, 0.05, 0xfffaf0, [0, 0, 0], 28);
  for (let i = 0; i < 4; i += 1) {
    const r = 0.5 - i * 0.11;
    const y = table + 1.08 + i * 0.27;
    yard.cyl([cx, y, cz], r, 0.26, i % 2 ? 0xf7d9cf : 0xfffaf0, [0, 0, 0], 26);
    for (let k = 0; k < 12 - i * 2; k += 1) {
      const a = (k / (12 - i * 2)) * Math.PI * 2;
      yard.geo(new THREE.IcosahedronGeometry(0.045, 1), k % 2 ? 0xd9482c : 0xe88d78, [cx + Math.sin(a) * r, y - 0.1, cz + Math.cos(a) * r]);
    }
  }
  bloom(cx, table + 2.12, cz, 0.1, -0.7, 0);
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(yard.done(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  mesh.castShadow = mesh.receiveShadow = true;
  // The carpet lies on the ground however it rolls
  const plane = new THREE.PlaneGeometry(1.7, 13.4, 6, 46).rotateX(-Math.PI / 2).translate(0, 0, 1);
  const at = plane.getAttribute("position");
  for (let i = 0; i < at.count; i += 1) at.setY(i, ground(at.getX(i), at.getZ(i)) + 0.09);
  plane.computeVertexNormals();
  const carpet = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: 0xd9482c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }));
  carpet.receiveShadow = true;
  group.add(mesh, carpet);
  return group;
}

export class WeddingScene {
  readonly group = new THREE.Group();
  private readonly pair: { rig: THREE.Group; root: THREE.Group; gait: Gait }[];
  private readonly petals: THREE.InstancedMesh;
  private readonly fall: Float32Array;
  private readonly dummy = new THREE.Object3D();
  private readonly hearts: THREE.Mesh[] = [];
  private readonly heartMat = new THREE.MeshBasicMaterial({ color: 0xd9482c, toneMapped: false });

  constructor(couple: Couple, private readonly ground: Ground, public age: number) {
    const first = weddingLook(couple.al, couple.a, false);
    this.pair = [first, weddingLook(couple.bl, couple.b, first.shirtStyle === "suit")].map((look) => {
      const rig = buildAvatarRig(look, { articulated: true });
      rig.scale.setScalar(SKATE_SCALE);
      const root = new THREE.Group();
      root.add(rig);
      this.group.add(root);
      return { rig, root, gait: { stride: 0, pace: 0 } };
    });
    this.group.add(decor(ground));
    this.petals = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 6).scale(1, 0.7, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), PETALS);
    this.petals.frustumCulled = false;
    this.fall = Float32Array.from({ length: PETALS * 4 }, () => Math.random());
    const color = new THREE.Color();
    for (let i = 0; i < PETALS; i += 1) this.petals.setColorAt(i, color.setHex([0xd9482c, 0xf6ebd9, 0xf5b83a, 0xe88d78][i % 4]!));
    this.group.add(this.petals);
    const shape = new THREE.Shape().moveTo(0, -0.5).bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.35).bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
    const heart = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 8 }).center();
    for (let i = 0; i < 9; i += 1) {
      const one = new THREE.Mesh(heart, this.heartMat);
      one.visible = false;
      this.hearts.push(one);
      this.group.add(one);
    }
  }

  /** The ceremony is on: whoever likes may watch. */
  get running(): boolean { return this.age < CEREMONY; }
  get cheering(): boolean { return this.age > 20.5; }

  update(dt: number): void {
    this.age += dt;
    const { age } = this;
    if (age > GONE) {
      this.group.visible = false;
      return;
    }
    const [a, b] = this.pair as [typeof this.pair[0], typeof this.pair[0]];
    const place = (one: typeof a, x: number, z: number, yaw: number): void => {
      one.root.position.set(x, this.ground(x, z) + 0.09, z);
      one.root.rotation.y = yaw;
    };
    if (age < WALK) {
      place(a, -0.5 * smooth(age / WALK), mix(AISLE.from, AISLE.to, age / WALK), Math.PI);
      walkGait(a.rig, a.gait, (AISLE.from - AISLE.to) / WALK, dt);
      place(b, 0.62, AISLE.to, 0);
      gesturePose(b.rig, age > 5 ? "wave" : "talk", age, dt);
    } else if (age < 24) {
      const turn = smooth((age - WALK) / 1.2);
      place(a, -0.5 - 0.12 * turn, AISLE.to, mix(Math.PI, Math.PI / 2, turn));
      place(b, 0.62, AISLE.to, -Math.PI / 2 * turn);
      const speaks = age > 13.4 && age < 15.2 ? 0 : age > 18.8 && age < 20.6 ? 1 : -1;
      this.pair.forEach(({ rig }, i) => gesturePose(rig, age > 21 ? "cheer" : i === speaks ? "talk" : "hands", age + i, dt));
    } else {
      // Round and round, arm in arm
      const round = (age - 24) * 0.9;
      const r = 0.42;
      place(a, Math.sin(round) * r, AISLE.to + 1.6 + Math.cos(round) * r, round + Math.PI);
      place(b, -Math.sin(round) * r, AISLE.to + 1.6 - Math.cos(round) * r, round);
      for (const { rig } of this.pair) gesturePose(rig, "hands", age, dt);
    }
    this.rain(age - 20.8, dt);
    this.hearts.forEach((heart, i) => {
      const t = age - 21 - i * 0.55;
      heart.visible = t > 0 && t < 3.2;
      if (!heart.visible) return;
      const side = ((i * 37) % 9) / 4.5 - 1;
      heart.position.set(side * (0.6 + t * 0.35), this.ground(0, AISLE.to) + 1.9 + t * 1.1, AISLE.to + 0.3 + Math.sin(i * 2.1) * 0.6);
      heart.rotation.y = Math.sin(age * 2 + i) * 0.6;
      heart.scale.setScalar(0.34 * smooth(t * 3) * smooth((3.2 - t) * 2));
    });
  }

  private rain(t: number, dt: number): void {
    this.petals.visible = t > 0 && t < 22;
    if (!this.petals.visible) return;
    const { fall, dummy } = this;
    const floor = this.ground(0, AISLE.to);
    for (let i = 0; i < PETALS; i += 1) {
      const k = i * 4;
      fall[k + 1]! += dt * (0.22 + fall[k + 3]! * 0.16);
      if (fall[k + 1]! > 1) fall[k + 1] = t < 17 ? 0 : 1;
      const down = fall[k + 1]!;
      dummy.position.set((fall[k]! - 0.5) * 9 + Math.sin(this.age * 1.7 + i) * 0.35, floor + 0.05 + (1 - down) * 5.4, AISLE.to + (fall[k + 2]! - 0.35) * 9);
      dummy.rotation.set(this.age * 2 + i, i * 1.7, this.age * 1.3 + i * 2);
      dummy.scale.setScalar(Math.min(1, t * 2) * (down >= 1 ? 0 : 1));
      dummy.updateMatrix();
      this.petals.setMatrixAt(i, dummy.matrix);
    }
    this.petals.instanceMatrix.needsUpdate = true;
  }

  /** Eye and what it looks at, in the space of the feast. */
  view(): { eye: [number, number, number]; to: [number, number, number]; fov: number } {
    const { age } = this;
    const y = (x: number, z: number): number => this.ground(x, z);
    if (age < WALK) {
      const z = this.pair[0]!.root.position.z;
      const t = age / WALK;
      return { eye: [mix(0.62, 0.3, t), y(0, z) + 1.6, z - mix(3.5, 2.7, t)], to: [0, y(0, z) + 1.25, z], fov: 46 };
    }
    if (age < 21) {
      // Over the shoulder of whoever listens, then of the other one
      const side = age > 15.2 ? -1 : 1;
      const drift = (age - WALK) * 0.03;
      return { eye: [side * (1.5 + drift), y(0, AISLE.to) + 1.6, AISLE.to + 2.7 - drift], to: [-side * 0.25, y(0, AISLE.to) + 1.35, AISLE.to], fov: 40 };
    }
    if (age < 29) {
      const t = age - 21;
      const turn = 0.5 - t * 0.17;
      const r = 4.4 + t * 0.15;
      return { eye: [Math.sin(turn) * r, y(0, AISLE.to) + 1.9 + t * 0.07, AISLE.to + 1 + Math.cos(turn) * r], to: [0, y(0, AISLE.to) + 1.4, AISLE.to + 0.8], fov: 46 };
    }
    const t = smooth((age - 29) / 8);
    return { eye: [mix(-3.4, -8, t), y(0, 0) + mix(2.5, 9, t), mix(3.5, 13, t)], to: [0, y(0, AISLE.to) + mix(1.4, 2.4, t), AISLE.to + 1], fov: 48 };
  }

  dispose(): void {
    this.group.removeFromParent();
    disposeObject3D(this.group);
    this.petals.dispose();
  }
}
