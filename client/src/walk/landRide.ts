/**
 * Riding on land: car, BMX and snowmobile share one ride.
 * landPhysics.ts moves the body, landCraft.ts draws it; here are the ground, input, camera, tracks, smoke and the display.
 */
import { snowUnder } from "./winterSnow.ts";
import * as THREE from "three";
import type { OutsideVisibility } from "./replayModels.ts";
import { cellIndex, inBounds, isRoad, isWater, onSlab, cityBlocked, cityGroundY, skateSites, snowVisualLiftAt, worldToCell, ServiceKind, type CityState } from "../../../shared/src/index.ts";
import { loopSound, playSfx, playSound, updatePitbikeAudio } from "../audio/sfx.ts";
import { disposeObject3D } from "../render/dispose3d.ts";
import { CIVIL_CARS, LAND_CARS, LAND_SIZE, LandCraft } from "../render/landCraft.ts";
import { wallet } from "../game/wallet.ts";
import { shopItem } from "../../../shared/src/wallet.ts";
import { CarService, type FuelAct } from "./carService.ts";
import type { TruckSpot } from "./parkedTruck.ts";
import { PointPool } from "../render/surfWaves.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { BoardStick } from "./boardStick.ts";
import { EyeCam } from "./eyeCam.ts";
import { LandBody, wrapTurn, type LandEvent, type LandInput, type LandKind, type LandWorld } from "./landPhysics.ts";
import { PadStick } from "./padStick.ts";
import { rideButtonInner, setRideButton } from "./rideButtons.ts";
import { RideViews } from "./rideViews.ts";
import { SkateCombo } from "./skateCombo.ts";
import { CitySkateWorld, type StreetProps } from "./skateRide.ts";
import { sportGoals } from "./sportGoals.ts";

export interface LandRideStart {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  city: () => CityState;
  avatar?: AvatarConfig | null;
  at: { x: number; z: number; yaw: number };
  night: () => number;
  /** Cars of the city around a place. */
  traffic: (x: number, z: number) => { x: number; z: number } | null;
  /** Benches, walls and boxes of the city, for the pegs of the BMX. */
  street?: StreetProps;
  /** `spot` = the pickup that stays there. */
  onStop: (x: number, z: number, yaw: number, spot?: TruckSpot | null) => void;
  /** A car with a job instead of the own one, index in LAND_CARS. */
  duty?: number;
  /** Hit something: 0 … 1, and whether that was another car. */
  onHit?: (hard: number, car: boolean) => void;
  /** Petrol and towing, paid by the city. */
  onFuel?: (act: FuelAct, cell: number, litres: number) => void;
  /** Gets back into the pickup that stands there, and what happens first. */
  truck?: { model: number; then?: "unload" | "load" };
  /** The bike is off, the pickup stays: the rider changes over. */
  onUnload?: (spot: TruckSpot) => void;
}

type View = "hinten" | "tief" | "weit" | "oben" | "ich";
const HALF: Record<LandKind, number> = { car: 0.8, bmx: 0.3, sled: 0.55 };
const CAR_KEY = "cityline-land-auto";
const UP = new THREE.Vector3(0, 1, 0);

const mine = (index: number): boolean => !CIVIL_CARS[index]?.item || wallet.owns(CIVIL_CARS[index]!.item!);
const pickedCar = (): number => {
  try {
    const index = Math.max(0, Math.min(CIVIL_CARS.length - 1, Number(localStorage.getItem(CAR_KEY)) || 0));
    return mine(index) ? index : 0;
  } catch {
    return 0;
  }
};
export const pickCar = (index: number): void => {
  try {
    localStorage.setItem(CAR_KEY, String(index));
  } catch {
    // storage blocked: it still counts for this ride
  }
};
export { pickedCar };

/** Streets, parks, ramps, grass and snow of the city. */
export class CityLandWorld implements LandWorld {
  private readonly base: CitySkateWorld;
  /** Where the own vehicle is: a car that already touches it only stops it from coming closer. */
  own = { x: 0, z: 0 };
  /** Share of the speed left for a car with an empty tank. */
  limp = 1;
  /** Huge tyres: earth and snow hardly slow it down. */
  rugged = false;
  constructor(public city: CityState, private readonly traffic: LandRideStart["traffic"] = () => null, street: StreetProps | null = null) {
    this.base = new CitySkateWorld(city, street);
  }

  get lines(): CitySkateWorld["lines"] {
    return this.base.lines;
  }

  follow(x: number, z: number): void {
    this.base.follow(x, z);
  }

  refresh(city: CityState): void {
    this.city = city;
    this.base.refresh(city);
  }

  private cell(x: number, z: number): number {
    const c = worldToCell(this.city, x, z);
    return c && inBounds(this.city, c.x, c.y) ? cellIndex(this.city, c.x, c.y) : -1;
  }

  snow(x: number, z: number): number {
    const cell = this.cell(x, z);
    return cell < 0 || isRoad(this.city, cell) ? 0 : snowUnder(this.city, x, z);
  }

  height(x: number, z: number): number {
    const lift = this.snow(x, z) > 0.05 ? snowVisualLiftAt(this.city, x, z) : 0;
    return Math.max(this.base.height(x, z), cityGroundY(this.city, x, z) + lift);
  }

  blocked(x: number, z: number, kind: LandKind): boolean {
    const cell = this.cell(x, z);
    if (cell < 0) return true;
    if (isWater(this.city, cell) && !isRoad(this.city, cell)) return true;
    if (kind !== "bmx" && this.city.services[cell] === ServiceKind.Skatepark) {
      // Cars and snowmobiles stay out of the park
      if (skateSites(this.city).some((site) => onSlab(site, x, z))) return true;
    }
    if (kind === "bmx" ? this.base.blocked(x, z) : cityBlocked(this.city, x, z, HALF[kind])) return true;
    const other = this.traffic(x, z);
    if (!other) return false;
    const gap = Math.hypot(other.x - x, other.z - z);
    return gap < (kind === "car" ? 2.2 : 1.3) && gap < Math.hypot(other.x - this.own.x, other.z - this.own.z);
  }

  ground(x: number, z: number, kind: LandKind): { pace: number; grip: number } {
    const snow = this.snow(x, z);
    if (kind === "sled") return snow >= 0.12 ? { pace: 1, grip: 1 } : { pace: 0.24, grip: 2 };
    if (kind === "car" && this.limp < 1) return { pace: this.limp, grip: 1 };
    if (snow >= 0.12) return kind === "car" ? this.rugged ? { pace: 0.85, grip: 0.45 } : { pace: 0.6, grip: 0.24 } : { pace: 0.6, grip: 0.7 };
    if (!this.base.rough(x, z)) return { pace: 1, grip: 1 };
    return kind === "car" ? this.rugged ? { pace: 0.94, grip: 0.7 } : { pace: 0.66, grip: 0.45 } : { pace: 0.8, grip: 0.8 };
  }

  surface(x: number, z: number): "rollStreet" | "rollWood" | "rollRough" {
    return this.base.underWheels(x, z);
  }
}

const MARKS = 260;
/** Two ribbons on the ground: rubber on the road, ruts in grass, tracks in the snow. */
class TyreMarks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pos = new THREE.BufferAttribute(new Float32Array(MARKS * 12), 3);
  private readonly col = new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4);
  private next = 0;
  private readonly last: ({ x: number; y: number; z: number } | null)[] = [null, null];

  constructor() {
    const geo = new THREE.BufferGeometry();
    const index: number[] = [];
    for (let i = 0; i < MARKS; i += 1) index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    geo.setIndex(index);
    geo.setAttribute("position", this.pos);
    geo.setAttribute("color", this.col);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Draws on to here; strength 0 lifts the pen. */
  put(track: 0 | 1, x: number, y: number, z: number, wide: number, strength: number, color: THREE.Color): void {
    const from = this.last[track];
    if (strength < 0.04) {
      this.last[track] = null;
      return;
    }
    if (!from || Math.hypot(x - from.x, z - from.z) > 3) {
      this.last[track] = { x, y, z };
      return;
    }
    const d = Math.hypot(x - from.x, z - from.z);
    if (d < 0.35) return;
    const [ox, oz] = [((z - from.z) / d) * wide, (-(x - from.x) / d) * wide];
    const i = this.next * 4;
    this.next = (this.next + 1) % MARKS;
    this.pos.setXYZ(i, from.x + ox, from.y, from.z + oz).setXYZ(i + 1, from.x - ox, from.y, from.z - oz).setXYZ(i + 2, x + ox, y, z + oz).setXYZ(i + 3, x - ox, y, z - oz);
    for (let k = 0; k < 4; k += 1) this.col.setXYZW(i + k, color.r, color.g, color.b, strength);
    this.pos.needsUpdate = this.col.needsUpdate = true;
    this.last[track] = { x, y, z };
  }
}

const RUBBER = new THREE.Color(0x352a33);
const EARTH = new THREE.Color(0x8a6a44);
const RUT = new THREE.Color(0x9fb0c4);

export class LandRide {
  active = false;
  body = new LandBody("car");
  /** Which car, index in LAND_CARS. */
  model = 0;
  readonly combo = new SkateCombo();
  craft: LandCraft | null = null;
  /** Friends who ride along right now. */
  guests = 0;
  private opts: LandRideStart | null = null;
  private world: CityLandWorld | null = null;
  private smoke = new PointPool(160, 1.5, 0.34, -0.5, 1.6, -50);
  private readonly spray = new PointPool(260, 0.24, 0.85, 7, 0.4, -50);
  private marks = new TyreMarks();
  private beams: THREE.Mesh | null = null;
  /** BMX: the right stick moves the weight and the bike, down and up is a hop. */
  private right: PadStick | null = null;
  private readonly board = new BoardStick();
  private toFollow = 0;
  private readonly keys = new Set<string>();
  private readonly held = new Set<string>();
  private stick: PadStick | null = null;
  private script: Partial<LandInput> | null = null;
  private pad = { x: 0, y: 0, rx: 0, ry: 0, jump: false, grab: false, was: 0 };
  private readonly views = new RideViews<View>("cityline-land-cam", [
    { id: "hinten", name: "Hinten" },
    { id: "tief", name: "Tief" },
    { id: "weit", name: "Weit" },
    { id: "oben", name: "Oben" },
    { id: "ich", name: "Erste Person" },
  ]);
  private readonly eyes = new EyeCam();
  private camYaw = 0;
  private camY = 0;
  private camInit = false;
  private readonly camPos = new THREE.Vector3();
  private readonly camLook = new THREE.Vector3();
  private readonly pos = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly pivot = new THREE.Vector3();
  private readonly wheel = new THREE.Vector3();
  private hud: HTMLDivElement | null = null;
  private readonly el: Record<string, HTMLElement> = {};
  private readonly shown: Record<string, string> = {};
  private sayLeft = 0;
  private start = { x: 0, z: 0, yaw: 0 };
  private noSnow = 0;
  private hornWait = 0;
  private siren = false;
  private aside = 0;
  private service: CarService | null = null;
  /** Tapped once in the list; the next tap buys. */
  private sure = -1;
  private sirenWait = 0;

  begin(kind: LandKind, opts: LandRideStart): void {
    if (this.active) this.stop(false);
    this.active = true;
    this.opts = opts;
    this.world = new CityLandWorld(opts.city(), opts.traffic, kind === "bmx" ? opts.street : null);
    this.body = new LandBody(kind);
    this.model = opts.duty ?? (kind === "car" ? opts.truck?.model ?? pickedCar() : 0);
    this.sure = -1;
    this.siren = opts.duty !== undefined;
    this.sirenWait = 0;
    this.start = opts.at;
    this.body.place(opts.at.x, opts.at.z, opts.at.yaw, this.world);
    this.combo.drop();
    this.combo.total = this.combo.best = 0;
    this.keys.clear();
    this.held.clear();
    this.board.reset();
    this.toFollow = 0;
    this.script = null;
    this.camInit = false;
    this.guests = this.noSnow = 0;
    this.build();
    this.marks = new TyreMarks();
    this.beams = kind === "bmx" ? null : headBeams(kind === "car" ? 0.52 : 0.18);
    opts.scene.add(this.smoke.points, this.spray.points, this.marks.mesh);
    if (this.beams) opts.scene.add(this.beams);
    document.body.classList.add("skate-mode", "land-mode");
    this.mountHud();
    if (kind === "car" && opts.duty === undefined) {
      this.service = new CarService({
        city: opts.city, scene: opts.scene, avatar: opts.avatar ?? defaultAvatarForSeed("land-ride"), body: this.body, craft: () => this.craft!,
        pay: (act, cell, litres) => opts.onFuel?.(act, cell, litres),
        unloaded: () => opts.onUnload?.({ x: this.body.x, z: this.body.z, yaw: this.body.yaw, model: this.model, design: sportGoals.worn, bikes: Math.max(0, this.craft!.bikes - 1), open: true }),
        say: (text, tone, seconds) => this.say(text, tone, seconds),
        moved: () => { this.camInit = false; },
      }, this.hud!, this.model);
      if (opts.truck?.then) this.service.begin(opts.truck.then);
    }
    this.views.attach();
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    this.step(1 / 60);
  }

  private build(): void {
    const { scene, avatar } = this.opts!;
    if (this.craft) {
      scene.remove(this.craft.root);
      this.craft.dispose();
      disposeObject3D(this.craft.root);
    }
    this.craft = new LandCraft(this.body.kind, avatar ?? defaultAvatarForSeed("land-ride"), this.model, sportGoals.worn);
    scene.add(this.craft.root);
  }

  stop(notify: boolean): void {
    if (!this.active) return;
    const spot = notify ? this.truckSpot : null;
    this.active = false;
    this.views.detach();
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    document.body.classList.remove("skate-mode", "land-mode");
    this.hud?.remove();
    this.hud = null;
    this.stick = this.right = null;
    this.service?.dispose();
    this.service = null;
    sportGoals.end();
    updatePitbikeAudio(null);
    const { scene, onStop } = this.opts!;
    scene.remove(this.craft!.root, this.smoke.points, this.spray.points, this.marks.mesh);
    this.craft!.dispose();
    disposeObject3D(this.craft!.root);
    this.marks.mesh.geometry.dispose();
    this.marks.mesh.material.dispose();
    if (this.beams) {
      scene.remove(this.beams);
      disposeObject3D(this.beams);
    }
    this.craft = this.beams = null;
    const b = this.body;
    if (notify) onStop(b.x, b.z, b.yaw, spot);
    this.opts = this.world = null;
  }

  /** For tests: inputs instead of keys, null gives the keys back. */
  setScript(input: Partial<LandInput> | null): void {
    this.script = input;
  }

  get pose(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; trick: string; grinding: boolean; airborne: boolean; lookSeed: number; gear: LandKind; kit: number } {
    const b = this.body;
    const input = this.input();
    const grab = b.mode === "air" && (input.grab || (input.tilt ?? 0) < -0.55);
    return { x: b.x, y: b.y + b.lift, z: b.z, yaw: wrapTurn(b.yaw + b.spin), pitch: wrapTurn(b.pitch + b.flip), roll: b.roll, speed: Math.abs(b.speed), trick: b.mode === "crash" ? "STURZ" : b.grind ? b.grind.name : b.whip !== 0 ? "Tailwhip" : b.bar !== 0 ? "Barspin" : grab ? "Grab" : b.skid > 0.3 ? "Drift" : "", grinding: b.mode === "grind", airborne: b.mode === "air", lookSeed: 1, gear: b.kind, kit: this.model };
  }

  step(dt: number): void {
    if (!this.active) return;
    dt = Math.min(0.05, dt);
    const b = this.body;
    const world = this.world!;
    world.refresh(this.opts!.city());
    world.own = { x: b.x, z: b.z };
    if (b.kind === "bmx" && (this.toFollow -= dt) < 0) {
      this.toFollow = 0.4;
      world.follow(b.x, b.z);
    }
    this.readPad();
    const held = this.service?.step(dt) ?? false;
    // Unloading ends with the change to the bike
    if (!this.active) return;
    const input = held ? { steer: 0, gas: 0, jump: false, grab: false } : this.input();
    world.limp = this.service?.pace ?? 1;
    world.rugged = b.kind === "car" && LAND_CARS[this.model]?.truck === "baja";
    b.step(dt, input, world);
    this.service?.after(dt, input.gas);
    for (const e of b.events) this.onEvent(e);
    b.events.length = 0;
    if (b.grind) this.combo.run(dt * (Math.abs(b.grind.hub) > 0.5 ? 210 : 130));
    const length = this.combo.factor;
    const won = this.combo.step(dt, b.busy);
    if (won > 0) {
      sportGoals.landed();
      sportGoals.hit("combo", won);
      sportGoals.hit("length", length);
      sportGoals.points(this.combo.total);
      this.say(`+ ${won.toLocaleString("de-DE")}`, "good");
      playSfx("cash");
    }
    const craft = this.craft!;
    craft.root.position.set(b.x, b.y + b.lift, b.z);
    craft.root.rotation.set(b.pitch + b.flip, b.yaw + b.spin, b.roll, "YXZ");
    craft.root.updateMatrixWorld();
    craft.update(dt, { speed: b.speed, steer: input.steer, airborne: b.mode === "air", crash: b.mode === "crash" ? Math.max(0.001, 1 - b.crashTime / b.crashAll) : 0, grab: (input.grab || (input.tilt ?? 0) < -0.55) && b.mode === "air", whip: b.whip, bar: b.bar, tilt: b.mode === "crash" ? 0 : b.grind ? b.grind.hub : b.manual ? (b.nose ? 1 : -1) : (input.tilt ?? 0) * 0.5, grind: b.mode === "grind", load: Math.max(b.load, b.mode !== "air" && this.board.knees ? 0.7 : 0), slip: b.speed > 3 ? wrapTurn(b.way - b.yaw) : 0 });
    this.ground(dt);
    this.light();
    this.smoke.update(dt);
    this.spray.update(dt);
    this.moveCamera(dt);
    this.sounds(dt, input);
    this.paintHud(dt);
  }

  private onEvent(e: LandEvent): void {
    const b = this.body;
    if (e.type === "jump") {
      if (b.vy > 2) playSfx("whoosh");
    } else if (e.type === "trick") {
      this.combo.add(e.name, e.points);
      sportGoals.tried(e.name);
      sportGoals.hit(/flip/.test(e.name) ? "flip" : /^\d+$/.test(e.name) ? "spin" : /Donut/.test(e.name) ? "donut" : /Drift/.test(e.name) ? "drift" : /whip/.test(e.name) ? "whip" : /Barspin/.test(e.name) ? "bar" : /prung/.test(e.name) ? "jump" : /Manual/.test(e.name) ? "manual" : e.name === "Bunny Hop" ? "hop" : "grab");
      if (/Drift|Donut/.test(e.name)) sportGoals.hit("driftpoints", e.points);
      if (/prung/.test(e.name)) sportGoals.hit("height", b.peak);
    } else if (e.type === "grind") {
      if (e.change === "again") return;
      sportGoals.tried(e.name);
      this.combo.add(e.name, /pick$/.test(e.name) ? 220 : e.change ? 120 : 150);
      sportGoals.hit(/pick$/.test(e.name) ? "pick" : "peg");
      if (!e.change) sportGoals.hit("grind");
      playSfx("skatePop");
      this.buzz(20);
    } else if (e.type === "land") {
      this.buzz(e.clean ? 12 : 30);
      if (e.hard > 0.35) playSound(this.world!.snow(b.x, b.z) > 0.1 ? "landSnow" : "stepWood", Math.min(1, e.hard));
      if (e.hard > 0.5) this.puff(8);
    } else if (e.type === "bail") {
      const lost = this.combo.drop();
      sportGoals.failed();
      this.say(lost > 0 ? `${e.why} · ${lost.toLocaleString("de-DE")} weg` : e.why, "bad", 1.6);
      playSound("stepWood", 1);
      this.buzz(90);
    } else {
      playSound("liftMast", 0.3 + e.hard * 0.7);
      const ahead = b.speed >= 0 ? 2.2 : -2.2;
      this.opts!.onHit?.(e.hard, this.opts!.traffic(b.x + Math.sin(b.yaw) * ahead, b.z + Math.cos(b.yaw) * ahead) !== null);
      this.buzz(20 + e.hard * 60);
      if (e.hard > 0.45 && this.combo.drop() > 0) {
        sportGoals.failed();
        this.say("Rums! Kombo weg", "bad");
      }
    }
  }

  private puff(count: number): void {
    const b = this.body;
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      this.smoke.emit(b.x + Math.sin(a) * 0.7, b.y + 0.15, b.z + Math.cos(a) * 0.7, Math.sin(a) * 1.4, 0.5, Math.cos(a) * 1.4, 0.7);
    }
  }

  /** Marks behind the wheels, smoke while drifting, snow and earth thrown up. */
  private ground(dt: number): void {
    const b = this.body;
    const world = this.world!;
    const snow = world.snow(b.x, b.z);
    const rough = world.surface(b.x, b.z) === "rollRough";
    const on = b.mode === "ground";
    const light = 1 - this.opts!.night() * 0.55;
    const pace = Math.abs(b.speed);
    const white = snow > 0.08;
    const strength = !on ? 0 : white ? 0.5 : rough ? (b.kind === "bmx" ? 0 : 0.3) : b.skid * 0.55;
    const [side, back, wide] = b.kind === "car" ? [0.8, -1.3, 0.1] : b.kind === "sled" ? [0.2, -0.7, 0.18] : [0, -0.44, 0.03];
    for (const track of [0, 1] as const) {
      const at = this.wheel.set(track ? side : -side, 0, back).applyAxisAngle(UP, b.yaw);
      const [x, z] = [b.x + at.x, b.z + at.z];
      this.marks.put(track, x, world.height(x, z) + 0.035, z, wide, track && side === 0 ? 0 : strength, white ? RUT : rough ? EARTH : RUBBER);
      if (!on) continue;
      if (b.kind === "car" && b.skid > 0.25 && !white && Math.random() < dt * 34 * b.skid) this.smoke.emit(x, b.y + 0.2, z, (Math.random() - 0.5) * 1.2 + Math.sin(b.way) * b.speed * 0.15, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 1.2 + Math.cos(b.way) * b.speed * 0.15, 0.9 + Math.random() * 0.5);
      const throwing = white ? pace / 9 + b.skid : rough ? pace / 22 + b.skid * 0.6 : 0;
      for (let n = Math.floor(throwing * dt * 60 + Math.random()); n > 0; n -= 1) this.spray.emit(x, b.y + 0.08, z, -Math.sin(b.yaw) * (1 + pace * 0.12) + (Math.random() - 0.5) * 1.6, 1.2 + Math.random() * (1 + pace * 0.1), -Math.cos(b.yaw) * (1 + pace * 0.12) + (Math.random() - 0.5) * 1.6, 0.8);
    }
    this.spray.mat.color.setHex(white ? 0xf4fbff : 0x9a7a52).multiplyScalar(light);
    this.smoke.mat.color.setHex(0xf6ebd9).multiplyScalar(light);
  }

  private light(): void {
    const { beams, body: b } = this;
    if (!beams) return;
    const night = this.opts!.night();
    beams.visible = night > 0.2 && b.mode !== "crash";
    if (!beams.visible) return;
    const [fx, fz] = [Math.sin(b.yaw), Math.cos(b.yaw)];
    const world = this.world!;
    const near = world.height(b.x + fx * 3, b.z + fz * 3);
    const far = world.height(b.x + fx * 11, b.z + fz * 11);
    beams.position.set(b.x + fx * 2, near + 0.09, b.z + fz * 2);
    beams.rotation.set(-Math.atan2(far - near, 8), b.yaw, 0, "YXZ");
    (beams.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.min(1, night * 1.4);
  }

  private sounds(dt: number, input: LandInput): void {
    const b = this.body;
    const pace = Math.min(1, Math.abs(b.speed) / b.tuning.top);
    const world = this.world!;
    this.hornWait -= dt;
    if (this.siren && (this.sirenWait -= dt) <= 0) {
      this.sirenWait = 1.4;
      playSound("siren", 0.75);
    }
    if (b.kind === "bmx") {
      if (b.grind) {
        const { m } = b.grind.line;
        loopSound(m === "wood" ? "grindWood" : m === "stone" ? "grindStone" : "grindMetal", 0.55 + pace * 0.45, pace);
      } else if (b.mode === "ground" && pace > 0.03) loopSound(world.surface(b.x, b.z), (0.2 + pace * 0.5) * (b.manual ? 0.7 : 1), pace);
      return;
    }
    if (b.kind === "car") loopSound("motorCar", 0.4 + pace * 0.4 + Math.max(0, input.gas) * 0.2, b.mode === "air" ? Math.min(1, pace + 0.35) : gearTone(pace));
    else loopSound("motorSled", 0.45 + pace * 0.45, b.mode === "air" ? Math.min(1, pace + 0.35) : pace);
    if (b.mode !== "ground") return;
    if (b.kind === "car" && b.skid > 0.2 && world.surface(b.x, b.z) !== "rollRough") loopSound("screech", Math.min(1, b.skid * 0.8), pace);
    else if (pace > 0.05) loopSound(b.kind === "sled" ? "rollRough" : world.surface(b.x, b.z), pace * 0.4, pace);
  }

  private horn(): void {
    if (this.opts?.duty !== undefined) {
      this.siren = !this.siren;
      this.sirenWait = 0;
      return;
    }
    if (this.hornWait > 0) return;
    this.hornWait = 0.35;
    playSound(this.body.kind === "bmx" ? "bikeBell" : "horn", 0.8);
  }

  // ---------------------------------------------------------------- input

  private input(): LandInput {
    if (this.script) return { steer: 0, gas: 0, jump: false, grab: false, ...this.script };
    const k = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const s = this.stick;
    const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
    const bmx = this.body.kind === "bmx";
    const [rx, ry] = [this.right?.x || this.pad.rx, this.right?.y || this.pad.ry];
    // Only the way it is pushed most counts: nobody meets a side exactly
    const mostly = (one: number, other: number): number => (Math.abs(one) > Math.abs(other) * 0.8 && Math.abs(one) > 0.15 ? one : 0);
    return {
      ...(bmx ? { tilt: clamp(k("KeyI") - k("KeyK") + mostly(ry, rx)), side: clamp(k("KeyL") - k("KeyJ") + mostly(rx, ry)) } : {}),
      steer: clamp(k("KeyD", "ArrowRight") - k("KeyA", "ArrowLeft") + (s && Math.abs(s.x) > 0.12 ? s.x : 0) + this.pad.x),
      gas: clamp(k("KeyW", "ArrowUp") - k("KeyS", "ArrowDown") + (s && Math.abs(s.y) > 0.12 ? s.y * 1.25 : 0) + this.pad.y),
      jump: this.keys.has("Space") || this.held.has("jump") || this.pad.jump,
      grab: this.keys.has("KeyE") || this.held.has("grab") || this.pad.grab,
    };
  }

  private readPad(): void {
    const p = (navigator.getGamepads?.() ?? []).find((g) => g?.connected && g.axes.length >= 2);
    if (!p) {
      this.pad.x = this.pad.y = this.pad.rx = this.pad.ry = 0;
      this.pad.jump = this.pad.grab = false;
      return;
    }
    const axis = (i: number): number => (Math.abs(p.axes[i]!) > 0.15 ? p.axes[i]! : 0);
    const on = (i: number): boolean => Boolean(p.buttons[i]?.pressed);
    this.pad.x = axis(0);
    this.pad.y = (p.buttons[7]?.value ?? 0) - (p.buttons[6]?.value ?? 0) || -axis(1);
    this.pad.jump = on(0);
    if (this.body.kind === "bmx" && p.axes.length >= 4) {
      this.pad.rx = axis(2);
      this.pad.ry = -axis(3);
      this.flick(p.axes[2]!, -p.axes[3]!);
    }
    this.pad.grab = on(2);
    const now = (on(8) ? 1 : 0) | (on(9) || on(13) ? 2 : 0) | (on(1) ? 4 : 0) | (on(12) ? 8 : 0) | (on(3) ? 16 : 0);
    const fresh = now & ~this.pad.was;
    this.pad.was = now;
    if (fresh & 1) this.nextView();
    if (fresh & 2) this.reset();
    if (fresh & 8) this.mark();
    if (fresh & 16) this.horn();
    if (fresh & 4) this.stop(true);
  }

  private flick(x: number, y: number): void {
    const pop = this.board.move(x, y, performance.now() / 1000);
    // A push straight to a side kicks the frame round, it is no hop
    if (!pop || Math.abs(x) > Math.abs(y) * 1.2 || !this.world) return;
    this.body.pop(pop.power, this.world);
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.ctrlKey || e.metaKey) return;
    if (/^(Arrow|Space|Key[WASDECRTHIJKLF]$|Escape|Digit[1-5]$)/.test(e.code)) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (e.repeat) return;
    this.keys.add(e.code);
    if (e.code === "KeyC") this.nextView();
    else if (e.code === "KeyR") this.reset();
    else if (e.code === "KeyT") this.mark();
    else if (e.code === "KeyH") this.horn();
    else if (this.service?.key(e.code)) e.stopPropagation();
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
    if (body.mode !== "ground") return;
    this.start = { x: body.x, z: body.z, yaw: body.yaw };
    playSfx("toggle");
    this.say("Marker gesetzt", "good");
  }

  /** Next petrol station once the tank is low, for the arrow. */
  get station(): { name: string; x: number; z: number } | null { return this.active ? this.service?.target ?? null : null; }
  /** Where the pickup stays when one gets out, null for all other cars. */
  get truckSpot(): TruckSpot | null {
    const { craft, body: b } = this;
    return craft?.truck && b.mode === "ground" && !this.service?.busy ? { x: b.x, z: b.z, yaw: b.yaw, model: this.model, design: sportGoals.worn, bikes: craft.bikes, open: false } : null;
  }

  private readonly replayList: THREE.Object3D[] = [];
  get replayModels(): THREE.Object3D[] {
    this.replayList.length = 0;
    if (this.craft) this.replayList.push(this.craft.root);
    return this.replayList;
  }
  outsideView(v: OutsideVisibility): void { v.set(this.craft?.rider, true); }

  get models(): THREE.Object3D[] {
    return this.craft ? [this.craft.root] : [];
  }

  reset(): void {
    this.combo.drop();
    this.board.reset();
    this.body.place(this.start.x, this.start.z, this.start.yaw, this.world!);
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
    const size = LAND_SIZE[b.kind];
    const world = this.world!;
    this.camInit = true;
    // Between the nose and the way it goes: in a drift one sees the side of the car
    const behind = b.speed < -1 ? b.yaw : b.way + wrapTurn(b.yaw - b.way) * 0.35;
    this.camYaw = cut ? b.yaw : this.camYaw + wrapTurn(behind - this.camYaw) * (1 - Math.exp(-(b.mode === "air" ? 1.6 : 4.2) * dt));
    const craft = this.craft!;
    if (view === "ich") {
      craft.rider.visible = false;
      // Without open seats one looks over the bonnet
      const at = b.kind === "car" ? (craft.truck ? this.pos.set(...craft.truck.eye) : craft.model === 0 ? this.pos.set(0.4, 1.34, -0.12) : this.pos.set(0, 1.5, 0.75)) : b.kind === "sled" ? this.pos.set(0, 1.42, -0.2) : this.pos.set(0, 1.5, -0.02);
      at.applyAxisAngle(UP, b.yaw);
      camera.position.set(b.x + at.x, b.y + at.y, b.z + at.z);
      const dir = b.yaw - cam.yaw;
      const tilt = Math.max(-1.2, Math.min(1.1, (b.kind === "car" && camera.aspect < 1 ? 0.06 : -0.1) + cam.lift - b.pitch * 0.8));
      camera.lookAt(camera.position.x + Math.sin(dir) * Math.cos(tilt), camera.position.y + Math.sin(tilt), camera.position.z + Math.cos(dir) * Math.cos(tilt));
      this.eyes.apply(camera, dt, this.pivot.set(b.x, b.y + 0.8, b.z), b.yaw, { turn: b.mode === "air" ? b.spin : 0, flip: b.flip, roll: b.roll * 0.6 });
      this.zoomTo(camera, Math.min(100, 72 * cam.zoom), cut, dt);
      return;
    }
    craft.rider.visible = true;
    const wide = 1 + Math.max(0, Math.min(0.45, (1.1 - camera.aspect) * 0.7));
    this.aside += ((this.service?.aside ?? 0) - this.aside) * (cut ? 1 : 1 - Math.exp(-dt * 3));
    const more = b.kind === "bmx" ? 0.72 : 1 + this.aside * 0.45;
    const pull = b.kind === "sled" && this.guests > 0 ? 3.5 : 0;
    const [far, high, ahead, lens] = view === "tief" ? [5.4, 1.2, 2.4, 64] : view === "weit" ? [13, 5.6, 3, 50] : view === "oben" ? [8, 17, 2, 50] : [7.6, 3, 2.6, 56];
    this.camY = cut ? b.y : this.camY + (b.y - this.camY) * (1 - Math.exp(-(b.mode === "air" ? 5 : 9) * dt));
    const round = this.camYaw + this.aside * 0.75;
    const [fx, fz] = [Math.sin(round), Math.cos(round)];
    this.pivot.set(b.x, this.camY + size.eye * 0.75, b.z);
    this.pos.set(b.x - fx * (far * more + pull), this.camY + high * more + pull * 0.4, b.z - fz * (far * more + pull));
    const shift = ahead * (1 - this.aside);
    this.look.set(b.x + fx * shift - Math.sin(b.yaw) * 2.6 * this.aside, this.camY + size.eye * 0.7, b.z + fz * shift - Math.cos(b.yaw) * 2.6 * this.aside);
    cam.apply(this.pos, this.look, this.pivot, -Infinity);
    if (cam.yaw !== 0) this.look.lerp(this.pivot, Math.min(1, Math.abs(cam.yaw)));
    this.pos.sub(this.pivot).multiplyScalar(wide).add(this.pivot);
    // A house behind the car: come closer instead of looking at its wall
    if (view !== "oben") {
      let free = 1;
      for (let i = 2; i <= 8; i += 1) {
        const k = i / 8;
        const [x, z] = [this.pivot.x + (this.pos.x - this.pivot.x) * k, this.pivot.z + (this.pos.z - this.pivot.z) * k];
        const y = this.pivot.y + (this.pos.y - this.pivot.y) * k;
        if (y < cityGroundY(world.city, x, z) + 6 && cityBlocked(world.city, x, z, 0.5) && !waterAt(world.city, x, z)) break;
        free = k;
      }
      if (free < 1) this.pos.sub(this.pivot).multiplyScalar(Math.max(0.34, free)).add(this.pivot).setY(Math.max(this.pos.y, this.pivot.y + 1.1 + (1 - free) * 2.2));
    }
    if (cut) {
      this.camPos.copy(this.pos);
      this.camLook.copy(this.look);
    } else {
      this.camPos.lerp(this.pos, 1 - Math.exp(-dt * 9));
      this.camLook.lerp(this.look, 1 - Math.exp(-dt * 14));
    }
    this.camPos.y = Math.max(this.camPos.y, world.height(this.camPos.x, this.camPos.z) + 0.6);
    camera.position.copy(this.camPos);
    camera.lookAt(this.camLook);
    this.zoomTo(camera, lens + Math.min(12, Math.abs(b.speed) * 0.5), cut, dt);
  }

  private zoomTo(camera: THREE.PerspectiveCamera, fov: number, cut: boolean, dt: number): void {
    camera.fov += (fov - camera.fov) * (cut ? 1 : Math.min(1, dt * 5));
    camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- display

  private mountHud(): void {
    const kind = this.body.kind;
    const car = kind === "car";
    const word = car ? "Handbremse" : "Sprung";
    const hud = document.createElement("div");
    hud.className = "skate-hud";
    hud.innerHTML = `
      <div class="sk-top">
        <div class="wr-left">
          <div class="sk-card"><b data-r="total">0</b><span>Punkte</span><span class="sk-best"><b data-r="speed">0</b> km/h</span></div>
        </div>
        <div class="sk-actions">
          <button type="button" class="sk-btn" data-a="cam">${rideButtonInner("camera", `Kamera: ${this.views.name}`)}</button>
          <button type="button" class="sk-btn" data-a="mark" title="Marker hierher setzen (T)">${rideButtonInner("flag", "Marker setzen")}</button>
          <button type="button" class="sk-btn" data-a="reset">${rideButtonInner("spot", "Zum Marker")}</button>
          <button type="button" class="sk-btn sk-exit" data-a="exit" aria-label="Aussteigen">${rideButtonInner("exit", kind === "bmx" ? "Absteigen" : "Aussteigen")}</button>
        </div>
      </div>
      <div class="sk-say" data-r="say" role="status"></div>
      <div class="sk-combo" data-r="combo" hidden>
        <p data-r="names"></p>
        <div class="sk-worth"><b data-r="base"></b><i data-r="factor"></i></div>
      </div>
      <div class="sk-balance" data-r="balance" hidden><i></i><b data-r="needle"></b><span>Gleichgewicht</span></div>
      <div class="sk-pads">
        <div class="sk-stick" data-r="stick" aria-label="Lenken und Gas"><i></i><span class="t">Gas</span><span class="b">Bremse</span></div>
        <div class="sk-right">
          <div class="sk-holds">${kind === "bmx" ? `<button type="button" class="sk-hold" data-tap="hop">Hop</button>` : ""}<button type="button" class="sk-hold" data-a="horn">${kind === "bmx" ? "Klingel" : this.opts!.duty !== undefined ? "Sirene" : "Hupe"}</button></div>
          ${kind === "bmx" ? `<div class="sk-stick sk-tricks" data-r="stickR" aria-label="Gewicht: nach unten ziehen und hochschnippen springt, in der Luft zur Seite Tailwhip, nach vorn Barspin"><i></i><span class="t">Barspin</span><span class="l">Whip</span><span class="r">Whip</span><span class="b">Zurück</span></div>` : `
          ${car ? "" : `<button type="button" class="sk-hold" data-h="grab">Grab</button>`}
          <button type="button" class="sk-hold wr-jump" data-h="jump"><i data-r="load"></i><span>${word}</span></button>`}
        </div>
      </div>
      <div class="sk-keys"><span><kbd>W A S D</kbd> fahren${car ? "" : ", in der Luft drehen"}</span><span><kbd>Leertaste</kbd> ${car ? "Handbremse, driften" : kind === "bmx" ? "Sprung" : "halten, loslassen: Sprung"}</span>${kind === "sled" ? "<span><kbd>E</kbd> Grab</span>" : ""}${kind === "bmx" ? "<span><kbd>J L</kbd> Tailwhip</span><span><kbd>I</kbd> Barspin, Toothpick</span><span><kbd>K</kbd> Manual, Icepick</span>" : "<span><kbd>H</kbd> Hupe</span><span><kbd>C</kbd> Kamera</span>"}<span><kbd>T</kbd> Marker</span><span><kbd>R</kbd> zurück</span></div>`;
    document.body.append(hud);
    this.hud = hud;
    for (const key of Object.keys(this.el)) delete this.el[key];
    for (const key of Object.keys(this.shown)) delete this.shown[key];
    for (const node of hud.querySelectorAll<HTMLElement>("[data-r]")) this.el[node.dataset.r!] = node;
    this.el.cam = hud.querySelector<HTMLElement>('[data-a="cam"]')!;
    const acts: Record<string, () => void> = { cam: () => this.nextView(), mark: () => this.mark(), reset: () => this.reset(), horn: () => this.horn(), exit: () => this.stop(true) };
    for (const b of hud.querySelectorAll<HTMLElement>("[data-a]")) b.addEventListener("click", () => { b.blur(); acts[b.dataset.a!]!(); });
    for (const b of hud.querySelectorAll<HTMLElement>("[data-h]")) {
      const set = (on: boolean): void => {
        if (on) this.held.add(b.dataset.h!);
        else this.held.delete(b.dataset.h!);
        b.classList.toggle("on", on);
      };
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); set(true); });
      for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(end, () => set(false));
    }
    hud.querySelector('[data-tap="hop"]')?.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (this.world) this.body.pop(0.75, this.world);
    });
    this.stick = new PadStick(this.el.stick!, () => {});
    this.right = this.el.stickR ? new PadStick(this.el.stickR, () => this.flick(this.right?.x ?? 0, this.right?.y ?? 0)) : null;
    hud.addEventListener("contextmenu", (e) => e.preventDefault());
    sportGoals.begin(kind === "bmx" ? "bmx" : "drive", (design) => this.craft?.wear(design), car && this.opts!.duty === undefined ? {
      label: "Auto",
      names: CIVIL_CARS.map((entry) => entry.name),
      tags: (index) => (mine(index) ? "" : this.sure === index ? "Wirklich kaufen?" : `${shopItem(CIVIL_CARS[index]!.item!)?.price.toLocaleString("de-DE")} Taler`),
      notes: CIVIL_CARS.map((entry) => entry.note ?? (entry.model ? "" : "Offen, Platz für drei Freunde")),
      worn: () => this.model,
      pick: (index) => {
        if (this.service?.busy) return;
        if (!mine(index)) {
          const item = shopItem(CIVIL_CARS[index]!.item!)!;
          if (wallet.coins < item.price) return this.say(`Dafür fehlen dir noch ${(item.price - wallet.coins).toLocaleString("de-DE")} Taler`, "bad", 2);
          if (this.sure !== index) {
            this.sure = index;
            return this.say(CIVIL_CARS[index]!.note ?? CIVIL_CARS[index]!.name, "", 2.6);
          }
          if (wallet.buy(item.id) !== "ok") return;
          playSfx("cash");
          this.say(`${item.name} gehört dir`, "good", 2.2);
        }
        this.sure = -1;
        this.model = index;
        pickCar(index);
        this.build();
        this.service?.enter(index);
      },
    } : null);
  }

  private set(name: string, text: string): void {
    if (this.shown[name] === text) return;
    this.shown[name] = text;
    this.el[name]!.textContent = text;
  }

  say(text: string, tone: "" | "good" | "bad" = "", seconds = 1.2): void {
    if (!this.hud) return;
    this.set("say", text);
    this.el.say!.dataset.tone = tone;
    this.el.say!.classList.add("on");
    this.sayLeft = seconds;
  }

  private paintHud(dt: number): void {
    const b = this.body;
    const c = this.combo;
    this.set("total", c.total.toLocaleString("de-DE"));
    this.set("speed", String(Math.round(Math.abs(b.speed) * 3.6)));
    const drift = b.driftPoints;
    const on = String(c.factor > 0 || drift > 25);
    if (this.shown.comboOn !== on) {
      this.shown.comboOn = on;
      this.el.combo!.hidden = on === "false";
    }
    if (on === "true") {
      this.set("names", [...c.names.slice(-4), ...(drift > 25 ? ["Drift"] : [])].join(" + "));
      this.set("base", (Math.round(c.base) + drift).toLocaleString("de-DE"));
      this.set("factor", `× ${Math.max(1, c.factor + (drift > 25 ? 1 : 0))}`);
    }
    const load = `scaleY(${(Math.round(b.load * 20) / 20).toFixed(2)})`;
    if (this.el.load && this.shown.loadT !== load) {
      this.shown.loadT = load;
      this.el.load.style.transform = load;
    }
    const rail = String(b.mode === "grind");
    if (this.shown.rail !== rail) {
      this.shown.rail = rail;
      this.el.balance!.hidden = rail === "false";
    }
    if (b.mode === "grind") {
      this.el.balance!.classList.toggle("warn", Math.abs(b.balance) > 0.62);
      this.el.needle!.style.transform = `translateX(${(b.balance * 92).toFixed(1)}px)`;
    }
    if (b.kind === "sled" && b.mode === "ground") {
      this.noSnow = this.world!.snow(b.x, b.z) < 0.12 ? this.noSnow + dt : 0;
      if (this.noSnow > 1.5) {
        this.noSnow = -9;
        this.say("Zu wenig Schnee, hier kriecht es nur", "", 2.4);
      }
    }
    if (this.sayLeft > 0 && (this.sayLeft -= dt) <= 0) this.el.say!.classList.remove("on");
  }
}

/** The revs climb and drop back with every gear. */
const gearTone = (pace: number): number => {
  const gear = Math.min(3.999, pace * 4);
  return 0.12 + (gear % 1) * 0.5 + Math.floor(gear) * 0.1;
};

const waterAt = (city: CityState, x: number, z: number): boolean => {
  const c = worldToCell(city, x, z);
  return !c || !inBounds(city, c.x, c.y) || isWater(city, cellIndex(city, c.x, c.y));
};

/** Two pools of light on the road, seen from above and from the seat. */
function headBeams(side: number): THREE.Mesh {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const rows = 8;
  const cols = 6;
  for (const s of [-1, 1]) {
    const base = position.length / 3;
    for (let i = 0; i <= rows; i += 1) for (let j = 0; j <= cols; j += 1) {
      const t = i / rows;
      const u = (j / cols) * 2 - 1;
      position.push(s * side + u * (0.35 + t * 2.1) + s * t * 0.4, 0, t * 11);
      const k = (1 - u * u) * Math.min(1, t * 5) * (1 - t) ** 1.2;
      color.push(1 * k, 0.86 * k, 0.6 * k);
      if (i === rows || j === cols) continue;
      const a = base + i * (cols + 1) + j;
      index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}
