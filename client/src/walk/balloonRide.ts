import * as THREE from "three";
import { CELL_SIZE, cityBlocked, cityGroundY, cityStart, cityStreetStart, WALK_EYE, type CityState } from "../../../shared/src/index.ts";
import { box, compose, cylPart as cyl, type Part } from "../render/models.ts";
import type { AmbientBalloonInfo } from "../render/ambient.ts";
import { lookSens } from "../game/devPrefs.ts";
import { playSfx, setAudioMode } from "../audio/sfx.ts";

export type BalloonRidePhase = "idle" | "riding" | "freefall" | "parachute";

export interface BalloonRideHost {
  canvas(): HTMLCanvasElement | null;
  pose(x: number, y: number, z: number, yaw: number, pitch: number, fovOverride?: number): void;
  setHiddenBalloon(index: number | null): void;
  onLandWalk(x: number, z: number, yaw: number): void;
  onExitToOrbit(): void;
  getAspect(): number;
}

const LOOK_TOUCH = 0.0042;
const LOOK_MOUSE = 0.0032;
const PITCH_MAX = 1.35;
const STICK_R = 46;
const MIN_CLEARANCE = 12;
const MIN_ALT = 16;
const MAX_ALT = 96;

const SVG_UP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const SVG_DOWN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>';
const SVG_CHUTE = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 16 0z"/><path d="M4 12l8 9 8-9"/><path d="M12 4v17"/></svg>';
const SVG_EXIT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>';

/** Build the First-Person wicker basket interior, 4 ropes, brass burner frame & overhead envelope dome. */
function buildBalloonRig(envelopeColor: number): {
  root: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
  mat: THREE.Material;
  flameMats: THREE.Material[];
} {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 });
  const wicker = 0x7b522c;
  const wickerDark = 0x5c3b1e;
  const rim = 0xd9b36c;
  const rope = 0x3b2c1e;
  const brass = 0xc99c48;
  const cream = 0xf6edd8;

  const parts: Part[] = [
    // Basket floor below camera eye (eye is at y=0)
    box(0, -1.26, 0, 1.32, 0.09, 1.32, wickerDark),
    // 4 woven wicker walls (low enough for unobstructed horizon view, cozy when looking down)
    box(0, -0.86, -0.63, 1.3, 0.76, 0.09, wicker),
    box(0, -0.86, 0.63, 1.3, 0.76, 0.09, wicker),
    box(-0.63, -0.86, 0, 0.09, 0.76, 1.24, wicker),
    box(0.63, -0.86, 0, 0.09, 0.76, 1.24, wicker),
    // Padded leather/brass top rail
    box(0, -0.46, -0.63, 1.38, 0.09, 0.13, rim),
    box(0, -0.46, 0.63, 1.38, 0.09, 0.13, rim),
    box(-0.63, -0.46, 0, 0.13, 0.09, 1.34, rim),
    box(0.63, -0.46, 0, 0.13, 0.09, 1.34, rim),
    // 4 corner ropes climbing up to burner frame
    cyl(-0.64, 0.56, -0.64, 0.026, 2.15, rope, { rx: -0.08, rz: -0.08 }),
    cyl(0.64, 0.56, -0.64, 0.026, 2.15, rope, { rx: -0.08, rz: 0.08 }),
    cyl(-0.64, 0.56, 0.64, 0.026, 2.15, rope, { rx: 0.08, rz: -0.08 }),
    cyl(0.64, 0.56, 0.64, 0.026, 2.15, rope, { rx: 0.08, rz: 0.08 }),
    // Overhead brass burner frame & twin nozzles
    box(0, 1.56, -0.66, 1.36, 0.06, 0.06, brass),
    box(0, 1.56, 0.66, 1.36, 0.06, 0.06, brass),
    box(-0.66, 1.56, 0, 0.06, 0.06, 1.36, brass),
    box(0.66, 1.56, 0, 0.06, 0.06, 1.36, brass),
    box(0, 1.56, 0, 0.42, 0.09, 0.42, 0x3b3530),
    cyl(-0.09, 1.66, 0, 0.065, 0.14, brass),
    cyl(0.09, 1.66, 0, 0.065, 0.14, brass),
  ];

  // Colorful striped balloon envelope throat & dome overhead (open at bottom so you look right into it!)
  const panels = 12;
  for (let i = 0; i < panels; i += 1) {
    const a = (i / panels) * Math.PI * 2;
    const col = i % 2 === 0 ? envelopeColor : cream;
    parts.push({
      shape: "box",
      x: Math.cos(a) * 1.45, y: 2.55, z: Math.sin(a) * 1.45,
      sx: 0.92, sy: 1.55, sz: 0.14,
      color: col, ry: -a + Math.PI / 2, rx: -0.44,
    });
    parts.push({
      shape: "box",
      x: Math.cos(a) * 2.55, y: 4.35, z: Math.sin(a) * 2.55,
      sx: 1.52, sy: 2.45, sz: 0.14,
      color: col, ry: -a + Math.PI / 2, rx: -0.1,
    });
    parts.push({
      shape: "box",
      x: Math.cos(a) * 1.85, y: 6.15, z: Math.sin(a) * 1.85,
      sx: 1.18, sy: 1.7, sz: 0.14,
      color: col, ry: -a + Math.PI / 2, rx: 0.56,
    });
  }
  parts.push(cyl(0, 4.35, 0, 2.72, 0.24, rim));
  parts.push(cyl(0, 6.85, 0, 0.95, 0.18, rim));

  const root = new THREE.Group();
  const bodyMesh = new THREE.Mesh(compose(parts), mat);
  root.add(bodyMesh);

  const outerMat = new THREE.MeshBasicMaterial({ color: 0xff7b1c, transparent: true, opacity: 0.88 });
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.96 });
  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 10), outerMat);
  flameOuter.position.set(0, 2.08, 0);
  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.62, 8), innerMat);
  flameInner.position.set(0, 1.96, 0);
  root.add(flameOuter, flameInner);

  return { root, flameOuter, flameInner, mat, flameMats: [outerMat, innerMat] };
}

/** Build the colorful Parkschild-striped 3D parachute canopy + suspension lines overhead. */
function buildParachuteRig(): { root: THREE.Group; mat: THREE.Material } {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02, side: THREE.DoubleSide });
  const palette = [0xc93b2b, 0xf6edd8, 0xd99b2e, 0xf6edd8, 0x285a44, 0xf6edd8, 0xc93b2b, 0xf6edd8, 0xd99b2e];
  const lineCol = 0x2d241b;
  const parts: Part[] = [];

  const segs = palette.length;
  for (let i = 0; i < segs; i += 1) {
    const t = (i / (segs - 1)) * 2 - 1;
    const ang = t * 0.88;
    const r = 3.15;
    const x = Math.sin(ang) * r;
    const y = 1.05 + Math.cos(ang) * r;
    parts.push({
      shape: "box", x, y, z: -0.15,
      sx: 0.78, sy: 0.14, sz: 1.95,
      color: palette[i]!, rz: -ang,
    });
  }

  const anchors: [number, number][] = [
    [-2.35, -0.8], [-2.35, 0.55],
    [-1.1, -0.85], [-1.1, 0.6],
    [1.1, -0.85], [1.1, 0.6],
    [2.35, -0.8], [2.35, 0.55],
  ];
  for (const [ax, az] of anchors) {
    const bx = ax < 0 ? -0.34 : 0.34;
    const bz = az < 0 ? -0.12 : 0.12;
    const topY = 1.05 + Math.cos(Math.asin(Math.max(-0.95, Math.min(0.95, ax / 3.15)))) * 3.15;
    const botY = 0.05;
    const dx = ax - bx;
    const dy = topY - botY;
    const dz = az - bz;
    const len = Math.hypot(dx, dy, dz);
    const rx = Math.atan2(dz, dy);
    const rz = -Math.atan2(dx, dy);
    parts.push({
      shape: "cyl",
      x: (ax + bx) * 0.5, y: (topY + botY) * 0.5, z: (az + bz) * 0.5,
      sx: 0.016, sy: len, sz: 0.016,
      color: lineCol, rx, rz,
    });
  }

  const root = new THREE.Group();
  root.add(new THREE.Mesh(compose(parts), mat));
  return { root, mat };
}

/**
 * 0.183: First-Person controllable Hot-Air Balloon Ride + Skydive & Parachute Landing into Zu-Fuß-Modus.
 */
export class BalloonRide {
  readonly group = new THREE.Group();
  active = false;
  phase: BalloonRidePhase = "idle";

  private x = 0;
  private y = 36;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = -0.18;

  private balloonX = 0;
  private balloonY = 36;
  private balloonZ = 0;
  private hiddenBalloonIdx: number | null = null;

  private time = 0;
  private freefallTime = 0;
  private chuteOpen = 0;
  private burnerSfxCooldown = 0;
  private fovCurrent = 70;

  private readonly keys = new Set<string>();
  private stickX = 0;
  private stickY = 0;
  private stickPointer = -1;
  private vertBtn = 0;
  private lookPointer = -1;
  private lookLastX = 0;
  private lookLastY = 0;
  private lookType = "mouse";

  private balloonRig: ReturnType<typeof buildBalloonRig> | null = null;
  private chuteRig: ReturnType<typeof buildParachuteRig> | null = null;

  private readonly hud: HTMLDivElement;
  private readonly altEl: HTMLElement;
  private readonly phaseEl: HTMLElement;
  private readonly jumpBtn: HTMLButtonElement;
  private readonly vertWrap: HTMLElement;
  private readonly stickEl: HTMLElement;
  private readonly knobEl: HTMLElement;
  private readonly hintEl: HTMLElement;

  private canvas: HTMLCanvasElement | null = null;
  private readonly listeners: { target: EventTarget; type: string; fn: (e: any) => void; options?: AddEventListenerOptions }[] = [];

  constructor(private readonly host: BalloonRideHost) {
    this.group.visible = false;

    this.hud = document.createElement("div");
    this.hud.id = "balloon-hud";
    this.hud.className = "balloon-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = [
      '<div class="balloon-top">',
      '  <div class="balloon-info">',
      '    <span class="balloon-kicker" data-slot="phase">HEISSLUFTBALLON</span>',
      '    <strong class="balloon-alt" data-slot="alt">36 m</strong>',
      '  </div>',
      '  <div class="balloon-top-actions">',
      '    <button type="button" class="balloon-btn jump" data-act="jump">' + SVG_CHUTE + '<span>Abspringen</span></button>',
      '    <button type="button" class="balloon-btn exit" data-act="exit">' + SVG_EXIT + '<span>Aussteigen</span></button>',
      '  </div>',
      '</div>',
      '<p class="balloon-hint" data-slot="hint">Ziehen zum Umschauen · Joystick / WASD zum Steuern</p>',
      '<div class="balloon-stick" aria-label="Ballon steuern"><i class="balloon-knob"></i></div>',
      '<div class="balloon-vert" data-slot="vert">',
      '  <button type="button" class="balloon-vbtn up" data-vert="1" aria-label="Brenner – Steigen">' + SVG_UP + '<span>Brenner</span></button>',
      '  <button type="button" class="balloon-vbtn down" data-vert="-1" aria-label="Sinken">' + SVG_DOWN + '<span>Sinken</span></button>',
      '</div>',
    ].join("");

    this.altEl = this.hud.querySelector('[data-slot="alt"]') as HTMLElement;
    this.phaseEl = this.hud.querySelector('[data-slot="phase"]') as HTMLElement;
    this.jumpBtn = this.hud.querySelector('[data-act="jump"]') as HTMLButtonElement;
    this.vertWrap = this.hud.querySelector('[data-slot="vert"]') as HTMLElement;
    this.stickEl = this.hud.querySelector(".balloon-stick") as HTMLElement;
    this.knobEl = this.hud.querySelector(".balloon-knob") as HTMLElement;
    this.hintEl = this.hud.querySelector('[data-slot="hint"]') as HTMLElement;

    this.jumpBtn.addEventListener("click", () => this.jump());
    this.hud.querySelector('[data-act="exit"]')!.addEventListener("click", () => this.exit("orbit"));

    this.stickEl.addEventListener("pointerdown", (e) => {
      if (this.stickPointer >= 0) return;
      this.stickPointer = e.pointerId;
      this.stickEl.setPointerCapture(e.pointerId);
      this.moveStick(e);
      e.preventDefault();
    });
    this.stickEl.addEventListener("pointermove", (e) => {
      if (e.pointerId === this.stickPointer) this.moveStick(e);
    });
    const releaseStick = (e: PointerEvent) => {
      if (e.pointerId !== this.stickPointer) return;
      this.stickPointer = -1;
      this.stickX = 0;
      this.stickY = 0;
      this.knobEl.style.transform = "";
    };
    this.stickEl.addEventListener("pointerup", releaseStick);
    this.stickEl.addEventListener("pointercancel", releaseStick);

    for (const btn of this.hud.querySelectorAll<HTMLButtonElement>(".balloon-vbtn")) {
      const dir = Number(btn.dataset.vert || 0);
      btn.addEventListener("pointerdown", (e) => {
        this.vertBtn = dir;
        btn.classList.add("active");
        btn.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      const stop = () => {
        if (this.vertBtn === dir) this.vertBtn = 0;
        btn.classList.remove("active");
      };
      btn.addEventListener("pointerup", stop);
      btn.addEventListener("pointercancel", stop);
      btn.addEventListener("lostpointercapture", stop);
    }

    document.body.append(this.hud);
  }

  private moveStick(e: PointerEvent): void {
    const rect = this.stickEl.getBoundingClientRect();
    let dx = e.clientX - (rect.left + rect.width / 2);
    let dy = e.clientY - (rect.top + rect.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > STICK_R) {
      dx = (dx / len) * STICK_R;
      dy = (dy / len) * STICK_R;
    }
    this.stickX = Math.abs(dx) < 5 ? 0 : dx / STICK_R;
    this.stickY = Math.abs(dy) < 5 ? 0 : dy / STICK_R;
    this.knobEl.style.transform = "translate(" + dx.toFixed(0) + "px, " + dy.toFixed(0) + "px)";
  }

  private on(target: EventTarget, type: string, fn: (e: any) => void, options?: AddEventListenerOptions): void {
    target.addEventListener(type, fn, options);
    this.listeners.push({ target, type, fn, options });
  }

  private unbind(): void {
    for (const l of this.listeners) l.target.removeEventListener(l.type, l.fn, l.options);
    this.listeners.length = 0;
  }

  enter(balloon: AmbientBalloonInfo, city: CityState, startYaw: number): void {
    if (this.active) this.exit("orbit");
    this.canvas = this.host.canvas();
    if (!this.canvas) return;

    this.active = true;
    this.phase = "riding";
    this.x = balloon.x;
    this.z = balloon.z;
    const gy = cityGroundY(city, this.x, this.z);
    this.y = Math.max(gy + MIN_CLEARANCE, Math.min(MAX_ALT, balloon.y + 1.1));
    this.balloonX = this.x;
    this.balloonY = this.y;
    this.balloonZ = this.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = startYaw;
    this.pitch = -0.22;
    this.time = 0;
    this.freefallTime = 0;
    this.chuteOpen = 0;
    this.burnerSfxCooldown = 0;
    this.fovCurrent = this.host.getAspect() < 0.8 ? 76 : 68;
    this.keys.clear();
    this.stickX = 0;
    this.stickY = 0;
    this.stickPointer = -1;
    this.vertBtn = 0;
    this.lookPointer = -1;
    this.knobEl.style.transform = "";

    this.hiddenBalloonIdx = balloon.index;
    this.host.setHiddenBalloon(balloon.index);

    this.clearMeshes();
    this.balloonRig = buildBalloonRig(balloon.color);
    this.balloonRig.root.position.set(this.balloonX, this.balloonY, this.balloonZ);
    this.group.add(this.balloonRig.root);

    this.chuteRig = buildParachuteRig();
    this.chuteRig.root.visible = false;
    this.group.add(this.chuteRig.root);
    this.group.visible = true;

    this.syncHudPhase();
    this.hud.hidden = false;
    document.body.dataset.balloon = "on";
    setAudioMode("balloon");
    playSfx("burner");

    this.on(this.canvas, "pointerdown", (e: PointerEvent) => {
      if (!this.active || this.lookPointer >= 0) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      this.lookPointer = e.pointerId;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      this.lookType = e.pointerType;
      try { this.canvas?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
    });
    this.on(this.canvas, "pointermove", (e: PointerEvent) => {
      if (!this.active || e.pointerId !== this.lookPointer) return;
      const dx = e.clientX - this.lookLastX;
      const dy = e.clientY - this.lookLastY;
      this.lookLastX = e.clientX;
      this.lookLastY = e.clientY;
      const sens = (this.lookType === "touch" ? LOOK_TOUCH : LOOK_MOUSE) * lookSens();
      this.yaw -= dx * sens;
      this.pitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, this.pitch - dy * sens));
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookPointer) this.lookPointer = -1;
    };
    this.on(window, "pointerup", endLook);
    this.on(window, "pointercancel", endLook);

    this.on(window, "keydown", (e: KeyboardEvent) => {
      if (!this.active) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Escape") {
        e.preventDefault();
        this.exit("orbit");
        return;
      }
      if (e.code === "KeyF" && this.phase === "riding") {
        e.preventDefault();
        this.jump();
        return;
      }
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "KeyE", "KeyQ", "ShiftLeft", "ShiftRight"].includes(e.code)) {
        e.preventDefault();
        this.keys.add(e.code);
      }
    });
    this.on(window, "keyup", (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    });
    this.on(window, "blur", () => {
      this.keys.clear();
      this.vertBtn = 0;
      this.stickX = 0;
      this.stickY = 0;
      this.lookPointer = -1;
    });

    this.host.pose(this.x, this.y, this.z, this.yaw, this.pitch, this.fovCurrent);
  }

  jump(): void {
    if (!this.active || this.phase !== "riding") return;
    this.phase = "freefall";
    this.freefallTime = 0;
    this.vy = -4.5;
    this.vertBtn = 0;
    this.x -= Math.sin(this.yaw) * 1.15;
    this.z -= Math.cos(this.yaw) * 1.15;
    this.syncHudPhase();
    playSfx("whoosh");
  }

  private syncHudPhase(): void {
    if (this.phase === "riding") {
      this.phaseEl.textContent = "HEISSLUFTBALLON";
      this.jumpBtn.hidden = false;
      this.vertWrap.hidden = false;
      this.hintEl.textContent = "Ziehen: Umschauen · Joystick/WASD: Steuern · Brenner: Höhe";
    } else if (this.phase === "freefall") {
      this.phaseEl.textContent = "FREIER FALL";
      this.jumpBtn.hidden = true;
      this.vertWrap.hidden = true;
      this.hintEl.textContent = "Fallschirm öffnet sich gleich …";
    } else if (this.phase === "parachute") {
      this.phaseEl.textContent = "FALLSCHIRM";
      this.jumpBtn.hidden = true;
      this.vertWrap.hidden = true;
      this.hintEl.textContent = "Steuere deinen Landeplatz mit Joystick / WASD";
    }
  }

  exit(reason: "orbit" | "land" = "orbit"): void {
    if (!this.active) return;
    this.active = false;
    this.phase = "idle";
    this.unbind();
    this.keys.clear();
    this.vertBtn = 0;
    this.stickX = 0;
    this.stickY = 0;
    this.stickPointer = -1;
    this.lookPointer = -1;
    this.knobEl.style.transform = "";
    this.hud.hidden = true;
    delete document.body.dataset.balloon;
    setAudioMode("normal");
    this.group.visible = false;
    this.clearMeshes();
    if (this.hiddenBalloonIdx !== null) {
      this.host.setHiddenBalloon(null);
      this.hiddenBalloonIdx = null;
    }
    if (reason === "orbit") {
      this.host.onExitToOrbit();
    }
  }

  update(dt: number, city: CityState): void {
    if (!this.active) return;
    this.time += dt;
    this.burnerSfxCooldown = Math.max(0, this.burnerSfxCooldown - dt);

    let inFwd = -this.stickY;
    let inRight = this.stickX;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) inFwd += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) inFwd -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) inRight += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) inRight -= 1;
    const inLen = Math.hypot(inFwd, inRight);
    if (inLen > 1) {
      inFwd /= inLen;
      inRight /= inLen;
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const halfX = city.width * CELL_SIZE * 0.5 - 8;
    const halfZ = city.height * CELL_SIZE * 0.5 - 8;
    const gy = cityGroundY(city, this.x, this.z);
    const baseFov = this.host.getAspect() < 0.8 ? 76 : 68;
    let targetFov = baseFov;

    if (this.phase === "riding") {
      const maxSpeed = 15.5;
      const desiredVx = (fwdX * inFwd + rightX * inRight) * maxSpeed;
      const desiredVz = (fwdZ * inFwd + rightZ * inRight) * maxSpeed;
      const smooth = 1 - Math.exp(-dt * 2.6);
      this.vx += (desiredVx - this.vx) * smooth;
      this.vz += (desiredVz - this.vz) * smooth;

      let vertIn = this.vertBtn;
      if (this.keys.has("Space") || this.keys.has("KeyE")) vertIn += 1;
      if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.keys.has("KeyQ")) vertIn -= 1;
      vertIn = Math.max(-1, Math.min(1, vertIn));

      const desiredVy = vertIn > 0 ? 9.5 * vertIn : vertIn < 0 ? 8.5 * vertIn : Math.sin(this.time * 0.9) * 0.35;
      this.vy += (desiredVy - this.vy) * (1 - Math.exp(-dt * 3.8));

      if (vertIn > 0.2 && this.burnerSfxCooldown <= 0) {
        playSfx("burner");
        this.burnerSfxCooldown = 0.52;
      }

      this.x = Math.max(-halfX, Math.min(halfX, this.x + this.vx * dt));
      this.z = Math.max(-halfZ, Math.min(halfZ, this.z + this.vz * dt));
      const minY = Math.max(MIN_ALT, gy + MIN_CLEARANCE);
      this.y = Math.max(minY, Math.min(MAX_ALT, this.y + this.vy * dt));

      this.balloonX = this.x;
      this.balloonY = this.y;
      this.balloonZ = this.z;

      if (this.balloonRig) {
        const swayX = Math.sin(this.time * 0.85) * 0.025 + this.vz * 0.003;
        const swayZ = Math.cos(this.time * 0.72) * 0.025 - this.vx * 0.003;
        this.balloonRig.root.position.set(this.balloonX, this.balloonY, this.balloonZ);
        this.balloonRig.root.rotation.set(swayX, 0, swayZ);

        const flare = vertIn > 0.1 ? 1.0 : 0.28;
        const flicker = 0.86 + Math.sin(this.time * 34) * 0.14 + Math.cos(this.time * 23) * 0.08;
        this.balloonRig.flameOuter.scale.set(
          (0.65 + flare * 0.65) * flicker,
          (0.45 + flare * 1.15) * flicker,
          (0.65 + flare * 0.65) * flicker,
        );
        this.balloonRig.flameInner.scale.set(
          (0.6 + flare * 0.6) * flicker,
          (0.42 + flare * 1.05) * flicker,
          (0.6 + flare * 0.6) * flicker,
        );
      }
    } else if (this.phase === "freefall") {
      this.freefallTime += dt;
      this.vx *= Math.exp(-dt * 0.6);
      this.vz *= Math.exp(-dt * 0.6);
      this.vy = Math.max(-23, this.vy - 16.5 * dt);
      this.x = Math.max(-halfX, Math.min(halfX, this.x + this.vx * dt));
      this.z = Math.max(-halfZ, Math.min(halfZ, this.z + this.vz * dt));
      this.y += this.vy * dt;
      targetFov = baseFov + 8.5;

      this.driftLeftBalloon(dt);

      const agl = this.y - gy;
      if (this.freefallTime >= 1.3 || agl <= 16) {
        this.phase = "parachute";
        this.chuteOpen = 0;
        if (this.chuteRig) this.chuteRig.root.visible = true;
        this.syncHudPhase();
        playSfx("chute");
      }
    } else if (this.phase === "parachute") {
      this.chuteOpen = Math.min(1, this.chuteOpen + dt / 0.35);
      const glideSpeed = 13.5;
      let desiredVx = (fwdX * inFwd + rightX * inRight) * glideSpeed;
      let desiredVz = (fwdZ * inFwd + rightZ * inRight) * glideSpeed;

      const agl = this.y - gy;
      if (agl < 18 && cityBlocked(city, this.x, this.z)) {
        const safe = cityStreetStart(city, this.x, this.z, 26) ?? cityStart(city, this.x, this.z);
        if (safe) {
          const dx = safe.x - this.x;
          const dz = safe.z - this.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.5) {
            desiredVx += (dx / d) * 6.5;
            desiredVz += (dz / d) * 6.5;
          }
        }
      }

      const smooth = 1 - Math.exp(-dt * 3.4);
      this.vx += (desiredVx - this.vx) * smooth;
      this.vz += (desiredVz - this.vz) * smooth;
      const targetVy = -5.6;
      this.vy += (targetVy - this.vy) * (1 - Math.exp(-dt * 5.0));

      this.x = Math.max(-halfX, Math.min(halfX, this.x + this.vx * dt));
      this.z = Math.max(-halfZ, Math.min(halfZ, this.z + this.vz * dt));
      this.y += this.vy * dt;
      targetFov = baseFov + 2;

      this.driftLeftBalloon(dt);

      if (this.chuteRig) {
        const pop = 1 - Math.pow(1 - this.chuteOpen, 3);
        this.chuteRig.root.position.set(this.x, this.y, this.z);
        this.chuteRig.root.rotation.set(
          inFwd * 0.12 + Math.sin(this.time * 1.6) * 0.03,
          this.yaw,
          -inRight * 0.18 + Math.cos(this.time * 1.3) * 0.03,
        );
        this.chuteRig.root.scale.set(0.2 + pop * 0.8, 0.35 + pop * 0.65, 0.2 + pop * 0.8);
      }

      const landY = cityGroundY(city, this.x, this.z) + WALK_EYE;
      if (this.y <= landY + 0.35) {
        let lx = this.x;
        let lz = this.z;
        if (cityBlocked(city, lx, lz)) {
          const safe = cityStreetStart(city, lx, lz, 32) ?? cityStart(city, lx, lz);
          if (safe) {
            lx = safe.x;
            lz = safe.z;
          }
        }
        const landYaw = this.yaw;
        playSfx("land");
        this.exit("land");
        this.host.onLandWalk(lx, lz, landYaw);
        return;
      }
    }

    this.fovCurrent += (targetFov - this.fovCurrent) * (1 - Math.exp(-dt * 6));

    const aglMeters = Math.max(0, Math.round(this.y - gy));
    const altText = aglMeters + " m";
    if (this.altEl.textContent !== altText) this.altEl.textContent = altText;

    this.host.pose(this.x, this.y, this.z, this.yaw, this.pitch, this.fovCurrent);
  }

  private driftLeftBalloon(dt: number): void {
    if (!this.balloonRig) return;
    this.balloonY += dt * 1.4;
    this.balloonX += Math.sin(this.time * 0.35) * dt * 0.8;
    this.balloonRig.root.position.set(this.balloonX, this.balloonY, this.balloonZ);
    this.balloonRig.flameOuter.scale.setScalar(0.35);
    this.balloonRig.flameInner.scale.setScalar(0.3);
  }

  private clearMeshes(): void {
    const disposeGeos = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) mesh.geometry.dispose();
      });
    };
    if (this.balloonRig) {
      this.group.remove(this.balloonRig.root);
      disposeGeos(this.balloonRig.root);
      this.balloonRig.mat.dispose();
      for (const m of this.balloonRig.flameMats) m.dispose();
      this.balloonRig = null;
    }
    if (this.chuteRig) {
      this.group.remove(this.chuteRig.root);
      disposeGeos(this.chuteRig.root);
      this.chuteRig.mat.dispose();
      this.chuteRig = null;
    }
  }

  dispose(): void {
    this.exit("orbit");
    this.hud.remove();
  }
}
