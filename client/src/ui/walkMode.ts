/**
 * First-person walk mode ("Zu Fuß"), shared by the city and the Erlebnispark: eye-height camera,
 * WASD + mouse look (pointer lock) on the desktop, a virtual joystick + drag-to-look on touch. The host
 * (city or park) says what is solid, how high the ground is, where to put the camera and what a click
 * does (inspect, place a tile, open a panel). Canvas look/move stay owned by walk mode; the build menu
 * stays usable as normal DOM. Tool hotkeys pass through. Escape frees the mouse, a second one or the HUD button leaves.
 */
import { stickSize } from "./stickLook.ts";
import { GESTURES, GESTURE_TAG, type GestureId } from "../walk/gestures.ts";
import { glide } from "../walk/glide.ts";
import { keepTouch } from "../walk/padStick.ts";
import { Vector3, type Camera, type Object3D } from "three";
import { wallet } from "../game/wallet.ts";
import { playSfx, playSound, type Sound } from "../audio/sfx.ts";
import { EyeCam, eyeStrength } from "../walk/eyeCam.ts";
import { PadStick } from "../walk/padStick.ts";
import { Parkour, type ParkourInput, type ParkourTrick, type ParkourWorld } from "../walk/parkour.ts";
import { lookSens } from "../game/devPrefs.ts";
import { WalkBody, WALK_CAM_MAX, WALK_CAM_MIN } from "../walk/walkBody.ts";
import type { AvatarConfig } from "./avatarConfig.ts";
import type { Seat } from "../walk/homeSeats.ts";

export interface WalkHost {
  /** Eye height above the ground and walking speed in world units per second. */
  eye: number;
  speed: number;
  canvas(): HTMLCanvasElement | null;
  /** True where a person (circle) cannot stand. */
  blocked(x: number, z: number): boolean;
  groundY(x: number, z: number): number;
  /** How a step sounds here. */
  footing?(x: number, z: number): Sound;
  /** Put the camera there (yaw 0 looks along −z; positive pitch looks up). */
  pose(x: number, y: number, z: number, yaw: number, pitch: number): void;
  /** Jumping, climbing and tricks; without it there is only walking. */
  parkour?: ParkourWorld;
  camera?(): Camera;
  /** Tricks landed: people around may cheer. */
  onShow?(x: number, z: number): void;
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
  onCallSkateboard?: () => void;
  /** Phase 1 Hunting ("Jagen"): toggle rifle, fire, scope, sneak inside WalkMode. */
  onToggleHunt?: () => void;
  onHuntFire?: () => void;
  onHuntScope?: () => void;
  onHuntSneak?: () => void;
  onHuntLure?: () => void;
  onHuntWeaponSlot?: (slot: number) => void;
  onHuntDog?: () => void;
  onHuntStand?: () => boolean;
  /** Third person: where the own figure stands and how it looks. Without it there is only the view through the eyes. */
  body?(): { parent: Object3D; avatar: AvatarConfig } | null;
  /** Stairs: takes over the way while one is on them (feet at y), null = walk on as usual. */
  rail?(dt: number, at: { x: number; z: number; yaw: number }, go: { x: number; z: number; run: boolean }): { x: number; y: number; z: number; yaw: number; moving: boolean } | null;
  /** Highest place for the camera behind the figure, below the ceiling of a room. */
  roof?(x: number, z: number): number;
  /** What stands in the way of the camera behind the figure (default: `blocked`). */
  solid?(x: number, z: number, y: number): boolean;
  /** Waving, dancing and so on. */
  gestures?: boolean;
  /** Got up from a seat. */
  onRise?(): void;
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

/** The game itself let go of the mouse: a card was opened. */
let byGame = false;
if (typeof document !== "undefined" && typeof document.exitPointerLock === "function") {
  const release = document.exitPointerLock.bind(document);
  document.exitPointerLock = () => {
    if (document.pointerLockElement) byGame = true;
    release();
  };
}

const pic = (path: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const WALK_ICONS = {
  skate: pic('<path d="M2.500 9c1.500 2.500 3 3 5 3h9c2 0 3.500-.500 5-3"/><circle cx="7.500" cy="16" r="2"/><circle cx="16.500" cy="16" r="2"/>'),
  car: pic('<path d="M3 16v-4l2.500-1 2-4h8l3 4 2.500 1v4h-2.500M9.500 16h5M3 16h1.500"/><circle cx="7" cy="16.500" r="2"/><circle cx="17" cy="16.500" r="2"/><path d="M6 11h12"/>'),
  hand: pic('<path d="M8 13V6.500a1.500 1.500 0 0 1 3 0V11 5a1.500 1.500 0 0 1 3 0v6-4.500a1.500 1.500 0 0 1 3 0V14c0 4-2 6.500-5.500 6.500-3 0-4.500-1.500-6-4.500l-1.700-3a1.500 1.500 0 0 1 2.500-1.500L8 13"/>'),
  eye: pic('<path d="M2.500 12c2.500-4.500 5.700-6.500 9.500-6.500s7 2 9.500 6.500c-2.500 4.500-5.700 6.500-9.500 6.500S5 16.500 2.500 12Z"/><circle cx="12" cy="12" r="3"/>'),
  close: pic('<path d="M6 6l12 12M18 6 6 18"/>'),
  can: pic('<path d="M7 10.500c0-2 1.500-3 3-3h2c1.500 0 3 1 3 3V21H7Z"/><path d="M9.500 7.500V4.500h3v3M7 14h8M17.500 4.500h.01M20.500 3h.01M20.500 6h.01"/>'),
  hunt: pic('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5"/>'),
} as const;
/** On foot in the city: small round buttons like above the city. */
const WALK_BAR = [
  ["walk-hunt-btn", "hunt", "Jagen (Gewehr)", "J"], ["walk-skate-btn", "skate", "Skateboard", "K"], ["walk-pitbike-btn", "car", "Fahrzeuge und Bagger", "F"], ["walk-gesture-btn", "hand", "Gesten", "G"], ["walk-cam-btn", "eye", "Ansicht wechseln", "V"], ["walk-exit", "close", "Zu Fuß beenden", ""],
] as const;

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
  /** When the player got the mouse back with Esc: that same press must not end the walk as well. */
  private freedAt = -1e9;
  private canvas: HTMLCanvasElement | null = null;
  /** Default 3P so the first walk is not a pale first-person fog; stored "1p" stays 1P. */
  private third = localStorage.getItem(CAM_KEY) !== "1p";
  private camBack = 4.2;
  private body: WalkBody | null = null;
  private boardCarry = false;
  private readonly parkour: Parkour | null;
  private readonly eyes = new EyeCam();
  private readonly middle = new Vector3();
  private readonly tricks: PadStick | null = null;
  /** The trick stick has to come back before the next flick counts. */
  private flicked = false;
  private crouched = false;
  private tapAt = 0;
  private sayLeft = 0;
  private readonly camBtn: HTMLElement | null;
  readonly hud: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly stick: HTMLElement;
  private readonly note: HTMLElement;
  private readonly offerBtn: HTMLElement | null;
  private readonly listeners: { target: EventTarget; type: string; fn: (event: any) => void; options: AddEventListenerOptions }[] = [];

  constructor(private readonly host: WalkHost, where: "city" | "park" | "dive" | "hall" | "tank" | "home" | "voyage") {
    this.hud = document.createElement("div");
    this.hud.id = `walk-hud-${where}`;
    this.hud.className = "walk-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = `
      ${where === "city" || where === "home" ? '<div class="walk-bar" role="group" aria-label="Zu Fuß"></div>' : ""}
      <button type="button" class="walk-exit" aria-label="${host.exitLabel ?? "Zu Fuß beenden"}"><b>${host.swim ? "↑" : "×"}</b><span>${host.exitLabel ?? "Beenden"}</span></button>
      ${host.onCallPitbike ? '<button type="button" class="walk-pitbike-btn" aria-label="Fahrzeug rufen">Fahrzeuge</button>' : ""}
      ${host.onToggleHunt ? '<button type="button" class="walk-hunt-btn" aria-pressed="false">Jagen</button>' : ""}
      ${host.onCallSkateboard ? '<button type="button" class="walk-skate-btn">Skateboard</button>' : ""}
      ${host.body ? '<button type="button" class="walk-cam-btn" title="Ansicht wechseln (V)"></button>' : ""}
      ${host.onOffer ? `<button type="button" class="walk-offer" hidden><kbd>E</kbd>${WALK_ICONS.can}<span></span></button>` : ""}
      <p class="walk-note" role="status"></p>
      <i class="walk-cross" aria-hidden="true"></i>
      <div class="walk-stick" aria-label="${host.swim ? "Schwimmen" : "Laufen"}"><i class="walk-knob"></i></div>
      ${host.parkour ? `<div class="pk-combo" hidden><b></b><span></span></div>
      <div class="sk-stick sk-tricks walk-tricks" aria-label="Springen und Tricks"><i></i><span class="t">Sprung</span></div>` : ""}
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
    this.hud.querySelector(".walk-hunt-btn")?.addEventListener("click", () => host.onToggleHunt?.());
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
    this.parkour = host.parkour ? new Parkour(host.parkour) : null;
    const pad = this.hud.querySelector<HTMLElement>(".walk-tricks");
    if (pad) {
      this.tricks = new PadStick(pad, () => this.flick());
      pad.addEventListener("pointerdown", () => (this.tapAt = performance.now()));
      pad.addEventListener("pointerup", () => {
        if (!this.flicked && !this.crouched && performance.now() - this.tapAt < 260) this.hop(0.25);
        this.flicked = this.crouched = false;
      });
    }
    if (host.gestures) {
      const open = document.createElement("button");
      open.type = "button";
      open.className = "walk-gesture-btn";
      open.title = "Geste (G)";
      open.textContent = "Geste";
      const bar = document.createElement("div");
      bar.className = "walk-gestures";
      bar.hidden = true;
      bar.innerHTML = GESTURES.map((entry, i) => `<button type="button" data-gesture="${entry.id}"><kbd>${i + 1}</kbd>${entry.name}</button>`).join("");
      for (const el of [open, bar]) el.addEventListener("pointerdown", (event) => event.stopPropagation());
      open.addEventListener("click", () => {
        open.blur();
        bar.hidden = !bar.hidden;
      });
      bar.addEventListener("click", (event) => {
        const id = (event.target as HTMLElement).closest("button")?.dataset.gesture;
        if (id) this.gesture(id as GestureId);
      });
      this.hud.append(open, bar);
      this.gestureBar = bar;
    }
    const row = this.hud.querySelector(".walk-bar");
    if (row) for (const [name, icon, label, key] of WALK_BAR) {
      const button = this.hud.querySelector<HTMLElement>(`.${name}`);
      if (!button) continue;
      button.innerHTML = WALK_ICONS[icon] + (key ? `<kbd aria-hidden="true">${key}</kbd>` : "");
      button.title = key ? `${label} (${key})` : label;
      button.setAttribute("aria-label", label);
      row.append(button);
    }
    document.body.append(this.hud);
  }

  /** Which way the figure looks for the others (0 = +z). */
  setCarryBoard(on: boolean): void {
    this.boardCarry = on;
    if (on && !this.third && this.active) {
      this.lent = true;
      this.third = true;
      this.syncView();
    } else if (!on && this.lent) {
      this.lent = false;
      this.third = false;
      this.syncView();
    } else if (this.body) {
      this.body.carryBoard = on;
    }
  }
  get carryingBoard(): boolean {
    return this.boardCarry;
  }

  private huntOn = false;
  private huntScoped = false;
  private huntSneak = false;
  private huntScopeSens = 0.42;
  private kick = 0;
  private lastSpeed = 0;

  /** Current horizontal movement speed (m/s) for wildlife hearing checks. */
  get currentSpeed(): number {
    return this.lastSpeed;
  }

  /** Sync hunting rifle / scope / sneak visual & control state. */
  setHuntingState(state: { active: boolean; scoped: boolean; sneaking: boolean; scopeSens?: number }): void {
    this.huntOn = state.active;
    this.huntScoped = state.active && state.scoped;
    this.huntSneak = state.active && state.sneaking;
    this.huntScopeSens = state.scopeSens ?? 0.42;
    const huntBtn = this.hud.querySelector<HTMLElement>(".walk-hunt-btn");
    if (huntBtn) {
      huntBtn.setAttribute("aria-pressed", String(this.huntOn));
      huntBtn.classList.toggle("active", this.huntOn);
    }
    const tricksEl = this.hud.querySelector<HTMLElement>(".walk-tricks");
    if (tricksEl) tricksEl.hidden = this.huntOn;
    const crossEl = this.hud.querySelector<HTMLElement>(".walk-cross");
    if (crossEl) crossEl.hidden = this.huntOn;
    if (this.body) {
      this.body.carryRifle = this.huntOn;
      this.body.scoped = this.huntScoped;
      this.body.sneaking = this.huntSneak;
    }
  }

  /** The gun kicks: the view jumps up and comes back down. */
  recoil(strength: number): void {
    this.kick = Math.min(0.06, this.kick + 0.03 * strength);
    if (this.body) this.body.kick = 1;
  }

  /** Where the barrel ends, or null when the own figure is not shown. */
  muzzle(out: Vector3): Vector3 | null {
    return this.body && !this.huntScoped ? this.body.muzzle(out) : null;
  }

  /** A finger on the aiming stick moved by this many pixels: the same way as on the picture itself. */
  dragLook(dx: number, dy: number): void {
    this.look(dx, dy, LOOK_TOUCH);
  }

  /** Smooth aim delta from touch aim stick (radians). */
  nudgeLook(dYaw: number, dPitch: number): void {
    this.yaw -= dYaw;
    this.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, this.pitch - dPitch));
  }
  get facing(): number {
    if (this.seat) return this.seat.yaw;
    return this.body?.facing ?? this.yaw + Math.PI;
  }

  /** On a roof or a wall, out of the way of everybody below. */
  get high(): boolean {
    return this.parkour?.high ?? false;
  }

  private doing: GestureId | null = null;
  private doingTime = 0;
  private lent = false;
  /** Sits or lies there until it wants to walk. */
  seat: Seat | null = null;
  private seatTime = 0;

  sit(seat: Seat): void {
    this.gesture(null);
    this.seat = seat;
    this.seatTime = 0;
    this.doing = seat.pose;
    this.doingTime = 0;
    this.x = seat.x;
    this.z = seat.z;
    this.yaw = seat.yaw - Math.PI;
    this.pitch = seat.pose === "chair" ? -0.05 : 0.12;
    if (this.gestureBar) this.gestureBar.hidden = true;
  }

  rise(): void {
    if (!this.seat) return;
    this.seat = null;
    if (this.body) this.body.head = 1.8;
    this.gesture(null);
    const free = this.host.rescue?.(this.x, this.z);
    if (free) Object.assign(this, free);
    this.host.onRise?.();
  }

  private updateSeat(dt: number, seat: Seat): void {
    this.seatTime += dt;
    this.doingTime += dt;
    const { x, z } = this.input();
    if (this.seatTime > 0.5 && Math.hypot(x, z) > 0.3) return this.rise();
    this.yaw += ((this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("ArrowRight") ? 1 : 0)) * dt * 1.8;
    // Down onto it instead of there at once
    const k = 1 - Math.exp(-dt * 9);
    if (this.body) {
      this.y = seat.y + this.host.eye;
      this.body.facing = seat.yaw;
      this.body.head = seat.pose === "chair" ? 1.75 : 0.95;
      this.body.gesture = { id: seat.pose, time: this.doingTime };
      this.body.update(dt, seat.x, seat.y, seat.z, this.yaw, this.pitch, this.camBack, this.host.solid ?? this.host.blocked, this.host.groundY);
      const eye = this.body.eye;
      return this.host.pose(eye.x, Math.max(eye.y, 0.7), eye.z, this.yaw, this.pitch);
    }
    this.y += (seat.eye.y - this.y) * k;
    this.host.pose(seat.eye.x, this.y, seat.eye.z, this.yaw, this.pitch);
  }
  private gestureBar: HTMLElement | null = null;

  /** What the others see of it. */
  get move(): { yaw: number; pitch: number; trick: string; airborne: boolean } {
    const p = this.parkour;
    if (!p || p.mode === "ground") return { yaw: this.facing, pitch: 0, trick: this.doing ? GESTURE_TAG + this.doing : "", airborne: false };
    return { yaw: this.wayFacing() + p.spin, pitch: p.flip, trick: p.mode, airborne: p.mode === "air" };
  }

  private wayFacing(): number {
    const p = this.parkour!;
    if (p.mode === "climb" || p.mode === "hang" || p.mode === "mantle") return Math.atan2(p.face.x, p.face.z);
    return p.speed > 1 ? Math.atan2(p.vx, p.vz) : this.yaw + Math.PI;
  }

  private hop(power: number): void {
    const p = this.parkour;
    if (!p) return;
    const back = this.input().z;
    if ((p.mode === "climb" || p.mode === "hang") && back < -0.4) return p.letGo();
    if (p.jump(power) || p.mode !== "air") return;
    // In the open air the button turns a flip
    p.trick(back < -0.4 ? "back" : "front");
  }

  /** The right stick: down into the knees and up jumps high, in the air every direction is a trick. */
  private flick(): void {
    const { x, y } = this.tricks!;
    const p = this.parkour!;
    const r = Math.hypot(x, y);
    if (r < 0.4) this.flicked = false;
    if (y < -0.55 && p.mode !== "air") this.crouched = true;
    if (r < 0.72 || this.flicked) return;
    if (p.mode === "air" && p.time > 0.05) {
      this.flicked = true;
      const which: ParkourTrick = Math.abs(x) > Math.abs(y) ? (x < 0 ? "left" : "right") : y > 0 ? "front" : "back";
      if (which === "front" && p.jump()) return;
      p.trick(which);
    } else if (y > 0.6) {
      this.flicked = true;
      this.hop(this.crouched ? 1 : 0.55);
      this.crouched = false;
    }
  }

  /** Forwards (z) and sideways (x) as pressed. */
  private input(): { x: number; z: number } {
    return {
      z: (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) - (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0) - this.stickY,
      x: (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0) + this.stickX,
    };
  }

  /** The arm goes along the wall while spraying. */
  spray(on: boolean): void {
    if (on ? !this.doing : this.doing === "spray") this.gesture(on ? "spray" : null);
  }

  /** What the figure shows the others while it stands; walking on ends it. */
  gesture(id: GestureId | null): void {
    if (id && this.seat) return;
    if (id && this.parkour && this.parkour.mode !== "ground") return;
    this.doing = id;
    this.doingTime = 0;
    const want = id !== null;
    // Nobody sees the own arms from inside: look from behind as long as it lasts
    if (this.camBtn && want && id !== "spray" && id !== "throw" && !this.third) {
      this.lent = true;
      this.third = true;
      this.syncView();
    } else if (!want && this.lent) {
      this.lent = false;
      this.third = false;
      this.syncView();
    }
    if (this.gestureBar && want) this.gestureBar.hidden = true;
  }

  switchView(third = !this.third): void {
    this.lent = false;
    this.third = third;
    localStorage.setItem(CAM_KEY, third ? "3p" : "1p");
    this.syncView();
  }

  private syncView(): void {
    if (this.camBtn && !this.camBtn.closest(".walk-bar")) this.camBtn.textContent = this.third ? "1. Person" : "3. Person";
    this.body?.dispose();
    const own = this.third && this.active ? this.host.body?.() : null;
    this.body = own ? new WalkBody(own.parent, own.avatar, this.x, this.z, this.yaw) : null;
    if (this.body) {
      this.body.roof = this.host.roof ?? null;
      this.body.carryBoard = this.boardCarry;
      this.body.carryRifle = this.huntOn;
      this.body.scoped = this.huntScoped;
      this.body.sneaking = this.huntSneak;
    }
  }

  private moveStick(event: PointerEvent): void {
    const rect = this.stick.getBoundingClientRect();
    let dx = (event.clientX - (rect.left + rect.width / 2)) / stickSize();
    let dy = (event.clientY - (rect.top + rect.height / 2)) / stickSize();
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
  offer(text: string | null, kind = ""): void {
    if (!this.offerBtn) return;
    this.offerBtn.hidden = !text;
    this.offerBtn.dataset.kind = kind;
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
    this.parkour?.place(x, z);
    this.eyes.reset();
    this.syncView();
    this.keys.clear();
    this.looks.clear();
    this.stickX = this.stickY = 0;
    this.stickPointer = -1;
    this.hud.hidden = false;
    document.body.dataset.walk = "on";
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    this.say(coarse ? this.parkour ? "Links laufen, rechts springen und Tricks · an Kanten: nach vorn zieht hoch" : "Links laufen · rechts wischen · tippen baut oder wählt" : this.parkour ? "WASD laufen · Leertaste springt, in der Luft Salto, Q/E Schraube · an Kanten springen: hängen, W zieht hoch · Tab oder Esc: Maus frei" : "WASD laufen · Maus umsehen · V Ansicht · Klick baut/wählt · Tab oder Esc: Maus frei");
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
    this.seat = null;
    this.gesture(null);
    if (this.gestureBar) this.gestureBar.hidden = true;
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
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private onLockChange(): void {
    const now = document.pointerLockElement === this.canvas && !!this.canvas;
    const was = this.locked;
    this.locked = now;
    if (!now && was) {
      // Esc only gives the mouse back, for the buttons and the map; a second Esc ends the walk
      if (byGame) byGame = false;
      else this.free();
    }
  }

  private free(): void {
    this.freedAt = performance.now();
    this.keys.clear();
    this.say("Maus frei: Knöpfe anklicken · ins Bild klicken: weiter umsehen · Esc: beenden");
  }

  /** The mouse looks around again, after a card or wheel is closed. */
  relock(): void {
    if (this.active && !this.locked) this.lock();
  }

  // ------------------------------------------------------------ input

  private onKey(event: KeyboardEvent, down: boolean): void {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (down && event.code === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (performance.now() - this.freedAt < 350) return;
      if (this.host.escape?.()) return;
      if (this.locked) {
        this.releaseLock();
        this.free();
      } else this.exit();
      return;
    }
    if (event.code === "Tab" && !this.host.swim) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!down || event.repeat) return;
      if (this.locked) {
        this.releaseLock();
        this.free();
      } else this.lock();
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
    if (this.parkour && (event.code === "Space" || (this.parkour.mode === "air" && (event.code === "KeyQ" || event.code === "KeyE")))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!down) this.keys.delete(event.code);
      else if (!event.repeat) {
        this.keys.add(event.code);
        if (event.code === "Space") this.hop(0.45);
        else this.parkour.trick(event.code === "KeyQ" ? "left" : "right");
      }
      return;
    }
    if (down && this.gestureBar && !event.repeat && (event.code === "KeyG" || (!this.gestureBar.hidden && /^Digit[1-6]$/.test(event.code)))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === "KeyG") this.gestureBar.hidden = !this.gestureBar.hidden;
      else this.gesture(GESTURES[Number(event.code.slice(5)) - 1]!.id);
      return;
    }
    if (down && event.code === "KeyJ" && this.host.onToggleHunt && !event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.host.onToggleHunt();
      return;
    }
    if (down && this.huntOn && event.code === "KeyQ" && this.host.onHuntScope && !event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.host.onHuntScope();
      return;
    }
    if (down && this.huntOn && (event.code === "KeyC" || event.code === "ControlLeft") && this.host.onHuntSneak && !event.repeat) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.host.onHuntSneak();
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
    if (event.button === 2 && event.pointerType === "mouse" && this.huntOn) {
      event.preventDefault();
      this.host.onHuntScope?.();
      return;
    }
    if (event.button > 0 && event.pointerType === "mouse") return;
    if (this.huntOn && event.pointerType === "mouse") {
      // At once and while the mouse moves: whoever follows an animal never holds it still
      event.preventDefault();
      this.host.onHuntFire?.();
      if (this.locked) return;
      this.lock();
    }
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
    if (this.huntOn && look.type === "mouse") return; // The shot went off on the way down
    const opened = this.host.pick(x, y, this.locked);
    if (opened) this.releaseLock();
    else if (look.type === "mouse" && !this.locked) this.lock();
  }

  private look(dx: number, dy: number, k0: number): void {
    // 0.137: Dev-Menü "Zu-Fuß-Blick" sensitivity (finer when looking through rifle scope).
    const k = k0 * lookSens() * (this.huntScoped ? this.huntScopeSens : 1);
    this.yaw -= dx * k;
    this.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, this.pitch - dy * k));
  }

  /** Turns the view softly towards a place. */
  turnTo(x: number, z: number, pitch: number, dt: number): void {
    const k = 1 - Math.exp(-dt * 6);
    const way = Math.atan2(this.x - x, this.z - z) - this.yaw;
    this.yaw += Math.atan2(Math.sin(way), Math.cos(way)) * k;
    this.pitch += (pitch - this.pitch) * k;
  }

  /** One step on the stairs; false = not on any. */
  private onRail(dt: number): boolean {
    const want = this.input();
    const len = Math.max(1, Math.hypot(want.x, want.z));
    const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const run = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.stickY < -0.93;
    const at = this.host.rail!(dt, this, { x: (-sin * want.z + cos * want.x) / len, z: (-cos * want.z - sin * want.x) / len, run });
    if (!at) return false;
    this.stepGesture(dt);
    this.x = at.x;
    this.z = at.z;
    this.yaw = at.yaw;
    this.y = at.y + this.host.eye;
    if (at.moving) {
      this.bobPhase += dt * (run ? 11 : 8.2);
      this.footfall(run);
    }
    if (!this.body) {
      this.host.pose(this.x, this.y, this.z, this.yaw, this.pitch);
      return true;
    }
    this.body.update(dt, at.x, at.y, at.z, this.yaw, this.pitch, Math.min(this.camBack, 1.4), this.host.solid ?? this.host.blocked, () => at.y);
    const { eye } = this.body;
    this.host.pose(eye.x, eye.y, eye.z, this.yaw, this.pitch);
    return true;
  }

  // ------------------------------------------------------------ per frame

  update(dt: number): void {
    if (!this.active) return;
    if (this.seat) return this.updateSeat(dt, this.seat);
    if (this.host.rail && (!this.parkour || this.parkour.mode === "ground") && this.onRail(dt)) return;
    if (this.parkour) return this.updateParkour(dt, this.parkour);
    if (this.host.rescue && this.host.blocked(this.x, this.z)) {
      const free = this.host.rescue(this.x, this.z);
      if (free) {
        this.x = free.x;
        this.z = free.z;
      }
    }
    this.stepGesture(dt);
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
      this.footfall(run > 1);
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

  private steps = 0;
  private paidPoints = 0;

  /** Steps, jumps and time end it. */
  private stepGesture(dt: number): void {
    if (this.doing) {
      this.doingTime += dt;
      const { x, z } = this.input();
      const up = this.parkour !== null && this.parkour !== undefined && this.parkour.mode !== "ground";
      const limit = GESTURES.find((entry) => entry.id === this.doing)?.time ?? (this.doing === "throw" ? 0.6 : Infinity);
      if (up || Math.hypot(x, z) > 0.2 || this.doingTime > limit) this.gesture(null);
    }
    if (this.body) this.body.gesture = this.doing ? { id: this.doing, time: this.doingTime } : null;
  }

  /** One sound per foot. */
  private footfall(run: boolean): void {
    const count = Math.floor(this.bobPhase / Math.PI);
    if (count === this.steps) return;
    this.steps = count;
    const kind = this.host.footing?.(this.x, this.z);
    if (kind) playSound(kind, run ? 0.95 : 0.6, (count % 2) * 0.24 - 0.12);
  }

  private updateParkour(dt: number, p: Parkour): void {
    const { host } = this;
    // Somebody else put the walker elsewhere
    if (Math.hypot(this.x - p.x, this.z - p.z) > 0.01) p.place(this.x, this.z);
    if (p.stuck && host.rescue) {
      const free = host.rescue(p.x, p.z);
      if (free) p.place(free.x, free.z);
    }
    this.yaw += ((this.keys.has("ArrowLeft") ? 1 : 0) - (this.keys.has("ArrowRight") ? 1 : 0)) * dt * 1.8;
    this.stepGesture(dt);
    const want = this.input();
    const len = Math.max(1, Math.hypot(want.x, want.z));
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const hold = this.keys.has("Space") || (this.tricks?.y ?? 0) > 0.5;
    const sneakScale = this.huntSneak ? 0.46 : 1;
    const go: ParkourInput = {
      x: ((-sin * want.z + cos * want.x) / len) * sneakScale,
      z: ((-cos * want.z - sin * want.x) / len) * sneakScale,
      // On the phone the stick pushed all the way forward runs (disabled while sneaking)
      run: !this.huntSneak && (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.stickY < -0.93),
      hold: !this.huntOn && hold,
    };
    // Long falls end in slow motion
    const slow = p.mode === "crash" && p.hard && p.time < 0.7 ? 0.4 : 1;
    const before = p.mode;
    p.step(dt * slow, go);
    this.x = p.x;
    this.z = p.z;
    this.lastSpeed = p.speed;
    const goal = p.y + host.eye - (this.huntSneak ? 0.24 : 0);
    this.y = p.mode === "ground" && Math.abs(goal - this.y) < 1.2 ? this.y + (goal - this.y) * Math.min(1, dt * 14) : goal;
    this.tell(p, dt);
    const moving = p.mode === "ground" && p.speed > 0.4;
    if (moving) {
      this.bobPhase += dt * (go.run ? 11.5 : 8.2);
      this.footfall(go.run);
    }
    const strength = eyeStrength() === "ruhig" ? 0 : eyeStrength() === "sanft" ? 0.6 : 1;
    this.bobAmp += ((moving ? (go.run ? 0.085 : 0.045) * strength : 0) - this.bobAmp) * Math.min(1, dt * 10);
    this.kick = this.kick < 0.0004 ? 0 : this.kick * Math.exp(-dt * 11);
    const facing = this.wayFacing();
    if (this.body) {
      const move = p.mode === "ground" ? null : { mode: p.mode, flip: p.flip, spin: p.spin, time: p.time, vy: p.vy, side: p.side, quick: p.quick, facing };
      this.body.update(dt * slow, this.x, this.y - host.eye, this.z, this.yaw, this.pitch, this.camBack, host.roof && host.solid ? host.solid : (x, z, y) => p.solid(x, z, y), host.groundY, move);
      if (this.huntScoped) {
        host.pose(this.x, this.y, this.z, this.yaw, this.pitch + this.kick);
      } else {
        const eye = this.body.eye;
        host.pose(eye.x, eye.y, eye.z, this.yaw, this.pitch + this.kick);
      }
      return;
    }
    // Through the eyes: steps, breath of the run, and the whole turn of a flip
    host.pose(this.x + Math.cos(this.yaw) * Math.sin(this.bobPhase / 2) * this.bobAmp * 0.5, this.y + Math.abs(Math.sin(this.bobPhase / 2)) * this.bobAmp, this.z - Math.sin(this.yaw) * Math.sin(this.bobPhase / 2) * this.bobAmp * 0.5, this.yaw, this.pitch + this.kick);
    const camera = host.camera?.();
    if (!camera) return;
    const flip = p.mode === "roll" ? Math.min(1, p.time / 0.45) * Math.PI * 2 : p.mode === "crash" ? -Math.min(1, p.time / 0.2) * 1.1 : p.flip;
    if (before !== p.mode && p.mode === "ground") this.eyes.reset();
    this.middle.set(this.x, this.y - host.eye + (p.mode === "roll" || p.mode === "crash" ? 0.6 : 0.95), this.z);
    this.eyes.apply(camera, dt, this.middle, p.mode === "ground" ? this.yaw + Math.PI : facing, { turn: p.spin, flip, roll: p.mode === "wall" ? p.side * 0.24 : Math.sin(this.bobPhase / 2) * this.bobAmp * 0.12 });
  }

  /** Sounds and the line with the tricks. */
  private tell(p: Parkour, dt: number): void {
    const box = this.hud.querySelector<HTMLElement>(".pk-combo");
    for (const event of p.events.splice(0)) {
      if ((event.kind === "land" || event.kind === "roll") && p.points >= 300) {
        this.host.onShow?.(p.x, p.z);
        // The same combo goes on over several landings: only what is new
        if (p.points < this.paidPoints) this.paidPoints = 0;
        wallet.earn("trick", Math.min(25, Math.floor(p.points / 60)) - Math.min(25, Math.floor(this.paidPoints / 60)));
        this.paidPoints = p.points;
      }
      if (event.kind === "jump" || event.kind === "trick") playSfx("whoosh");
      else if (event.kind === "roll" || event.kind === "crash") playSfx("land");
      else if (event.kind === "splash") playSfx("splash");
      else if (event.kind === "beat") playSfx("click");
      if (box && event.kind === "trick") {
        box.hidden = false;
        box.classList.remove("lost");
        box.firstElementChild!.textContent = String(p.points * p.combo.length);
        box.lastElementChild!.textContent = p.combo.slice(-3).join(" + ");
        this.sayLeft = 2.4;
      }
      if (box && event.kind === "crash" && !box.hidden) box.classList.add("lost");
    }
    if (box && !box.hidden && (this.sayLeft -= dt) <= 0) box.hidden = true;
  }

  /** Move; if blocked, slide along the wall, whichever way it stands. */
  private slide(dx: number, dz: number): void {
    const at = glide(this.host.blocked, this, this.x + dx, this.z + dz);
    this.x = at.x;
    this.z = at.z;
  }

  private apply(): void {
    this.host.pose(this.x, this.y, this.z, this.yaw, this.pitch);
  }
}
