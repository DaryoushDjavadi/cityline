/**
 * Monorail in the city view: concrete beam on pillars, stations with platforms and roofs, and trains.
 * The static part (beam, pillars, stations) is ONE merged mesh rebuilt only when the track or what lies
 * under it changes. Trains are a handful of small meshes whose position is a pure function of wall-clock
 * time (`trainPose`): smooth at any frame rate, independent of the server tick, identical for every co-op
 * player. Same idea as the coaster trains, but with no sim state at all.
 */
import * as THREE from "three";
import {
  RAIL_TRACK,
  RAIL_TRAIN_DWELL,
  inBounds,
  cellToWorld,
  cellIndex,
  railDwellWindows,
  stationRiders,
  cellCoords,
  cellHeight,
  isRoad,
  railNetwork,
  railPoint,
  trainPose,
  ServiceKind,
  type CityState,
  type RailLine,
} from "../../../shared/src/index.ts";

const BEAM_W = 1.5;
const BEAM_H = 1.0;
/** Beam top above flat ground, and extra room over houses and big buildings (world units). */
const CLEARANCE = 7.4;
const CAR_GAP = 0.5;
const CARS = 3;
const TURN_STEPS = 6;
const CAR_W = 2.5;
/** Door panels on the middle car: each panel is DOOR_W long, they slide apart along the car. */
const DOOR_W = 0.8;
const DOOR_H = 1.7;
/** Panel centre height in car space; the platform is about 0.47 above the car origin. */
const DOOR_Y = 0.47 + DOOR_H / 2;

/* Passenger exchange at a stop, in seconds after the train halts (dwell = 5 s). */
const DOOR_OPEN_AT = 0.25;
const DOOR_OPEN_TIME = 0.7;
const ALIGHT_AT = 1.0;
const ALIGHT_GAP = 0.55;
const BOARD_AT = 2.4;
const BOARD_GAP = 0.45;
const DOOR_CLOSE_AT = RAIL_TRAIN_DWELL - 0.7;
/** Seconds after the train leaves until new waiting people have walked up to the platform. */
const REFILL_TIME = 7;
/** Beyond this distance from the camera look-at no passengers are drawn. */
const PASSENGER_CULL = 320;
const MAX_WAITING = 4;
const MAX_ALIGHTING = 3;
/** Platform people are drawn a bit larger than life-size, like the street pedestrians. */
const PERSON_SCALE = 1.06;

const C_BEAM_TOP = 0xd8d8d1;
const C_BEAM_SIDE = 0xc4c4bc;
const C_BEAM_UNDER = 0x8f8f89;
const C_PILLAR = 0xbcbcb4;
const C_CAP = 0xa6a69f;
const C_DECK = 0xe7e3d8;
const C_ROOF = 0x265446;
const C_TRIM = 0xf1f1ec;
const C_STAIRS = 0xd0ccc0;

class Soup {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  private readonly c = new THREE.Color();

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hint: THREE.Vector3, color: number): void {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac);
    if (n.lengthSq() < 1e-12) return;
    n.normalize();
    if (n.dot(hint) < 0) {
      n.negate();
      [b, c] = [c, b];
    }
    this.c.setHex(color);
    for (const v of [a, b, c]) {
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      this.col.push(this.c.r, this.c.g, this.c.b);
    }
  }

  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hint: THREE.Vector3, color: number): void {
    this.tri(a, b, c, hint, color);
    this.tri(a, c, d, hint, color);
  }

  /** Oriented box: centre, size (x = across, y = up, z = along), yaw about Y. */
  box(cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, yaw: number, color: number, top = color): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const corner = (ix: number, iy: number, iz: number): THREE.Vector3 => {
      const lx = ix * sx * 0.5;
      const lz = iz * sz * 0.5;
      return new THREE.Vector3(cx + lx * cos + lz * sin, cy + iy * sy * 0.5, cz - lx * sin + lz * cos);
    };
    const right = new THREE.Vector3(cos, 0, -sin);
    const fwd = new THREE.Vector3(sin, 0, cos);
    const up = new THREE.Vector3(0, 1, 0);
    this.quad(corner(-1, 1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(-1, 1, 1), up, top);
    this.quad(corner(-1, -1, -1), corner(1, -1, -1), corner(1, -1, 1), corner(-1, -1, 1), up.clone().negate(), color);
    this.quad(corner(1, -1, -1), corner(1, 1, -1), corner(1, 1, 1), corner(1, -1, 1), right, color);
    this.quad(corner(-1, -1, -1), corner(-1, 1, -1), corner(-1, 1, 1), corner(-1, -1, 1), right.clone().negate(), color);
    this.quad(corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1), fwd, color);
    this.quad(corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1), fwd.clone().negate(), color);
  }

  geometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return geometry;
  }
}

interface Built {
  line: RailLine;
  heights: Float32Array;
}

interface TrainView {
  line: RailLine;
  heights: Float32Array;
  index: number;
  cars: THREE.Mesh[];
  /** Sliding door panels of the middle car: [side][panel]. */
  doors: THREE.Mesh[][];
  /** 0 closed … 1 open. */
  doorOpen: number;
}

interface StopFx {
  line: RailLine;
  heights: Float32Array;
  /** Index into `line.stops`. */
  stop: number;
  cell: number;
  x: number;
  z: number;
  /** Platform walking height. */
  deckY: number;
  groundY: number;
  /** Unit vectors: across (toward the stair side) and along the track. */
  ax: number;
  az: number;
  fx: number;
  fz: number;
  /** Where people leave the station on the ground (a nearby road, else beside the stairs). */
  exitX: number;
  exitZ: number;
  exitY: number;
  /** People waiting on the platform (tied to the station's riders). */
  waiting: number;
  /** People leaving the train per stop. */
  alighting: number;
  seed: number;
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
  private readonly scene: THREE.Scene;
  private readonly material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.04 });
  private readonly trainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.12, emissive: new THREE.Color(0xffd890), emissiveIntensity: 0 });
  private readonly lampMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.05, emissive: new THREE.Color(0xffd888), emissiveIntensity: 0.12 });
  private readonly carGeometry: THREE.BufferGeometry;
  private mesh: THREE.Mesh | null = null;
  private lampMesh: THREE.Mesh | null = null;
  private built: Built[] = [];
  private trains: TrainView[] = [];
  private signature = "";
  private shadows = true;
  private readonly doorGeometry: THREE.BufferGeometry;
  private readonly doorMaterial = new THREE.MeshStandardMaterial({ color: 0x3b6fc4, roughness: 0.5, metalness: 0.1 });
  private stops: StopFx[] = [];
  private seconds = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.carGeometry = buildCarGeometry();
    this.doorGeometry = buildDoorGeometry();
  }

  setShadows(on: boolean): void {
    this.shadows = on;
    if (this.mesh) {
      this.mesh.castShadow = on;
      this.mesh.receiveShadow = on;
    }
    for (const train of this.trains) for (const car of train.cars) car.castShadow = on;
  }

  /** Night 0–1: lit train windows & station canopy lamps glow warmly. */
  setNight(night: number): void {
    const n = Math.max(0, Math.min(1, night));
    this.trainMaterial.emissiveIntensity = n * 0.26;
    this.lampMaterial.emissiveIntensity = 0.12 + n * 1.15;
  }

  /** Rebuild when the track or the ground under it changed. */
  sync(city: CityState): void {
    const signature = this.signatureOf(city);
    if (signature === this.signature) return;
    this.signature = signature;
    this.clear();
    const net = railNetwork(city);
    if (net.lines.length === 0) return;
    const soup = new Soup();
    const lampSoup = new Soup();
    this.built = [];
    for (const line of net.lines) {
      const heights = this.heightsOf(city, line);
      this.built.push({ line, heights });
      this.addLine(soup, lampSoup, city, line, heights);
    }
    if (soup.pos.length > 0) {
      const mesh = new THREE.Mesh(soup.geometry(), this.material);
      mesh.castShadow = this.shadows;
      mesh.receiveShadow = this.shadows;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.mesh = mesh;
    }
    if (lampSoup.pos.length > 0) {
      const lm = new THREE.Mesh(lampSoup.geometry(), this.lampMaterial);
      lm.castShadow = false;
      lm.receiveShadow = false;
      lm.frustumCulled = false;
      this.scene.add(lm);
      this.lampMesh = lm;
    }
    for (const entry of this.built) {
      for (let index = 0; index < entry.line.trains; index += 1) {
        const cars: THREE.Mesh[] = [];
        for (let car = 0; car < CARS; car += 1) {
          const mesh = new THREE.Mesh(this.carGeometry, this.trainMaterial);
          mesh.castShadow = this.shadows;
          mesh.frustumCulled = false;
          this.scene.add(mesh);
          cars.push(mesh);
        }
        const doors: THREE.Mesh[][] = [];
        for (const side of [-1, 1]) {
          const panels: THREE.Mesh[] = [];
          for (const half of [-1, 1]) {
            const panel = new THREE.Mesh(this.doorGeometry, this.doorMaterial);
            panel.userData.side = side;
            panel.userData.half = half;
            panel.position.set(side * (CAR_W / 2 + 0.04), DOOR_Y, half * DOOR_W / 2);
            panel.castShadow = false;
            cars[1]!.add(panel);
            panels.push(panel);
          }
          doors.push(panels);
        }
        this.trains.push({ line: entry.line, heights: entry.heights, index, cars, doors, doorOpen: 0 });
      }
    }
    this.buildStops(city);
    this.update(Date.now() / 1000);
  }

  /** Move the trains to where the timetable says they are at wall-clock `seconds`. */
  update(seconds: number): void {
    this.seconds = seconds;
    if (this.trains.length === 0 || !this.city) return;
    for (const train of this.trains) {
      const pose = trainPose(train.line, seconds, train.index);
      train.cars.forEach((mesh, car) => {
        const point = railPoint(this.city!, train.line, pose.s + (car - (CARS - 1) / 2) * CAR_GAP, train.heights);
        mesh.position.set(point.x, point.y - BEAM_H + 0.18, point.z);
        mesh.rotation.y = point.yaw;
      });
      // Doors: open shortly after the halt, close shortly before the train leaves.
      let open = 0;
      if (pose.stopped >= 0) {
        const elapsed = pose.phase * RAIL_TRAIN_DWELL;
        open = Math.min(smooth((elapsed - DOOR_OPEN_AT) / DOOR_OPEN_TIME), 1 - smooth((elapsed - DOOR_CLOSE_AT) / (RAIL_TRAIN_DWELL - DOOR_CLOSE_AT)));
        open = Math.max(0, open);
      }
      if (open !== train.doorOpen) {
        train.doorOpen = open;
        for (const panels of train.doors) {
          panels.forEach((panel) => {
            const half = Number(panel.userData.half);
            panel.position.z = half * (DOOR_W / 2 + open * DOOR_W * 0.92);
          });
        }
      }
    }
  }

  private buildStops(city: CityState): void {
    this.stops = [];
    for (const entry of this.built) {
      const line = entry.line;
      if (line.trains <= 0) continue;
      for (let stop = 0; stop < line.stops.length; stop += 1) {
        const k = line.stops[stop]!;
        const cell = line.cells[k]!;
        const point = railPoint(city, line, k, entry.heights);
        const cos = Math.cos(point.yaw);
        const sin = Math.sin(point.yaw);
        const riders = stationRiders(city, cell);
        const waiting = Math.max(1, Math.min(MAX_WAITING, 1 + Math.floor(riders / 12)));
        const alighting = Math.max(1, Math.min(MAX_ALIGHTING, 1 + Math.floor(riders / 25)));
        const stopFx: StopFx = {
          line,
          heights: entry.heights,
          stop,
          cell,
          x: point.x,
          z: point.z,
          deckY: point.y - 0.35,
          groundY: this.groundAt(city, cell),
          ax: cos,
          az: -sin,
          fx: sin,
          fz: cos,
          exitX: 0,
          exitZ: 0,
          exitY: 0,
          waiting,
          alighting,
          seed: hash32(cell * 7 + stop),
        };
        this.findExit(city, stopFx);
        this.stops.push(stopFx);
      }
    }
  }

  /** Nearest road within 3 cells of the station, else the foot of the stairs. */
  private findExit(city: CityState, stop: StopFx): void {
    const footX = stop.x + stop.ax * 5.6;
    const footZ = stop.z + stop.az * 5.6;
    stop.exitX = footX;
    stop.exitZ = footZ;
    stop.exitY = stop.groundY;
    const { x, y } = cellCoords(city, stop.cell);
    let best = Infinity;
    for (let dy = -3; dy <= 3; dy += 1) {
      for (let dx = -3; dx <= 3; dx += 1) {
        if (!inBounds(city, x + dx, y + dy)) continue;
        const cell = cellIndex(city, x + dx, y + dy);
        if (!isRoad(city, cell)) continue;
        const world = cellToWorld(city, x + dx, y + dy);
        const d = Math.hypot(world.x - footX, world.z - footZ);
        if (d < best) {
          best = d;
          stop.exitX = world.x;
          stop.exitZ = world.z;
          stop.exitY = city.terrain[cell] === 1 ? 0 : cellHeight(city, x + dx, y + dy) + 0.25;
        }
      }
    }
  }

  /**
   * Passengers for this frame, deterministic from wall-clock time. Appends to `out` (reused array).
   * `focus` is the camera look-at; far stations are skipped.
   */
  passengers(focus: THREE.Vector3, out: PassengerView[]): PassengerView[] {
    out.length = 0;
    if (this.stops.length === 0) return out;
    for (const stop of this.stops) {
      const dx = stop.x - focus.x;
      const dz = stop.z - focus.z;
      if (dx * dx + dz * dz > PASSENGER_CULL * PASSENGER_CULL) continue;
      this.stationPassengers(stop, out);
    }
    return out;
  }

  private stationPassengers(stop: StopFx, out: PassengerView[]): void {
    const visit = stationVisit(stop.line, stop.stop, this.seconds);
    const t = visit.dwelling ? visit.elapsed : -1;
    const local = (across: number, along: number): { x: number; z: number } => ({
      x: stop.x + stop.ax * across + stop.fx * along,
      z: stop.z + stop.az * across + stop.fz * along,
    });

    // Waiting people on the platform (they board while the train stands there).
    for (let i = 0; i < stop.waiting; i += 1) {
      const spot = local(2.75 + (i % 2) * 0.55, -2.4 + i * 1.5);
      const door = local(1.2, -0.9 + i * 0.6);
      const seed = hash32(stop.seed + i * 101);
      if (t < 0) {
        // Between trains: new people walk up from the street and wait.
        const since = visit.sinceLeft;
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
  private pushWalker(out: PassengerView[], stop: StopFx, slot: number, u: number, seed: number, arriving: boolean): void {
    const along = ((slot % 3) - 1) * 0.9;
    const pts = [
      { across: 1.15, along: along * 0.5, y: stop.deckY },
      { across: 2.5, along, y: stop.deckY },
      { across: 4.4, along: 0.2, y: stop.deckY },
      { across: 5.6, along: 0.2, y: stop.groundY },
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

  private city: CityState | null = null;

  /** Call every frame with the city that is shown (cheap when nothing changed). */
  show(city: CityState): void {
    this.city = city;
    this.sync(city);
  }

  dispose(): void {
    this.clear();
    this.carGeometry.dispose();
    this.material.dispose();
    this.trainMaterial.dispose();
    this.lampMaterial.dispose();
  }

  private clear(): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh = null;
    }
    if (this.lampMesh) {
      this.scene.remove(this.lampMesh);
      this.lampMesh.geometry.dispose();
      this.lampMesh = null;
    }
    for (const train of this.trains) for (const car of train.cars) this.scene.remove(car);
    this.trains = [];
    this.built = [];
    this.stops = [];
  }

  /** Only what shapes the build: track cells and what stands under them. */
  private signatureOf(city: CityState): string {
    let hash = 2166136261;
    let count = 0;
    const mix = (value: number): void => {
      hash = Math.imul(hash ^ (value & 0xff), 16777619);
    };
    for (let index = 0; index < city.rail.length; index += 1) {
      const rail = city.rail[index]!;
      if ((rail & RAIL_TRACK) === 0) continue;
      count += 1;
      mix(index);
      mix(index >> 8);
      mix(rail);
      mix(city.levels[index]!);
      mix(city.services[index]!);
      mix(city.terrain[index]!);
      mix(city.roads[index]!);
      mix(city.sculpt[index]!);
    }
    return `${count}:${hash >>> 0}`;
  }

  private heightsOf(city: CityState, line: RailLine): Float32Array {
    const n = line.cells.length;
    const ys = new Float32Array(n);
    for (let k = 0; k < n; k += 1) {
      const cell = line.cells[k]!;
      const { x, y } = cellCoords(city, cell);
      const ground = city.terrain[cell] === 1 ? 0 : cellHeight(city, x, y);
      let top = ground + CLEARANCE;
      if (city.levels[cell]! > 0) top = Math.max(top, ground + 4.6 + city.levels[cell]! * 2.4);
      const service = city.services[cell]!;
      if (service !== ServiceKind.None && service !== ServiceKind.Lamp) top = Math.max(top, ground + 13);
      ys[k] = top;
    }
    // Ease the beam over tall spots instead of stepping.
    for (let pass = 0; pass < 3; pass += 1) {
      for (let k = 0; k < n; k += 1) {
        const prev = ys[line.loop ? (k + n - 1) % n : Math.max(0, k - 1)]!;
        const next = ys[line.loop ? (k + 1) % n : Math.min(n - 1, k + 1)]!;
        ys[k] = Math.max(ys[k]!, 0.5 * ys[k]! + 0.25 * (prev + next));
      }
    }
    return ys;
  }

  private addLine(soup: Soup, lampSoup: Soup, city: CityState, line: RailLine, heights: Float32Array): void {
    const n = line.cells.length;
    if (n === 1) {
      const point = railPoint(city, line, 0, heights);
      soup.box(point.x, point.y - BEAM_H / 2, point.z, BEAM_W, BEAM_H, 5, 0, C_BEAM_SIDE, C_BEAM_TOP);
      this.addPillar(soup, city, line.cells[0]!, point.x, point.z, point.y);
      return;
    }
    // Sample points along the line: finer through corners.
    const samples: { s: number }[] = [];
    const first = line.loop ? -0.5 : 0;
    const last = line.loop ? n - 0.5 : n - 1;
    samples.push({ s: first });
    for (let k = 0; k < n; k += 1) {
      const lo = Math.max(first, k - 0.5);
      const hi = Math.min(last, k + 0.5);
      if (hi <= lo) continue;
      const corner = this.isCorner(city, line, k);
      const steps = corner ? TURN_STEPS : 1;
      for (let step = 1; step <= steps; step += 1) samples.push({ s: lo + ((hi - lo) * step) / steps });
    }
    const points = samples.map((entry) => railPoint(city, line, entry.s, heights));
    const m = points.length;
    const rings: THREE.Vector3[][] = [];
    const sides: THREE.Vector3[] = [];
    for (let i = 0; i < m; i += 1) {
      const p0 = points[line.loop ? (i + m - 2) % (m - 1) : Math.max(0, i - 1)]!;
      const p1 = points[line.loop ? (i + 1) % (m - 1) : Math.min(m - 1, i + 1)]!;
      let tx = p1.x - p0.x;
      let tz = p1.z - p0.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const side = new THREE.Vector3(tz, 0, -tx);
      sides.push(side);
      const p = points[i]!;
      const w = BEAM_W / 2;
      rings.push([
        new THREE.Vector3(p.x - side.x * w, p.y - BEAM_H, p.z - side.z * w),
        new THREE.Vector3(p.x + side.x * w, p.y - BEAM_H, p.z + side.z * w),
        new THREE.Vector3(p.x + side.x * w, p.y, p.z + side.z * w),
        new THREE.Vector3(p.x - side.x * w, p.y, p.z - side.z * w),
      ]);
    }
    const up = new THREE.Vector3(0, 1, 0);
    const down = new THREE.Vector3(0, -1, 0);
    for (let i = 0; i + 1 < m; i += 1) {
      const a = rings[i]!;
      const b = rings[i + 1]!;
      const side = sides[i]!;
      soup.quad(a[3]!, a[2]!, b[2]!, b[3]!, up, C_BEAM_TOP);
      soup.quad(a[0]!, a[1]!, b[1]!, b[0]!, down, C_BEAM_UNDER);
      soup.quad(a[1]!, a[2]!, b[2]!, b[1]!, side, C_BEAM_SIDE);
      soup.quad(a[0]!, a[3]!, b[3]!, b[0]!, side.clone().negate(), C_BEAM_SIDE);
    }
    if (!line.loop) {
      const t0 = new THREE.Vector3(points[1]!.x - points[0]!.x, 0, points[1]!.z - points[0]!.z).normalize();
      const t1 = new THREE.Vector3(points[m - 1]!.x - points[m - 2]!.x, 0, points[m - 1]!.z - points[m - 2]!.z).normalize();
      soup.quad(rings[0]![0]!, rings[0]![1]!, rings[0]![2]!, rings[0]![3]!, t0.clone().negate(), C_BEAM_SIDE);
      soup.quad(rings[m - 1]![0]!, rings[m - 1]![1]!, rings[m - 1]![2]!, rings[m - 1]![3]!, t1, C_BEAM_SIDE);
    }

    // Pillars: on free ground at corners, ends and stations, otherwise every third cell.
    let since = 99;
    for (let k = 0; k < n; k += 1) {
      const cell = line.cells[k]!;
      since += 1;
      const station = (city.rail[cell]! & 0b100000) !== 0;
      const end = !line.loop && (k === 0 || k === n - 1);
      const must = station || end || this.isCorner(city, line, k);
      const water = city.terrain[cell] === 1;
      const free = water ? !isRoad(city, cell) : !isRoad(city, cell) && city.levels[cell] === 0 && city.services[cell] === ServiceKind.None;
      if (!free || (!must && since < 3)) continue;
      const point = railPoint(city, line, k, heights);
      this.addPillar(soup, city, cell, point.x, point.z, point.y);
      since = 0;
    }
    for (let k = 0; k < n; k += 1) {
      const cell = line.cells[k]!;
      if ((city.rail[cell]! & 0b100000) === 0) continue;
      const point = railPoint(city, line, k, heights);
      this.addStation(soup, lampSoup, city, cell, point.x, point.z, point.y, point.yaw);
    }
    // 0.182: Where the elevated monorail crosses a street, red/white warning posts with a small
    // crossed-board sign stand on both sidewalk edges, facing along the road.
    for (let k = 0; k < n; k += 1) {
      const cell = line.cells[k]!;
      if (!isRoad(city, cell) || (city.rail[cell]! & 0b100000) !== 0) continue;
      const point = railPoint(city, line, k, heights);
      const prev = cellCoords(city, line.cells[(k + n - 1) % n]!);
      const next = cellCoords(city, line.cells[(k + 1) % n]!);
      const alongX = Math.abs(next.x - prev.x) >= Math.abs(next.y - prev.y);
      // Perpendicular to the track: posts stand beside the track on the road's sidewalks.
      const px = alongX ? 0 : 1;
      const pz = alongX ? 1 : 0;
      const ground = this.groundAt(city, cell) + 0.18;
      const yaw = alongX ? Math.PI / 2 : 0;
      for (const sign of [-1, 1]) {
        const x = point.x + px * sign * 4.35;
        const z = point.z + pz * sign * 4.35;
        soup.box(x, ground + 0.08, z, 0.42, 0.16, 0.42, yaw, 0x8e877c);
        soup.box(x, ground + 0.55, z, 0.14, 0.8, 0.14, yaw, 0xf1ead8);
        soup.box(x, ground + 1.05, z, 0.15, 0.28, 0.15, yaw, 0xc8352a);
        soup.box(x, ground + 1.42, z, 0.14, 0.46, 0.14, yaw, 0xf1ead8);
        // Crossed warning boards (Andreaskreuz look) — two diagonal boards approximated by stepped boxes.
        for (const lean of [-1, 1]) {
          for (let step = -2; step <= 2; step += 1) {
            soup.box(x + (alongX ? 0 : lean * step * 0.13), ground + 2.02 + step * 0.1, z + (alongX ? lean * step * 0.13 : 0), alongX ? 0.06 : 0.16, 0.12, alongX ? 0.16 : 0.06, yaw, step === 0 ? 0xc8352a : 0xf4efe4);
          }
        }
      }
    }
  }

  private isCorner(city: CityState, line: RailLine, k: number): boolean {
    const n = line.cells.length;
    if (!line.loop && (k === 0 || k === n - 1)) return false;
    const a = cellCoords(city, line.cells[(k + n - 1) % n]!);
    const b = cellCoords(city, line.cells[k]!);
    const c = cellCoords(city, line.cells[(k + 1) % n]!);
    return b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y;
  }

  private groundAt(city: CityState, cell: number): number {
    if (city.terrain[cell] === 1) return -1.2;
    const { x, y } = cellCoords(city, cell);
    return cellHeight(city, x, y);
  }

  private addPillar(soup: Soup, city: CityState, cell: number, x: number, z: number, top: number): void {
    const ground = this.groundAt(city, cell);
    const height = top - BEAM_H - ground;
    if (height < 0.4) return;
    // Solid stepped stone footing plinth at ground/water level
    soup.box(x, ground + 0.35, z, 2.2, 0.7, 2.2, 0, 0x9c998f);
    soup.box(x, ground + 0.82, z, 1.72, 0.28, 1.72, 0, 0xb2afa5);
    // Main column shaft with subtle Parkschild-teal collar band
    soup.box(x, ground + height / 2, z, 1.26, height, 1.26, 0, C_PILLAR);
    if (height > 2.4) {
      soup.box(x, top - BEAM_H - 1.05, z, 1.4, 0.26, 1.4, 0, 0x265446);
    }
    // Sculpted flared T-cap bracket supporting the beam
    soup.box(x, top - BEAM_H - 0.58, z, 1.75, 0.36, 1.65, 0, C_CAP);
    soup.box(x, top - BEAM_H - 0.24, z, 2.35, 0.42, 2.05, 0, C_CAP);
  }

  private addStation(soup: Soup, lampSoup: Soup, city: CityState, cell: number, x: number, z: number, top: number, yaw: number): void {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const at = (across: number, along: number): { x: number; z: number } => ({
      x: x + across * cos + along * sin,
      z: z - across * sin + along * cos,
    });
    const deckTop = top - 0.35;
    const teal = C_ROOF;
    const gold = 0xdca542;
    const cream = C_TRIM;
    const benchWood = 0x8d5e38;
    const glass = 0xa9ccd8;
    for (const side of [-1, 1]) {
      const p = at(side * 2.55, 0);
      soup.box(p.x, deckTop - 0.28, p.z, 2.2, 0.56, 8.6, yaw, C_DECK, C_DECK);
      // Ochre safety tactile edge strip along the trackside
      const edge = at(side * 1.58, 0);
      soup.box(edge.x, deckTop + 0.025, edge.z, 0.18, 0.04, 8.4, yaw, 0xe8b944);
      // Outer safety parapet & tinted glass windbreak panels
      const outer = at(side * 3.55, 0);
      soup.box(outer.x, deckTop + 0.36, outer.z, 0.14, 0.72, 8.4, yaw, cream);
      soup.box(outer.x, deckTop + 1.05, outer.z, 0.08, 0.68, 6.2, yaw, glass);
      // Wooden waiting bench on each platform
      const bench = at(side * 2.95, 0);
      soup.box(bench.x, deckTop + 0.34, bench.z, 0.48, 0.14, 2.2, yaw, benchWood);
      const legA = at(side * 2.95, -0.75);
      const legB = at(side * 2.95, 0.75);
      soup.box(legA.x, deckTop + 0.16, legA.z, 0.42, 0.3, 0.14, yaw, 0x454a50);
      soup.box(legB.x, deckTop + 0.16, legB.z, 0.42, 0.3, 0.14, yaw, 0x454a50);
      // Warm canopy light strip running under the roof over each platform
      const strip = at(side * 2.45, 0);
      lampSoup.box(strip.x, deckTop + 3.22, strip.z, 0.24, 0.12, 6.8, yaw, 0xffe4a0);
    }
    // Sculpted cross head under both decks & Parkschild canopy posts
    soup.box(x, deckTop - 0.9, z, 7.6, 0.64, 1.5, yaw, C_CAP);
    for (const side of [-1, 1]) {
      for (const along of [-3.4, 0, 3.4]) {
        const p = at(side * 3.4, along);
        soup.box(p.x, deckTop + 1.72, p.z, 0.24, 3.44, 0.24, yaw, teal);
        soup.box(p.x, deckTop + 0.22, p.z, 0.38, 0.44, 0.38, yaw, cream);
      }
    }
    // Parkschild stepped/vaulted forest-teal canopy roof with cream fascia & gold crown
    soup.box(x, deckTop + 3.38, z, 8.6, 0.18, 9.4, yaw, cream);
    soup.box(x, deckTop + 3.62, z, 8.4, 0.34, 9.2, yaw, teal);
    soup.box(x, deckTop + 3.92, z, 6.2, 0.32, 8.6, yaw, teal);
    soup.box(x, deckTop + 4.14, z, 3.2, 0.22, 8.2, yaw, gold);
    // Overhead station signage plaque on both ends of the canopy
    for (const end of [-4.66, 4.66]) {
      const sign = at(0, end);
      soup.box(sign.x, deckTop + 3.55, sign.z, 3.6, 0.56, 0.14, yaw, teal);
      soup.box(sign.x, deckTop + 3.55, sign.z, 3.3, 0.32, 0.18, yaw, cream);
      lampSoup.box(sign.x, deckTop + 3.22, sign.z, 2.8, 0.08, 0.2, yaw, 0xffe4a0);
    }
    // Stair tower down to the street on one side with glazed entry canopy & stone plinth
    const ground = this.groundAt(city, cell);
    const tower = at(4.45, 0);
    const towerHeight = deckTop - 0.56 - ground;
    if (towerHeight > 0.8) {
      soup.box(tower.x, ground + 0.24, tower.z, 2.1, 0.48, 2.5, yaw, 0x9c998f);
      soup.box(tower.x, ground + towerHeight / 2, tower.z, 1.65, towerHeight, 2.05, yaw, C_STAIRS);
      soup.box(tower.x, ground + towerHeight * 0.55, tower.z, 1.72, Math.max(0.5, towerHeight * 0.5), 0.95, yaw, glass);
      soup.box(tower.x, deckTop - 0.42, tower.z, 1.95, 0.26, 2.35, yaw, teal);
      soup.box(tower.x, deckTop - 0.24, tower.z, 1.5, 0.14, 1.9, yaw, gold);
      const entry = at(5.4, 0);
      lampSoup.box(entry.x, ground + 2.2, entry.z, 0.3, 0.22, 0.8, yaw, 0xffe4a0);
    }
  }
}

function buildCarGeometry(): THREE.BufferGeometry {
  const soup = new Soup();
  const L = 4.75;
  const W = 2.52;
  // Sleek cream-white studio monorail body with bevelled roof crown
  soup.box(0, 0.68, 0, W, 1.92, L, 0, 0xf6f3ec, 0xe4e2da);
  soup.box(0, 1.72, 0, W - 0.42, 0.2, L - 0.45, 0, 0xd8dce0, 0xe8eaec);
  // Roof climate pods
  soup.box(0, 1.88, -0.95, 1.25, 0.18, 1.15, 0, 0xbec5cc, 0xd0d6dc);
  soup.box(0, 1.88, 0.95, 1.25, 0.18, 1.15, 0, 0xbec5cc, 0xd0d6dc);
  // Parkschild teal-gold livery stripe along lower hull
  soup.box(0, 0.08, 0, W + 0.05, 0.36, L + 0.06, 0, 0x2f5d47);
  soup.box(0, 0.3, 0, W + 0.06, 0.1, L + 0.07, 0, 0xe2b15a);
  // Panoramic tinted passenger window band with subtle dividers
  soup.box(0, 1.12, 0, W + 0.05, 0.68, L - 0.68, 0, 0x1a2a3e);
  for (const wz of [-1.25, 0, 1.25]) {
    soup.box(0, 1.12, wz, W + 0.07, 0.7, 0.12, 0, 0xf2efe6);
  }
  // Aerodynamic cab windshields & warm LED headlights / ruby taillights
  for (const dir of [-1, 1]) {
    const zEnd = dir * (L / 2);
    soup.box(0, 1.06, zEnd + dir * 0.05, W - 0.42, 0.84, 0.16, 0, 0x162436);
    soup.box(0, 0.42, zEnd + dir * 0.09, W - 0.24, 0.42, 0.18, 0, 0xe8e4da);
    const lightCol = dir > 0 ? 0xfff0b8 : 0xe84236;
    soup.box(-0.74, 0.44, zEnd + dir * 0.18, 0.36, 0.16, 0.06, 0, lightCol);
    soup.box(0.74, 0.44, zEnd + dir * 0.18, 0.36, 0.16, 0.06, 0, lightCol);
  }
  // Articulated bogie skirts hugging the monorail beam
  soup.box(-0.92, -0.54, 0, 0.32, 0.56, L - 0.55, 0, 0xcfd4da);
  soup.box(0.92, -0.54, 0, 0.32, 0.56, L - 0.55, 0, 0xcfd4da);
  return soup.geometry();
}

function buildDoorGeometry(): THREE.BufferGeometry {
  const soup = new Soup();
  soup.box(0, 0, 0, 0.08, DOOR_H, DOOR_W, 0, 0x3b6fc4);
  // Window strip.
  soup.box(0, 0.25, 0, 0.1, DOOR_H * 0.42, DOOR_W - 0.16, 0, 0x1c2b40);
  return soup.geometry();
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

/** Seconds since the most recent dwell at `stop` ended (−1 if the line never stops there), and whether a train is there now. */
function stationVisit(line: RailLine, stop: number, seconds: number): { dwelling: boolean; elapsed: number; sinceLeft: number } {
  const { windows, period } = railDwellWindows(line);
  let best = -1;
  let dwelling = false;
  let elapsed = 0;
  if (period <= 0) return { dwelling: false, elapsed: 0, sinceLeft: -1 };
  for (let train = 0; train < Math.max(1, line.trains); train += 1) {
    const offset = (period * train) / Math.max(1, line.trains);
    for (const window of windows) {
      if (window.stop !== stop) continue;
      // Time since this dwell started, modulo the period.
      const since = (((seconds + offset - window.start) % period) + period) % period;
      if (since < RAIL_TRAIN_DWELL) {
        dwelling = true;
        elapsed = since;
      } else {
        const left = since - RAIL_TRAIN_DWELL;
        if (best < 0 || left < best) best = left;
      }
    }
  }
  return { dwelling, elapsed, sinceLeft: best };
}
