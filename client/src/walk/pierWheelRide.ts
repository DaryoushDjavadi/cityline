/**
 * First-person & panorama ride on the Santa Monica-style Pier Ferris wheel.
 * Board on foot from the pier deck, look around 360 deg over the waves and city, and exit back onto the pier.
 */
import type { PierWheel } from "../../../shared/src/index.ts";

export interface PierWheelRideHost {
  canvas: () => HTMLCanvasElement;
  gondolaPos: (wheel: PierWheel, index: number) => { x: number; y: number; z: number };
  pose: (x: number, y: number, z: number, yaw: number, pitch: number, fov?: number) => void;
  onExit: (x: number, z: number, yaw: number) => void;
}

export class PierWheelRide {
  active = false;
  private wheel: PierWheel | null = null;
  private gondolaIndex = 0;
  private yaw = 0;
  private pitch = -0.08;
  private panorama = false;
  private dragging = false;
  private dragId = -1;
  private lastX = 0;
  private lastY = 0;
  private keys = new Set<string>();
  private hud: HTMLElement | null = null;
  private cleanups: (() => void)[] = [];

  constructor(private readonly host: PierWheelRideHost) {}

  start(wheel: PierWheel, initialYaw?: number): void {
    this.stop(false);
    this.active = true;
    this.wheel = wheel;
    this.gondolaIndex = 0;
    this.yaw = initialYaw ?? wheel.yaw;
    this.pitch = -0.08;
    this.panorama = false;
    this.mountHud();
    this.bindInput();
    this.step(0);
  }

  step(dt: number): void {
    if (!this.active || !this.wheel) return;
    const cdt = Math.min(0.1, Math.max(0, dt));
    const turn = (this.keys.has("ArrowLeft") || this.keys.has("KeyA") ? 1 : 0) - (this.keys.has("ArrowRight") || this.keys.has("KeyD") ? 1 : 0);
    const tilt = (this.keys.has("ArrowUp") || this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("ArrowDown") || this.keys.has("KeyS") ? 1 : 0);
    this.yaw += turn * 1.45 * cdt;
    this.pitch = Math.max(-0.85, Math.min(0.75, this.pitch + tilt * 1.1 * cdt));

    const pos = this.host.gondolaPos(this.wheel, this.gondolaIndex);
    if (this.panorama) {
      const dist = 11.5;
      const cx = pos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * dist;
      const cy = Math.max(this.wheel.deckY + 2, pos.y - Math.sin(this.pitch) * dist + 2.5);
      const cz = pos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * dist;
      const lookYaw = Math.atan2(cx - pos.x, cz - pos.z);
      const lookPitch = Math.atan2(pos.y - cy, Math.hypot(cx - pos.x, cz - pos.z));
      this.host.pose(cx, cy, cz, lookYaw, lookPitch, 62);
    } else {
      this.host.pose(pos.x, pos.y, pos.z, this.yaw, this.pitch, 74);
    }
  }

  stop(returnToPier = true): void {
    if (!this.active) return;
    const wheel = this.wheel;
    this.active = false;
    this.wheel = null;
    this.dragging = false;
    this.dragId = -1;
    this.keys.clear();
    for (const off of this.cleanups) off();
    this.cleanups = [];
    this.hud?.remove();
    this.hud = null;
    if (returnToPier && wheel) {
      this.host.onExit(wheel.exitX, wheel.exitZ, wheel.yaw + Math.PI);
    }
  }

  private mountHud(): void {
    const bar = document.createElement("div");
    bar.id = "pier-wheel-hud";
    bar.style.cssText = "position:fixed;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:42;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;background:rgba(42,35,44,0.88);color:#faf6ee;font:600 13px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,0.32);max-width:calc(100vw - 24px);";
    const title = document.createElement("span");
    title.textContent = "Riesenrad · Umsehen durch Ziehen";
    title.style.cssText = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0.92;padding:0 4px;";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.textContent = "Panorama";
    viewBtn.style.cssText = "border:0;border-radius:999px;padding:7px 12px;background:#2f9c9c;color:#faf6ee;font:600 13px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;";
    viewBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.panorama = !this.panorama;
      viewBtn.textContent = this.panorama ? "Gondel" : "Panorama";
    });

    const exitBtn = document.createElement("button");
    exitBtn.type = "button";
    exitBtn.textContent = "Aussteigen";
    exitBtn.style.cssText = "border:0;border-radius:999px;padding:7px 13px;background:#d9482c;color:#faf6ee;font:700 13px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap;";
    exitBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.stop(true);
    });

    bar.append(title, viewBtn, exitBtn);
    document.body.append(bar);
    this.hud = bar;
  }

  private bindInput(): void {
    const canvas = this.host.canvas();
    const onDown = (e: PointerEvent) => {
      if (!this.active) return;
      this.dragging = true;
      this.dragId = e.pointerId;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!this.active || !this.dragging || e.pointerId !== this.dragId) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.yaw -= dx * 0.0055;
      this.pitch = Math.max(-0.85, Math.min(0.75, this.pitch - dy * 0.0045));
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === this.dragId) {
        this.dragging = false;
        this.dragId = -1;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (!this.active) return;
      if (e.code === "Escape") {
        e.preventDefault();
        this.stop(true);
        return;
      }
      this.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);

    canvas.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    this.cleanups.push(
      () => canvas.removeEventListener("pointerdown", onDown),
      () => window.removeEventListener("pointermove", onMove),
      () => window.removeEventListener("pointerup", onUp),
      () => window.removeEventListener("pointercancel", onUp),
      () => window.removeEventListener("keydown", onKeyDown),
      () => window.removeEventListener("keyup", onKeyUp),
    );
  }
}
