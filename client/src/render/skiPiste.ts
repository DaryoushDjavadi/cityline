/**
 * The run beside every lift: groomed snow with corduroy lanes, start and finish gate, people riding down
 * and a snow groomer. The ground is measured once when something is built; riders only read that grid.
 */
import * as THREE from "three";
import { snowBalance } from "./look.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CELL_SIZE, isFunparkService, isGrindKind, localSnowDepthMeters, ServiceKind, sampleLiveTerrainHeight, pisteDownYaw, pisteNear, pistePoint, type FunparkObstacle, RUN_BOARDS, runBoards, snowVisualLiftAt, type CityState, type SkiRunRoute, type SnowCannonSpray } from "../../../shared/src/index.ts";
import { box, compose, signText, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { cellTaken as somethingThere } from "./skiLiftModels.ts";
import { KICKER, PISTE_HALF } from "./skiShapes.ts";
import { besideRun, GUEST_LOOKS, type GuestRuns } from "./skiGuests.ts";
import { pipeHeight } from "../walk/snowPipe.ts";

const STEP = 2.5;
const COLS = 9;
/** Places per look in the shared meshes. */
const ROOM = 48;
const MAX_ON_RUN = 9;
/** Board or skis on a rail, above the snow under it. */
const RAIL_TOP = 1.42;
const GRAVITY = 12;

/** Something blocks the run here. The snow park belongs to it and lies on the groomed snow. */
function cellTaken(city: CityState, x: number, z: number): boolean {
  if (!somethingThere(city, x, z)) return false;
  const cx = Math.floor(x / CELL_SIZE + city.width / 2);
  const cy = Math.floor(z / CELL_SIZE + city.height / 2);
  return cx < 0 || cy < 0 || cx >= city.width || cy >= city.height || !isFunparkService(city.services[cy * city.width + cx]!);
}
const LANE = (PISTE_HALF * 2) / 4;
/** The groomer keeps to the outer lane. */
const GROOMER_LANE = LANE * 1.5;

interface Run {
  route: SkiRunRoute;
  rows: number;
  /** Height of the snow per row and column. */
  y: Float32Array;
  /** How far one can ride to both sides per row, metres from the middle. */
  lo: Float32Array;
  hi: Float32Array;
  /** Longest stretch with snow and nothing in the way, in metres from the valley. */
  from: number;
  to: number;
  /** Snow park pieces on this run, the highest one first. */
  park: ParkSpot[];
}

/** A piece of the snow park as seen from the run. */
interface ParkSpot {
  piece: FunparkObstacle;
  grind: boolean;
  /** Where riders come to it and where they leave it: metres along the run and to the side. */
  inAt: number;
  inSide: number;
  outAt: number;
  outSide: number;
  /** Lies roughly along the run, so one can ride it. */
  rideable: boolean;
}

interface Rider {
  /** Pieces already behind them, whether they take the next one, and how far they are over to it (0..1). */
  spot: number; take: boolean; over: number;
  across: number; heading: number;
  y: number; vy: number; air: boolean; pitch: number;
  spin: number; spinRate: number; slide: number;
  run: Run; look: number; at: number; speed: number; swing: number; wave: number; shift: number; dodge: number; careless: boolean; fall: number; fallSide: number }

/** Where the groomer drives, for riders who come across it. y is the snow under it, null = none. */
export const groomerSpot: { at: { x: number; y: number; z: number; yaw: number } | null } = { at: null };
/** Half width and half length with blade and tiller. */
export const GROOMER_SIZE = { x: 2.3, z: 3.6, height: 2.6 } as const;
/** Lying, getting up, back on the board. */
const FALL_SEC = 3.2;

/** Lanes of the groomer: fine ridges along the run, every second lane a touch darker. */
function corduroy(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 32;
  const pen = canvas.getContext("2d");
  if (!pen) return null;
  for (let lane = 0; lane < 2; lane += 1) {
    pen.fillStyle = lane ? "#fbfcfe" : "#e6eef6";
    pen.fillRect(lane * 128, 0, 128, 32);
    for (let i = 0; i < 16; i += 1) {
      pen.fillStyle = lane ? "#dfe9f3" : "#cfdce9";
      pen.fillRect(lane * 128 + i * 8, 0, 3, 32);
    }
    pen.fillStyle = "#c4d3e2";
    pen.fillRect(lane * 128, 0, 2, 32);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

/** Red snow groomer with cab, tracks, blade in front and tiller behind; drives towards +z. */
function groomerParts(): Part[] {
  const { brick, plum, cream, yellow, teal, glass } = STYLE;
  const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, rot?: Partial<Part>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...rot });
  const parts: Part[] = [
    box(0, 0.95, -0.2, 1.9, 0.6, 4, brick), box(0, 1.35, -1.1, 1.8, 0.4, 2, brick), box(0, 1.75, 0.75, 1.8, 1.2, 1.5, cream), box(0, 1.9, 1.53, 1.6, 0.8, 0.06, glass, { rx: -0.1 }),
    box(0.93, 1.9, 0.75, 0.06, 0.75, 1.2, glass), box(-0.93, 1.9, 0.75, 0.06, 0.75, 1.2, glass), box(0, 2.42, 0.75, 1.95, 0.14, 1.65, brick), cyl(0.5, 2.6, 0.4, 0.14, 0.24, yellow),
    box(0, 0.75, 2.9, 4.4, 0.95, 0.16, yellow, { rx: -0.15 }), box(0, 0.8, 2.4, 0.9, 0.2, 1, plum), box(-0.6, 2.15, 1.6, 0.26, 0.2, 0.1, yellow), box(0.6, 2.15, 1.6, 0.26, 0.2, 0.1, yellow),
    box(0, 0.42, -3.1, 4.4, 0.4, 0.7, teal), box(0, 0.2, -3.55, 4.4, 0.08, 0.5, plum), box(0, 0.75, -2.5, 0.6, 0.2, 1, plum),
  ];
  for (const side of [-1, 1]) {
    parts.push(box(side * 1.45, 0.98, -0.2, 0.9, 0.1, 3.9, plum), box(side * 1.45, 0.12, -0.2, 0.9, 0.1, 3.6, plum));
    for (let i = 0; i < 5; i += 1) parts.push(cyl(side * 1.45, 0.54, -1.95 + i * 0.88, 0.38, 0.6, i % 4 ? cream : plum, { rz: Math.PI / 2 }));
    for (let i = 0; i < 9; i += 1) parts.push(box(side * 1.45, 1.05, -2 + i * 0.45, 0.95, 0.08, 0.1, yellow));
  }
  return parts;
}

export class PisteLayer implements GuestRuns {
  /** Guests who came down since the last look. */
  readonly arrivals: { cell: number; look: number; x: number; z: number; yaw: number }[] = [];
  private runs: Run[] = [];
  private born = 0;
  readonly group = new THREE.Group();
  private readonly snow: THREE.MeshStandardMaterial;
  private readonly solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  private readonly ground = new THREE.Group();
  private readonly dummy = new THREE.Object3D();
  private riders: Rider[] = [];
  private riderMeshes: THREE.InstancedMesh[] = [];
  private groomer: THREE.Mesh | null = null;
  private groomed: Run | null = null;
  private groomerAt = 0;
  private groomerWay = 1;

  /** `figure` gives a finished skier or snowboarder (one shape per look). */
  constructor(private readonly figure: (look: number) => THREE.BufferGeometry) {
    this.snow = new THREE.MeshStandardMaterial({ map: corduroy(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.group.add(this.ground);
  }

  get guests(): readonly THREE.InstancedMesh[] {
    return this.riderMeshes;
  }

  /** Measure and lay out all runs anew. Whoever is on their way down stays there. */
  build(city: CityState, routes: readonly SkiRunRoute[], sprays: readonly SnowCannonSpray[], park: readonly FunparkObstacle[] = []): void {
    this.clear();
    this.snow.color.copy(snowBalance(city.gen?.biome ?? "temperate"));
    const runs = routes.filter((route) => route.path.length > 40).map((route) => this.lay(city, route, sprays));
    this.boards(city, runs, routes, sprays);
    const before = this.runs;
    this.runs = runs.filter((run) => run.to - run.from >= 35);
    this.setPark(park);
    for (const run of this.runs) {
      const free = run.to - run.from;
      this.gates(city, run);
      if (free > 60 && (!this.groomed || free > this.groomed.to - this.groomed.from)) this.groomed = run;
    }
    const nth = (list: readonly Run[], run: Run): number => list.filter((other) => other.route.liftCell === run.route.liftCell).indexOf(run);
    this.riders = this.riders.filter((rider) => {
      const same = this.runs.filter((run) => run.route.liftCell === rider.run.route.liftCell)[nth(before, rider.run)];
      if (!same) {
        this.down(rider);
        return false;
      }
      rider.run = same;
      rider.at = Math.min(rider.at, same.to - same.from - 1);
      rider.spot = 0;
      rider.air = false;
      return true;
    });
    if (this.riderMeshes.length === 0 && this.runs.length > 0) {
      for (let look = 0; look < GUEST_LOOKS; look += 1) {
        const mesh = new THREE.InstancedMesh(this.figure(look), this.solid, ROOM);
        mesh.count = 0;
        mesh.frustumCulled = false;
        this.riderMeshes.push(mesh);
        this.group.add(mesh);
      }
    }
    if (this.groomed) {
      this.groomer = new THREE.Mesh(compose(groomerParts()), this.solid);
      this.groomer.castShadow = true;
      this.groomer.rotation.order = "YXZ";
      this.groomerAt = this.groomed.from + 10;
      this.driveGroomer(0, this.groomed, this.groomer);
      this.group.add(this.groomer);
    }
  }

  /** Which pieces of the snow park lie on which run. */
  setPark(park: readonly FunparkObstacle[]): void {
    for (const run of this.runs) {
      run.park = [];
      for (const piece of park) {
        const mid = pisteNear(run.route, piece.x, piece.z);
        if (mid.dist > PISTE_HALF - 0.5 || mid.along < run.from + 4 || mid.along > run.to - 6) continue;
        const yaw = pisteDownYaw(run.route, mid.along);
        const facing = Math.cos(piece.yaw - yaw);
        const grind = isGrindKind(piece.kind);
        const dir = facing >= 0 ? 1 : -1;
        const half = piece.kind === ServiceKind.FunparkKicker ? 0 : piece.len / 2;
        const spot = (way: number): { at: number; side: number } => {
          const x = piece.x + Math.sin(piece.yaw) * way * dir;
          const z = piece.z + Math.cos(piece.yaw) * way * dir;
          const ahead = (x - piece.x) * Math.sin(yaw) + (z - piece.z) * Math.cos(yaw);
          const at = mid.along - ahead;
          return { at, side: besideRun(run.route, at, pisteDownYaw(run.route, at), x, z) };
        };
        const a = spot(piece.kind === ServiceKind.FunparkKicker ? KICKER.lip - KICKER.length : -half);
        const b = spot(piece.kind === ServiceKind.FunparkKicker ? KICKER.lip : half);
        run.park.push({ piece, grind, inAt: a.at, inSide: a.side, outAt: b.at, outSide: b.side, rideable: piece.kind === ServiceKind.FunparkKicker ? facing > 0.8 : Math.abs(facing) > 0.8 });
      }
      run.park.sort((p, q) => q.inAt - p.inAt);
    }
  }

  routesOf(cell: number): { index: number; route: SkiRunRoute; riders: number }[] {
    const out: { index: number; route: SkiRunRoute; riders: number }[] = [];
    this.runs.forEach((run, index) => {
      if (run.route.liftCell === cell) out.push({ index, route: run.route, riders: this.riders.filter((rider) => rider.run === run).length });
    });
    return out;
  }

  startOf(index: number): { x: number; z: number } {
    const run = this.runs[index];
    return run ? pistePoint(run.route, run.to) : { x: 0, z: 0 };
  }

  /** A guest pushes off at the top, or is already somewhere on the way down (`at` 0..1). */
  spawn(index: number, look: number, at = 0): boolean {
    const run = this.runs[index];
    if (!run || this.riders.filter((rider) => rider.run === run).length >= MAX_ON_RUN) return false;
    const k = this.born + (run.route.liftCell % 7);
    this.born += 1;
    const shift = ((k * 2.6) % 5) - 2.5;
    this.riders.push({
      run, look, at: at * (run.to - run.from), speed: 7.5 + (k * 1.7) % 4, swing: 2.4 + (k * 1.3) % 3.6, wave: 24 + (k * 5) % 13, shift, dodge: at > 0 ? 0 : -shift, careless: k % 2 === 0, fall: 0, fallSide: 1,
      spot: 0, take: true, over: 0, across: at > 0 ? shift : 0, heading: 0, y: -1e9, vy: 0, air: false, pitch: 0, spin: 0, spinRate: 0, slide: 0,
    });
    return true;
  }

  private down(rider: Rider): void {
    const along = rider.run.to - rider.at;
    const { x, z } = pistePoint(rider.run.route, along, rider.across);
    this.arrivals.push({ cell: rider.run.route.liftCell, look: rider.look, x, z, yaw: pisteDownYaw(rider.run.route, along) });
  }

  private lay(city: CityState, route: SkiRunRoute, sprays: readonly SnowCannonSpray[]): Run {
    const rows = Math.ceil(route.path.length / STEP) + 1;
    const run: Run = {
      route, rows, y: new Float32Array(rows * COLS), lo: new Float32Array(rows), hi: new Float32Array(rows), from: 0, to: 0, park: [],
    };
    const pos = new Float32Array(rows * COLS * 3);
    const uv = new Float32Array(rows * COLS * 2);
    const color = new Float32Array(rows * COLS * 4).fill(1);
    const index: number[] = [];
    let open = -1;
    for (let r = 0; r < rows; r += 1) {
      const along = r * STEP;
      const wide: boolean[] = [];
      for (let c = 0; c < COLS; c += 1) {
        const across = (c / (COLS - 1) - 0.5) * 2 * PISTE_HALF;
        const { x, z } = pistePoint(route, along, across);
        const ground = sampleLiveTerrainHeight(city, x, z);
        const taken = cellTaken(city, x, z);
        const depth = taken ? 0 : localSnowDepthMeters(city, x, z, ground, sprays);
        const i = r * COLS + c;
        run.y[i] = ground + (taken ? 0 : snowVisualLiftAt(city, x, z, sprays));
        pos.set([x, run.y[i]! + 0.07, z], i * 3);
        uv.set([across / (LANE * 2), along / LANE], i * 2);
        const rim = c === 0 || c === COLS - 1 || r === 0 || r === rows - 1 ? 0 : 1;
        const cover = Math.max(0, Math.min(1, (depth - 0.08) / 0.25));
        color[i * 4 + 3] = rim * cover;
        wide.push(c > 0 && c < COLS - 1 && !taken && cover >= 0.6);
        if (r < rows - 1 && c < COLS - 1) index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1);
      }
      // Something at the edge only makes the run narrower; the middle has to be free
      const mid = (COLS - 1) / 2;
      let left = mid;
      let right = mid;
      while (wide[left - 1]) left -= 1;
      while (wide[right + 1]) right += 1;
      run.lo[r] = (left / (COLS - 1) - 0.5) * 2 * PISTE_HALF;
      run.hi[r] = (right / (COLS - 1) - 0.5) * 2 * PISTE_HALF;
      const usable = Boolean(wide[mid]) && right - left >= 2 && r > 0 && r < rows - 1;
      if (usable && open < 0) open = r;
      if (!usable && open >= 0) {
        if ((r - 1 - open) * STEP > run.to - run.from) {
          run.from = open * STEP;
          run.to = (r - 1) * STEP;
        }
        open = -1;
      }
    }
    // Narrow places announce themselves: the lines close in over some metres, no sudden step to the side
    const ease = STEP * 0.3;
    for (let r = 1; r < rows; r += 1) {
      run.lo[r] = Math.max(run.lo[r]!, run.lo[r - 1]! - ease);
      run.hi[r] = Math.min(run.hi[r]!, run.hi[r - 1]! + ease);
    }
    for (let r = rows - 2; r >= 0; r -= 1) {
      run.lo[r] = Math.max(run.lo[r]!, run.lo[r + 1]! - ease);
      run.hi[r] = Math.min(run.hi[r]!, run.hi[r + 1]! + ease);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(color, 4));
    geo.setIndex(index);
    geo.computeVertexNormals();
    // The order of the triangles depends on the side the run lies on: normals always point up
    if (geo.getAttribute("normal").getY(COLS + 1) < 0) {
      for (let k = 0; k < index.length; k += 3) [index[k + 1], index[k + 2]] = [index[k + 2]!, index[k + 1]!];
      geo.setIndex(index);
      geo.computeVertexNormals();
    }
    const mesh = new THREE.Mesh(geo, this.snow);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    this.ground.add(mesh);
    return run;
  }

  /** Padded boards along both edges, all runs in one mesh. Their feet follow the snow. */
  private boards(city: CityState, runs: readonly Run[], routes: readonly SkiRunRoute[], sprays: readonly SnowCannonSpray[]): void {
    const { side, step, height } = RUN_BOARDS;
    const pos: number[] = [];
    const color: number[] = [];
    const tint = new THREE.Color();
    const thick = 0.17;
    const ground = (x: number, z: number): number => sampleLiveTerrainHeight(city, x, z) + snowVisualLiftAt(city, x, z, sprays);
    for (const { route } of runs) {
      const there = runBoards(city, route, routes);
      const own = [STYLE.brick, STYLE.teal, STYLE.yellow][route.liftCell % 3]!;
      for (let i = 0; i < there.length / 2; i += 1) {
        for (const k of [0, 1]) {
          if (!there[i * 2 + k]) continue;
          const way = k ? 1 : -1;
          const ends = [i * step, (i + 1) * step - 0.06].map((along) => {
            const at = pistePoint(route, along, way * side);
            const mid = pistePoint(route, along, 0);
            const d = Math.hypot(at.x - mid.x, at.z - mid.z) || 1;
            return { ...at, y: ground(at.x, at.z), nx: ((mid.x - at.x) / d) * thick, nz: ((mid.z - at.z) / d) * thick };
          });
          const [a, b] = ends as [(typeof ends)[0], (typeof ends)[0]];
          type P = readonly [number, number, number];
          const quad = (p: P, q: P, r: P, s: P, hex: number, face: P): void => {
            // Wind the corners so that the side facing the piste, the top or the back looks outwards
            const nx = (q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]);
            const ny = (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]);
            const nz = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
            const out = nx * face[0] + ny * face[1] + nz * face[2] > 0 ? [p, q, r, p, r, s] : [p, r, q, p, s, r];
            tint.setHex(hex);
            for (const v of out) {
              pos.push(...v);
              color.push(tint.r, tint.g, tint.b);
            }
          };
          const bar = (y0: number, y1: number, hex: number, fat = 1): void => {
            const at = (e: typeof a, y: number, s: number): P => [e.x + e.nx * s * fat, e.y + y, e.z + e.nz * s * fat];
            quad(at(a, y0, 1), at(b, y0, 1), at(b, y1, 1), at(a, y1, 1), hex, [a.nx, 0, a.nz]);
            quad(at(a, y0, -1), at(b, y0, -1), at(b, y1, -1), at(a, y1, -1), hex, [-a.nx, 0, -a.nz]);
            quad(at(a, y1, 1), at(b, y1, 1), at(b, y1, -1), at(a, y1, -1), hex, [0, 1, 0]);
            for (const [e, f] of [[a, b], [b, a]] as const) quad(at(e, y0, 1), at(e, y0, -1), at(e, y1, -1), at(e, y1, 1), hex, [e.x - f.x, 0, e.z - f.z]);
          };
          // Two boards cream, one in the colour of the run, padded rim on top and a kick strip below
          bar(-0.5, 0.24, STYLE.plum, 1.15);
          bar(0.24, height - 0.16, i % 3 === 0 ? own : STYLE.cream);
          bar(height - 0.16, height, i % 3 === 0 ? STYLE.cream : own, 1.5);
        }
      }
    }
    if (pos.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, this.solid);
    mesh.castShadow = mesh.receiveShadow = true;
    this.ground.add(mesh);
  }

  private gates(city: CityState, run: Run): void {
    const pieces: THREE.BufferGeometry[] = [];
    const at = new THREE.Matrix4();
    const turn = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (const start of [true, false]) {
      const along = start ? run.to - 1.5 : run.from + 3;
      const y = this.height(run, along, 0);
      const color = start ? STYLE.teal : STYLE.brick;
      const parts: Part[] = [];
      for (const side of [-1, 1]) {
        // The gate looks down the hill, so its own right is the left of the lift line
        const foot = this.height(run, along, -side * 6.2) - y;
        parts.push(box(side * 6.2, foot + 2, 0, 0.3, 5.2, 0.3, STYLE.white), box(side * 6.2, foot + 0.6, 0, 0.9, 1.5, 0.9, color), box(side * 6.2, 5.1, 0, 0.5, 0.4, 0.5, STYLE.yellow));
      }
      parts.push(box(0, 4.1, 0, 12.4, 1.35, 0.2, STYLE.cream), box(0, 4.84, 0, 12.6, 0.16, 0.3, color), box(0, 3.36, 0, 12.6, 0.16, 0.3, color));
      for (let i = 0; i < 10; i += 1) parts.push({ shape: "cone", x: -5.4 + i * 1.2, y: 3.02, z: 0, sx: 0.3, sy: 0.55, sz: 0.3, color: i % 2 ? STYLE.yellow : color, rx: Math.PI });
      const word = start ? "START" : "ZIEL";
      parts.push(...signText(word, 0, 4.53, 0.12, 0.17, color), ...signText(word, 0, 4.53, 0.12, 0.17, color).map((p) => ({ ...p, x: -p.x, z: -p.z, ry: Math.PI })));
      const { x, z } = pistePoint(run.route, along);
      if (cellTaken(city, x, z)) continue;
      pieces.push(compose(parts).applyMatrix4(at.compose(new THREE.Vector3(x, y, z), turn.setFromAxisAngle(up, pisteDownYaw(run.route, along)), new THREE.Vector3(1, 1, 1))));
    }
    if (pieces.length === 0) return;
    const mesh = new THREE.Mesh(mergeGeometries(pieces), this.solid);
    for (const piece of pieces) piece.dispose();
    mesh.castShadow = true;
    this.ground.add(mesh);
  }

  /** Height of the snow, `across` measured from the middle of the run. */
  private height(run: Run, along: number, across: number): number {
    const r = Math.max(0, Math.min(run.rows - 1.001, along / STEP));
    const c = Math.max(0, Math.min(COLS - 1.001, (across / (2 * PISTE_HALF) + 0.5) * (COLS - 1)));
    const r0 = Math.floor(r);
    const c0 = Math.floor(c);
    const i = r0 * COLS + c0;
    const fc = c - c0;
    const a = run.y[i]! * (1 - fc) + run.y[i + 1]! * fc;
    const b = run.y[i + COLS]! * (1 - fc) + run.y[i + COLS + 1]! * fc;
    return a + (b - a) * (r - r0);
  }

  /** Top of the kicker, halfpipe or rail under a rider, or -Infinity beside it. Rails carry only those who come from above. */
  private parkTop(spot: ParkSpot, x: number, z: number, snow: number, y: number): number {
    const { piece } = spot;
    const dx = x - piece.x;
    const dz = z - piece.z;
    const along = dx * Math.sin(piece.yaw) + dz * Math.cos(piece.yaw);
    const beside = Math.abs(dx * Math.cos(piece.yaw) - dz * Math.sin(piece.yaw));
    if (spot.grind) {
      if (Math.abs(along) > piece.len / 2 || beside > 0.9) return -Infinity;
      const top = piece.y + RAIL_TOP + piece.rise * along;
      return y > top - 0.5 ? top : -Infinity;
    }
    if (piece.kind === ServiceKind.FunparkKicker) {
      const u = (along - KICKER.lip + KICKER.length) / KICKER.length;
      return u < 0 || u > 1 || beside > KICKER.width / 2 ? -Infinity : snow + KICKER.height * piece.scale * Math.pow(u, 1.55);
    }
    return pipeHeight([piece], x, z);
  }

  private ride(rider: Rider, dt: number, o: THREE.Object3D): boolean {
    const { run } = rider;
    const free = run.to - run.from;
    const down = rider.fall > 0;
    if (down) rider.fall -= dt;
    // Falling they slide on a little, then stand up and pick up speed again; the first metres they push off
    const pace = (down ? Math.max(0, rider.fall / FALL_SEC - 0.7) * 1.4 : 1) * Math.min(1, 0.35 + rider.at / 14);
    rider.at += rider.speed * pace * dt;
    if (rider.at >= free) {
      this.down(rider);
      return false;
    }
    const along = run.to - rider.at;
    const angle = (rider.at / rider.wave) * Math.PI * 2;
    let line = rider.shift + Math.sin(angle) * rider.swing;

    // Snow park: most ride the pieces, the others pass them on the open side
    let spot = run.park[rider.spot];
    while (spot && along < spot.outAt - 1 && !rider.air) {
      rider.spot += 1;
      rider.take = Math.random() < 0.72;
      spot = run.park[rider.spot];
    }
    const near = spot !== undefined && along < spot.inAt + 26;
    rider.over += ((near ? 1 : 0) - rider.over) * Math.min(1, dt * (near ? 1.9 : 1.1));
    const taking = spot !== undefined && spot.rideable && rider.take && !down;
    if (spot && near) {
      const way = Math.max(-0.4, Math.min(1.4, (spot.inAt - along) / Math.max(0.5, spot.inAt - spot.outAt)));
      const mid = spot.inSide + (spot.outSide - spot.inSide) * way;
      const sway = spot.piece.kind === ServiceKind.FunparkPipe ? Math.sin(way * Math.PI * 2) * 3.1 : 0;
      line += ((taking ? mid + sway : mid + (mid > 0 ? -5 : 5)) - line) * rider.over;
    }

    const onRun = run === this.groomed && this.groomer !== null;
    const gap = along - this.groomerAt;
    if (onRun && !down) {
      // Most of them see the machine in time and ride round it on the open side
      const meet = gap > -7 && gap < (rider.careless ? 0 : 26);
      const want = meet ? Math.min(0, GROOMER_LANE - 3.9 - line) : 0;
      rider.dodge += (want - rider.dodge) * Math.min(1, dt * (meet ? 2.2 : 0.8));
      if (!rider.air && Math.abs(gap) < GROOMER_SIZE.z + 0.5 && Math.abs(line + rider.dodge - GROOMER_LANE) < GROOMER_SIZE.x + 0.3) {
        this.tumble(rider);
        rider.careless = false;
      }
    } else if (!onRun) rider.dodge *= Math.max(0, 1 - dt * 0.8);
    // Thrown off to the open side, so the machine does not roll over anybody
    if (down && onRun && Math.abs(gap) < 9) rider.dodge += (Math.min(rider.dodge, GROOMER_LANE - 4.2 - line) - rider.dodge) * Math.min(1, dt * 7);
    const row = Math.max(0, Math.min(run.rows - 1.001, along / STEP));
    const r0 = Math.floor(row);
    const edge = (side: Float32Array): number => side[r0]! + (side[r0 + 1]! - side[r0]!) * (row - r0);
    const across = Math.max(edge(run.lo), Math.min(edge(run.hi), line + rider.dodge));
    const moved = rider.speed * pace * dt;
    if (moved > 0.01) {
      const swing = Math.max(-0.9, Math.min(0.9, (across - rider.across) / moved));
      rider.heading += (swing - rider.heading) * Math.min(1, dt * 9);
    }
    rider.across = across;
    const swing = rider.heading;
    const at = pistePoint(run.route, along, across);
    const snow = this.height(run, along, across);

    // What carries them: snow, ramp, pipe or rail. Over the lip they fly, and come down again
    if (rider.y < -1e8) rider.y = snow;
    let floor = snow;
    let rail = false;
    if (spot && taking && along < spot.inAt + 1 && along > spot.outAt - 1) {
      const top = this.parkTop(spot, at.x, at.z, snow, rider.y);
      if (top > floor) {
        floor = top;
        rail = spot.grind;
      }
    }
    if (rider.air) {
      rider.vy -= GRAVITY * dt;
      rider.y += rider.vy * dt;
      if (rider.y <= floor) {
        rider.y = floor;
        rider.air = false;
        rider.vy = 0;
        // Not every landing works out
        if (Math.abs(rider.spinRate) > 4 && !rail && Math.random() < 0.14) this.tumble(rider);
        rider.spinRate = 0;
        rider.spin = Math.atan2(Math.sin(rider.spin), Math.cos(rider.spin));
      }
    } else if (spot && taking && spot.grind && !rail && along > spot.inAt && along - spot.inAt < rider.speed * pace * 0.55) {
      // Hop up in front of the rail
      const t = 0.62;
      const railIn = spot.piece.y + RAIL_TOP + Math.abs(spot.piece.rise) * spot.piece.len * 0.5;
      rider.vy = Math.max(2.5, Math.min(8.5, (railIn + 0.15 - rider.y + 0.5 * GRAVITY * t * t) / t));
      rider.air = true;
    } else if (rider.y - floor > 0.45) {
      // The ramp or the rail is over: off it goes, now and then with a full turn
      rider.air = true;
      rider.vy = Math.max(0, Math.min(6.5, rider.vy));
      if (rider.vy > 2.5 && Math.random() < 0.6) rider.spinRate = ((Math.random() < 0.5 ? -1 : 1) * Math.PI * 2) / ((2 * rider.vy) / GRAVITY + 0.25);
    } else {
      if (dt > 0) rider.vy += ((floor - rider.y) / dt - rider.vy) * Math.min(1, dt * 14);
      rider.y = floor;
    }
    rider.spin = rider.air ? rider.spin + rider.spinRate * dt : rider.spin * Math.max(0, 1 - dt * 7);
    // Across the rail like in a real park, both on a board and on skis
    rider.slide += ((rail ? Math.PI * 0.44 : 0) - rider.slide) * Math.min(1, dt * 8);

    const ahead = this.height(run, along - 1.6, across + swing * 1.6);
    const slope = Math.atan2(snow - ahead, 1.6 * Math.hypot(1, swing));
    const pitch = rider.air ? slope * 0.5 : floor > snow + 0.05 && !rail ? -Math.atan2(rider.vy, rider.speed) : slope;
    rider.pitch += (pitch - rider.pitch) * Math.min(1, dt * (rider.air ? 3 : 16));
    const past = 1 - rider.fall / FALL_SEC;
    // One roll over the board, a moment on the side, then up again
    const lying = !down ? 0 : past < 0.25 ? (past / 0.25) * (Math.PI * 2 + 1.35) : past < 0.68 ? Math.PI * 2 + 1.35 : Math.PI * 2 + 1.35 * (1 - (past - 0.68) / 0.32);
    const hop = !down ? 0 : past < 0.25 ? Math.sin((past / 0.25) * Math.PI) * 0.9 + 0.2 * (past / 0.25) : past < 0.68 ? 0.2 : 0.2 * (1 - (past - 0.68) / 0.32);
    o.position.set(at.x, rider.y + (rail ? 0 : 0.08) + hop, at.z);
    o.rotation.set(rider.pitch, pisteDownYaw(run.route, along) - Math.atan(swing) + rider.spin + rider.slide, down ? lying * rider.fallSide : rider.air || rail ? 0 : Math.sin(angle) * -0.34 * (1 - rider.over), "YXZ");
    o.updateMatrix();
    return true;
  }

  private tumble(rider: Rider): void {
    rider.fall = FALL_SEC;
    rider.fallSide = Math.random() < 0.5 ? -1 : 1;
  }

  /** For tests: where everybody is. */
  ridersNow(): readonly { look: number; at: number; y: number; air: boolean; slide: number; spot: number }[] {
    return this.riders;
  }

  update(dt: number): void {
    if (this.riders.length > 0 || this.riderMeshes.some((mesh) => mesh.count > 0)) {
      const o = this.dummy;
      for (const mesh of this.riderMeshes) mesh.count = 0;
      o.scale.setScalar(1);
      let gone = false;
      for (const rider of this.riders) {
        if (!this.ride(rider, dt, o)) {
          rider.look = -1;
          gone = true;
          continue;
        }
        const mesh = this.riderMeshes[rider.look]!;
        if (mesh.count < ROOM) mesh.setMatrixAt(mesh.count++, o.matrix);
      }
      if (gone) this.riders = this.riders.filter((rider) => rider.look >= 0);
      for (const mesh of this.riderMeshes) mesh.instanceMatrix.needsUpdate = true;
      o.rotation.set(0, 0, 0, "XYZ");
    }
    if (this.groomed && this.groomer) this.driveGroomer(dt, this.groomed, this.groomer);
  }

  private driveGroomer(dt: number, run: Run, machine: THREE.Mesh): void {
    this.groomerAt += this.groomerWay * 3.4 * dt;
    if (this.groomerAt > run.to - 9) this.groomerWay = -1;
    if (this.groomerAt < run.from + 9) this.groomerWay = 1;
    const down = pisteDownYaw(run.route, this.groomerAt);
    const upX = -Math.sin(down);
    const upZ = -Math.cos(down);
    const spot = pistePoint(run.route, this.groomerAt, GROOMER_LANE);
    const goal = down + (this.groomerWay > 0 ? Math.PI : 0);
    const off = Math.atan2(Math.sin(goal - machine.rotation.y), Math.cos(goal - machine.rotation.y));
    const yaw = (machine.rotation.y += off * Math.min(1, dt * 1.6));
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    /** Snow under a point of the machine: x to its left, z ahead. */
    const under = (x: number, z: number): number => {
      const wx = fz * x + fx * z;
      const wz = -fx * x + fz * z;
      return this.height(run, this.groomerAt + wx * upX + wz * upZ, GROOMER_LANE + wx * upZ - wz * upX);
    };
    const { x: hx, z: hz } = GROOMER_SIZE;
    // It lies on the snow with its whole length and width, not only with the middle
    const pitch = Math.atan2(under(0, -hz) - under(0, hz), 2 * hz);
    const roll = Math.atan2(under(hx, 0) - under(-hx, 0), 2 * hx);
    const calm = dt > 0 ? Math.min(1, dt * 5) : 1;
    machine.rotation.x += (pitch - machine.rotation.x) * calm;
    machine.rotation.z += (roll - machine.rotation.z) * calm;
    const slopeZ = -Math.tan(machine.rotation.x);
    const slopeX = Math.tan(machine.rotation.z);
    let y = -Infinity;
    for (const x of [-hx, 0, hx]) for (const z of [-hz, -hz / 2, 0, hz / 2, hz]) y = Math.max(y, under(x, z) - x * slopeX - z * slopeZ);
    machine.position.set(spot.x, y + 0.09, spot.z);
    const at = (groomerSpot.at ??= { x: 0, y: 0, z: 0, yaw: 0 });
    at.x = machine.position.x;
    at.y = y;
    at.z = machine.position.z;
    at.yaw = yaw;
  }

  private clear(): void {
    for (const mesh of this.ground.children) (mesh as THREE.Mesh).geometry.dispose();
    this.ground.clear();
    if (this.groomer) {
      this.group.remove(this.groomer);
      this.groomer.geometry.dispose();
    }
    this.groomer = null;
    this.groomed = null;
    groomerSpot.at = null;
  }

  dispose(): void {
    this.clear();
    for (const mesh of this.riderMeshes) mesh.dispose();
    this.snow.map?.dispose();
    this.snow.dispose();
    this.solid.dispose();
  }
}
