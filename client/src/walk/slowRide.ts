/** Slow motion while riding, and the camera that stays where the replay left it. */
import * as THREE from "three";
import { RideCam } from "./rideCam.ts";

export const SLOW_FACTOR = 0.3;

export class SlowRide {
  slow = false;
  private riding = false;
  private readonly bar = document.createElement("div");
  private readonly speed = document.createElement("button");
  private readonly replay = document.createElement("button");
  private readonly reset = document.createElement("button");
  /** Camera left by the replay, in world space, until the player resets it. */
  private held: { pos: THREE.Vector3; look: THREE.Vector3; fov: number } | null = null;
  private readonly orbit = new RideCam("cityline-holdcam");
  private readonly pivot = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  onReplay: () => void = () => {};
  /** True while the replay itself runs: its own camera handles the drag. */
  replaying: () => boolean = () => false;

  constructor() {
    this.bar.id = "slow-ride";
    this.bar.hidden = true;
    this.speed.type = "button";
    this.speed.className = "sr-btn";
    this.speed.dataset.slow = "speed";
    this.replay.type = "button";
    this.replay.className = "sr-btn";
    this.replay.dataset.slow = "replay";
    this.replay.textContent = "Wiederholung";
    this.reset.type = "button";
    this.reset.className = "sr-btn";
    this.reset.dataset.slow = "reset";
    this.reset.textContent = "Kamera zurücksetzen";
    this.reset.hidden = true;
    this.bar.append(this.speed, this.replay, this.reset);
    for (const button of [this.speed, this.replay, this.reset]) {
      button.addEventListener("pointerdown", (event) => event.stopPropagation());
    }
    this.speed.addEventListener("click", () => this.toggle());
    this.replay.addEventListener("click", () => this.onReplay());
    this.reset.addEventListener("click", () => this.clearHold());
    document.body.append(this.bar);
    this.paint();
    window.addEventListener("keydown", (event) => {
      if (event.code !== "KeyC" || event.repeat || !this.held || this.replaying()) return;
      if ((event.target as HTMLElement).closest?.("input, textarea")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.clearHold();
    }, true);
  }

  get factor(): number {
    return this.slow && this.riding ? SLOW_FACTOR : 1;
  }

  get holding(): boolean {
    return this.held !== null;
  }

  setRiding(on: boolean): void {
    if (this.riding === on) {
      this.bar.hidden = !on || this.replaying();
      return;
    }
    this.riding = on;
    if (!on) {
      this.slow = false;
      this.clearHold();
    }
    this.bar.hidden = !on;
    this.paint();
  }

  toggle(): void {
    this.slow = !this.slow;
    this.paint();
  }

  /** Remember the camera as it is now. */
  hold(camera: THREE.PerspectiveCamera): void {
    const look = camera.getWorldDirection(this.scratch).multiplyScalar(8).add(camera.position);
    this.held = { pos: camera.position.clone(), look: look.clone(), fov: camera.fov };
    this.orbit.reset();
    this.orbit.attach();
    this.reset.hidden = false;
  }

  clearHold(): void {
    if (!this.held) return;
    this.held = null;
    this.orbit.detach();
    this.orbit.reset();
    this.reset.hidden = true;
  }

  /** After the ride camera: keep the replay view until reset. */
  applyHold(camera: THREE.PerspectiveCamera): void {
    const held = this.held;
    if (!held || this.replaying()) return;
    camera.position.copy(held.pos);
    this.pivot.copy(held.look);
    this.scratch.copy(held.look);
    this.orbit.apply(camera.position, this.scratch, this.pivot, -1e6);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.scratch);
    if (Math.abs(camera.fov - held.fov) > 0.05) {
      camera.fov = held.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  private paint(): void {
    this.speed.textContent = this.slow ? "0,3×" : "1×";
    this.speed.setAttribute("aria-label", this.slow ? "Zeitlupe aus" : "Zeitlupe");
    this.speed.setAttribute("aria-pressed", this.slow ? "true" : "false");
    this.speed.classList.toggle("on", this.slow);
  }
}
