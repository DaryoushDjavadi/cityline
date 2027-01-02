/**
 * Skateboarding: a ride through the skate park and the streets around it.
 * skatePhysics.ts moves the board, skateTricks.ts reads the trick stick, skateCombo.ts counts; here is the figure, the camera and the display.
 */
import { streetGround, streetY } from "../render/roadTiles.ts";
import { sportGoals } from "./sportGoals.ts";
import { wearBoard } from "./boardStyles.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { RideMarker } from "../render/rideMarker.ts";
import { EyeCam } from "./eyeCam.ts";
import { cellIndex, cityBlocked, inBounds, isRoad, onSlab, ServiceKind, siteHeight, skateLines, slabGap, skateSites, streetLines, streetPieces, streetTop, padUnder, padDeckY, onWater, isManualPad, worldToCell, type CityState, type SkateLine, type SkatePiece, type SkateSite, type SnowboardPosePayload } from "../../../shared/src/index.ts";
import { loopSound, playSfx } from "../audio/sfx.ts";
import { makeWinterAvatarConfig } from "../render/skiResortLayer.ts";
import { SKATE_SCALE } from "../render/skateRider.ts";
import { SkateFigure } from "./skateFigure.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { PadStick } from "./padStick.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { RideViews } from "./rideViews.ts";
import { SkateBody, type SkateEvent, type SkateInput, type SkateWorld } from "./skatePhysics.ts";
import type { AvatarConfig } from "../ui/avatarConfig.ts";
import { HEAD, STEP_OVER } from "./citySolids.ts";
import { SkateCombo } from "./skateCombo.ts";
import { SKATE_TRICKS, TrickStick, type SkateTrickId } from "./skateTricks.ts";

const FLIPS = new Set<string>(Object.values(SKATE_TRICKS).map((trick) => trick.name));

/** A place to ride in. The city is one, a garden another. */
export interface RidePlace extends SkateWorld {
  refresh(city: CityState): void;
  follow(x: number, z: number): void;
  underWheels(x: number, z: number): "rollWood" | "rollStreet" | "rollRough";
}

export interface SkateStart {
  /** Somewhere else than in the city. */
  place?: RidePlace;
  avatar?: AvatarConfig | null;
  playerId?: string;
  playerName?: string;
  onPose?: (pose: SnowboardPosePayload) => void;
  onDismount?: (x: number, z: number, yaw: number) => void;
  onStop?: () => void;
  /** Points banked: people around may cheer. */
  onShow?: (x: number, z: number) => void;
  street?: StreetProps;
}

type View = "hinten" | "tief" | "weit" | "oben" | "helm";
const KEYS: Record<string, SkateTrickId> = { KeyJ: "kickflip", KeyL: "heelflip", KeyK: "shove", KeyI: "tre", KeyU: "varial", KeyO: "laser" };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const BEST = "cityline-skate-best";

/** What stands around in the city and can be ridden on (see CitySolids). */
export interface StreetProps {
  topAt(x: number, z: number): number;
  linesNear(x: number, z: number): SkateLine[];
  step: number;
}

/** Ground of the whole city with the parks laid on top. */
export class CitySkateWorld implements RidePlace {
  lines: SkateLine[] = [];
  private sites: SkateSite[] = [];
  private near: SkateSite | null = null;
  private stamp = "";
  private free: readonly SkatePiece[] = [];
  private customRails: unknown = null;

  private parkLines: SkateLine[] = [];
  private around: SkateLine[] = [];

  /** street: benches, walls and boxes of the city as they are drawn. */
  constructor(private city: CityState, private readonly street: StreetProps | null = null) {
    this.refresh(city);
  }

  /** Only edges close by are looked at. */
  follow(x: number, z: number): void {
    const near = this.street?.linesNear(x, z) ?? this.around;
    if (near === this.around) return;
    this.around = near;
    this.lines = [...this.parkLines, ...near];
  }

  refresh(city: CityState): void {
    const parks = skateSites(city);
    const free = streetPieces(city);
    const rails = city.progress?.customRails ?? null;
    if (city === this.city && free === this.free && rails === this.customRails && parks.length === this.sites.length && parks.every((p, i) => p === this.sites[i])) return;
    const stamp = parks.map((p) => `${p.cell}:${p.y}:${JSON.stringify(p.pieces)}`).join("|") + JSON.stringify(free) + JSON.stringify(rails);
    this.city = city;
    this.sites = parks;
    this.free = free;
    this.customRails = rails;
    this.near = null;
    if (stamp === this.stamp) return;
    this.stamp = stamp;
    this.parkLines = parks.flatMap((s) => skateLines(s.pieces).map((l) => ({ ...l, ax: l.ax + s.x, ay: l.ay + s.y, az: l.az + s.z, bx: l.bx + s.x, by: l.by + s.y, bz: l.bz + s.z })));
    this.parkLines.push(...streetLines(city, (x, z) => streetGround(city, x, z)));
    for (const piece of streetPieces(city)) {
      if (!isManualPad(piece.k) || !onWater(city, piece.x, piece.z)) continue;
      const deck = padDeckY(city, piece, (px, pz) => streetGround(city, px, pz));
      for (const line of this.parkLines) {
        const mx = (line.ax + line.bx) / 2;
        const mz = (line.az + line.bz) / 2;
        if (padUnder(city, mx, mz, 0.05) === piece) {
          line.ay = deck;
          line.by = deck;
        }
      }
    }
    this.lines = [...this.parkLines, ...this.around];
  }

  private site(x: number, z: number, room = 0): SkateSite | null {
    const close = (s: SkateSite): boolean => slabGap(s, x, z) <= room;
    if (this.near && close(this.near)) return this.near;
    this.near = this.sites.find(close) ?? null;
    return this.near;
  }

  height(x: number, z: number): number {
    const site = this.site(x, z, 1.2);
    if (site && onSlab(site, x, z)) return siteHeight(site, x, z);
    const pad = padUnder(this.city, x, z);
    if (pad && onWater(this.city, pad.x, pad.z)) return padDeckY(this.city, pad, (px, pz) => streetGround(this.city, px, pz));
    const ground = Math.max(streetY(this.city, x, z) + (this.lot(x, z) ? 0.1 : 0), this.street?.topAt(x, z) ?? -Infinity);
    if (!site || site.y - ground > 0.7) return ground;
    // A low edge gets a small wedge, so nobody is stuck in front of the slab
    const away = slabGap(site, x, z);
    return ground + (site.y - ground) * Math.max(0, 1 - away / 1.2);
  }

  /** What the wheels roll on: hollow ramps, smooth ground or grass and earth. */
  underWheels(x: number, z: number): "rollWood" | "rollStreet" | "rollRough" {
    const site = this.site(x, z, 1.2);
    if (site && onSlab(site, x, z)) return siteHeight(site, x, z) - site.y > 0.06 ? "rollWood" : "rollStreet";
    if (streetTop(this.city, x, z) > 0.06) return "rollWood";
    return this.paved(x, z) ? "rollStreet" : "rollRough";
  }

  private paved(x: number, z: number): boolean {
    const c = worldToCell(this.city, x, z);
    if (!c || !inBounds(this.city, c.x, c.y)) return false;
    const i = cellIndex(this.city, c.x, c.y);
    return isRoad(this.city, i) || this.city.services[i] === ServiceKind.Parking;
  }

  private lot(x: number, z: number): boolean {
    const c = worldToCell(this.city, x, z);
    return Boolean(c && inBounds(this.city, c.x, c.y) && this.city.services[cellIndex(this.city, c.x, c.y)] === ServiceKind.Parking);
  }

  rough(x: number, z: number): boolean {
    const site = this.site(x, z, 1.2);
    return !(site !== null) && !this.paved(x, z) && streetTop(this.city, x, z) === 0;
  }

  blocked(x: number, z: number): boolean {
    const site = this.site(x, z);
    if (padUnder(this.city, x, z, 0.05)) return false;
    return !(site && onSlab(site, x, z)) && cityBlocked(this.city, x, z, 0.3);
  }
}

export class SkateRide {
  active = false;
  readonly body = new SkateBody({ height: () => 0, rough: () => false, blocked: () => false, lines: [] });
  readonly combo = new SkateCombo();
  private world: RidePlace | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private city: CityState | null = null;
  private opts: SkateStart = {};
  private figure: SkateFigure | null = null;
  private readonly keys = new Set<string>();
  private readonly tricks = new TrickStick();
  private left: PadStick | null = null;
  private right: PadStick | null = null;
  private readonly held = new Set<string>();
  private padButtons = 0;
  private script: Partial<SkateInput> | null = null;
  private readonly eyes = new EyeCam();
  private readonly views = new RideViews<View>("cityline-skate-cam", [
    { id: "hinten", name: "Hinten" },
    { id: "tief", name: "Tief" },
    { id: "weit", name: "Weit" },
    { id: "oben", name: "Oben" },
    { id: "helm", name: "Helm" },
  ]);
  private hud: HTMLDivElement | null = null;
  private readonly el: Record<string, HTMLElement> = {};
  private readonly shown: Record<string, string> = {};
  private best = 0;
  private start = { x: 0, z: 0, yaw: 0 };
  private readonly marker = new RideMarker();

  // Drawing
  private camYaw = 0;
  private camInit = false;
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private camLift = 0;
  private shake = 0;
  private stopTime = 0;
  private poseWait = 0;
  private sayLeft = 0;
  private clock = 0;
  private toSteady = 0;

  begin(scene: THREE.Scene, camera: THREE.PerspectiveCamera, city: CityState, at: { x: number; z: number; yaw: number }, opts: SkateStart = {}): void {
    if (this.active) this.stop(false);
    this.active = true;
    this.scene = scene;
    this.camera = camera;
    this.city = city;
    this.opts = opts;
    this.world = opts.place ?? new CitySkateWorld(city, opts.street ?? null);
    if (opts.street) opts.street.step = HEAD - 0.01;
    this.body.world = this.world;
    this.start = at;
    this.body.place(at.x, at.z, at.yaw);
    this.body.events = [];
    this.combo.drop();
    this.combo.total = 0;
    this.combo.best = 0;
    this.keys.clear();
    this.held.clear();
    this.tricks.reset();
    this.script = null;
    this.camInit = false;
    this.camYaw = at.yaw;
    this.shake = 0;
    this.stopTime = 0;
    try {
      this.best = Number(localStorage.getItem(BEST)) || 0;
    } catch {
      this.best = 0;
    }

    this.figure = new SkateFigure(opts.avatar ?? makeWinterAvatarConfig(7), at.yaw);
    scene.add(this.figure.root);

    document.body.classList.add("skate-mode");
    this.mountHud();
    this.views.attach();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.say("Los geht's!");
    this.draw(1 / 60, this.input());
    this.moveCamera(1 / 60);
  }

  stop(notify: boolean): void {
    if (!this.active) return;
    this.active = false;
    if (this.opts.street) this.opts.street.step = STEP_OVER;
    this.views.detach();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("skate-mode");
    this.hud?.remove();
    this.marker.clear();
    sportGoals.end();
    this.hud = null;
    this.left = this.right = null;
    this.bank(this.combo.worth);
    this.sendPose(false);
    if (this.figure) {
      this.scene?.remove(this.figure.root);
      disposeObject3D(this.figure.root);
      this.figure = null;
    }
    if (notify) this.opts.onStop?.();
  }

  /** Off the board and on foot. */
  dismount(): void {
    if (!this.active) return;
    const { x, z, yaw } = this.body;
    this.stop(false);
    this.opts.onDismount?.(x, z, yaw);
  }

  get state(): { x: number; y: number; z: number; yaw: number; speed: number; mode: string; score: number; worth: number; names: string[]; active: boolean; balance: number } {
    const b = this.body;
    return { x: b.x, y: b.y, z: b.z, yaw: b.yaw, speed: b.speed, mode: b.mode, score: this.combo.total, worth: this.combo.worth, names: [...this.combo.names], active: this.active, balance: b.balance };
  }

  /** For tests: inputs instead of keys, null gives the keys back. */
  setScript(input: Partial<SkateInput> | null): void {
    this.script = input;
  }

  trick(id: SkateTrickId | null, power = 1): boolean {
    return this.body.pop(power, id ? SKATE_TRICKS[id] : null, false);
  }

  step(dt: number): void {
    if (!this.active || !this.city) return;
    this.clock += dt;
    if ((this.toSteady -= dt) < 0) {
      this.toSteady = 0.5;
      this.world!.refresh(this.city);
      this.world!.follow(this.body.x, this.body.z);
    }
    this.readPad();
    const input = this.input();
    const b = this.body;
    const figure = this.figure!;
    figure.step(dt, b, input);
    for (const e of b.events) this.onEvent(e);
    b.events.length = 0;
    if (b.mode === "grind") this.combo.run(dt * 130);
    else if (b.manual) this.combo.run(dt * 90);
    const length = this.combo.factor;
    const won = this.combo.step(dt, b.mode !== "ground" || b.manual);
    if (won > 0) {
      this.bank(won);
      sportGoals.landed();
      sportGoals.hit("combo", won);
      sportGoals.hit("length", length);
      sportGoals.points(this.combo.total);
    }
    this.draw(dt, input);
    this.moveCamera(dt);
    this.paintHud(dt);
    const pace = Math.min(1, b.speed / 11);
    if (b.mode === "grind" && b.grind && !b.grind.stall) {
      const m = b.grind.line.m;
      loopSound(m === "wood" ? "grindWood" : m === "stone" ? "grindStone" : "grindMetal", 0.55 + pace * 0.45, pace);
    } else if (b.mode === "ground" && b.speed > 0.3) loopSound(this.world!.underWheels(b.x, b.z), (0.25 + pace * 0.75) * (b.manual ? 0.7 : 1), pace);
    if ((this.poseWait -= dt) <= 0) {
      this.poseWait = 0.08;
      this.sendPose(true);
    }
  }

  // ---------------------------------------------------------------- input

  private input(): SkateInput {
    if (this.script) return { steer: 0, push: 0, crouch: false, grab: false, hold: false, ...this.script };
    const k = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const l = this.left;
    const steer = k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + (l && Math.abs(l.x) > 0.12 ? l.x : 0) + this.pad.x;
    const push = k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + (l && Math.abs(l.y) > 0.3 ? l.y : 0) + this.pad.y;
    const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
    return {
      steer: clamp(steer),
      push: clamp(push),
      crouch: this.keys.has("Space") || this.tricks.loaded || push > 0.4,
      turn: (this.body.mode === "grind" ? k("KeyL") - k("KeyJ") : 0) || this.board.x,
      grab: this.keys.has("KeyE") || this.held.has("grab") || (this.padButtons & 1) !== 0,
      hold: this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.held.has("hold") || (this.padButtons & 2) !== 0,
    };
  }

  private readonly pad = { x: 0, y: 0 };
  private padWas = 0;

  /** Game controller: same layout as on the phone, two sticks and two buttons. */
  private readPad(): void {
    const pads = navigator.getGamepads?.() ?? [];
    const p = pads.find((g) => g?.connected && g.axes.length >= 4);
    if (!p) {
      this.pad.x = this.pad.y = 0;
      this.padButtons = 0;
      return;
    }
    const axis = (i: number): number => (Math.abs(p.axes[i]!) > 0.15 ? p.axes[i]! : 0);
    this.pad.x = axis(0);
    this.pad.y = -axis(1);
    const on = (i: number): boolean => Boolean(p.buttons[i]?.pressed);
    this.padButtons = (on(7) || on(6) || on(2) ? 1 : 0) | (on(5) || on(4) || on(3) ? 2 : 0);
    this.flick(p.axes[2]!, -p.axes[3]!);
    const now = (on(0) ? 1 : 0) | (on(9) ? 2 : 0) | (on(8) ? 4 : 0) | (on(1) ? 8 : 0) | (on(12) ? 16 : 0) | (on(13) ? 2 : 0);
    const fresh = now & ~this.padWas;
    this.padWas = now;
    if (fresh & 1) this.pop(null, 1);
    if (fresh & 2) this.reset();
    if (fresh & 4) this.nextView();
    if (fresh & 8) this.dismount();
    if (fresh & 16) this.mark();
  }

  private flick(x: number, y: number): void {
    this.board.x = Math.abs(x) > Math.abs(y) * 0.7 ? x : 0;
    const f = this.tricks.move(x, y, performance.now() / 1000);
    // In the air a push straight to a side turns the board, it is no flick; while grinding let flicks pop cleanly
    if (f && this.body.mode === "air" && Math.abs(x) > Math.abs(y) * 1.6) return;
    if (f) this.pop(f.trick?.id as SkateTrickId | undefined ?? null, f.power, f.nollie);
  }

  /** Right stick to a side: the board across. */
  private readonly board = { x: 0 };

  private pop(id: SkateTrickId | null, power: number, nollie = false): void {
    this.body.pop(power, id ? SKATE_TRICKS[id] : null, nollie);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey) return;
    if (/^(Arrow|Space|Shift|Key[WASDEJKLIUOCRFNT]$|Escape|Digit[1-5]$)/.test(e.code)) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (e.repeat) return;
    this.keys.add(e.code);
    const trick = KEYS[e.code];
    if (trick && this.body.mode === "grind" && (e.code === "KeyJ" || e.code === "KeyL")) return;
    if (trick) this.pop(trick, 1);
    else if (e.code === "KeyN") this.pop(null, 1, true);
    else if (e.code === "KeyC") this.nextView();
    else if (e.code === "KeyR") this.reset();
    else if (e.code === "KeyT") this.mark();
    else if (e.code === "KeyF") this.dismount();
    else if (e.code === "Escape") this.stop(true);
    else if (/^Digit[1-5]$/.test(e.code)) {
      this.views.pick(this.views.all[Number(e.code[5]) - 1]!.id);
      this.nameView();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    // Space: hold to bend the knees, let go to jump
    if (e.code === "Space" && this.keys.has("Space")) this.pop(null, 1);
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

  /** Session marker: from here every new try starts. */
  private mark(): void {
    const { body } = this;
    if (body.mode !== "ground") return this.say("Erst landen");
    this.start = { x: body.x, z: body.z, yaw: this.figure!.yaw };
    this.marker.set(this.scene!, { x: body.x, y: body.y, z: body.z, yaw: this.start.yaw });
    playSfx("toggle");
    this.say("Marker gesetzt", "good");
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    this.replayList.length = 0;
    if (this.figure) this.replayList.push(this.figure.root);
    return this.replayList;
  }
  outsideView(v: OutsideVisibility): void { v.set(this.figure?.figure, true); }

  get models(): THREE.Object3D[] { return this.figure ? [this.figure.root] : []; }

  reset(): void {
    this.combo.drop();
    this.body.place(this.start.x, this.start.z, this.start.yaw);
    this.camYaw = this.start.yaw;
    this.camInit = false;
    this.say("Neuer Versuch");
  }

  // ---------------------------------------------------------------- what happened

  private onEvent(e: SkateEvent): void {
    if (e.type === "pop") {
      this.figure!.pop();
      playSfx("skatePop");
      this.buzz(12);
    } else if (e.type === "trick") {
      sportGoals.tried(e.name);
      // The plain ollie only opens a combo, it does not multiply it
      if (e.name === "Ollie" || e.name === "Nollie") this.combo.run(e.points);
      else this.combo.add(e.name, e.points);
      if (e.name === "Ollie" || e.name === "Nollie") sportGoals.hit("ollie");
      else if (FLIPS.has(e.name)) sportGoals.hit("fliptrick");
    } else if (e.type === "grind") {
      if (e.change === "again") return;
      sportGoals.tried(e.name);
      this.combo.add(e.name, e.change ? 120 : 150);
      if (!e.change) sportGoals.hit("grind");
      playSfx("skatePop");
      this.buzz(20);
    } else if (e.type === "manual") {
      this.combo.add("Manual", 100);
      sportGoals.tried("Manual");
      sportGoals.hit("manual");
    } else if (e.type === "land") {
      playSfx("skateLand");
      this.shake = Math.min(0.5, e.hard * 0.05);
      this.buzz(e.clean ? 15 : 35);
      if (!e.clean && this.combo.factor > 0) this.say("Wackelig!");
      // A lone ollie is no combo and never gets banked
      if (this.combo.factor === 0) sportGoals.landed();
    } else if (e.type === "bail") {
      const lost = this.combo.drop();
      sportGoals.failed();
      this.say(lost > 0 ? `${e.why} · ${lost.toLocaleString("de-DE")} weg` : e.why, "bad", 1.6);
      this.shake = 0.8;
      playSfx("punch");
      this.buzz(90);
    }
  }

  private buzz(ms: number): void {
    if (matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(ms);
  }

  private bank(won: number): void {
    if (won <= 0) return;
    if (won >= 300) this.opts.onShow?.(this.body.x, this.body.z);
    this.combo.best = Math.max(this.combo.best, won);
    const record = won > this.best && won >= 500;
    if (won > this.best) {
      this.best = won;
      try {
        localStorage.setItem(BEST, String(won));
      } catch {
        // storage blocked
      }
    }
    if (!this.hud) return;
    this.say(record ? `Rekord! + ${won.toLocaleString("de-DE")}` : `+ ${won.toLocaleString("de-DE")}`, "good", record ? 2.4 : 1.4);
    playSfx(record ? "achievement" : "cash");
  }

  private draw(dt: number, input: SkateInput): void {
    const b = this.body;
    this.figure!.update(dt, b, input, this.tricks.loaded || this.keys.has("Space") || Boolean(this.script?.crouch), this.world!.height(b.x, b.z));
  }

  // ---------------------------------------------------------------- camera

  private moveCamera(dt: number): void {
    const camera = this.camera;
    if (!camera) return;
    const b = this.body;
    const cam = this.views.cam;
    const view = this.views.id;
    const cut = !this.camInit;
    // Pointing along the ride; on a ramp it waits until the way back is clear
    const lazy = b.vert ? 0.5 : b.mode === "ground" ? 3.6 : 2;
    this.camYaw = cut ? b.yaw : this.camYaw + wrap(b.yaw - this.camYaw) * (1 - Math.exp(-lazy * dt));
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    const eye = 1.35 * SKATE_SCALE;

    if (view === "helm") {
      const dir = b.yaw - cam.yaw;
      this.camYaw = b.yaw;
      camera.position.set(b.x, b.y + 1.62 * SKATE_SCALE, b.z);
      const tilt = Math.max(-1.2, Math.min(1.1, -0.22 + cam.lift));
      camera.lookAt(camera.position.x + Math.sin(dir) * Math.cos(tilt), camera.position.y + Math.sin(tilt), camera.position.z + Math.cos(dir) * Math.cos(tilt));
      this.eyes.apply(camera, dt, this.pivot.set(b.x, b.y + 0.9 * SKATE_SCALE, b.z), b.yaw, { turn: b.mode === "air" ? b.spin.angle : 0, flip: 0, roll: 0 });
      this.eyes.tilt(camera, this.pivot.set(b.x, b.y, b.z), this.figure!.up);
      camera.fov += (Math.min(100, 78 * cam.zoom) - camera.fov) * (cut ? 1 : Math.min(1, dt * 8));
      camera.updateProjectionMatrix();
      this.figure!.figure.visible = false;
      this.camInit = true;
      return;
    }
    this.figure!.figure.visible = true;
    const wide = 1 + Math.max(0, Math.min(0.45, (1.1 - camera.aspect) * 0.7));
    const [far, high, ahead, lens] = view === "tief" ? [3.5, 0.6, 1.4, 68] : view === "weit" ? [9.5, 4.2, 2.4, 54] : view === "oben" ? [7.5, 11, 2, 52] : [5.4, 2.1, 2, 58];
    const fly = b.mode === "air" ? Math.min(1, b.airTime * 1.5) : 0;
    this.camLift += (Math.max(0, b.y - this.world!.height(b.x, b.z)) - this.camLift) * (1 - Math.exp(-4 * dt));
    this.pivot.set(b.x, b.y + eye * 0.75, b.z);
    this.pos.set(b.x - fx * (far + fly * 0.9), b.y + high + 0.2 * this.camLift, b.z - fz * (far + fly * 0.9));
    this.look.set(b.x + fx * ahead, b.y + eye * (view === "tief" ? 0.62 : 0.55), b.z + fz * ahead);
    cam.apply(this.pos, this.look, this.pivot, -Infinity);
    if (cam.yaw !== 0) this.look.lerp(this.pivot, Math.min(1, Math.abs(cam.yaw)));
    this.pos.sub(this.pivot).multiplyScalar(wide).add(this.pivot);
    // Over the ramps (and their railings) between the camera and the rider
    let clear = this.pos.y;
    for (let t = 0; t < 0.8; t += 0.13) {
      const h = this.world!.height(this.pos.x + (b.x - this.pos.x) * t, this.pos.z + (b.z - this.pos.z) * t);
      clear = Math.max(clear, (h + (h > b.y + 1.2 ? 1.2 : 0.45) - t * this.pivot.y) / (1 - t));
    }
    this.pos.y = Math.min(clear, this.pos.y + 6);
    if (cut) {
      this.camPos.copy(this.pos);
      this.camLook.copy(this.look);
      this.camInit = true;
    } else {
      this.camPos.lerp(this.pos, 1 - Math.exp(-dt * 8));
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 13));
    }
    this.camPos.y = Math.max(this.camPos.y, this.world!.height(this.camPos.x, this.camPos.z) + 0.35);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    camera.position.copy(this.camPos);
    camera.position.y += Math.sin(this.clock * 46) * this.shake * this.shake * 0.12;
    camera.lookAt(this.camLook);
    const fov = lens + Math.min(9, b.speed * 0.7);
    camera.fov += (fov - camera.fov) * (cut ? 1 : Math.min(1, dt * 5));
    camera.updateProjectionMatrix();
  }

  get pose(): Omit<SnowboardPosePayload, "playerId" | "name" | "active"> {
    const b = this.body;
    return {
      x: b.x, y: b.y, z: b.z, yaw: this.figure!.yaw, pitch: Math.atan(b.mode === "ground" ? b.rise : 0), roll: 0, speed: b.speed,
      trick: b.flip ? b.flip.trick.name : b.grabbing ? "Grab" : "", grinding: b.mode === "grind", airborne: b.mode === "air", lookSeed: 7, gear: "skate",
    };
  }

  private sendPose(active: boolean): void {
    this.opts.onPose?.({ playerId: this.opts.playerId ?? "", name: this.opts.playerName ?? "Spieler", ...this.pose, active });
  }

  // ---------------------------------------------------------------- display

  private mountHud(): void {
    const hud = document.createElement("div");
    hud.className = "skate-hud";
    hud.innerHTML = `
      <div class="sk-top">
        <div class="sk-card"><b data-r="total">0</b><span>Punkte</span><span class="sk-best">Beste Kombo <b data-r="best">0</b></span></div>
        <div class="sk-actions">
          <button type="button" class="sk-btn" data-a="cam">${rideButtonInner("camera", `Kamera: ${this.views.name}`)}</button>
          <button type="button" class="sk-btn" data-a="mark" title="Marker hierher setzen (T)">${rideButtonInner("flag", "Marker setzen")}</button>
          <button type="button" class="sk-btn" data-a="reset">${rideButtonInner("spot", "Zum Marker")}</button>
          <button type="button" class="sk-btn" data-a="walk">Absteigen</button>
          <button type="button" class="sk-btn sk-exit" data-a="exit" aria-label="Beenden">${rideButtonInner("exit", "Beenden")}</button>
        </div>
      </div>
      <div class="sk-say" data-r="say" role="status"></div>
      <div class="sk-combo" data-r="combo" hidden>
        <p data-r="names"></p>
        <div class="sk-worth"><b data-r="base"></b><i data-r="factor"></i></div>
        <div class="sk-left"><i data-r="left"></i></div>
      </div>
      <div class="sk-balance" data-r="balance" hidden><i></i><b data-r="needle"></b><span>Gleichgewicht</span></div>
      <div class="sk-pads">
        <div class="sk-stick" data-r="stickL" aria-label="Lenken und Schwung"><i></i><span class="t">Schwung</span><span class="b">Bremse</span></div>
        <div class="sk-right">
          <div class="sk-holds">
            <button type="button" class="sk-hold" data-h="grab">Grab</button>
            <button type="button" class="sk-hold" data-h="hold">Manual</button>
          </div>
          <div class="sk-stick sk-tricks" data-r="stickR" aria-label="Tricks: nach unten ziehen, dann schnippen"><i></i><span class="t">Ollie</span><span class="l">Quer</span><span class="r">Quer</span><span class="b">Knie</span></div>
        </div>
      </div>
      <div class="sk-keys">
        <span><kbd>W A S D</kbd> fahren</span><span><kbd>Leertaste</kbd> halten, loslassen: Ollie</span><span><kbd>J</kbd> Kickflip</span><span><kbd>L</kbd> Heelflip</span><span><kbd>K</kbd> Shove-it</span><span><kbd>I</kbd> 360 Flip</span><span><kbd>J L</kbd> im Grind: Brett drehen</span><span><kbd>E</kbd> Grab</span><span><kbd>Umschalt</kbd> Manual</span><span><kbd>T</kbd> Start setzen</span><span><kbd>R</kbd> zum Start</span>
      </div>`;
    document.body.append(hud);
    sportGoals.begin("skate", (design) => this.figure && wearBoard(this.figure.root, design));
    this.hud = hud;
    for (const node of hud.querySelectorAll<HTMLElement>("[data-r]")) this.el[node.dataset.r!] = node;
    this.el.cam = hud.querySelector<HTMLElement>('[data-a="cam"]')!;
    for (const key of Object.keys(this.shown)) delete this.shown[key];
    const acts: Record<string, () => void> = { cam: () => this.nextView(), mark: () => this.mark(), reset: () => this.reset(), walk: () => this.dismount(), exit: () => this.stop(true) };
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
    this.left = new PadStick(this.el.stickL!, () => {});
    this.right = new PadStick(this.el.stickR!, () => this.flick(this.right?.x ?? 0, this.right?.y ?? 0));
    hud.addEventListener("contextmenu", (e) => e.preventDefault());
    this.set("best", this.best.toLocaleString("de-DE"));
  }

  private set(name: string, text: string): void {
    if (this.shown[name] === text) return;
    this.shown[name] = text;
    this.el[name]!.textContent = text;
  }

  private show(name: string, on: boolean): void {
    if (this.shown[name + "?"] === String(on)) return;
    this.shown[name + "?"] = String(on);
    this.el[name]!.hidden = !on;
  }

  private say(text: string, tone: "" | "good" | "bad" = "", seconds = 1.2): void {
    if (!this.hud) return;
    this.set("say", text);
    this.el.say!.dataset.tone = tone;
    this.el.say!.classList.add("on");
    this.sayLeft = seconds;
  }

  private paintHud(dt: number): void {
    if (!this.hud) return;
    const c = this.combo;
    const b = this.body;
    this.set("total", c.total.toLocaleString("de-DE"));
    this.set("best", this.best.toLocaleString("de-DE"));
    this.show("combo", c.factor > 0);
    if (c.factor > 0) {
      const last = c.names.slice(-4).join(" + ");
      this.set("names", c.factor > 4 ? `… + ${last}` : last);
      this.set("base", Math.round(c.base).toLocaleString("de-DE"));
      this.set("factor", `× ${c.factor}`);
      const left = Math.round((c.left / SkateCombo.GRACE) * 40) / 40;
      if (this.shown.leftW !== String(left)) {
        this.shown.leftW = String(left);
        this.el.left!.style.transform = `scaleX(${left})`;
      }
    }
    const balance = b.mode === "grind" || b.manual;
    this.show("balance", balance);
    if (balance) {
      this.el.balance!.classList.toggle("warn", Math.abs(b.balance) > 0.62);
      this.el.balance!.classList.toggle("up", b.manual);
      this.el.needle!.style.transform = `translateX(${(b.balance * 92).toFixed(1)}px)`;
    }
    if (this.sayLeft > 0 && (this.sayLeft -= dt) <= 0) this.el.say!.classList.remove("on");
    // Standing still for a while: show what to do
    this.stopTime = b.speed < 0.3 && b.mode === "ground" ? this.stopTime + dt : 0;
  }
}

