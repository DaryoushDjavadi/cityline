/**
 * Monorail in the city view: a beam on pillars, stops with platforms and roofs, and the trains.
 * Beam and stops are one mesh per line, built anew only when the line or what stands below it changed. The trains are
 * a function of the clock (`trainPose`); while somebody drives a line by hand, that train takes their place.
 */
import * as THREE from "three";
import {
  cellIndex,
  cellToWorld,
  inBounds,
  isRoad,
  isWater,
  pathPoint,
  pathSpot,
  stationRiders,
  stopVisit,
  trackPoint,
  trainPose,
  trainTrack,
  worldToCell,
  Zone,
  ServiceKind,
  CAR_ROOM as CAR_STEP,
  TRAIN_COLORS,
  TRAIN_DWELL,
  TRAIN_MODELS,
  type CityState,
  type TrainLine,
  type TrainTrack,
} from "../../../shared/src/index.ts";
import { buildCar } from "./trainModel.ts";
import { Soup } from "./boxSoup.ts";

const BEAM_W = 1.3;
const BEAM_H = 1.1;
/** Beam top above the ground and above roofs. */
const CLEARANCE = 7.6;
const OVER_ROOF = 2.4;
/** Steepest climb. */
const CLIMB = 0.09;
const STOP_HALF = 6.6;
const PILLAR_EVERY = 17;

const DOOR_OPEN_AT = 0.3;
const DOOR_OPEN_TIME = 0.7;
const ALIGHT_AT = 1.0;
const ALIGHT_GAP = 0.55;
const BOARD_AT = 2.6;
const BOARD_GAP = 0.45;
const DOOR_CLOSE_AT = TRAIN_DWELL - 0.9;
/** Seconds after the train leaves until new people have walked up to the platform. */
const REFILL_TIME = 7;
/** Farther away from the camera's middle no passengers are drawn. */
const PASSENGER_CULL = 320;
const MAX_WAITING = 4;
const MAX_ALIGHTING = 3;
const PERSON_SCALE = 1.06;

const C = { top: 0xe9dfcb, side: 0xd9ccb4, under: 0xa79a86, pillar: 0xdccfb8, cap: 0xb9aa92, foot: 0xa79a86, deck: 0xefe4d0, cream: 0xf6ebd9, roof: 0x2f9c9c, plum: 0x5b4c58, wood: 0x9a6a42, glass: 0xa9d2d2, edge: 0xf5b83a, lamp: 0xffe4a0 };

interface StopView {
  track: TrainTrack;
  stop: number;
  /** The doors stand this far from the middle of the stop. */
  door: number;
  x: number;
  z: number;
  deckY: number;
  groundY: number;
  /** Across (towards the stairs) and along the track. */
  ax: number;
  az: number;
  fx: number;
  fz: number;
  exitX: number;
  exitZ: number;
  exitY: number;
  waiting: number;
  alighting: number;
  seed: number;
}

interface Train { root: THREE.Group; cars: THREE.Group[]; doors: THREE.Mesh[]; open: number }

interface LineView {
  key: string;
  track: TrainTrack;
  /** Beam top at every sample of the path. */
  heights: Float32Array;
  group: THREE.Group;
  shadowed: THREE.Mesh[];
  trains: Train[];
  stops: StopView[];
}

/** A train somebody drives by hand. */
export interface DrivenTrain {
  s: number;
  dir: 1 | -1;
  /** Metres per second. */
  speed: number;
  /** Stop with open doors and since when (seconds of the wall clock), −1 while under way. */
  stop: number;
  since: number;
  /** When this was true. */
  at: number;
}

/** One visible passenger for a frame. */
export interface PassengerView {
  x: number;
  y: number;
  z: number;
  rotY: number;
  walk: boolean;
  /** Walk-cycle / idle phase (cycles). */
  phase: number;
  scale: number;
  seed: number;
}

export class MonorailLayer {
  /** Highest thing at a place, −Infinity where nothing stands. */
  roofAt: ((x: number, z: number) => number) | null = null;
  groundAt: (x: number, z: number) => number = () => 0;
  /** Lines driven by hand, by the id of the line. */
  readonly driven = new Map<number, DrivenTrain>();
  /** The line being laid right now: shown in place of the built one. */
  draft: TrainLine | null = null;

  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 });
  private readonly glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.1, emissive: new THREE.Color(0xffd890), emissiveIntensity: 0 });
  private readonly lampMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: new THREE.Color(0xffd888), emissiveIntensity: 0.12 });
  private readonly models = new Map<string, ReturnType<typeof buildCar>>();
  private readonly views = new Map<number, LineView>();
  /** Clock of this frame in seconds, the same for the trains and for whoever sits in one. */
  now = Date.now() / 1000;
  private shadows = true;
  private seconds = 0;
  private city: CityState | null = null;
  private seen: { trains: unknown; draft: unknown; revision: number } = { trains: null, draft: null, revision: -1 };
  private checkAt = 0;

  constructor(private readonly scene: THREE.Scene) {}

  setShadows(on: boolean): void {
    this.shadows = on;
    for (const view of this.views.values()) for (const mesh of view.shadowed) mesh.castShadow = on;
  }

  setNight(night: number): void {
    const n = Math.max(0, Math.min(1, night));
    this.glass.emissiveIntensity = n * 0.85;
    this.lampMaterial.emissiveIntensity = 0.12 + n * 1.15;
  }

  /** Every frame; costs nothing while no line changed. Buildings below are looked at every few seconds. */
  show(city: CityState, now: number): void {
    const trains = city.progress?.trains;
    if (!trains?.length && !this.draft && this.views.size === 0) return;
    const other = this.city !== null && this.city.gen !== city.gen;
    this.city = city;
    const same = this.seen.trains === trains && this.seen.draft === this.draft && !other;
    if (same && now < this.checkAt) return;
    this.seen = { trains, draft: this.draft, revision: city.revision };
    this.checkAt = now + 2500;
    const lines = (trains ?? []).filter((line) => line.id !== this.draft?.id);
    if (this.draft) lines.push(this.draft);
    const gone = new Set(this.views.keys());
    for (const line of lines) {
      gone.delete(line.id);
      const track = trainTrack(line);
      const heights = this.heightsOf(track);
      const key = `${line.points.join()}|${line.loop}|${line.model}|${line.color}`;
      const old = this.views.get(line.id);
      if (old && old.key === key && heights.every((y, i) => Math.abs(y - old.heights[i]!) < 0.15)) continue;
      if (old) this.drop(line.id);
      this.views.set(line.id, this.build(city, key, track, heights));
    }
    for (const id of gone) this.drop(id);
  }

  /** Moves the trains to where the clock says they are. */
  update(): void {
    const seconds = this.now;
    this.seconds = seconds;
    for (const [id, view] of this.views) {
      const own = this.driven.get(id);
      view.trains.forEach((train, n) => {
        train.root.visible = !own || n === 0;
        if (!train.root.visible) return;
        const pose = own ? { s: own.s + own.dir * own.speed * Math.min(1.5, Math.max(0, seconds - own.at)), halt: own.stop >= 0 ? Math.min(DOOR_CLOSE_AT - 0.1, seconds - own.since) : -1 } : (() => {
          const p = trainPose(view.track, seconds, n);
          return { s: p.s, halt: p.stopped >= 0 ? p.halt : -1 };
        })();
        this.place(view, train, pose.s);
        const open = pose.halt < 0 ? 0 : Math.max(0, Math.min(smooth((pose.halt - DOOR_OPEN_AT) / DOOR_OPEN_TIME), 1 - smooth((pose.halt - DOOR_CLOSE_AT) / 0.7)));
        if (open === train.open) return;
        train.open = open;
        for (const panel of train.doors) panel.position.z = panel.userData.home + panel.userData.half * open * 0.78;
      });
    }
  }

  private place(view: LineView, train: Train, s: number): void {
    const n = train.cars.length;
    train.cars.forEach((car, i) => {
      const at = s + ((n - 1) / 2 - i) * CAR_STEP;
      const p = trackPoint(view.track, at);
      const slope = (this.beam(view, at + 2) - this.beam(view, at - 2)) / 4;
      car.position.set(p.x, this.beam(view, at), p.z);
      car.rotation.set(-Math.atan(slope), p.yaw, 0, "YXZ");
    });
  }

  private beam(view: LineView, s: number): number {
    const { a, b, t } = pathSpot(view.track.path, s);
    return view.heights[a]! + (view.heights[b]! - view.heights[a]!) * t;
  }

  /** Beam top, place and heading at `s`; null while the line is not drawn. */
  at(id: number, s: number): { x: number; y: number; z: number; yaw: number; slope: number } | null {
    const view = this.views.get(id);
    if (!view) return null;
    return { ...trackPoint(view.track, s), y: this.beam(view, s), slope: (this.beam(view, s + 2) - this.beam(view, s - 2)) / 4 };
  }

  /** Where people step onto the street. */
  exitOf(id: number, stop: number): { x: number; z: number } | null {
    const view = this.views.get(id)?.stops[stop];
    return view ? { x: view.exitX, z: view.exitZ } : null;
  }

  /** Trains and stops as places on the map, for tapping them. */
  targets(): { id: number; stop: number; x: number; y: number; z: number }[] {
    const out: { id: number; stop: number; x: number; y: number; z: number }[] = [];
    for (const [id, view] of this.views) {
      view.track.stops.forEach((s, stop) => {
        const p = this.at(id, s)!;
        out.push({ id, stop, x: p.x, y: p.y + 2, z: p.z });
      });
      for (const train of view.trains) if (train.root.visible) for (const { position } of train.cars) out.push({ id, stop: -1, x: position.x, y: position.y + 1.2, z: position.z });
    }
    return out;
  }

  dispose(): void {
    for (const id of [...this.views.keys()]) this.drop(id);
    for (const { body, glass, door } of this.models.values()) for (const geometry of [body, glass, door]) geometry.dispose();
    this.material.dispose();
    this.glass.dispose();
    this.lampMaterial.dispose();
  }

  private drop(id: number): void {
    const view = this.views.get(id);
    if (!view) return;
    this.views.delete(id);
    this.scene.remove(view.group);
    for (const child of view.group.children) if (child instanceof THREE.Mesh) child.geometry.dispose();
  }

  private model(model: number, color: number, head: boolean): ReturnType<typeof buildCar> {
    const key = `${model}.${color}.${head}`;
    let parts = this.models.get(key);
    if (!parts) this.models.set(key, (parts = buildCar(model, TRAIN_COLORS[color]!, head)));
    return parts;
  }

  /** Over the ground and every roof, never steeper than a train can climb, level at the stops. */
  private heightsOf(track: TrainTrack): Float32Array {
    const { path, stops } = track;
    const n = path.x.length;
    const ys = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const [x, z, yaw] = [path.x[i]!, path.z[i]!, path.yaw[i]!];
      ys[i] = Math.max(0, this.groundAt(x, z)) + CLEARANCE;
      // The train is wider than the beam
      if (this.roofAt) for (const side of [-1.5, 0, 1.5]) ys[i] = Math.max(ys[i]!, this.roofAt(x + Math.cos(yaw) * side, z - Math.sin(yaw) * side) + OVER_ROOF);
    }
    const near = Math.ceil(9 / path.step);
    const rise = CLIMB * path.step;
    const at = (i: number): number => (path.loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i)));
    for (let pass = 0; pass < 4; pass += 1) {
      for (const s of stops) {
        const mid = Math.round(s / path.step);
        let top = 0;
        for (let k = -near; k <= near; k += 1) top = Math.max(top, ys[at(mid + k)]!);
        for (let k = -near; k <= near; k += 1) ys[at(mid + k)] = top;
      }
      for (let i = 1; i < n * 2; i += 1) if (path.loop || i < n) ys[at(i)] = Math.max(ys[at(i)]!, ys[at(i - 1)]! - rise);
      for (let i = n * 2 - 2; i >= 0; i -= 1) if (path.loop || i < n - 1) ys[at(i)] = Math.max(ys[at(i)]!, ys[at(i + 1)]! - rise);
    }
    // Soft where the climb begins and ends; a little higher so that nothing pokes through
    const soft = Float32Array.from(ys);
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let k = -4; k <= 4; k += 1) sum += ys[at(i + k)]!;
      soft[i] = Math.max(sum / 9, ys[i]! - 0.4);
    }
    return soft;
  }

  private build(city: CityState, key: string, track: TrainTrack, heights: Float32Array): LineView {
    const group = new THREE.Group();
    const view: LineView = { key, track, heights, group, shadowed: [], trains: [], stops: [] };
    const soup = new Soup();
    const lamps = new Soup();
    this.addBeam(soup, view);
    const paint = TRAIN_COLORS[track.line.color]!;
    track.stops.forEach((s, stop) => {
      const p = this.at_(view, s);
      const side = this.stairSide(city, p);
      this.addStop(soup, lamps, p, side, paint);
      view.stops.push(this.stopView(city, view, stop, p, side));
    });
    this.addPillars(soup, city, view);
    const mesh = new THREE.Mesh(soup.geometry(), this.material);
    mesh.castShadow = this.shadows;
    mesh.receiveShadow = true;
    view.shadowed.push(mesh);
    group.add(mesh);
    if (!lamps.empty) group.add(new THREE.Mesh(lamps.geometry(), this.lampMaterial));
    const model = TRAIN_MODELS[track.line.model]!;
    for (let n = 0; n < track.trains; n += 1) {
      const root = new THREE.Group();
      const train: Train = { root, cars: [], doors: [], open: 0 };
      for (let i = 0; i < model.cars; i += 1) {
        const end = i === 0 || i === model.cars - 1;
        const parts = this.model(track.line.model, track.line.color, end);
        const car = new THREE.Group();
        const shell = new THREE.Group();
        const body = new THREE.Mesh(parts.body, this.material);
        body.castShadow = this.shadows;
        view.shadowed.push(body);
        shell.add(body, new THREE.Mesh(parts.glass, this.glass));
        // The last car looks backwards
        if (i > 0 && i === model.cars - 1) shell.rotation.y = Math.PI;
        car.add(shell);
        for (const side of [-1, 1]) for (const half of [-1, 1]) {
          const panel = new THREE.Mesh(parts.door, this.material);
          panel.position.set(side * parts.doorX, 0, half * 0.42);
          panel.userData = { home: half * 0.42, half };
          train.doors.push(panel);
          car.add(panel);
        }
        root.add(car);
        train.cars.push(car);
      }
      group.add(root);
      view.trains.push(train);
    }
    this.scene.add(group);
    return view;
  }

  private at_(view: LineView, s: number): { x: number; y: number; z: number; yaw: number } {
    return { ...pathPoint(view.track.path, s), y: this.beam(view, s) };
  }

  private addBeam(soup: Soup, { track: { path }, heights }: LineView): void {
    const n = path.x.length;
    const ring = (i: number): THREE.Vector3[] => {
      const [cx, cz] = [Math.cos(path.yaw[i]!), -Math.sin(path.yaw[i]!)];
      const corner = (side: number, y: number): THREE.Vector3 => new THREE.Vector3(path.x[i]! + cx * side, heights[i]! + y, path.z[i]! + cz * side);
      const w = BEAM_W / 2;
      return [corner(-w * 0.72, -BEAM_H), corner(w * 0.72, -BEAM_H), corner(w, -0.3), corner(w, 0), corner(-w, 0), corner(-w, -0.3)];
    };
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    // Straight and level stretches need no more than one piece
    const keep = [0];
    for (let i = 1; i < n; i += 1) {
      const from = keep[keep.length - 1]!;
      const turn = Math.abs(Math.sin(path.yaw[i]! - path.yaw[from]!));
      const line = Math.abs(heights[i]! - heights[from]!);
      if (i === n - 1 || turn > 0.06 || line > 0.12 || (i - from) * path.step > 14) keep.push(i);
    }
    if (path.loop) keep.push(0);
    for (let k = 0; k + 1 < keep.length; k += 1) {
      const [a, b] = [ring(keep[k]!), ring(keep[k + 1]!)];
      const side = new THREE.Vector3(Math.cos(path.yaw[keep[k]!]!), 0, -Math.sin(path.yaw[keep[k]!]!));
      const back = side.clone().negate();
      soup.quad(a[4]!, a[3]!, b[3]!, b[4]!, up, C.top);
      soup.quad(a[0]!, a[1]!, b[1]!, b[0]!, down, C.under);
      soup.quad(a[1]!, a[2]!, b[2]!, b[1]!, side, C.side);
      soup.quad(a[2]!, a[3]!, b[3]!, b[2]!, side, C.top);
      soup.quad(a[0]!, a[5]!, b[5]!, b[0]!, back, C.side);
      soup.quad(a[5]!, a[4]!, b[4]!, b[5]!, back, C.top);
    }
    if (path.loop) return;
    for (const [i, turn] of [[0, -1], [n - 1, 1]] as const) {
      const p = { x: path.x[i]!, z: path.z[i]!, yaw: path.yaw[i]! };
      const [x, z] = [p.x + Math.sin(p.yaw) * turn * 0.3, p.z + Math.cos(p.yaw) * turn * 0.3];
      soup.box(x, heights[i]! - BEAM_H / 2 + 0.25, z, BEAM_W + 0.5, BEAM_H + 0.7, 0.6, p.yaw, 0xd9482c, 0xf6ebd9);
    }
  }

  /** Nothing in the way of a pillar or the foot of the stairs? */
  private free(city: CityState, x: number, z: number, water: boolean): boolean {
    const c = worldToCell(city, x, z);
    if (!c || !inBounds(city, c.x, c.y)) return false;
    const cell = cellIndex(city, c.x, c.y);
    if (isRoad(city, cell) || (!water && isWater(city, cell))) return false;
    const service = city.services[cell]!;
    if (city.levels[cell]! > 0 || city.zones[cell] !== Zone.None || (service !== ServiceKind.None && service !== ServiceKind.Lamp)) return false;
    return !this.roofAt || this.roofAt(x, z) < this.groundAt(x, z) + 2.5;
  }

  private addPillars(soup: Soup, city: CityState, view: LineView): void {
    const { path, stops } = view.track;
    let since = path.loop ? 8 : PILLAR_EVERY;
    for (let i = 0; i < path.x.length; i += 1) {
      since += path.step;
      const s = i * path.step;
      const end = !path.loop && i === path.x.length - 1 && since > 6;
      if (since < PILLAR_EVERY && !end) continue;
      const [x, z] = [path.x[i]!, path.z[i]!];
      if (stops.some((stop) => Math.abs(stop - s) < STOP_HALF + 3) || !this.free(city, x, z, true)) continue;
      this.addPillar(soup, x, z, view.heights[i]! - BEAM_H, path.yaw[i]!);
      since = 0;
    }
  }

  private addPillar(soup: Soup, x: number, z: number, top: number, yaw: number): void {
    const ground = Math.max(-2, this.groundAt(x, z)) - 0.3;
    const high = top - ground;
    if (high < 0.5) return;
    soup.box(x, ground + 0.45, z, 2, 0.9, 2, yaw, C.foot);
    soup.box(x, ground + high / 2, z, 1.05, high, 1.05, yaw, C.pillar);
    soup.box(x, top - 0.75, z, 1.5, 0.35, 1.35, yaw, C.cap);
    soup.box(x, top - 0.3, z, 2.1, 0.6, 1.6, yaw, C.cap);
  }

  /** The stairs lead down where one can stand, best near a street. */
  private stairSide(city: CityState, p: { x: number; z: number; yaw: number }): 1 | -1 {
    const score = (side: number): number => {
      const [x, z] = [p.x + Math.cos(p.yaw) * side * 5.2, p.z - Math.sin(p.yaw) * side * 5.2];
      return (this.free(city, x, z, false) ? 100 : 0) - this.wayToRoad(city, x, z).d;
    };
    return score(-1) > score(1) ? -1 : 1;
  }

  private wayToRoad(city: CityState, x: number, z: number): { x: number; z: number; d: number } {
    const c = worldToCell(city, x, z);
    const best = { x, z, d: 40 };
    if (!c) return best;
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
      if (!inBounds(city, c.x + dx, c.y + dy) || !isRoad(city, cellIndex(city, c.x + dx, c.y + dy))) continue;
      const at = cellToWorld(city, c.x + dx, c.y + dy);
      // As far as the kerb
      const way = Math.hypot(at.x - x, at.z - z);
      const d = Math.max(0, way - 4);
      if (d < best.d) Object.assign(best, { x: x + ((at.x - x) * d) / Math.max(1e-3, way), z: z + ((at.z - z) * d) / Math.max(1e-3, way), d });
    }
    return best;
  }

  private stopView(city: CityState, view: LineView, stop: number, p: { x: number; y: number; z: number; yaw: number }, side: 1 | -1): StopView {
    const [ax, az, fx, fz] = [Math.cos(p.yaw) * side, -Math.sin(p.yaw) * side, Math.sin(p.yaw), Math.cos(p.yaw)];
    const [footX, footZ] = [p.x + ax * 5.2, p.z + az * 5.2];
    const road = this.wayToRoad(city, footX, footZ);
    const c = worldToCell(city, p.x, p.z);
    const riders = c ? stationRiders(city, cellIndex(city, c.x, c.y)) : 0;
    return {
      track: view.track,
      stop,
      door: TRAIN_MODELS[view.track.line.model]!.cars % 2 === 0 ? CAR_STEP / 2 : 0,
      x: p.x, z: p.z, deckY: p.y + 0.05, groundY: this.groundAt(footX, footZ), ax, az, fx, fz,
      exitX: road.x, exitZ: road.z, exitY: this.groundAt(road.x, road.z),
      waiting: Math.max(1, Math.min(MAX_WAITING, 1 + Math.floor(riders / 12))),
      alighting: Math.max(1, Math.min(MAX_ALIGHTING, 1 + Math.floor(riders / 25))),
      seed: hash32(Math.round(p.x * 7 + p.z * 13) + stop),
    };
  }

  /** Stop of a line and how long the train stands there or has been gone. */
  private visit(stop: StopView): { halt: number; since: number } {
    const own = this.driven.get(stop.track.line.id);
    if (!own) return stopVisit(stop.track, stop.stop, this.seconds);
    if (own.stop === stop.stop) return { halt: Math.min(TRAIN_DWELL - 0.5, this.seconds - own.since), since: -1 };
    return { halt: -1, since: 99 };
  }

  /**
   * Passengers for this frame, deterministic from wall-clock time. Appends to `out` (reused array).
   * `focus` is the camera look-at; far stations are skipped.
   */
  passengers(focus: THREE.Vector3, out: PassengerView[]): PassengerView[] {
    out.length = 0;
    for (const view of this.views.values()) if (view.track.trains > 0) for (const stop of view.stops) {
      const dx = stop.x - focus.x;
      const dz = stop.z - focus.z;
      if (dx * dx + dz * dz > PASSENGER_CULL * PASSENGER_CULL) continue;
      this.stationPassengers(stop, out);
    }
    return out;
  }

  private stationPassengers(stop: StopView, out: PassengerView[]): void {
    const visit = this.visit(stop);
    const t = visit.halt;
    const local = (across: number, along: number): { x: number; z: number } => ({
      x: stop.x + stop.ax * across + stop.fx * along,
      z: stop.z + stop.az * across + stop.fz * along,
    });

    // Waiting people on the platform (they board while the train stands there).
    for (let i = 0; i < stop.waiting; i += 1) {
      const spot = local(2.3 + (i % 2) * 0.55, -3 + i * 1.7);
      const door = local(1.2, stop.door + (i % 2 ? 0.3 : -0.3));
      const seed = hash32(stop.seed + i * 101);
      if (t < 0) {
        // Between trains: new people walk up from the street and wait.
        const since = visit.since;
        const arrive = 1.2 + i * 0.9;
        if (since >= 0 && since < arrive) continue;
        if (since >= 0 && since < arrive + REFILL_TIME * 0.6) {
          const u = smooth((since - arrive) / (REFILL_TIME * 0.6));
          this.pushWalker(out, stop, i, u, seed, true);
          continue;
        }
        out.push({ x: spot.x, y: stop.deckY, z: spot.z, rotY: Math.atan2(-stop.ax, -stop.az) + ((seed % 7) - 3) * 0.12, walk: false, phase: this.seconds * 0.3 + i * 0.37, scale: PERSON_SCALE, seed });
        continue;
      }
      // Train at the station: wait, then walk to the door and vanish inside.
      const start = BOARD_AT + i * BOARD_GAP;
      if (t < start) {
        out.push({ x: spot.x, y: stop.deckY, z: spot.z, rotY: Math.atan2(-stop.ax, -stop.az) + ((seed % 7) - 3) * 0.12, walk: false, phase: this.seconds * 0.3 + i * 0.37, scale: PERSON_SCALE, seed });
        continue;
      }
      const u = (t - start) / 1.1;
      if (u >= 1) continue;
      const x = spot.x + (door.x - spot.x) * smooth(u);
      const z = spot.z + (door.z - spot.z) * smooth(u);
      const walked = Math.hypot(door.x - spot.x, door.z - spot.z) * smooth(u);
      out.push({ x, y: stop.deckY, z, rotY: Math.atan2(door.x - spot.x, door.z - spot.z), walk: true, phase: walked / 1.3, scale: PERSON_SCALE, seed });
    }

    // People leaving the train: out of the door, along the platform, down the stairs, to the road.
    if (t >= 0) {
      for (let i = 0; i < stop.alighting; i += 1) {
        const start = ALIGHT_AT + i * ALIGHT_GAP;
        const u = (t - start) / 3.4;
        if (u < 0 || u >= 1) continue;
        this.pushWalker(out, stop, i + 10, u, hash32(stop.seed + 500 + i * 37), false);
      }
    }
  }

  /**
   * Walk along the exit route. `arriving` runs it backwards (street → platform).
   * Route: train door → platform edge → stair top → stair foot → road.
   */
  private pushWalker(out: PassengerView[], stop: StopView, slot: number, u: number, seed: number, arriving: boolean): void {
    const along = ((slot % 3) - 1) * 0.9;
    const pts = [
      { across: 1.15, along: stop.door + along * 0.3, y: stop.deckY },
      { across: 2.4, along: stop.door + along, y: stop.deckY },
      { across: 3.6, along: 0, y: stop.deckY },
      { across: 5.2, along: 0, y: stop.groundY },
    ];
    const world = pts.map((p) => ({ x: stop.x + stop.ax * p.across + stop.fx * p.along, z: stop.z + stop.az * p.across + stop.fz * p.along, y: p.y }));
    world.push({ x: stop.exitX + stop.fx * along * 0.6, z: stop.exitZ + stop.fz * along * 0.6, y: stop.exitY });
    const lengths: number[] = [0];
    for (let i = 1; i < world.length; i += 1) {
      lengths.push(lengths[i - 1]! + Math.hypot(world[i]!.x - world[i - 1]!.x, world[i]!.z - world[i - 1]!.z) + Math.abs(world[i]!.y - world[i - 1]!.y) * 0.6);
    }
    const total = lengths[lengths.length - 1]!;
    const progress = (arriving ? 1 - u : u) * total;
    let seg = 1;
    while (seg < world.length - 1 && lengths[seg]! < progress) seg += 1;
    const a = world[seg - 1]!;
    const b = world[seg]!;
    const span = lengths[seg]! - lengths[seg - 1]! || 1;
    const f = Math.max(0, Math.min(1, (progress - lengths[seg - 1]!) / span));
    const x = a.x + (b.x - a.x) * f;
    const z = a.z + (b.z - a.z) * f;
    const y = a.y + (b.y - a.y) * f;
    let hx = b.x - a.x;
    let hz = b.z - a.z;
    if (arriving) {
      hx = -hx;
      hz = -hz;
    }
    out.push({ x, y, z, rotY: Math.atan2(hx, hz), walk: true, phase: progress / 1.3, scale: PERSON_SCALE, seed });
  }

  private addStop(soup: Soup, lamps: Soup, p: { x: number; y: number; z: number; yaw: number }, stairs: 1 | -1, paint: number): void {
    const { x, z, yaw } = p;
    const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
    const at = (across: number, along: number): { x: number; z: number } => ({ x: x + across * cos + along * sin, z: z - across * sin + along * cos });
    const put = (into: Soup, across: number, y: number, along: number, w: number, h: number, l: number, color: number, top = color): void => {
      const c = at(across, along);
      into.box(c.x, y, c.z, w, h, l, yaw, color, top);
    };
    const deck = p.y + 0.05;
    const long = STOP_HALF * 2;
    for (const side of [-1, 1]) {
      put(soup, side * 2.6, deck - 0.22, 0, 2.3, 0.44, long, C.side, C.deck);
      put(soup, side * 1.56, deck + 0.02, 0, 0.16, 0.05, long - 0.2, C.edge);
      // Railing with a gap where the stairs arrive
      const pieces: [number, number][] = side === stairs ? [[-(STOP_HALF + 1.3) / 2, STOP_HALF - 1.3], [(STOP_HALF + 1.3) / 2, STOP_HALF - 1.3]] : [[0, long]];
      for (const [along, l] of pieces) {
        put(soup, side * 3.66, deck + 0.95, along, 0.12, 0.12, l, paint);
        put(soup, side * 3.66, deck + 0.45, along, 0.06, 0.8, l - 0.2, C.glass);
        put(soup, side * 3.66, deck + 0.05, along, 0.14, 0.14, l, C.plum);
      }
      for (const along of [-3.4, 3.4]) {
        put(soup, side * 3.1, deck + 0.42, along, 0.5, 0.12, 1.8, C.wood);
        put(soup, side * 3.1, deck + 0.18, along, 0.34, 0.36, 1.2, C.plum);
      }
      for (const along of [-4.6, 0, 4.6]) if (side !== stairs || along !== 0) put(soup, side * 3.35, deck + 1.75, along, 0.2, 3.5, 0.2, C.plum);
      put(lamps, side * 2.4, deck + 3.42, 0, 0.2, 0.1, 9, C.lamp);
    }
    // A roof that folds down to both sides, in the colour of the line
    for (const side of [-1, 1]) {
      const [inner, outer] = [at(0, 0), at(side * 4.3, 0)];
      const half = STOP_HALF - 0.9;
      const corner = (c: { x: number; z: number }, y: number, along: number): THREE.Vector3 => new THREE.Vector3(c.x + along * sin, y, c.z + along * cos);
      const [top, low] = [deck + 4.45, deck + 3.5];
      const up = new THREE.Vector3(0, 1, 0);
      soup.quad(corner(inner, top, -half), corner(outer, low, -half), corner(outer, low, half), corner(inner, top, half), up, paint);
      soup.quad(corner(inner, top - 0.22, -half), corner(outer, low - 0.22, -half), corner(outer, low - 0.22, half), corner(inner, top - 0.22, half), up.clone().negate(), C.cream);
      const out = new THREE.Vector3(cos * side, 0, -sin * side);
      soup.quad(corner(outer, low - 0.22, -half), corner(outer, low, -half), corner(outer, low, half), corner(outer, low - 0.22, half), out, C.cream);
      for (const end of [-1, 1]) {
        const along = half * end;
        soup.quad(corner(inner, top - 0.22, along), corner(inner, top, along), corner(outer, low, along), corner(outer, low - 0.22, along), new THREE.Vector3(sin * end, 0, cos * end), C.cream);
      }
    }
    // Carried by two strong posts beside the stairs' axis
    const ground = this.groundAt(x, z);
    for (const along of [-3.6, 3.6]) {
      const c = at(0, along);
      this.addPillar(soup, c.x, c.z, p.y - BEAM_H, yaw);
      put(soup, 0, deck - 0.75, along, 7.2, 0.6, 0.9, C.cap);
    }
    // Stairs: a flight down along the platform side
    const foot = at(stairs * 5.2, 0);
    const down = deck - Math.min(ground, this.groundAt(foot.x, foot.z));
    const steps = Math.max(4, Math.round(down / 0.55));
    for (let k = 0; k < steps; k += 1) {
      // Two flights, folded, so that a high platform needs no long ramp
      const half = Math.ceil(steps / 2);
      const first = k < half;
      const run = Math.min(4.2, half * 0.5);
      const along = first ? (k / half) * run : run - ((k - half) / Math.max(1, steps - half)) * run;
      put(soup, stairs * (first ? 4.45 : 5.55), deck - ((k + 0.5) / steps) * down, along, 1.05, 0.2, 0.75, C.deck, C.cream);
    }
    put(soup, stairs * 5, deck - down / 2 - 0.1, Math.min(4.2, Math.ceil(steps / 2) * 0.5) + 0.7, 2.2, 0.2, 1, C.deck, C.cream);
    put(soup, stairs * 5, deck - down * 0.75, Math.min(4.2, Math.ceil(steps / 2) * 0.5) + 0.7, 0.35, down / 2, 0.35, C.plum);
    // Clock and sign at both ends
    for (const end of [-1, 1]) {
      put(soup, 0, deck + 3.55, end * (STOP_HALF - 0.75), 3.4, 0.7, 0.14, C.plum);
      put(soup, 0, deck + 3.55, end * (STOP_HALF - 0.72), 3.0, 0.4, 0.16, C.cream);
    }
  }
}

function smooth(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

function hash32(n: number): number {
  let x = (n | 0) + 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0);
}
