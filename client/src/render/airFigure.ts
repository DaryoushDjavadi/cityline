/** A friend in the air: their plane or balloon, or themselves falling and hanging on the parachute. */
import * as THREE from "three";
import { avatarSkinNumber, avatarShirtNum, type AvatarConfig } from "../ui/avatarConfig.ts";
import { buildBalloonRig } from "../walk/balloonRide.ts";
import { createParachuteRig } from "../walk/parachuteRig.ts";
import { buildPlaneExterior, type PlaneKind } from "../walk/planeFlight.ts";
import { buildAvatarRig } from "./avatarBuilder.ts";

/** Sent as `trick`: "sport", "biplane", "jet", "balloon:<colour>", "chute" or "fall". */
export class AirFigure {
  readonly root = new THREE.Group();
  /** How far above the middle the name sign hangs. */
  readonly top: number;
  /** A person needs to be drawn a bit bigger from afar, a plane less. */
  readonly person: boolean;
  private readonly propeller: THREE.Object3D | null = null;
  private readonly flames: THREE.Object3D[] = [];
  private readonly joints: Record<string, THREE.Object3D | undefined> = {};
  private readonly falling: boolean = false;
  private time = Math.random() * 9;

  constructor(craft: string, config: AvatarConfig) {
    const [kind, colour] = craft.split(":");
    this.person = kind === "chute" || kind === "fall";
    if (kind === "balloon") {
      const rig = buildBalloonRig(Number(colour) || 0xd9482c);
      const pilot = buildAvatarRig(config, { articulated: true });
      pilot.position.y = -1.2;
      pilot.scale.setScalar(0.95);
      this.root.add(rig.root, pilot);
      this.flames.push(rig.flameOuter, rig.flameInner);
      this.top = 7.4;
    } else if (this.person) {
      this.falling = kind === "fall";
      const person = buildAvatarRig(config, { articulated: true });
      this.joints = person.userData as Record<string, THREE.Object3D | undefined>;
      // The rest of the figure looks along +z, whoever flies here along −z
      person.rotation.y = Math.PI;
      person.position.y = this.falling ? 0 : -1.19;
      if (this.falling) {
        person.rotation.set(-1.3, Math.PI, 0, "YXZ");
        person.rotation.x = 1.3;
      } else {
        const chute = createParachuteRig();
        chute.setMode("third");
        // Only the canopy and its lines, the person is the friend
        chute.tpGroup.children[1]!.visible = false;
        this.root.add(chute.root);
      }
      this.root.add(person);
      this.top = this.falling ? 1.1 : 3.9;
    } else {
      const plane: PlaneKind = kind === "jet" || kind === "biplane" ? kind : "sport";
      const rig = buildPlaneExterior(plane);
      this.propeller = rig.propeller;
      this.root.add(rig.root);
      if (plane === "biplane") {
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshStandardMaterial({ color: avatarSkinNumber(config), roughness: 0.8 }));
        head.position.set(0, 0.86, 0.18);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 7, 0, Math.PI * 2, 0, 1.5), new THREE.MeshStandardMaterial({ color: 0x7a4a30, roughness: 0.9 }));
        cap.position.set(0, 0.88, 0.2);
        const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.7), new THREE.MeshStandardMaterial({ color: avatarShirtNum(config), roughness: 0.9 }));
        scarf.position.set(0.05, 0.7, 0.62);
        this.root.add(head, cap, scarf);
      }
      this.top = 1.9;
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.propeller) this.propeller.rotation.z += dt * 34;
    this.flames.forEach((flame, i) => flame.scale.set(0.8, 0.7 + 0.3 * Math.sin(this.time * (29 + i * 7)), 0.8));
    const sway = Math.sin(this.time * 2.4) * 0.08;
    for (const [side, s] of [["left", -1], ["right", 1]] as const) {
      this.joints[`${side}Arm`]?.rotation.set(0, 0, s * (this.falling ? 1.5 + sway : 2.7 + sway * 0.5));
      this.joints[`${side}Leg`]?.rotation.set(s * sway, 0, s * (this.falling ? 0.35 : 0.06));
      this.joints[`${side}Knee`]?.rotation.set(this.falling ? 0.7 : 0.25, 0, 0);
    }
  }
}
