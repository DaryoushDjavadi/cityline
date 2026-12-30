/** Whoever looks at the city from above floats over it as an angel for the others: own face, white robe, wings and halo. */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { RIDER_JOINTS, buildAvatarRig } from "./avatarBuilder.ts";

/** One wing in the x/y plane, root at the origin, tip up and out along +x: three rows of feathers. */
function wing(material: THREE.Material): THREE.Mesh {
  const at: number[] = [];
  const feather = (ox: number, oy: number, length: number, width: number, angle: number, z: number) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const put = (u: number, v: number, w: number) => at.push(ox + c * u - s * v, oy + s * u + c * v, z + w);
    const rim: [number, number][] = [[0, -0.5], [0.7, -0.6], [0.93, -0.32], [1, 0], [0.93, 0.32], [0.7, 0.6], [0, 0.5]];
    for (let i = 0; i < rim.length - 1; i += 1) {
      const [a, b] = [rim[i]!, rim[i + 1]!];
      put(length * 0.45, 0, 0.022);
      put(a[0] * length, a[1] * width, 0);
      put(b[0] * length, b[1] * width, 0);
    }
  };
  const rows: [number, number, number, number][] = [[9, 0.62, 0.13, 0], [7, 0.4, 0.12, 0.02], [5, 0.24, 0.11, 0.04]];
  for (const [count, length, width, z] of rows) {
    for (let i = 0; i < count; i += 1) {
      const k = i / (count - 1);
      // Along the arm of the wing: up to the bend, then out to the tip
      const ox = 0.06 + k * 0.62;
      const oy = Math.sin(Math.min(1, k * 1.5) * Math.PI * 0.5) * 0.34 - Math.max(0, k - 0.66) * 0.1;
      feather(ox, oy, length * (0.72 + 0.5 * k), width, -1.75 + k * 1.75, z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

export class AngelFigure {
  readonly root = new THREE.Group();
  private readonly rig: THREE.Group;
  private readonly joints: Record<string, THREE.Object3D | undefined>;
  private readonly wings: THREE.Group[] = [];
  private readonly robe: THREE.Mesh;
  private beat = Math.random() * 6;
  private pace = 0;

  constructor(config: AvatarConfig) {
    this.rig = buildAvatarRig({
      ...config,
      shirtStyle: "sweater",
      bottomStyle: "shorts",
      shoeStyle: "sandals",
      accessory: config.accessory === "glasses" || config.accessory === "sunglasses" ? config.accessory : "none",
    }, { articulated: true, shirt: 0xffffff });
    this.joints = this.rig.userData as Record<string, THREE.Object3D | undefined>;
    // A little light of its own, so it is still white at night
    const cloth = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf4ecff, emissiveIntensity: 0.28, roughness: 0.85, side: THREE.DoubleSide, flatShading: true });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd45e, emissive: 0xffb92e, emissiveIntensity: 0.9, roughness: 0.4 });
    const line = [[0.168, 0.86], [0.17, 0.78], [0.2, 0.62], [0.24, 0.38], [0.29, 0.14], [0.335, -0.06]].map(([r, y]) => new THREE.Vector2(r!, y!));
    this.robe = new THREE.Mesh(new THREE.LatheGeometry(line, 14), cloth);
    this.robe.scale.z = 0.82;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.014, 6, 20), gold);
    belt.rotation.x = Math.PI / 2;
    belt.scale.y = 0.76;
    // Modelled around the hips
    const lift = RIDER_JOINTS.rest - RIDER_JOINTS.hipsY;
    this.robe.position.y = lift;
    belt.position.y = 0.81 + lift;
    this.rig.add(this.robe, belt);
    // Only the feet show below the hem, nothing pokes through the cloth
    for (const name of ["leftLeg", "leftKnee", "rightLeg", "rightKnee"]) {
      for (const part of this.joints[name]?.children ?? []) if ((part as THREE.Mesh).isMesh) part.visible = false;
    }
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 8, 28), gold);
    halo.rotation.x = Math.PI / 2 - 0.12;
    halo.position.y = 0.4;
    this.joints.head?.add(halo);
    for (const side of [-1, 1]) {
      const joint = new THREE.Group();
      joint.position.set(side * 0.05, 1.0, -0.13);
      const feathers = wing(cloth);
      feathers.scale.x = side;
      joint.add(feathers);
      this.joints.body?.add(joint);
      this.wings.push(joint);
    }
    this.root.add(this.rig);
  }

  /** `speed` in own body lengths per second: slow floats upright, fast lies flat in the air. */
  update(dt: number, speed: number): void {
    const j = this.joints;
    this.pace += (Math.min(1, speed / 3) - this.pace) * Math.min(1, dt * 3);
    const k = this.pace;
    this.beat += dt * (3.4 + 3.6 * k);
    const flap = Math.sin(this.beat);
    this.wings.forEach((joint, i) => {
      const side = i === 0 ? -1 : 1;
      joint.rotation.set(0, side * (0.3 + flap * 0.5), side * (0.12 + flap * 0.1));
    });
    const lie = 0.32 + 0.95 * k;
    this.rig.rotation.x = lie;
    this.rig.position.set(0, -0.8 * Math.cos(lie) - flap * 0.05, -0.8 * Math.sin(lie));
    j.head?.rotation.set(-0.2 - 0.62 * k, 0, 0);
    const sway = Math.sin(this.beat * 0.5) * 0.09;
    this.robe.rotation.x = 0.03 + sway * 0.4;
    for (const [side, s] of [["left", -1], ["right", 1]] as const) {
      j[`${side}Leg`]?.rotation.set(s * sway * 0.5, 0, 0);
      j[`${side}Knee`]?.rotation.set(0.08 + s * sway * 0.4, 0, 0);
      j[`${side}Ankle`]?.rotation.set(0.7, 0, 0);
      // Floating: arms open to the sides. Flying: one stretched ahead, one trailing
      const ahead = s > 0 ? -2.85 : 0.45;
      j[`${side}Arm`]?.rotation.set(-0.5 * (1 - k) + ahead * k, 0, s * ((1.05 + sway) * (1 - k) + 0.24 * k));
      j[`${side}Elbow`]?.rotation.set(-0.35 * (1 - k) - 0.06, 0, 0);
    }
  }
}
