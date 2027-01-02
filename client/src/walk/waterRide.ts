/**
 * Riding on open water: jetski, dolphin, kite and sailing boat share one ride.
 * waterPhysics.ts moves the body, waterCraft.ts draws it; here are input, camera, spray and the display.
 */
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { cellIndex, inBounds, isWater, worldToCell, type CityState } from "../../../shared/src/index.ts";
import { loopSound, playSfx, playSound, updateSurfAudio } from "../audio/sfx.ts";
import { rockAt } from "../render/coastPlan.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { PointPool, SURF_WATER_Y, type SurfWavesLayer } from "../render/surfWaves.ts";
import { CRAFT_SIZE, WaterCraft, waterWind } from "../render/waterCraft.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { BoardStick, type BoardPop } from "./boardStick.ts";
import { EyeCam } from "./eyeCam.ts";
import { PadStick } from "./padStick.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { RideViews } from "./rideViews.ts";
import { SkateCombo } from "./skateCombo.ts";
import { sportGoals } from "./sportGoals.ts";
import { waterTrickGoal } from "./waterTrickGoal.ts";
import { WakeCourse, planWakeCourse, type WakeContact } from "./wakeCourse.ts";
import { findOpenWaterLoop } from "./wakeboardBoat.ts";
import { WATER_KINDS, WaterBody, windCourse, wrapTurn, type WaterEvent, type WaterInput, type WaterKind, type WaterWorld } from "./waterPhysics.ts";

export interface WaterRideStart {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  city: CityState;
  surf: SurfWavesLayer;
  avatar?: AvatarConfig | null;
  at: { x: number; z: number; yaw: number };
  /** 0 day … 1 night, for foam and drops. */
  night: () => number;
  /** Wakeboard obstacles built in the city, drawn by the map. */
  park?: () => WakeCourse | null;
  onStop: (x: number, z: number) => void;
}

type View = "hinten" | "tief" | "weit" | "oben" | "helm";
const TRAIL = 34;
const TRAIL_GAP = 1.2;
const COLS = 5;
const FOAM = [0, 0.62, 0.26, 0.62, 0] as const;
const BOAT_ROOM = 2.8;
const EMPTY_BOATS: readonly { x: number; z: number }[] = [];

/** The sea with its swell, and where one may go: open water, not into land, rocks or bridges. */
class Sea implements WaterWorld {
  readonly wind = waterWind;
  time = 0;
  constructor(
    readonly city: CityState,
    private readonly surf: SurfWavesLayer,
    private readonly obstacleAt?: (x: number, z: number) => WakeContact | null,
    /** Half the width of the hull. */
    private readonly room = 1.6,
  ) {}

  height(x: number, z: number): number {
    return SURF_WATER_Y + this.surf.liftAt(x, z) + 0.05 * Math.sin(x * 0.11 + this.time * 1.4) + 0.04 * Math.cos(z * 0.13 - this.time);
  }

  private wet(x: number, z: number): boolean {
    const c = worldToCell(this.city, x, z);
    if (c && inBounds(this.city, c.x, c.y)) return isWater(this.city, cellIndex(this.city, c.x, c.y));
    // The sea goes on around the map, but not forever
    return Math.abs(x) < this.city.width * 5 + 220 && Math.abs(z) < this.city.height * 5 + 220;
  }

  free(x: number, z: number): boolean {
    const r = this.room;
    return this.wet(x, z) && this.wet(x + r, z) && this.wet(x - r, z) && this.wet(x, z + r) && this.wet(x, z - r) && !rockAt(this.city, x, z, r);
  }

  contact(x: number, z: number): WakeContact | null {
    return this.obstacleAt?.(x, z) ?? null;
  }
}

/** Water for the research boat. */
export function boatWater(city: CityState, surf: SurfWavesLayer): WaterWorld {
  return new Sea(city, surf, undefined, BOAT_ROOM);
}

/** Closest open water to a place, searched in rings. */
export function openWaterNear(city: CityState, surf: SurfWavesLayer, x: number, z: number, reach = 260): { x: number; z: number } | null {
  const sea = new Sea(city, surf);
  for (let r = 0; r <= reach; r += 6) for (let i = 0, n = Math.max(1, Math.round(r * 0.8)); i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    const [px, pz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
    if ([0, 9, -9].every((d) => sea.free(px + d, pz) && sea.free(px, pz + d))) return { x: px, z: pz };
  }
  return null;
}

export class WaterRide {
  active = false;
  body = new WaterBody("jetski");
  readonly combo = new SkateCombo();
  private opts: WaterRideStart | null = null;
  private sea: Sea | null = null;
  private craft: WaterCraft | null = null;
  private course: WakeCourse | null = null;
  private readonly spray = new PointPool(420, 0.27, 0.75, 8.5, 0.5);
  private readonly foam = foamStrip();
  private readonly trail = new Float32Array(TRAIL * 2);
  private trailCount = 0;
  private toCall = 2;
  private readonly keys = new Set<string>();
  private readonly held = new Set<string>();
  private stick: PadStick | null = null;
  private kiteStick: PadStick | null = null;
  private readonly boardStick = new BoardStick();
  private pendingPop: BoardPop | null = null;
  private script: Partial<WaterInput> | null = null;
  private pad = { x: 0, y: 0, rx: 0, ry: 0, jump: false, grab: false, was: 0 };
  private readonly inputBuf: WaterInput = { steer: 0, gas: 0, jump: false, grab: false, kiteX: 0, kiteY: 0, pop: 0, nollie: false };
  private readonly views = new RideViews<View>("cityline-water-cam", [
    { id: "hinten", name: "Hinten" },
    { id: "tief", name: "Tief" },
    { id: "weit", name: "Weit" },
    { id: "oben", name: "Oben" },
    { id: "helm", name: "Erste Person" },
  ]);
  private readonly eyes = new EyeCam();
  private camYaw = 0;
  private camInit = false;
  private camY = 0;
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private hud: HTMLDivElement | null = null;
  private readonly el: Record<string, HTMLElement> = {};
  private readonly shown: Record<string, string> = {};
  private sayLeft = 0;
  private start = { x: 0, z: 0, yaw: 0 };
  private rush = 0;

  begin(kind: WaterKind, opts: WaterRideStart): void {
    if (this.active) this.stop(false);
    this.active = true;
    this.opts = opts;
    this.course = null;
    if (kind === "kite") {
      const existing = opts.park?.()?.obstacles;
      if (!existing || existing.length === 0) {
        const loop = findOpenWaterLoop(opts.city, -1, opts.at);
        const planned = planWakeCourse(opts.city, loop, 13.5);
        if (planned.length > 0) {
          this.course = new WakeCourse(planned);
          opts.scene.add(this.course.group);
        }
      }
    }
    this.sea = new Sea(
      opts.city,
      opts.surf,
      kind === "kite" ? (x, z) => this.course?.contact(x, z) ?? this.opts?.park?.()?.contact(x, z) ?? null : undefined,
      kind === "boat" ? BOAT_ROOM : undefined,
    );
    this.body = new WaterBody(kind);
    this.start = opts.at;
    this.body.place(opts.at.x, opts.at.z, opts.at.yaw, this.sea);
    this.combo.drop();
    this.combo.total = 0;
    this.combo.best = 0;
    this.keys.clear();
    this.held.clear();
    this.boardStick.reset();
    this.pendingPop = null;
    this.script = null;
    this.camInit = false;
    this.trailCount = 0;
    this.craft = new WaterCraft(kind, opts.avatar ?? defaultAvatarForSeed("water-ride"));
    opts.scene.add(this.craft.root, this.spray.points, this.foam);
    document.body.classList.add("skate-mode", "water-mode");
    this.mountHud();
    this.views.attach();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.step(1 / 60);
  }

  stop(notify: boolean): void {
    if (!this.active) return;
    this.active = false;
    this.views.detach();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("skate-mode", "water-mode");
    this.hud?.remove();
    this.hud = null;
    this.stick = null;
    this.kiteStick = null;
    this.boardStick.reset();
    this.pendingPop = null;
    this.course?.dispose();
    this.course = null;
    sportGoals.end();
    updateSurfAudio(null);
    const scene = this.opts!.scene;
    scene.remove(this.craft!.root, this.spray.points, this.foam);
    this.craft!.dispose();
    disposeObject3D(this.craft!.root);
    this.craft = null;
    if (notify) this.opts!.onStop(this.body.x, this.body.z);
    this.opts = null;
  }

  /** For tests: inputs instead of keys, null gives the keys back. */
  setScript(input: Partial<WaterInput> | null): void {
    this.script = input;
  }

  /** Obstacles currently available to ride while kitesurfing. */
  get obstacles() {
    return this.course?.obstacles ?? this.opts?.park?.()?.obstacles ?? [];
  }

  get pose(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string; grinding: boolean; airborne: boolean; lookSeed: number; gear: WaterKind } {
    const b = this.body;
    return {
      x: b.x,
      y: b.y,
      z: b.z,
      yaw: wrapTurn(b.yaw + b.spin),
      pitch: wrapTurn(b.pitch + b.flip),
      roll: b.roll,
      speed: b.speed,
      trick: b.mode === "crash" ? "STURZ" : b.grinding ? b.grindMoves.name || "Grind" : this.grabbing ? "Grab" : "",
      grinding: b.grinding,
      airborne: b.mode === "air",
      lookSeed: 1,
      gear: b.kind,
    };
  }

  private get grabbing(): boolean {
    return this.body.mode === "air" && this.input().grab;
  }

  step(dt: number): void {
    if (!this.active) return;
    dt = Math.min(0.05, dt);
    const sea = this.sea!;
    const b = this.body;
    sea.time += dt;
    this.readPad();
    const input = this.input();
    b.step(dt, input, sea);
    this.course?.update(dt, b.x, b.z, EMPTY_BOATS);
    for (const e of b.events) this.onEvent(e);
    b.events.length = 0;
    const length = this.combo.factor;
    const won = this.combo.step(dt, b.mode === "air" || b.grinding);
    if (won > 0) {
      sportGoals.landed();
      sportGoals.hit("combo", won);
      sportGoals.hit("length", length);
      sportGoals.points(this.combo.total);
      this.say(`+ ${won.toLocaleString("de-DE")}`, "good");
      playSfx("cash");
    }
    if (b.kind === "sail" || b.kind === "kite") {
      this.rush = b.speed > WATER_KINDS[b.kind].top * 0.8 ? this.rush + dt : 0;
      if (this.rush > 6) {
        this.rush = -14;
        this.combo.add("Volle Fahrt", 150);
        sportGoals.tried("Volle Fahrt");
        sportGoals.hit("rush");
      }
    }
    const craft = this.craft!;
    craft.root.position.set(b.x, b.y, b.z);
    craft.root.rotation.set(b.pitch + b.flip, b.yaw + b.spin, b.roll, "YXZ");
    craft.root.updateMatrixWorld();
    craft.update(dt, {
      yaw: b.yaw + b.spin,
      speed: b.speed,
      airborne: b.mode === "air",
      crash: b.mode === "crash" ? Math.max(0.001, 1 - b.crashTime / b.crashAll) : 0,
      grab: input.grab && b.mode === "air",
      steer: input.steer,
      load: b.load,
      vy: b.vy,
      kiteX: b.kiteX,
      kiteY: b.kiteY,
      grinding: b.grinding,
      across: b.boardTurn.angle,
    });
    this.wake(dt, input);
    this.spray.update(dt);
    this.moveCamera(dt);
    this.paintHud(dt);
    const speed = Math.min(1, b.speed / 20);
    const wet = b.mode === "water" && !b.onDeck;
    if (b.kind === "boat") {
      loopSound("jetski", 0.3 + speed * 0.3, 0.12 + speed * 0.35);
      loopSound("water", speed * 0.8, speed);
    } else if (b.kind === "jetski") {
      // Out of the water the motor revs up
      loopSound("jetski", 0.55 + speed * 0.45, wet ? speed : Math.min(1, speed + 0.3));
      if (wet) loopSound("water", speed * (0.5 + Math.abs(input.steer) * 0.5), speed);
    } else {
      if (b.kind === "kite" || b.kind === "sail") loopSound("flutter", 0.35 + b.load * 0.4, speed);
      if (b.kind === "dolphin" && (this.toCall -= dt) < 0) {
        this.toCall = 4 + Math.random() * 6;
        playSound("dolphin", 0.9);
      }
    }
    if (b.kind !== "jetski" && b.kind !== "boat") updateSurfAudio({ speed, carve: wet ? Math.abs(input.steer) * speed : 0, waveEnergy: 0.25, paddling: false });
  }

  private onEvent(e: WaterEvent): void {
    const b = this.body;
    if (e.type === "jump") {
      this.buzz(12);
      if (b.kind !== "sail") playSfx("whoosh");
    } else if (e.type === "grindStart") {
      playSfx("click");
      this.buzz(10);
    } else if (e.type === "grind") {
      this.say(e.name.toUpperCase(), "good", 0.9);
      if (e.bonus > 0) playSfx("click");
    } else if (e.type === "splash") {
      playSfx("splash");
      const n = Math.round(16 + e.hard * 26);
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const out = 1 + Math.random() * 2.6 * e.hard;
        this.spray.emit(b.x + Math.sin(a) * 0.7, b.y + 0.1, b.z + Math.cos(a) * 0.9, Math.sin(a) * out, 2.4 + Math.random() * 3 * e.hard, Math.cos(a) * out, 0.9);
      }
    } else if (e.type === "trick") {
      this.combo.add(e.name, e.points);
      sportGoals.tried(e.name);
      sportGoals.hit(waterTrickGoal(e.name));
      if (/prung|Kicker/.test(e.name)) sportGoals.hit("height", b.peak);
    } else if (e.type === "land") this.buzz(e.clean ? 15 : 35);
    else if (e.type === "bail") {
      const lost = this.combo.drop();
      sportGoals.failed();
      this.say(lost > 0 ? `${e.why} · ${lost.toLocaleString("de-DE")} weg` : e.why, "bad", 1.6);
      this.buzz(90);
    } else {
      this.say(b.kind === "sail" ? "Auf Grund! Dreh ab" : b.kind === "boat" ? "Am Ufer" : "Hier ist es zu flach");
      this.buzz(30);
    }
  }

  /** White water behind the craft, and drops to the outside of a turn. */
  private wake(dt: number, input: WaterInput): void {
    const b = this.body;
    const wet = b.mode === "water" && !b.onDeck;
    const fx = Math.sin(b.yaw);
    const fz = Math.cos(b.yaw);
    const back = b.kind === "sail" ? 2.1 : b.kind === "boat" ? 3.4 : b.kind === "kite" ? 0.7 : 1.5;
    if (b.grinding && Math.random() < 0.6) {
      this.spray.emit(b.x, b.y + 0.08, b.z, (Math.random() - 0.5) * 2.4, 1.2 + Math.random() * 1.1, (Math.random() - 0.5) * 2.4, 0.5);
    }
    if (wet && b.speed > 5) {
      const want = dt * (b.kind === "jetski" ? 46 : b.kind === "boat" ? 30 : b.kind === "sail" ? 10 : 22) * Math.min(1, b.speed / 14);
      for (let n = Math.floor(want + Math.random()); n > 0; n -= 1) {
        this.spray.emit(b.x - fx * back, b.y + 0.12, b.z - fz * back, -fx * 2 + (Math.random() - 0.5) * 1.6, (b.kind === "jetski" ? 2.6 : 1.2) + Math.random() * 1.8, -fz * 2 + (Math.random() - 0.5) * 1.6, 0.75);
        const side = -Math.sign(input.steer);
        if (Math.abs(input.steer) > 0.5 && b.kind !== "sail" && b.kind !== "boat") this.spray.emit(b.x + fz * side * 0.5, b.y + 0.08, b.z - fx * side * 0.5, fz * side * 3.2, 1.4 + Math.random() * 1.4, -fx * side * 3.2, 0.7);
      }
    }
    const t = this.trail;
    if (this.trailCount === 0 || Math.hypot(b.x - t[0]!, b.z - t[1]!) > TRAIL_GAP) {
      t.copyWithin(2, 0, (TRAIL - 1) * 2);
      t[0] = b.x - fx * back;
      t[1] = b.z - fz * back;
      this.trailCount = Math.min(TRAIL, this.trailCount + 1);
    }
    const light = 1 - this.opts!.night() * 0.55;
    this.foam.material.color.setScalar(light);
    this.spray.mat.color.setScalar(light);
    const pos = this.foam.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = this.foam.geometry.getAttribute("color") as THREE.BufferAttribute;
    const spread = b.kind === "sail" || b.kind === "boat" ? 0.09 : b.kind === "jetski" ? 0.075 : 0.035;
    for (let i = 0; i < TRAIL; i += 1) {
      const k = Math.min(i, this.trailCount - 1);
      const x = i === 0 ? b.x - fx * back * 0.7 : t[k * 2]!;
      const z = i === 0 ? b.z - fz * back * 0.7 : t[k * 2 + 1]!;
      const ax = (i <= 1 ? b.x : t[(k - 1) * 2] ?? b.x) - x;
      const az = (i <= 1 ? b.z : t[(k - 1) * 2 + 1] ?? b.z) - z;
      const d = Math.max(0.01, Math.hypot(ax, az));
      const wide = (b.kind === "kite" ? 0.24 : 0.42) + i * spread;
      const y = this.sea!.height(x, z) + 0.07;
      const a = i >= this.trailCount ? 0 : (1 - i / (TRAIL - 1)) ** 1.3 * (!wet && i < 2 ? 0 : 1) * Math.min(1, b.speed / 6);
      // Two bright arms, broken up a little, with thin foam between them
      const rough = 0.72 + 0.28 * Math.sin(x * 3.1 + z * 2.3);
      for (let c = 0; c < COLS; c += 1) {
        const side = 1 - (c / (COLS - 1)) * 2;
        pos.setXYZ(i * COLS + c, x + (az / d) * wide * side, y, z - (ax / d) * wide * side);
        col.setW(i * COLS + c, a * FOAM[c]! * (c % 2 ? rough : 1.72 - rough));
      }
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  // ---------------------------------------------------------------- input

  private input(): WaterInput {
    const out = this.inputBuf;
    if (this.script) {
      out.steer = this.script.steer ?? 0;
      out.gas = this.script.gas ?? 0;
      out.jump = this.script.jump ?? false;
      out.grab = this.script.grab ?? false;
      out.kiteX = this.script.kiteX ?? 0;
      out.kiteY = this.script.kiteY ?? 0;
      out.pop = this.script.pop ?? 0;
      out.nollie = this.script.nollie ?? false;
      return out;
    }
    const k = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const s = this.stick;
    const ks = this.kiteStick;
    const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
    out.steer = clamp(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + (s && Math.abs(s.x) > 0.12 ? s.x : 0) + this.pad.x);
    out.gas = clamp(k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + (s && Math.abs(s.y) > 0.12 ? s.y * 1.25 : 0) + this.pad.y);
    out.jump = this.keys.has("Space") || this.held.has("jump") || this.pad.jump;
    out.grab = this.keys.has("KeyE") || this.held.has("grab") || this.pad.grab;
    if (this.body.kind === "kite") {
      out.kiteX = clamp(k("KeyL") - k("KeyJ") + (ks && Math.abs(ks.x) > 0.1 ? ks.x : 0) + this.pad.rx);
      out.kiteY = clamp(k("KeyI") - k("KeyK") + (ks && Math.abs(ks.y) > 0.1 ? ks.y : 0) + this.pad.ry);
      if (this.pendingPop) {
        out.pop = this.pendingPop.power;
        out.nollie = this.pendingPop.nollie;
        this.pendingPop = null;
      } else {
        out.pop = 0;
        out.nollie = false;
      }
    } else {
      out.kiteX = 0;
      out.kiteY = 0;
      out.pop = 0;
      out.nollie = false;
    }
    return out;
  }

  private readPad(): void {
    const p = (navigator.getGamepads?.() ?? []).find((g) => g?.connected && g.axes.length >= 2);
    if (!p) {
      this.pad.x = this.pad.y = this.pad.rx = this.pad.ry = 0;
      this.pad.jump = this.pad.grab = false;
      return;
    }
    const axis = (i: number): number => (i < p.axes.length && Math.abs(p.axes[i]!) > 0.15 ? p.axes[i]! : 0);
    const on = (i: number): boolean => Boolean(p.buttons[i]?.pressed);
    this.pad.x = axis(0);
    this.pad.y = -axis(1) || (p.buttons[7]?.value ?? 0) - (p.buttons[6]?.value ?? 0);
    this.pad.rx = axis(2);
    this.pad.ry = -axis(3);
    if (this.body.kind === "kite" && (this.pad.rx !== 0 || this.pad.ry !== 0)) {
      const pop = this.boardStick.move(this.pad.rx, this.pad.ry, performance.now() / 1000);
      if (pop) this.pendingPop = pop;
    }
    this.pad.jump = on(0);
    this.pad.grab = on(2) || on(3);
    const now = (on(8) ? 1 : 0) | (on(9) || on(13) ? 2 : 0) | (on(1) ? 4 : 0) | (on(12) ? 8 : 0);
    const fresh = now & ~this.pad.was;
    this.pad.was = now;
    if (fresh & 1) this.nextView();
    if (fresh & 2) this.reset();
    if (fresh & 4) this.stop(true);
    if (fresh & 8) this.mark();
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey) return;
    if (/^(Arrow|Space|Key[WASDECRTIJKLN]$|Escape|Digit[1-5]$)/.test(e.code)) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === "KeyN" && this.body.kind === "kite") this.pendingPop = { power: 0.75, nollie: true };
    else if (e.code === "KeyC") this.nextView();
    else if (e.code === "KeyR") this.reset();
    else if (e.code === "KeyT") this.mark();
    else if (e.code === "Escape") this.stop(true);
    else if (/^Digit[1-5]$/.test(e.code)) {
      this.views.pick(this.views.all[Number(e.code[5]) - 1]!.id);
      this.nameView();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.held.clear();
  };

  private nextView(): void {
    this.views.pick();
    this.nameView();
  }

  private nameView(): void {
    this.camInit = false;
    setRideButton(this.el.cam ?? null, `Kamera: ${this.views.name}`);
  }

  private mark(): void {
    const { body } = this;
    this.start = { x: body.x, z: body.z, yaw: body.yaw };
    playSfx("toggle");
    this.say("Marker gesetzt", "good");
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    this.replayList.length = 0;
    if (this.craft) this.replayList.push(this.craft.root);
    return this.replayList;
  }
  outsideView(v: OutsideVisibility): void { v.set(this.craft?.rider, true); }

  get models(): THREE.Object3D[] { return this.craft ? [this.craft.root] : []; }

  reset(): void {
    this.combo.drop();
    this.body.place(this.start.x, this.start.z, this.start.yaw, this.sea!);
    this.boardStick.reset();
    this.pendingPop = null;
    this.trailCount = 0;
    this.camInit = false;
  }

  private buzz(ms: number): void {
    if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(ms);
  }

  // ---------------------------------------------------------------- camera

  private moveCamera(dt: number): void {
    const camera = this.opts!.camera;
    const b = this.body;
    const view = this.views.id;
    const cam = this.views.cam;
    const cut = !this.camInit;
    const size = CRAFT_SIZE[b.kind];
    this.camInit = true;
    this.camYaw = cut ? b.yaw : this.camYaw + wrapTurn(b.yaw - this.camYaw) * (1 - Math.exp(-(b.mode === "air" ? 1.4 : 3.2) * dt));
    if (view === "helm") {
      this.craft!.rider.visible = false;
      this.camYaw = b.yaw;
      const dir = b.yaw - cam.yaw;
      const at = this.pos.set(0, size.eye, b.kind === "sail" ? -0.9 : b.kind === "boat" ? -1.1 : b.kind === "dolphin" ? -0.5 : -0.05);
      at.applyAxisAngle(UP, b.yaw);
      camera.position.set(b.x + at.x, Math.max(b.y + at.y, this.sea!.height(b.x, b.z) + 0.55), b.z + at.z);
      const tilt = Math.max(-1.2, Math.min(1.1, -0.14 + cam.lift));
      camera.lookAt(camera.position.x + Math.sin(dir) * Math.cos(tilt), camera.position.y + Math.sin(tilt), camera.position.z + Math.cos(dir) * Math.cos(tilt));
      this.eyes.apply(camera, dt, this.pivot.set(b.x, b.y + 0.8, b.z), b.yaw, { turn: b.mode === "air" ? b.spin : 0, flip: b.flip, roll: b.roll * 0.6 });
      this.zoomTo(camera, Math.min(100, 74 * cam.zoom), cut, dt);
      return;
    }
    this.craft!.rider.visible = true;
    const wide = 1 + Math.max(0, Math.min(0.45, (1.1 - camera.aspect) * 0.7));
    const more = b.kind === "sail" || b.kind === "boat" ? 1.75 : b.kind === "kite" ? 1.45 : 1;
    const [far, high, ahead, lens] = view === "tief" ? [5, 0.9, 2, 66] : view === "weit" ? [13, 5.4, 3, 52] : view === "oben" ? [9, 14, 2, 52] : [7, 2.6, 2.4, 58];
    // Up with a jump, but the water stays in the picture
    const goal = b.mode === "under" ? this.sea!.height(b.x, b.z) : b.y;
    this.camY = cut ? goal : this.camY + (goal - this.camY) * (1 - Math.exp(-(b.mode === "air" ? 5 : 7) * dt));
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    const fly = b.mode === "air" ? Math.min(1, b.airTime) : 0;
    this.pivot.set(b.x, this.camY + size.eye * 0.75, b.z);
    this.pos.set(b.x - fx * (far * more + fly * 1.6), this.camY + high * more + fly, b.z - fz * (far * more + fly * 1.6));
    this.look.set(b.x + fx * ahead, this.camY + size.eye * 0.6 * (more > 1 ? 1.6 : 1), b.z + fz * ahead);
    cam.apply(this.pos, this.look, this.pivot, -Infinity);
    if (cam.yaw !== 0) this.look.lerp(this.pivot, Math.min(1, Math.abs(cam.yaw)));
    this.pos.sub(this.pivot).multiplyScalar(wide).add(this.pivot);
    if (cut) {
      this.camPos.copy(this.pos);
      this.camLook.copy(this.look);
    } else {
      this.camPos.lerp(this.pos, 1 - Math.exp(-dt * 8));
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 13));
    }
    // Never under a wave
    this.camPos.y = Math.max(this.camPos.y, this.sea!.height(this.camPos.x, this.camPos.z) + 0.6);
    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);
    this.zoomTo(camera, lens + Math.min(10, b.speed * 0.5), cut, dt);
  }

  private zoomTo(camera: THREE.PerspectiveCamera, fov: number, cut: boolean, dt: number): void {
    camera.fov += (fov - camera.fov) * (cut ? 1 : Math.min(1, dt * 5));
    camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- display

  private mountHud(): void {
    const kind = this.body.kind;
    const kite = kind === "kite";
    const windy = WATER_KINDS[kind].wind;
    const jumps = kind !== "sail" && kind !== "boat";
    const word = kind === "dolphin" ? "Tauchen" : "Sprung";
    const hud = document.createElement("div");
    hud.className = "skate-hud";
    const pads = kite
      ? `<div class="sk-pads">
        <div class="sk-stick" data-r="stick" aria-label="Brett lenken, in der Luft Spin und Salto"><i></i><span class="t">Vor</span><span class="b">Bremse</span></div>
        <div class="sk-right">
          <div class="sk-holds"><button type="button" class="sk-hold" data-h="grab">Grab</button></div>
          <div class="sk-stick sk-tricks" data-r="kiteStick" aria-label="Schirm steuern: links/rechts schwenken, runter für Zug, hoch schnippen für Ollie"><i></i><span class="t">Ollie</span><span class="l">Kite</span><span class="r">Kite</span><span class="b">Zug</span></div>
        </div>
      </div>`
      : `<div class="sk-pads">
        <div class="sk-stick" data-r="stick" aria-label="Lenken und Gas"><i></i><span class="t">${windy ? "Segel dicht" : "Gas"}</span><span class="b">Bremse</span></div>
        <div class="sk-right">${jumps ? `
          <button type="button" class="sk-hold" data-h="grab">Grab</button>
          <button type="button" class="sk-hold wr-jump" data-h="jump"><i data-r="load"></i><span>${word}</span></button>` : ""}
        </div>
      </div>`;
    const keys = kite
      ? `<div class="sk-keys"><span><kbd>W A S D</kbd> Brett, in der Luft Spin &amp; Salto</span><span><kbd>I J K L</kbd> Schirm / Rail quer</span><span><kbd>Leertaste</kbd> Ollie</span><span><kbd>N</kbd> Nollie</span><span><kbd>E</kbd> Grab</span><span><kbd>C</kbd> Kamera</span><span><kbd>T</kbd> Start setzen</span><span><kbd>R</kbd> zum Start</span></div>`
      : `<div class="sk-keys"><span><kbd>W A S D</kbd> fahren${jumps ? ", in der Luft drehen" : ""}</span>${jumps ? `<span><kbd>Leertaste</kbd> halten, loslassen: ${kind === "dolphin" ? "tauchen, springen" : "Sprung"}</span><span><kbd>E</kbd> Grab</span>` : ""}<span><kbd>C</kbd> Kamera</span><span><kbd>T</kbd> Start setzen</span><span><kbd>R</kbd> zum Start</span></div>`;
    hud.innerHTML = `
      <div class="sk-top">
        <div class="wr-left">
          <div class="sk-card">${kind === "boat" ? "" : '<b data-r="total">0</b><span>Punkte</span>'}<span class="sk-best"><b data-r="speed">0</b> km/h</span></div>
          ${windy ? '<div class="wr-wind" data-r="windBox" aria-label="Windrichtung"><span class="wr-compass"><svg viewBox="0 0 40 40" data-r="arrow" aria-hidden="true"><circle cx="20" cy="20" r="17" class="wr-ring"/><path d="M20 5 29 29 20 24 11 29Z"/></svg></span><span class="wr-wind-copy"><small>Wind</small><b data-r="wind"></b></span></div>' : ""}
        </div>
        <div class="sk-actions">
          <button type="button" class="sk-btn" data-a="cam">${rideButtonInner("camera", `Kamera: ${this.views.name}`)}</button>
          <button type="button" class="sk-btn" data-a="mark" title="Marker hierher setzen (T)">${rideButtonInner("flag", "Marker setzen")}</button>
          <button type="button" class="sk-btn" data-a="reset">${rideButtonInner("spot", "Zum Marker")}</button>
          <button type="button" class="sk-btn sk-exit" data-a="exit" aria-label="Beenden">${rideButtonInner("exit", "Beenden")}</button>
        </div>
      </div>
      <div class="sk-say" data-r="say" role="status"></div>
      <div class="sk-combo" data-r="combo" hidden>
        <p data-r="names"></p>
        <div class="sk-worth"><b data-r="base"></b><i data-r="factor"></i></div>
      </div>
      ${pads}
      ${keys}`;
    document.body.append(hud);
    this.hud = hud;
    for (const key of Object.keys(this.el)) delete this.el[key];
    for (const key of Object.keys(this.shown)) delete this.shown[key];
    for (const node of hud.querySelectorAll<HTMLElement>("[data-r]")) this.el[node.dataset.r!] = node;
    this.el.cam = hud.querySelector<HTMLElement>('[data-a="cam"]')!;
    const acts: Record<string, () => void> = { cam: () => this.nextView(), mark: () => this.mark(), reset: () => this.reset(), exit: () => this.stop(true) };
    for (const b of hud.querySelectorAll<HTMLElement>("[data-a]")) b.addEventListener("click", () => acts[b.dataset.a!]!());
    for (const b of hud.querySelectorAll<HTMLElement>("[data-h]")) {
      const set = (on: boolean): void => {
        if (on) this.held.add(b.dataset.h!);
        else this.held.delete(b.dataset.h!);
        b.classList.toggle("on", on);
      };
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
      for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(end, () => set(false));
    }
    this.stick = new PadStick(this.el.stick!, () => {});
    this.kiteStick = this.el.kiteStick
      ? new PadStick(this.el.kiteStick, () => {
          const { x, y } = this.kiteStick ?? { x: 0, y: 0 };
          if (x === 0 && y === 0) return this.boardStick.reset();
          const pop = this.boardStick.move(x, y, performance.now() / 1000);
          if (pop) this.pendingPop = pop;
        })
      : null;
    hud.addEventListener("contextmenu", (e) => e.preventDefault());
    sportGoals.begin("water", (design) => this.craft?.wear(design));
  }

  private set(name: string, text: string): void {
    if (this.shown[name] === text) return;
    this.shown[name] = text;
    this.el[name]!.textContent = text;
  }

  private say(text: string, tone: "" | "good" | "bad" = "", seconds = 1.2): void {
    if (!this.hud) return;
    this.set("say", text);
    this.el.say!.dataset.tone = tone;
    this.el.say!.classList.add("on");
    this.sayLeft = seconds;
  }

  private paintHud(dt: number): void {
    const b = this.body;
    const c = this.combo;
    if (this.el.total) this.set("total", c.total.toLocaleString("de-DE"));
    this.set("speed", String(Math.round(b.speed * 3.6)));
    const on = String(c.factor > 0);
    if (this.shown.comboOn !== on) {
      this.shown.comboOn = on;
      this.el.combo!.hidden = c.factor === 0;
    }
    if (c.factor > 0) {
      this.set("names", c.names.slice(-4).join(" + "));
      this.set("base", Math.round(c.base).toLocaleString("de-DE"));
      this.set("factor", `× ${c.factor}`);
    }
    if (this.el.load) this.style("load", `scaleY(${(Math.round(b.load * 20) / 20).toFixed(2)})`);
    if (this.el.arrow) {
      // As seen on the screen: up = the wind blows away from the player
      const look = this.camYaw - this.views.cam.yaw;
      const turn = Math.round((wrapTurn(look - Math.atan2(waterWind.x, waterWind.z)) * 180) / Math.PI / 4) * 4;
      this.style("arrow", `rotate(${turn}deg)`);
      const course = windCourse(b.yaw, waterWind);
      const against = Math.sin(b.yaw) * waterWind.x + Math.cos(b.yaw) * waterWind.z < 0;
      const label = course < 0.3 ? "Gegen den Wind" : course > 0.88 ? "Bester Kurs" : against ? "Hart am Wind" : "Wind von hinten";
      const tone = course < 0.3 ? "bad" : course > 0.88 ? "good" : "";
      this.set("wind", label);
      if (this.el.windBox && this.shown.windTone !== tone) {
        this.shown.windTone = tone;
        this.el.windBox.dataset.tone = tone;
      }
    }
    if (this.sayLeft > 0 && (this.sayLeft -= dt) <= 0) this.el.say!.classList.remove("on");
  }

  private style(name: string, transform: string): void {
    if (this.shown[name + "T"] === transform) return;
    this.shown[name + "T"] = transform;
    this.el[name]!.style.transform = transform;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

function foamStrip(): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * COLS * 3), 3));
  geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(TRAIL * COLS * 4).fill(1), 4));
  const index: number[] = [];
  for (let i = 0; i < TRAIL - 1; i += 1) for (let c = 0; c < COLS - 1; c += 1) {
    const a = i * COLS + c;
    index.push(a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS);
  }
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
