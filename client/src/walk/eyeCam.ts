/** First person that turns with the body: one strength for every sport, chosen in the settings. */
import * as THREE from "three";

export type EyeStrength = "voll" | "sanft" | "ruhig";
const KEY = "cityline-eye-turn";

let strength: EyeStrength = "voll";
try {
  const kept = localStorage.getItem(KEY);
  if (kept === "voll" || kept === "sanft" || kept === "ruhig") strength = kept;
} catch {
  // storage blocked
}

export const eyeStrength = (): EyeStrength => strength;

export function setEyeStrength(next: EyeStrength): void {
  strength = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // storage full or blocked
  }
}

/** The drop-down in the settings. */
export function mountEyeSetting(): void {
  const select = document.getElementById("eye-turn") as HTMLSelectElement | null;
  if (!select) return;
  select.value = strength;
  select.addEventListener("change", () => setEyeStrength(select.value as EyeStrength));
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** How far the view goes along with a flip of the body. */
export function eyeFlip(flip: number): number {
  return strength === "voll" ? flip : strength === "sanft" ? Math.sin(flip) * 0.22 : 0;
}

/** The part of a sideways lean that is seen. */
export function eyeRoll(roll: number): number {
  return strength === "voll" ? roll : strength === "sanft" ? roll * 0.4 : 0;
}

export interface EyeTurn {
  /** Turn about the long axis, radians. */
  turn: number;
  /** + forwards. */
  flip: number;
  roll: number;
}

export class EyeCam {
  private turn = 0;
  private flip = 0;
  private roll = 0;
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly head = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly from = new THREE.Vector3();

  reset(): void {
    this.turn = this.flip = this.roll = 0;
  }

  /** The camera already looks the way it would without tricks. Turns it (and the place of the eyes) about the middle of the body. */
  apply(camera: THREE.Camera, dt: number, middle: THREE.Vector3, heading: number, want: EyeTurn): void {
    // Quick enough to belong to the body, slow enough that a landing does not tear the picture round
    const ease = (now: number, goal: number, rate: number): number => wrap(now + wrap(goal - now) * (1 - Math.exp(-dt * rate)));
    const full = strength === "voll";
    this.turn = ease(this.turn, strength === "ruhig" ? 0 : want.turn, full ? 16 : 7);
    this.flip = ease(this.flip, eyeFlip(want.flip), 18);
    this.roll = ease(this.roll, eyeRoll(want.roll), 9);
    if (Math.abs(this.turn) + Math.abs(this.flip) + Math.abs(this.roll) < 1e-4) return;
    this.head.setFromAxisAngle(this.up, heading);
    this.quat.setFromEuler(this.euler.set(this.flip, this.turn, this.roll, "XYZ"));
    this.quat.premultiply(this.head).multiply(this.head.invert());
    camera.quaternion.premultiply(this.quat);
    camera.position.sub(middle).applyQuaternion(this.quat).add(middle);
  }

  /** The body stands on a slope: the head tilts with it. */
  tilt(camera: THREE.Camera, feet: THREE.Vector3, up: THREE.Vector3): void {
    if (strength === "ruhig" || up.y > 0.9999) return;
    this.quat.setFromUnitVectors(this.up, up);
    if (strength === "sanft") this.quat.slerp(this.head.identity(), 0.65);
    camera.quaternion.premultiply(this.quat);
    camera.position.copy(this.from.copy(camera.position).sub(feet).applyQuaternion(this.quat).add(feet));
  }
}
