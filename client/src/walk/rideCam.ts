/** Player-adjustable chase camera for rides: distance (wheel, pinch, buttons, +/−) and viewing angle (drag). Remembered per ride. */
import * as THREE from "three";

const ZOOM_MIN = 0.55;
const ZOOM_MAX = 2.6;
const LIFT_MIN = -0.22;
const LIFT_MAX = 0.95;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class RideCam {
  zoom = 1;
  /** Turn around the rider, 0 = straight behind. */
  yaw = 0;
  /** Extra angle above the rider. */
  lift = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private attached = false;

  constructor(private readonly storageKey: string) {
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { zoom?: number; yaw?: number; lift?: number } | null;
      if (raw && Number.isFinite(raw.zoom)) this.zoom = clamp(raw.zoom!, ZOOM_MIN, ZOOM_MAX);
      if (raw && Number.isFinite(raw.yaw)) this.yaw = raw.yaw!;
      if (raw && Number.isFinite(raw.lift)) this.lift = clamp(raw.lift!, LIFT_MIN, LIFT_MAX);
    } catch {
      // defaults
    }
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("wheel", this.onWheel, { capture: true, passive: false });
    window.addEventListener("pointerdown", this.onDown, true);
    window.addEventListener("pointermove", this.onMove, true);
    window.addEventListener("pointerup", this.onUp, true);
    window.addEventListener("pointercancel", this.onUp, true);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener("wheel", this.onWheel, true);
    window.removeEventListener("pointerdown", this.onDown, true);
    window.removeEventListener("pointermove", this.onMove, true);
    window.removeEventListener("pointerup", this.onUp, true);
    window.removeEventListener("pointercancel", this.onUp, true);
    this.pointers.clear();
    this.save();
  }

  /** `factor` above 1 = further away. */
  zoomBy(factor: number): void {
    this.zoom = clamp(this.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    this.save();
  }

  reset(): void {
    this.zoom = 1;
    this.yaw = 0;
    this.lift = 0;
    this.save();
  }

  /** Move the default camera (`pos`, `look`) to where the player wants it, around `pivot`. */
  apply(pos: THREE.Vector3, look: THREE.Vector3, pivot: THREE.Vector3, floor: number): void {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    const turn = (v: THREE.Vector3): void => {
      const x = v.x - pivot.x;
      const z = v.z - pivot.z;
      v.x = pivot.x + x * c + z * s;
      v.z = pivot.z - x * s + z * c;
    };
    turn(pos);
    turn(look);
    const flat = Math.hypot(pos.x - pivot.x, pos.z - pivot.z);
    const up = pos.y - pivot.y;
    const far = Math.hypot(flat, up) * this.zoom;
    const angle = clamp(Math.atan2(up, flat) + this.lift, 0.04, 1.4);
    const k = (Math.cos(angle) * far) / Math.max(0.001, flat);
    pos.x = pivot.x + (pos.x - pivot.x) * k;
    pos.z = pivot.z + (pos.z - pivot.z) * k;
    pos.y = Math.max(floor, pivot.y + Math.sin(angle) * far);
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify({ zoom: this.zoom, yaw: this.yaw, lift: this.lift }));
    } catch {
      // storage full or blocked
    }
  }

  /** Only the 3D picture moves the camera, buttons and the stick keep their own touches. */
  private onScene(e: Event): boolean {
    return e.target instanceof HTMLCanvasElement;
  }

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.onScene(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.zoomBy(Math.exp(clamp(e.deltaY, -120, 120) * 0.0014));
  };

  private readonly onDown = (e: PointerEvent): void => {
    if (!this.onScene(e)) return;
    e.stopPropagation();
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.pinch = this.spread();
  };

  private readonly onMove = (e: PointerEvent): void => {
    const last = this.pointers.get(e.pointerId);
    if (!last) return;
    e.stopPropagation();
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last.x = e.clientX;
    last.y = e.clientY;
    if (this.pointers.size >= 2) {
      const now = this.spread();
      if (this.pinch > 10 && now > 10) this.zoom = clamp((this.zoom * this.pinch) / now, ZOOM_MIN, ZOOM_MAX);
      this.pinch = now;
      return;
    }
    this.yaw = Math.atan2(Math.sin(this.yaw - dx * 0.006), Math.cos(this.yaw - dx * 0.006));
    this.lift = clamp(this.lift + dy * 0.004, LIFT_MIN, LIFT_MAX);
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (!this.pointers.delete(e.pointerId)) return;
    this.pinch = this.spread();
    // Nearly straight behind: snap back, so the normal view is easy to find again
    if (Math.abs(this.yaw) < 0.12) this.yaw = 0;
    this.save();
  };

  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
