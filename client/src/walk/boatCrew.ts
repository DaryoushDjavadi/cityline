/** Two friends on the stern of the wakeboard boat: they watch the rider, cheer at jumps and suffer at falls. */
import * as THREE from "three";
import { buildAvatarRig } from "../render/avatarBuilder.ts";
import { poseSitting } from "../render/riderRig.ts";
import { defaultAvatarForSeed } from "../ui/avatarConfig.ts";

export type CrewMood = "watch" | "excited" | "cheer" | "shock";

interface Passenger {
  avatar: THREE.Group;
  mouth: THREE.Mesh;
  phase: number;
  /** 0..1 blend values, follow the mood softly. */
  up: number;
  shock: number;
  look: number;
}

const SEAT_Y = 0.64;

export class BoatCrew {
  readonly group = new THREE.Group();
  private readonly people: Passenger[] = [];
  private readonly tmp = new THREE.Vector3();
  private time = 0;
  private mood: CrewMood = "watch";
  private hold = 0;

  constructor(seed = 21) {
    for (let i = 0; i < 2; i += 1) {
      const cfg = { ...defaultAvatarForSeed(`crew-${seed + i * 5}`), shirtStyle: "tee" as const, bottomStyle: "shorts" as const };
      const avatar = buildAvatarRig(cfg, { articulated: true, detail: 0.6 });
      avatar.scale.setScalar(0.84);
      // On the sunpad, legs over the stern, looking back
      avatar.position.set(i === 0 ? -0.5 : 0.5, SEAT_Y, -2.06);
      avatar.rotation.y = Math.PI;
      const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshStandardMaterial({ color: 0x5b211c, roughness: 0.8 }));
      mouth.position.set(0, -0.078, 0.174);
      mouth.visible = false;
      (avatar.userData.head as THREE.Object3D | undefined)?.add(mouth);
      this.group.add(avatar);
      this.people.push({ avatar, mouth, phase: i * 1.9, up: 0, shock: 0, look: 0 });
    }
  }

  /** Short reaction, e.g. after a landing. */
  react(mood: CrewMood, seconds: number): void {
    this.mood = mood;
    this.hold = seconds;
  }

  /** Call after the boat's world matrix is up to date. */
  update(dt: number, riderWorld: THREE.Vector3, riderInAir: boolean): void {
    this.time += dt;
    this.hold -= dt;
    const mood: CrewMood = this.hold > 0 ? this.mood : riderInAir ? "excited" : "watch";
    for (const p of this.people) {
      const t = this.time * 1.05 + p.phase;
      const ease = 1 - Math.exp(-dt * 9);
      p.up += ((mood === "cheer" ? 1 : mood === "excited" ? 0.62 : 0) - p.up) * ease;
      p.shock += ((mood === "shock" ? 1 : 0) - p.shock) * ease;
      const local = p.avatar.worldToLocal(this.tmp.copy(riderWorld));
      const aim = Math.max(-1.1, Math.min(1.1, Math.atan2(local.x, Math.max(0.5, local.z))));
      p.look += (aim - p.look) * (1 - Math.exp(-dt * 6));

      const pump = Math.sin(t * 11) * p.up;
      const idle = Math.sin(t * 1.6) * 0.02;
      // Hands: on the pad, up in the air, or on the head
      const hand = (side: -1 | 1): [number, number, number] => {
        const rest = [0.36, 0.66 + idle, 0.08];
        const wave = Math.sin(t * 11 + (side > 0 ? 0 : 1.7)) * 0.1;
        const high = [0.36 + wave * 0.6, 1.42 + wave, 0.16];
        const head = [0.2, 1.42, 0.1];
        return [0, 1, 2].map((i) => rest[i]! * (1 - p.up) * (1 - p.shock) + high[i]! * p.up * (1 - p.shock) + head[i]! * p.shock) as [number, number, number];
      };
      p.avatar.position.y = SEAT_Y + Math.max(0, pump) * 0.05;
      poseSitting(p.avatar, {
        foot: [0.13, -0.13 + Math.sin(t * 2.3) * 0.02, 0.36 + Math.sin(t * 1.9) * 0.03],
        hand: hand(1),
        handLeft: hand(-1),
        bend: 0.12 + p.shock * 0.18 - p.up * 0.12,
        kneesOut: 0.15,
      });
      const spine = p.avatar.userData.spine as THREE.Object3D | undefined;
      const head = p.avatar.userData.head as THREE.Object3D | undefined;
      if (spine) {
        spine.rotation.y = p.look * 0.35;
        spine.rotation.z = Math.sin(t * 5.5) * 0.09 * p.up;
      }
      if (head) head.rotation.set(-0.05 - p.up * 0.12, p.look * 0.6, Math.sin(t * 1.1) * 0.05);
      const open = Math.max(p.up * (0.75 + 0.25 * Math.sin(t * 9)), p.shock);
      p.mouth.visible = open > 0.15;
      p.mouth.scale.set(0.85 + p.up * 0.3, 0.3 + open * 0.8, 0.45);
    }
  }
}
