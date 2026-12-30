/** A policeman on foot: the figure only, somebody else decides where he goes. */
import * as THREE from "three";
import { animateStaffRig, buildArticulatedPoliceRig, type ArticulatedStaffRig } from "./staffFigure.ts";

export type OfficerAct = "walk" | "run" | "stand";
const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });

export class Officer {
  readonly root = new THREE.Group();
  private readonly rig: ArticulatedStaffRig;
  private phase = 0;

  constructor(tall: number) {
    this.rig = buildArticulatedPoliceRig(material, true);
    const box = new THREE.Box3().setFromObject(this.rig.root);
    this.rig.root.scale.multiplyScalar(tall / Math.max(0.1, box.max.y - box.min.y));
    this.root.add(this.rig.root);
  }

  /** `speed` in metres a second. */
  pose(dt: number, x: number, y: number, z: number, yaw: number, speed: number, act: OfficerAct): void {
    this.root.position.set(x, y, z);
    this.root.rotation.y = yaw;
    this.phase += dt * (act === "stand" ? 5 : 1.6 + speed * 1.35);
    animateStaffRig(this.rig, this.phase, act !== "stand", act === "stand" ? "alert" : "walk");
    if (act === "run") this.rig.body.rotation.x = 0.2;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((part) => (part as THREE.Mesh).geometry?.dispose());
  }
}

/** The policeman after a friend: glides between the places that arrive. */
export class FarOfficer {
  readonly officer: Officer;
  private to = { x: 0, z: 0, yaw: 0, act: "walk" as OfficerAct };
  private at: { x: number; z: number; yaw: number } | null = null;
  /** Seconds since the last word of him. */
  silent = 0;

  constructor(tall: number) { this.officer = new Officer(tall); }

  hear(x: number, z: number, yaw: number, act: OfficerAct): void {
    this.to = { x, z, yaw, act };
    this.silent = 0;
    if (!this.at || Math.hypot(this.at.x - x, this.at.z - z) > 14) this.at = { x, z, yaw };
  }

  step(dt: number, ground: (x: number, z: number) => number): void {
    this.silent += dt;
    if (!this.at) return;
    const k = 1 - Math.exp(-dt * 7);
    const [ox, oz] = [this.at.x, this.at.z];
    this.at.x += (this.to.x - ox) * k;
    this.at.z += (this.to.z - oz) * k;
    const d = this.to.yaw - this.at.yaw;
    this.at.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k;
    this.officer.pose(dt, this.at.x, ground(this.at.x, this.at.z), this.at.z, this.at.yaw, dt > 0 ? Math.hypot(this.at.x - ox, this.at.z - oz) / dt : 0, this.to.act);
  }
}
