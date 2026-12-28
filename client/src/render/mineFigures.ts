/** People underground: miners and friends with helmet, lamp and pickaxe. */
import * as THREE from "three";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { RIDER_JOINTS, buildAvatarRig } from "./avatarBuilder.ts";
import { buildSkateHelmet } from "./riderGear.ts";
import { SKATE_SCALE } from "./skateRider.ts";

/** Handle along +y from the grip, the points of the head along z. */
export function buildPickaxe(): THREE.Group {
  const pick = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xb07a4c, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9ccd4, metalness: 0.55, roughness: 0.34 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.74, 8), wood);
  handle.position.y = 0.27;
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.085, 0.1), steel);
  eye.position.y = 0.6;
  pick.add(handle, eye);
  for (const side of [-1, 1]) {
    const point = new THREE.Mesh(new THREE.CylinderGeometry(side < 0 ? 0.006 : 0.02, 0.034, 0.27, 6), steel);
    point.position.set(0, 0.578, side * 0.165);
    point.rotation.x = side * (Math.PI / 2 + 0.2);
    pick.add(point);
  }
  return pick;
}

export class MineFigure {
  readonly root = new THREE.Group();
  private readonly joints: Record<string, THREE.Object3D | undefined>;
  private readonly rig: THREE.Group;
  private stride = Math.random() * 6;
  private pace = 0;
  private lift = 0;

  constructor(config: AvatarConfig, detail: number, helmet = 0xf5b83a) {
    this.rig = buildAvatarRig({
      ...config,
      accessory: "none",
      hairStyle: config.hairStyle === "long" || config.hairStyle === "braid" ? config.hairStyle : "buzz",
    }, { articulated: true, detail });
    this.joints = this.rig.userData as Record<string, THREE.Object3D | undefined>;
    const hat = buildSkateHelmet(helmet, 0x5b4c58);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffd270, emissiveIntensity: 1.6 }));
    const box = new THREE.Box3().setFromObject(hat);
    lamp.position.set(0, box.min.y + (box.max.y - box.min.y) * 0.62, box.max.z + 0.004);
    lamp.rotation.x = Math.PI / 2;
    hat.add(lamp);
    this.joints.head?.add(hat);
    const pick = buildPickaxe();
    pick.position.y = -RIDER_JOINTS.forearm;
    // Out of the fist to the front
    pick.rotation.x = Math.PI / 2 + 0.55;
    this.joints.rightElbow?.add(pick);
    this.rig.scale.setScalar(SKATE_SCALE);
    this.root.add(this.rig);
  }

  /** Walks as fast as it really moves; `swing` 0 = pickaxe down, 1 = high over the head. */
  update(dt: number, speed: number, swing: number, working: boolean): void {
    const j = this.joints;
    this.pace += (Math.min(1, speed / 3) - this.pace) * Math.min(1, dt * 8);
    this.lift += ((working ? 1 : 0) - this.lift) * Math.min(1, dt * 6);
    const k = this.pace;
    const w = this.lift;
    this.stride += dt * (4 + Math.min(10, speed * 1.7));
    j.spine?.rotation.set(0.08 * k + w * (0.34 - swing * 0.42), 0, 0);
    for (const [side, s] of [["left", -1], ["right", 1]] as const) {
      const step = this.stride + (s === 1 ? 0 : Math.PI);
      const leg = Math.sin(step) * 0.6 * k;
      const back = (0.12 + Math.max(0, Math.cos(step)) * 0.8) * k + w * 0.18;
      j[`${side}Leg`]?.rotation.set(-leg - w * 0.12 * s, 0, s * (0.035 + w * 0.08));
      j[`${side}Knee`]?.rotation.set(back, 0, 0);
      j[`${side}Arm`]?.rotation.set((-0.04 + leg * 0.8) * (1 - w) + w * (-0.95 - swing * 1.55), 0, s * (0.15 - w * 0.4));
      j[`${side}Elbow`]?.rotation.set((-0.35 - 0.4 * k) * (1 - w) - w * (0.15 + swing * 0.75), 0, 0);
    }
    this.rig.position.y = Math.abs(Math.sin(this.stride)) * 0.03 * k;
  }
}
