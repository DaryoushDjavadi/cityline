/**
 * First-person walk mode ("Zu Fuß"), shared by the city and the Erlebnispark: eye-height camera,
 * WASD + mouse look (pointer lock) on the desktop, a virtual joystick + drag-to-look on touch. The host
 * (city or park) says what is solid, how high the ground is, where to put the camera and what a click
 * does (inspect, place a tile, open a panel). Canvas look/move stay owned by walk mode; the build menu
 * stays usable as normal DOM. Tool hotkeys pass through. Escape or the HUD button leaves.
 */
import { keepTouch } from "../walk/padStick.ts";
import type { Object3D } from "three";
import { lookSens } from "../game/devPrefs.ts";
import { WalkBody, WALK_CAM_MAX, WALK_CAM_MIN } from "../walk/walkBody.ts";
import type { AvatarConfig } from "./avatarConfig.ts";

export interface WalkHost {
  /** Eye height above the ground and walking speed in world units per second. */
  eye: number;
  speed: number;
  canvas(): HTMLCanvasElement | null;
  /** True where a person (circle) cannot stand. */
  blocked(x: number, z: number): boolean;
  groundY(x: number, z: number): number;
  /** Put the camera there (yaw 0 looks along −z; positive pitch looks up). */
  pose(x: number, y: number, z: number, yaw: number, pitch: number): void;
  /** Something was built on top of the walker: the nearest free spot (null = stay). */
  rescue?(x: number, z: number): { x: number; z: number } | null;
  /** Click / tap (client px; centre of the view when the pointer is locked). True when it opened a panel (release pointer lock). */
  pick(clientX: number, clientY: number, locked: boolean): boolean;
  /** Escape while walking: true = host closed a panel; false = leave walk mode. */
  escape?(): boolean;
  /** Walk mode ended (button, Escape, or the host closed). */
  ended(): void;
  /** 0.139 Tauchen: swim in 3D between the floor and the surface (up/down keys and buttons). */
  swim?: { floor(x: number, z: number): number; ceiling: number };
  /** Label of the exit button (default "Beenden"). */
  exitLabel?: string;
  /** 0.203: Optional "Pitbike rufen" button in City Walk Mode. */
  onCallPitbike?: () => void;
  /** 0.205: Optional "Bagger rufen" button in City Walk Mode. */
  onCallExcavator?: () => void;
  onCallSkateboard?: () => void;
  /** Third person: where the own figure stands and how it looks. Without it there is only the view through the eyes. */
  body?(): { parent: Object3D; avatar: AvatarConfig } | null;
  /** What stands in the way of the camera behind the figure (default: `blocked`). */
  solid?(x: number, z: number): boolean;
  /** The button for the thing right in front was pressed (see `offer`). */
  onOffer?: () => void;
}

const LOOK_MOUSE = 0.0022;
const LOOK_TOUCH = 0.0042;
const PITCH_MAX = 1.25;
const STICK_R = 46;
const CAM_KEY = "cityline-walk-cam";
const WALK_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"]);
const SWIM_KEYS = new Set(["Space", "KeyE", "KeyQ", "KeyC"]);

export class WalkMode {
  active = false;
  x = 0;
  z = 0;
  y = 0;
  yaw = 0;
  pitch = 0;
  /** Stick deflection −1…1 (touch). */
  private stickX = 0;
  private stickY = 0;
  /** Subtle footstep stride phase & damped amplitude (disabled in swim & reduced motion). */
  private bobPhase = 0;
  private bobAmp = 0;
  private readonly keys = new Set<string>();
  private readonly looks = new Map<number, { x: number; y: number; sx: number; sy: number; t: number; moved: boolean; type: string }>();
  private stickPointer = -1;
  /** Up/down buttons (touch): +1 rise, −1 sink. */
  private vert = 0;
  private locked = false;
  private selfRelease = false;
  private canvas: HTMLCanvasElement | null = null;
  private third = localStorage.getItem(CAM_KEY) === "3p";
  private camBack = 4.2;
  private body: WalkBody | null = null;
  private readonly camBtn: HTMLElement | null;
  readonly hud: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly stick: HTMLElement;
  private readonly note: HTMLElement;
  private readonly offerBtn: HTMLElement | null;
  private readonly listeners: { target: EventTarget; type: string; fn: (event: any) => void; options: AddEventListenerOptions }[] = [];

  constructor(private readonly host: WalkHost, where: "city" | "park" | "dive" | "hall" | "tank") {
    this.hud = document.createElement("div");
    this.hud.id = `walk-hud-${where}`;
    this.hud.className = "walk-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = `
      <button type="button" class="walk-exit" aria-label="${host.exitLabel ?? "Zu Fuß beenden"}"><b>${host.swim ? "↑" : "×"}</b><span>${host.exitLabel ?? "Beenden"}</span></button>
      ${host.onCallPitbike ? '<button type="button" class="walk-pitbike-btn" aria-label="Pitbike rufen">Pitbike rufen</button>' : ""}
      ${host.onCallExcavator ? '<button type="button" class="walk-excavator-btn" aria-label="Bagger rufen">Bagger rufen</button>' : ""}
      ${host.onCallSkateboard ? '<button type="button" class="walk-skate-btn">Skateboard</button>' : ""}
      ${host.body ? '<button type="button" class="walk-cam-btn" title="Ansicht wechseln (V)"></button>' : ""}
      ${host.onOffer ? '<button type="button" class="walk-offer" hidden><kbd>E</kbd><span></span></button>' : ""}
      <p class="walk-note" role="status"></p>
      <i class="walk-cross" aria-hidden="true"></i>
      <div class="walk-stick" aria-label="${host.swim ? "Schwimmen" : "Laufen"}"><i class="walk-knob"></i></div>
      ${host.swim ? '<div class="walk-vert"><button type="button" class="walk-up" aria-label="Aufsteigen">▲</button><button type="button" class="walk-down" aria-label="Abtauchen">▼</button></div>' : ""}`;
    if (host.swim) this.hud.classList.add("swim");
    for (const [sel, dir] of [[".walk-up", 1], [".walk-down", -1]] as const) {
      const button = this.hud.querySelector(sel) as HTMLElement | null;
      if (!button) continue;
      button.addEventListener("pointerdown", (event) => {
        this.vert = dir;
        button.setPointerCapture(event.pointerId);
        event.preventDefault();
      });
      const stop = () => {
        if (this.vert === dir) this.vert = 0;
      };
      button.addEventListener("pointerup", stop);
      button.addEventListener("pointercancel", stop);
      button.addEventListener("lostpointercapture", stop);
    }
    this.knob = this.hud.querySelector(".walk-knob") as HTMLElement;
    this.stick = this.hud.querySelector(".walk-stick") as HTMLElement;
    this.note = this.hud.querySelector(".walk-note") as HTMLElement;
    this.hud.querySelector(".walk-exit")!.addEventListener("click", () => this.exit());
    this.offerBtn = this.hud.querySelector(".walk-offer");
    this.offerBtn?.addEventListener("click", () => host.onOffer?.());
    this.hud.querySelector(".walk-pitbike-btn")?.addEventListener("click", () => host.onCallPitbike?.());
    this.hud.querySelector(".walk-excavator-btn")?.addEventListener("click", () => host.onCallExcavator?.());
    this.hud.querySelector(".walk-skate-btn")?.addEventListener("click", () => host.onCallSkateboard?.());
    this.camBtn = this.hud.querySelector(".walk-cam-btn");
    this.camBtn?.addEventListener("click", () => this.switchView());
    // The joystick is plain DOM above the canvas.
    this.stick.addEventListener("pointerdown", (event) => {
      // A new finger always takes the stick: phones sometimes swallow the end of the old touch
      this.stickPointer = event.pointerId;
      this.stick.setPointerCapture(event.pointerId);
      this.hud.classList.add("touched");
      this.moveStick(event);
      event.preventDefault();
    });
    this.stick.addEventListener("pointermove", (event) => {
      if (event.pointerId === this.stickPointer) this.moveStick(event);
    });
    const release = (event: PointerEvent) => {
      if (event.pointerId !== this.stickPointer) return;
      this.stickPointer = -1;
      this.stickX = 0;
      this.stickY = 0;
      this.knob.style.transform = "";
    };
    this.stick.addEventListener("pointerup", release);
    this.stick.addEventListener("pointercancel", release);
    this.stick.addEventListener("lostpointercapture", release);
    keepTouch(this.stick);
    document.body.append(this.hud);
  }

  /** Which way the figure looks for the others (0 = +z). */
  get facing(): number {
    return this.body?.facing ?? this.yaw + Math.PI;
  }

  switchView(third = !this.third): void {
    this.third = third;
    localStorage.setItem(CAM_KEY, third ? "3p" : "1p");
    this.syncView();
  }

  private syncView(): void {
    if (this.camBtn) this.camBtn.textContent = this.third ? "1. Person" : "3. Person";
    this.body?.dispose();
    const own = this.third && this.active ? this.host.body?.() : null;
    this.body = own ? new WalkBody(own.parent, own.avatar, this.x, this.z, this.yaw) : null;
  }

  private moveStick(event: PointerEvent): void {
    const rect = this.stick.getBoundingClientRect();
    let dx = event.clientX - (rect.left + rect.width / 2);
    let dy = event.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) {
      dx = (dx / len) * STICK_R;
      dy = (dy / len) * STICK_R;
    }
    this.stickX = Math.abs(dx) < 5 ? 0 : dx / STICK_R;
    this.stickY = Math.abs(dy) < 5 ? 0 : dy / STICK_R;
    this.knob.style.transform = `translate(${dx.toFixed(0)}px, ${dy.toFixed(0)}px)`;
  }

  get pointerLocked(): boolean {
    return this.locked;
  }

  /** What can be done with the thing in front, null hides the button. */
  offer(text: string | null): void {
    if (!this.offerBtn) return;
    this.offerBtn.hidden = !text;
    const word = this.offerBtn.lastElementChild!;
    if (text && word.textContent !== text) word.textContent = text;
  }

  /** Short line under the exit button (what you can do right now). */
  say(text: string): void {
    if (this.note.textContent !== text) this.note.textContent = text;
  }

  enter(x: number, z: number, yaw: number): void {
    if (this.active) return;
    this.canvas = this.host.canvas();
    if (!this.canvas) return;
    this.active = true;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.pitch = -0.02;
    this.bobPhase = 0;
    this.bobAmp = 0;
    this.y = this.host.groundY(x, z) + this.host.eye;
    this.syncView();
    this.keys.clear();
    this.looks.clear();
    this.stickX = this.stickY = 0;
    this.stickPointer = -1;
    this.hud.hidden = false;
    document.body.dataset.walk = "on";
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.say(coarse ? "Links laufen · rechts wischen · tippen baut oder wählt" : "WASD laufen · Maus umsehen · V Ansicht · Klick baut/wählt · Esc beendet");
    const canvas = this.canvas;
    const swallow = (event: Event) => {
      event.stopImmediatePropagation();
    };
    this.on(window, "keydown", (event: KeyboardEvent) => this.onKey(event, true), { capture: true });
    this.on(window, "keyup", (event: KeyboardEvent) => this.onKey(event, false), { capture: true });
    this.on(window, "blur", () => this.keys.clear(), {});
    this.on(canvas, "pointerdown", (event: PointerEvent) => this.onDown(event), { capture: true });
    this.on(canvas, "pointermove", (event: PointerEvent) => this.onMove(event), { capture: true });
    this.on(window, "pointerup", (event: PointerEvent) => this.onUp(event), { capture: true });
    this.on(window, "pointercancel", (event: PointerEvent) => this.onUp(event, true), { capture: true });
    this.on(canvas, "wheel", (event: WheelEvent) => {
      event.preventDefault();
      swallow(event);
      this.camBack = Math.max(WALK_CAM_MIN, Math.min(WALK_CAM_MAX, this.camBack * (event.deltaY > 0 ? 1.12 : 0.89)));
    }, { capture: true, passive: false });
    this.on(canvas, "contextmenu", (event: Event) => { event.preventDefault(); swallow(event); }, { capture: true });
    this.on(document, "pointerlockchange", () => this.onLockChange(), {});
    this.lock();
    this.apply();
  }

  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.syncView();
    for (const l of this.listeners.splice(0)) l.target.removeEventListener(l.type, l.fn, l.options);
    this.releaseLock();
    this.keys.clear();
    this.looks.clear();
    this.vert = 0;
    this.hud.hidden = true;
    this.hud.classList.remove("touched");
    delete document.body.dataset.walk;
    this.host.ended();
  }

  private on(target: EventTarget, type: string, fn: (event: any) => void, options: AddEventListenerOptions): void {
    target.addEventListener(type, fn, options);
    this.listeners.push({ target, type, fn, options });
  }

  // ------------------------------------------------------------ pointer lock

  private lock(): void {
    const canvas = this.canvas;
    if (!canvas || window.matchMedia("(pointer: coarse)").matches) return;
    try {
      const result = (canvas.requestPointerLock as () => Promise<void> | void)();
      if (result && typeof (result as Promise<void>).catch === "function") (result as Promise<void>).catch(() => undefined);
    } catch {
      // Drag-to-look still works.
    }
  }

  /** Free the mouse (a panel opened) without leaving the walk. */
  releaseLock(): void {
    if (document.pointerLockElement) {
      this.selfRelease = true;
      document.exitPointerLock();
    }
  }

  private onLockChange(): void {
    const now = document.pointerLockElement === this.canvas && !!this.canvas;
    const was = this.locked;
    this.locked = now;
    if (!now && was) {
      if (this.selfRelease) this.selfRelease = false;
      else this.exit();
    }
  }

  // ------------------------------------------------------------ input

  private onKey(event: KeyboardEvent, down: boolean): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (down && event.code === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.host.escape?.()) return;
      this.exit();
      return;
    }
    if (WALK_KEYS.has(event.code) || (this.host.swim && SWIM_KEYS.has(event.code))) {
      // Keep movement here; do not let the city RTS camera steal WASD.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (down) this.keys.add(event.code);
      else this.keys.delete(event.code);
      return;
    }
    if (down && event.code === "KeyV" && this.camBtn && !event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.switchView();
      return;
    }
    if (down && event.code === "KeyE" && this.offerBtn && !this.offerBtn.hidden && !event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.host.onOffer?.();
      return;
    }
    // Tool hotkeys (1–6, R/T/Z…, L/P, …) fall through to the host.
  }

  private onDown(event: PointerEvent): void {
    event.stopImmediatePropagation();
    if (event.button > 0 && event.pointerType === "mouse") return;
    this.looks.set(event.pointerId, { x: event.clientX, y: event.clientY, sx: event.clientX, sy: event.clientY, t: performance.now(), moved: false, type: event.pointerType });
    try {
      this.canvas?.setPointerCapture(event.pointerId);
    } catch {
      // not capturable (synthetic)
    }
  }

  private onMove(event: PointerEvent): void {
    event.stopImmediatePropagation();
    if (this.locked && event.pointerType === "mouse") {
      this.look(event.movementX, event.movementY, LOOK_MOUSE);
      return;
    }
    const look = this.looks.get(event.pointerId);
    if (!look) return;
    const dx = event.clientX - look.x;
    const dy = event.clientY - look.y;
    look.x = event.clientX;
    look.y = event.clientY;
    if (Math.hypot(event.clientX - look.sx, event.clientY - look.sy) > 8) look.moved = true;
    if (look.moved) this.look(dx, dy, look.type === "mouse" ? LOOK_MOUSE * 1.3 : LOOK_TOUCH);
  }

  private onUp(event: PointerEvent, cancelled = false): void {
    const look = this.looks.get(event.pointerId);
    if (!look) return;
    event.stopImmediatePropagation();
    this.looks.delete(event.pointerId);
    if (cancelled || look.moved || performance.now() - look.t > 650) return;
    // A click or tap.
    let x = event.clientX;
    let y = event.clientY;
    if (this.locked) {
      const rect = this.canvas!.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    const opened = this.host.pick(x, y, this.locked);
    if (opened) this.releaseLock();
    else if (look.type === "mouse" && !this.locked) this.lock();
  }

  private look(dx: number, dy: number, k0: number): void {
    // 0.137: Dev-Menü "Zu-Fuß-Blick" sensitivity.
    const k = k0 * lookSens();
    this.yaw -= dx * k;
    this.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, this.pitch - dy * k));
  }

  // ------------------------------------------------------------ per frame

  update(dt: number): void {
    if (!this.active) return;
    if (this.host.rescue && this.host.blocked(this.x, this.z)) {
      const free = this.host.rescue(this.x, this.z);
      if (free) {
        this.x = free.x;
        this.z = free.z;
      }
    }
    const turn = (this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("ArrowRight") ? 1 : 0);
    this.yaw += turn * dt * 1.8;
    let fwd = (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - this.stickY;
    let side = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0) + this.stickX;
    const len = Math.hypot(fwd, side);
    if (len > 1) {
      fwd /= len;
      side /= len;
    }
    const swim = this.host.swim;
    if (swim) {
      // 0.139: forward follows the view (look down + forward = dive), plus explicit up/down.
      const run = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 1.7 : 1;
      const step = this.host.speed * run * dt;
      const up = (this.keys.has("Space") || this.keys.has("KeyE") ? 1 : 0) - (this.keys.has("KeyC") || this.keys.has("KeyQ") ? 1 : 0) + this.vert;
      const flat = Math.cos(this.pitch);
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dx = (-sin * fwd * flat + cos * side) * step;
      const dz = (-cos * fwd * flat - sin * side) * step;
      const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
      for (let k = 0; k < parts; k += 1) this.slide(dx / parts, dz / parts);
      this.y += (fwd * Math.sin(this.pitch) + Math.max(-1, Math.min(1, up)) * 0.85) * step;
      const lo = swim.floor(this.x, this.z) + 0.7;
      this.y = Math.min(swim.ceiling, Math.max(lo, this.y));
      this.apply();
      return;
    }
    const moving = len > 0.001;
    const run = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") ? 1.9 : 1;
    if (moving) {
      const step = this.host.speed * run * dt;
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      const dx = (-sin * fwd + cos * side) * step;
      const dz = (-cos * fwd - sin * side) * step;
      // Small sub-steps so a fast frame cannot jump through a thin fence.
      const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
      for (let k = 0; k < parts; k += 1) this.slide(dx / parts, dz / parts);
      this.bobPhase += dt * (run > 1 ? 11.5 : 8.2) * Math.min(1, len);
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const targetBob = moving && !reduced ? (run > 1 ? 0.058 : 0.038) * Math.min(1, len) : 0;
    this.bobAmp += (targetBob - this.bobAmp) * Math.min(1, dt * 10);
    const goal = this.host.groundY(this.x, this.z) + this.host.eye;
    this.y += (goal - this.y) * Math.min(1, dt * 12);
    if (this.body) {
      this.body.update(dt, this.x, this.y - this.host.eye, this.z, this.yaw, this.pitch, this.camBack, this.host.solid ?? this.host.blocked, this.host.groundY);
      const eye = this.body.eye;
      this.host.pose(eye.x, eye.y, eye.z, this.yaw, this.pitch);
      return;
    }
    const bobY = Math.sin(this.bobPhase) * this.bobAmp;
    this.host.pose(this.x, this.y + bobY, this.z, this.yaw, this.pitch);
  }

  /** Move; if blocked, slide along one axis. */
  private slide(dx: number, dz: number): void {
    if (!this.host.blocked(this.x + dx, this.z + dz)) {
      this.x += dx;
      this.z += dz;
    } else if (dx !== 0 && !this.host.blocked(this.x + dx, this.z)) this.x += dx;
    else if (dz !== 0 && !this.host.blocked(this.x, this.z + dz)) this.z += dz;
  }

  private apply(): void {
    this.host.pose(this.x, this.y, this.z, this.yaw, this.pitch);
  }
}
