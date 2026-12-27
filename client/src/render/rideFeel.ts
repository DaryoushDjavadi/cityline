/** What the body feels in a coaster seat: G-forces that push the head around, wind shake, and looking about by dragging. */
import * as THREE from "three";

const LOOK_YAW = 2.4;
const LOOK_PITCH = 1.1;

export class RideFeel {
  /** Seat force, 1 = sitting still, 0 = weightless. */
  g = 1;
  /** Sideways force in g, + = pushed to the right. */
  side = 0;
  /** Seconds almost weightless without a break. */
  floating = 0;
  yaw = 0;
  pitch = 0;
  private held = false;
  private idle = 0;
  private time = 0;
  private known = false;
  private readonly last = new THREE.Vector3();
  private readonly velocity = new THREE.Vector3();
  private readonly force = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly tilt = new THREE.Euler(0, 0, 0, "YXZ");

  reset(): void {
    this.g = 1;
    this.side = 0;
    this.floating = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.held = false;
    this.known = false;
  }

  hold(on: boolean): void {
    this.held = on;
    this.idle = 0;
  }

  look(dx: number, dy: number): void {
    this.yaw = Math.max(-LOOK_YAW, Math.min(LOOK_YAW, this.yaw - dx));
    this.pitch = Math.max(-LOOK_PITCH, Math.min(LOOK_PITCH, this.pitch - dy));
  }

  /** `forward`/`up` of the seat and its speed. A new train position after a jump must not feel like a crash. */
  step(dt: number, forward: THREE.Vector3, up: THREE.Vector3, kmh: number): void {
    if (dt <= 0) return;
    this.time += dt;
    this.velocity.copy(forward).multiplyScalar(kmh / 3.6);
    if (!this.known) this.last.copy(this.velocity);
    this.known = true;
    this.force.copy(this.velocity).sub(this.last).divideScalar(dt * 9.81);
    this.last.copy(this.velocity);
    this.force.y += 1;
    this.right.crossVectors(forward, up);
    const soft = 1 - Math.exp(-dt * 7);
    this.g += (Math.max(-2, Math.min(6, this.force.dot(up))) - this.g) * soft;
    this.side += (Math.max(-3, Math.min(3, -this.force.dot(this.right))) - this.side) * soft;
    this.floating = this.g < 0.35 ? this.floating + dt : 0;
    if (this.held) return;
    // Let go: the head turns back to the front after a moment
    this.idle += dt;
    if (this.idle > 0.7) {
      const back = Math.exp(-dt * 3.2);
      this.yaw *= back;
      this.pitch *= back;
    }
  }

  /** Move the head in the seat and turn the view. */
  apply(position: THREE.Vector3, view: THREE.Quaternion, forward: THREE.Vector3, up: THREE.Vector3, kmh: number): void {
    this.right.crossVectors(forward, up);
    const wind = Math.max(0, Math.min(1, (kmh - 35) / 60)) * 0.0045;
    const press = Math.max(-1.5, Math.min(2.5, this.g - 1));
    position.addScaledVector(up, -press * 0.035).addScaledVector(this.right, this.side * 0.05);
    this.tilt.set(
      this.pitch - press * 0.022 + Math.sin(this.time * 41) * wind,
      this.yaw + Math.sin(this.time * 33 + 1) * wind,
      -this.side * 0.045 + Math.sin(this.time * 27 + 2) * wind,
    );
    view.multiply(this.turn.setFromEuler(this.tilt));
  }

  /** Extra field of view: the faster, the wider. */
  static wide(kmh: number): number {
    return Math.max(0, Math.min(1, (kmh - 25) / 75)) * 13;
  }
}
