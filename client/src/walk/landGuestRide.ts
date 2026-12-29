/** Riding along with a friend: in their car or on the tube behind their snowmobile. The friend drives, here is only the look around. */
import * as THREE from "three";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { RideViews } from "./rideViews.ts";
import type { LandKind } from "./landPhysics.ts";

export interface GuestSeat {
  /** Where the own figure sits right now, and which way it looks. */
  at: THREE.Vector3;
  yaw: number;
  figure: THREE.Object3D;
  /** The vehicle. */
  host: THREE.Vector3;
  kind: LandKind;
  speed: number;
  name: string;
}

type View = "hinten" | "seite" | "ich";

export class LandGuestRide {
  active = false;
  /** Id of the friend who drives. */
  host = "";
  readonly at = new THREE.Vector3();
  yaw = 0;
  private camera: THREE.PerspectiveCamera | null = null;
  private onStop: ((why: string) => void) | null = null;
  private hud: HTMLDivElement | null = null;
  private readonly views = new RideViews<View>("cityline-guest-cam", [
    { id: "hinten", name: "Hinten" },
    { id: "seite", name: "Von der Seite" },
    { id: "ich", name: "Erste Person" },
  ]);
  private camYaw = 0;
  private cut = true;
  private lost = 0;
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();

  begin(host: string, name: string, camera: THREE.PerspectiveCamera, onStop: (why: string) => void): void {
    this.stop();
    Object.assign(this, { active: true, host, camera, onStop, cut: true, lost: 0 });
    document.body.classList.add("skate-mode", "land-mode");
    const hud = document.createElement("div");
    hud.className = "skate-hud";
    hud.innerHTML = `
      <div class="sk-top">
        <div class="sk-card"><b data-r="speed">0</b><span>km/h</span><span class="sk-best" data-r="name"></span></div>
        <div class="sk-actions">
          <button type="button" class="sk-btn" data-a="cam">${rideButtonInner("camera", `Kamera: ${this.views.name}`)}</button>
          <button type="button" class="sk-btn sk-exit" data-a="exit" aria-label="Aussteigen">${rideButtonInner("exit", "Aussteigen")}</button>
        </div>
      </div>
      <div class="sk-keys"><span>Mit der Maus umsehen</span><span><kbd>C</kbd> Kamera</span><span><kbd>Esc</kbd> aussteigen</span></div>`;
    hud.querySelector('[data-r="name"]')!.textContent = `mit ${name}`;
    hud.querySelector('[data-a="cam"]')!.addEventListener("click", () => this.nextView());
    hud.querySelector('[data-a="exit"]')!.addEventListener("click", () => this.leave(""));
    document.body.append(hud);
    this.hud = hud;
    this.views.attach();
    window.addEventListener("keydown", this.onKey);
  }

  /** Ends without a word to anyone. */
  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.views.detach();
    window.removeEventListener("keydown", this.onKey);
    document.body.classList.remove("skate-mode", "land-mode");
    this.hud?.remove();
    this.hud = null;
    this.host = "";
  }

  private leave(why: string): void {
    const done = this.onStop;
    this.stop();
    done?.(why);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey) return;
    if (e.code !== "KeyC" && e.code !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === "KeyC") this.nextView();
    else this.leave("");
  };

  private nextView(): void {
    this.views.pick();
    this.cut = true;
    setRideButton(this.hud?.querySelector<HTMLElement>('[data-a="cam"]') ?? null, `Kamera: ${this.views.name}`);
  }

  /** After the friends were drawn. */
  step(dt: number, seat: GuestSeat | null, groundAt: (x: number, z: number) => number): void {
    if (!this.active) return;
    if (!seat) {
      // By the clock: also right when the picture stutters
      this.lost ||= performance.now();
      if (performance.now() - this.lost > 1500) this.leave("Die Fahrt ist zu Ende");
      return;
    }
    this.lost = 0;
    this.at.copy(seat.at);
    this.yaw = seat.yaw;
    const speed = this.hud!.querySelector('[data-r="speed"]')!;
    const text = String(Math.round(seat.speed * 3.6));
    if (speed.textContent !== text) speed.textContent = text;
    const camera = this.camera!;
    const cam = this.views.cam;
    const { cut } = this;
    this.cut = false;
    const turn = Math.atan2(Math.sin(seat.yaw - this.camYaw), Math.cos(seat.yaw - this.camYaw));
    this.camYaw = cut ? seat.yaw : this.camYaw + turn * (1 - Math.exp(-3.4 * dt));
    if (this.views.id === "ich") {
      seat.figure.visible = false;
      camera.position.set(seat.at.x, seat.at.y + 1.1, seat.at.z);
      const dir = seat.yaw - cam.yaw;
      const tilt = Math.max(-1.2, Math.min(1.1, -0.1 + cam.lift));
      camera.lookAt(camera.position.x + Math.sin(dir) * Math.cos(tilt), camera.position.y + Math.sin(tilt), camera.position.z + Math.cos(dir) * Math.cos(tilt));
      this.zoom(camera, Math.min(100, 72 * cam.zoom));
      return;
    }
    seat.figure.visible = true;
    const beside = this.views.id === "seite";
    const pulled = seat.kind === "sled";
    const wide = 1 + Math.max(0, Math.min(0.45, (1.1 - camera.aspect) * 0.7));
    const dir = this.camYaw + (beside ? 1.9 : 0);
    const [fx, fz] = [Math.sin(dir), Math.cos(dir)];
    // On the tube one looks past the own figure to the snowmobile
    this.pivot.set(seat.at.x, seat.at.y + 0.9, seat.at.z);
    if (!pulled) this.pivot.set(seat.host.x, seat.host.y + 1, seat.host.z);
    const far = (beside ? 6 : pulled ? 5.5 : 7.6) * wide;
    this.pos.set(this.pivot.x - fx * far, this.pivot.y + (beside ? 1.2 : 2.2), this.pivot.z - fz * far);
    const ahead = beside ? 0.5 : 2.4;
    this.look.set(this.pivot.x + Math.sin(this.camYaw) * ahead, this.pivot.y, this.pivot.z + Math.cos(this.camYaw) * ahead);
    cam.apply(this.pos, this.look, this.pivot, groundAt(this.pos.x, this.pos.z) + 0.6);
    camera.position.copy(this.pos);
    camera.lookAt(this.look);
    this.zoom(camera, 56 + Math.min(10, seat.speed * 0.5));
  }

  private zoom(camera: THREE.PerspectiveCamera, fov: number): void {
    if (Math.abs(camera.fov - fov) < 0.01) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}
