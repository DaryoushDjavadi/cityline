/** A friend under water: wetsuit with a stripe in the colour of their shirt, bottle, fins that kick, harpoon in both hands. */
import * as THREE from "three";
import { merged, part } from "./diveScene.ts";

const SUIT = 0x3f6076;
const RUBBER = 0x2a323a;
const YELLOW = 0xf2b33d;

function rod(ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number): THREE.BufferGeometry {
  const from = new THREE.Vector3(ax, ay, az);
  const way = new THREE.Vector3(bx, by, bz).sub(from);
  const geo = new THREE.CylinderGeometry(r1, r0, way.length(), 8);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  return geo.translate(from.x + way.x / 2, from.y + way.y / 2, from.z + way.z / 2);
}

const ball = (r: number, x: number, y: number, z: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 10, 8).translate(x, y, z);

export class DiverFigure {
  /** Origin at the neck, looking along +z. */
  readonly root = new THREE.Group();
  /** End of the harpoon, for the line. */
  readonly muzzle = new THREE.Object3D();
  private readonly front = new THREE.Group();
  private readonly trunk = new THREE.Group();
  private readonly legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private hang = 0.8;
  private kick = Math.random() * 6;

  constructor(private readonly material: THREE.Material, skin: number, shirt: number) {
    // Dark shirts would vanish in the haze
    const stripe = new THREE.Color(shirt).lerp(new THREE.Color(0xffffff), 0.22);
    const mesh = (parts: THREE.BufferGeometry[]): THREE.Mesh => new THREE.Mesh(merged(parts), this.material);
    const glass = new THREE.BoxGeometry(0.23, 0.12, 0.07).translate(0, 0.07, 0.33);
    this.front.add(mesh([
      part(ball(0.165, 0, 0.05, 0.18), SUIT),
      part(new THREE.SphereGeometry(0.13, 10, 8).translate(0, 0.03, 0.235), skin),
      part(glass, YELLOW),
      part(new THREE.BoxGeometry(0.18, 0.075, 0.03).translate(0, 0.07, 0.365), 0x9fe3ee),
      part(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8).rotateX(Math.PI / 2).translate(0, -0.055, 0.36), RUBBER),
      // Arms around the harpoon
      part(rod(0.23, -0.06, -0.06, 0.26, -0.24, 0.3, 0.075, 0.06), SUIT),
      part(rod(0.26, -0.24, 0.3, 0.14, -0.2, 0.62, 0.06, 0.045), stripe),
      part(ball(0.06, 0.13, -0.2, 0.66), skin),
      part(rod(-0.23, -0.06, -0.06, -0.2, -0.3, 0.36, 0.075, 0.06), SUIT),
      part(rod(-0.2, -0.3, 0.36, 0.08, -0.24, 0.92, 0.06, 0.045), stripe),
      part(ball(0.06, 0.1, -0.235, 0.94), skin),
      part(rod(0.12, -0.17, 0.5, 0.12, -0.17, 1.5, 0.028, 0.022), 0x3a4650),
      part(new THREE.BoxGeometry(0.05, 0.15, 0.07).translate(0.12, -0.23, 0.62), YELLOW),
    ]));
    this.muzzle.position.set(0.12, -0.15, 1.5);
    this.front.add(this.muzzle);
    this.trunk.add(mesh([
      part(new THREE.CapsuleGeometry(0.2, 0.5, 4, 10).rotateX(Math.PI / 2).scale(1.12, 0.86, 1).translate(0, -0.05, -0.42), SUIT),
      part(new THREE.CylinderGeometry(0.212, 0.212, 0.1, 14).rotateX(Math.PI / 2).scale(1.12, 0.87, 1).translate(0, -0.05, -0.3), stripe),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 14).rotateX(Math.PI / 2).scale(1.12, 0.87, 1).translate(0, -0.05, -0.76), RUBBER),
      part(new THREE.CapsuleGeometry(0.105, 0.48, 4, 10).rotateX(Math.PI / 2).translate(0, 0.21, -0.45), YELLOW),
      part(new THREE.CylinderGeometry(0.045, 0.06, 0.1, 8).rotateX(Math.PI / 2).translate(0, 0.21, -0.1), 0x9aa4aa),
      part(rod(0.02, 0.2, -0.08, 0.16, 0.06, 0.12, 0.018, 0.018), RUBBER),
    ]));
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.12, -0.06, -0.8);
      hip.add(mesh([part(rod(0, 0, 0.04, 0, 0, -0.44, 0.105, 0.075), SUIT)]));
      const knee = new THREE.Group();
      knee.position.z = -0.44;
      const fin = new THREE.BoxGeometry(0.21, 0.025, 0.5, 1, 1, 1).translate(0, 0, -0.72);
      const at = fin.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < at.count; i += 1) if (at.getZ(i) > -0.6) at.setX(i, at.getX(i) * 0.55);
      knee.add(mesh([part(ball(0.08, 0, 0, 0), SUIT), part(rod(0, 0, 0, 0, 0, -0.42, 0.075, 0.055), stripe), part(fin, YELLOW)]));
      hip.add(knee);
      this.trunk.add(hip);
      this.legs.push({ hip, knee });
    }
    this.root.add(this.front, this.trunk);
  }

  /** `speed` in metres per second: the legs sink when nobody swims. */
  update(dt: number, yaw: number, pitch: number, speed: number): void {
    const pace = Math.min(1, speed / 3);
    this.hang += (0.95 - pace * 0.85 - this.hang) * Math.min(1, dt * 2.5);
    this.kick += dt * (1.6 + pace * 6.5);
    this.root.rotation.set(0, yaw, 0);
    this.front.rotation.x = -pitch;
    this.trunk.rotation.x = -pitch * 0.7 - this.hang;
    this.legs.forEach(({ hip, knee }, i) => {
      const beat = Math.sin(this.kick + i * Math.PI);
      hip.rotation.x = beat * (0.16 + pace * 0.24);
      knee.rotation.x = 0.22 + Math.cos(this.kick + i * Math.PI) * (0.12 + pace * 0.22);
    });
  }

  dispose(): void {
    this.root.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
  }
}
