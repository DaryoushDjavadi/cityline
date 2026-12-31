/** Slow motion while riding and one free camera for every sport, including replays. */
import * as THREE from "three";

export const SLOW_FACTOR = 0.3;
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

type Mode = "normal" | "orbit" | "held";

/** Only editable fields should keep typing shortcuts. */
export const typing = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range"));
};

export class SlowRide {
  slow = false;
  private riding = false;
  private source: unknown = null;
  private mode: Mode = "normal";
  private readonly bar = document.createElement("div");
  private readonly speed = document.createElement("button");
  private readonly replay = document.createElement("button");
  private readonly reset = document.createElement("button");
  private camera: THREE.PerspectiveCamera | null = null;
  private readonly pivot = new THREE.Vector3();
  private readonly anchor = new THREE.Vector3();
  private readonly savedPos = new THREE.Vector3();
  private readonly savedQuat = new THREE.Quaternion();
  private readonly savedUp = new THREE.Vector3(0, 1, 0);
  private readonly offset = new THREE.Vector3();
  private exact = false;
  private yaw = 0;
  private pitch = 0.25;
  private distance = 6;
  private fov = 60;
  private readonly ids = [-1, -1];
  private readonly xs = [0, 0];
  private readonly ys = [0, 0];
  private used = 0;
  private normalFov = 60;

  onReplay: () => void = () => {};
  replaying: () => boolean = () => false;
  floor: (x: number, z: number) => number = () => -Infinity;
  resetReplay: () => void = () => {};
  blocked = false;

  constructor() {
    this.bar.id = "slow-ride";
    this.bar.hidden = true;
    const make = (b: HTMLButtonElement, key: string, text: string, action: () => void): void => {
      b.type = "button";
      b.className = "sr-btn";
      b.dataset.slow = key;
      b.textContent = text;
      b.addEventListener("click", (e) => { e.stopPropagation(); action(); b.blur(); });
      this.bar.append(b);
    };
    make(this.speed, "speed", "1×", () => this.toggle());
    make(this.replay, "replay", "Wiederholung", () => this.onReplay());
    make(this.reset, "reset", "Kamera zurücksetzen", () => this.resetCamera());
    this.reset.title = "Kamera zurücksetzen (C)";
    this.replay.title = "Letzten Trick oder die letzten Sekunden wiederholen (B)";
    this.reset.hidden = true;
    for (const kind of ["pointerdown", "pointermove", "pointerup", "touchstart", "touchmove", "mousedown", "wheel", "contextmenu"]) {
      this.bar.addEventListener(kind, (e) => e.stopPropagation(), { passive: true });
    }
    document.body.append(this.bar);
    this.paint();
    window.addEventListener("keydown", (e) => {
      if (e.code !== "KeyC" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (!this.riding || this.blocked) return;
      if (this.replaying()) {
        e.preventDefault(); e.stopImmediatePropagation();
        this.resetReplay();
        return;
      }
      if (this.mode === "normal") return;
      e.preventDefault(); e.stopImmediatePropagation();
      this.resetCamera();
    }, true);
    window.addEventListener("pointerdown", this.down, true);
    window.addEventListener("pointermove", this.move, true);
    window.addEventListener("pointerup", this.up, true);
    window.addEventListener("pointercancel", this.up, true);
    window.addEventListener("wheel", this.wheel, { capture: true, passive: false });
    for (const kind of ["touchstart", "touchmove", "mousedown", "mousemove"]) {
      window.addEventListener(kind, (e) => {
        if (this.enabled && typeof HTMLCanvasElement !== "undefined" && e.target instanceof HTMLCanvasElement) e.stopImmediatePropagation();
      }, { capture: true, passive: true });
    }
  }

  get factor(): number { return this.slow && this.riding ? SLOW_FACTOR : 1; }
  get holding(): boolean { return this.mode === "held"; }
  get custom(): boolean { return this.mode !== "normal"; }
  private get enabled(): boolean {
    return this.riding && !this.blocked && (this.slow || this.mode !== "normal" || this.replaying());
  }

  setRiding(on: boolean, source: unknown = null, ready = true): void {
    if (this.riding && (!on || source !== this.source)) {
      this.slow = false;
      this.clearHold();
      this.camera = null;
      this.paint();
    }
    this.riding = on;
    this.source = on ? source : null;
    const hidden = !on || this.replaying() || this.blocked;
    if (this.bar.hidden !== hidden) this.bar.hidden = hidden;
    const resetHidden = this.mode === "normal";
    if (this.reset.hidden !== resetHidden) this.reset.hidden = resetHidden;
    if (this.replay.disabled !== !ready) {
      this.replay.disabled = !ready;
      this.replay.title = ready ? "Letzten Trick oder die letzten Sekunden wiederholen (B)" : "Gleich bereit – fahr noch einen Moment weiter";
    }
  }

  toggle(): void {
    if (!this.riding) return;
    this.slow = !this.slow;
    if (this.slow) {
      // Start from the kept view and follow the rider again while turning around it
      if (this.mode === "held") this.mode = "orbit";
    } else if (this.camera) {
      this.hold(this.camera);
    }
    this.paint();
  }

  /** The free camera starts where the picture is now. */
  startOrbit(camera: THREE.PerspectiveCamera, x: number, y: number, z: number, outside = false): void {
    this.camera = camera;
    if (this.mode === "normal") this.normalFov = camera.fov;
    this.pivot.set(x, y + 0.9, z);
    this.anchor.copy(this.pivot);
    this.offset.copy(camera.position).sub(this.pivot);
    this.distance = this.offset.length();
    this.fov = camera.fov;
    if (this.distance < 1.8 || outside) {
      camera.getWorldDirection(this.offset);
      this.yaw = Math.atan2(-this.offset.x, -this.offset.z);
      if (outside) this.yaw += 0.85;
      this.pitch = 0.28;
      this.distance = camera.aspect < 0.8 ? 8 : 6.2;
      this.fov = camera.aspect < 0.8 ? 68 : 55;
      this.exact = false;
    } else {
      this.yaw = Math.atan2(this.offset.x, this.offset.z);
      this.pitch = clamp(Math.asin(clamp(this.offset.y / this.distance, -1, 1)), 0.15, 1.4);
      this.distance = clamp(this.distance, 2.2, 32);
      this.save(camera);
    }
    this.mode = "orbit";
  }

  startReplay(camera: THREE.PerspectiveCamera, x: number, y: number, z: number, yaw: number, wide = false): void {
    if (this.mode === "normal") this.normalFov = camera.fov;
    this.camera = camera;
    this.pivot.set(x, y + 0.9, z);
    this.anchor.copy(this.pivot);
    // Look from the side and slightly behind, whatever the ride camera did
    this.yaw = yaw + Math.PI - 0.9;
    this.pitch = 0.3;
    this.distance = (camera.aspect < 0.8 ? 8 : 6.2) * (wide ? 1.65 : 1);
    this.fov = camera.aspect < 0.8 ? 68 : 55;
    this.exact = false;
    this.mode = "orbit";
  }

  /** Enter from the current camera at the first gesture. */
  private activate(): void {
    if (this.mode !== "normal" || !this.camera) return;
    this.startOrbit(this.camera, this.anchor.x, this.anchor.y - 0.9, this.anchor.z);
  }

  private save(camera: THREE.PerspectiveCamera): void {
    this.savedPos.copy(camera.position);
    this.savedQuat.copy(camera.quaternion);
    this.savedUp.copy(camera.up);
    this.exact = true;
  }

  /** Keep exactly this view until the player resets it. */
  hold(camera: THREE.PerspectiveCamera): void {
    if (this.mode === "normal") {
      // Keep the unchanged view exactly, including its direction
      this.normalFov = camera.fov;
      this.camera = camera;
      this.pivot.copy(this.anchor);
      this.distance = Math.max(2.2, camera.position.distanceTo(this.pivot));
    }
    this.camera = camera;
    this.fov = camera.fov;
    this.save(camera);
    this.mode = "held";
    this.reset.hidden = false;
    this.clearPointers();
  }

  clearHold(): void {
    this.mode = "normal";
    this.exact = false;
    this.clearPointers();
    this.reset.hidden = true;
  }

  resetCamera(): void {
    if (this.camera && this.mode !== "normal") {
      this.camera.up.set(0, 1, 0);
      this.camera.fov = this.normalFov;
      this.camera.updateProjectionMatrix();
    }
    this.clearHold();
  }

  /** Remembers the normal FOV before a replay starts. */
  rememberNormal(camera: THREE.PerspectiveCamera): void {
    if (this.mode === "normal") this.normalFov = camera.fov;
  }

  apply(camera: THREE.PerspectiveCamera, x: number, y: number, z: number): void {
    this.camera = camera;
    if (this.mode === "normal") {
      this.anchor.set(x, y + 0.9, z);
      this.pivot.copy(this.anchor);
      return;
    }
    if (this.exact) {
      camera.position.copy(this.savedPos);
      camera.quaternion.copy(this.savedQuat);
      camera.up.copy(this.savedUp);
      // A rising wave must not swallow the kept camera
      const waveFloor = this.floor(camera.position.x, camera.position.z) + 0.35;
      if (camera.position.y < waveFloor) camera.position.y = waveFloor;
    } else {
      this.pivot.set(x, y + 0.9, z);
      const flat = Math.cos(this.pitch) * this.distance;
      camera.position.set(
        this.pivot.x + Math.sin(this.yaw) * flat,
        this.pivot.y + Math.sin(this.pitch) * this.distance,
        this.pivot.z + Math.cos(this.yaw) * flat,
      );
      const floor = this.floor(camera.position.x, camera.position.z) + 0.35;
      if (camera.position.y < floor) camera.position.y = floor;
      camera.up.set(0, 1, 0);
      camera.lookAt(this.pivot);
    }
    if (Math.abs(camera.fov - this.fov) > 0.01) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
  }

  /** Held camera only: keep the exact picture even when the rider moves away. */
  private changed(): void {
    if (!this.exact) return;
    this.exact = false;
    if (this.mode === "held") this.mode = "orbit";
    // Rebuild the angles around the current rider after a held camera
    if (this.camera) {
      this.offset.copy(this.savedPos).sub(this.pivot);
      const d = this.offset.length();
      if (d >= 1.8) {
        this.distance = clamp(d, 2.2, 40);
        this.yaw = Math.atan2(this.offset.x, this.offset.z);
        this.pitch = clamp(Math.asin(clamp(this.offset.y / d, -1, 1)), 0.15, 1.4);
      }
    }
  }

  track(x: number, y: number, z: number): void {
    if (this.mode === "held") this.pivot.set(x, y + 0.9, z);
  }

  private clearPointers(): void {
    this.used = 0;
    this.ids[0] = -1;
    this.ids[1] = -1;
  }

  private scene(e: Event): boolean {
    return this.enabled && typeof HTMLCanvasElement !== "undefined" && e.target instanceof HTMLCanvasElement;
  }

  private readonly down = (e: PointerEvent): void => {
    if (!this.scene(e)) return;
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 2) return;
    e.stopImmediatePropagation();
    if (this.used >= 2) return;
    const i = this.used++;
    this.ids[i] = e.pointerId;
    this.xs[i] = e.clientX;
    this.ys[i] = e.clientY;
  };

  private readonly move = (e: PointerEvent): void => {
    const i = this.ids.indexOf(e.pointerId);
    if (i < 0 || i >= this.used) return;
    e.stopImmediatePropagation();
    if (!this.enabled) { this.clearPointers(); return; }
    const dx = e.clientX - this.xs[i]!;
    const dy = e.clientY - this.ys[i]!;
    if (this.used === 2) {
      const before = Math.hypot(this.xs[0]! - this.xs[1]!, this.ys[0]! - this.ys[1]!);
      this.xs[i] = e.clientX;
      this.ys[i] = e.clientY;
      const after = Math.hypot(this.xs[0]! - this.xs[1]!, this.ys[0]! - this.ys[1]!);
      if (before > 10 && after > 10) {
        this.activate();
        this.changed();
        this.distance = clamp(this.distance * before / after, 2.2, 40);
      }
      return;
    }
    this.xs[i] = e.clientX;
    this.ys[i] = e.clientY;
    if (dx === 0 && dy === 0) return;
    this.activate();
    this.changed();
    this.yaw -= dx * 0.006;
    this.pitch = clamp(this.pitch + dy * 0.004, 0.15, 1.4);
  };

  private readonly up = (e: PointerEvent): void => {
    const i = this.ids.indexOf(e.pointerId);
    if (i < 0 || i >= this.used) return;
    e.stopImmediatePropagation();
    if (i === 0 && this.used === 2) {
      this.ids[0] = this.ids[1]!;
      this.xs[0] = this.xs[1]!;
      this.ys[0] = this.ys[1]!;
    }
    this.used -= 1;
    this.ids[this.used] = -1;
  };

  private readonly wheel = (e: WheelEvent): void => {
    if (!this.scene(e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.activate();
    this.changed();
    this.distance = clamp(this.distance * Math.exp(clamp(e.deltaY, -120, 120) * 0.0014), 1.8, 40);
  };

  private paint(): void {
    this.speed.textContent = this.slow ? "0,3×" : "1×";
    this.speed.title = this.slow ? "Normale Geschwindigkeit" : "Zeitlupe – dann auf freier Fläche ziehen oder zoomen";
    this.speed.setAttribute("aria-label", this.slow ? "Zeitlupe aus" : "Zeitlupe");
    this.speed.setAttribute("aria-pressed", this.slow ? "true" : "false");
    this.speed.classList.toggle("on", this.slow);
  }
}
