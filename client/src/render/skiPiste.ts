/**
 * The run beside every lift: groomed snow with corduroy lanes, start and finish gate, people riding down
 * and a snow groomer. The ground is measured once when something is built; riders only read that grid.
 */
import * as THREE from "three";
import { snowBalance } from "./look.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { localSnowDepthMeters, sampleLiveTerrainHeight, pisteDownYaw, pistePoint, RUN_BOARDS, runBoards, snowVisualLiftAt, type CityState, type SkiRunRoute, type SnowCannonSpray } from "../../../shared/src/index.ts";
import { box, compose, signText, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";
import { cellTaken } from "./skiLiftModels.ts";
import { PISTE_HALF } from "./skiShapes.ts";

const STEP = 2.5;
const COLS = 9;
const RIDERS_PER_RUN = 5;
const MAX_RIDERS = 20;
export const PISTE_LOOKS = 3;
const LANE = (PISTE_HALF * 2) / 4;
/** The groomer keeps to the outer lane. */
const GROOMER_LANE = LANE * 1.5;

interface Run {
  route: SkiRunRoute;
  rows: number;
  /** Height of the snow per row and column. */
  y: Float32Array;
  /** Longest stretch with snow and nothing in the way, in metres from the valley. */
  from: number;
  to: number;
}

interface Rider { run: Run; look: number; at: number; speed: number; swing: number; wave: number; shift: number; dodge: number; careless: boolean; fall: number; fallSide: number }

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

export class PisteLayer {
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

  /** `figure` gives a finished snowboarder (one shape per look). */
  constructor(private readonly figure: (look: number) => THREE.BufferGeometry) {
    this.snow = new THREE.MeshStandardMaterial({ map: corduroy(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.group.add(this.ground);
  }

  get guests(): readonly THREE.InstancedMesh[] {
    return this.riderMeshes;
  }

  /** Measure and lay out all runs anew. */
  build(city: CityState, routes: readonly SkiRunRoute[], sprays: readonly SnowCannonSpray[]): void {
    this.clear();
    this.snow.color.copy(snowBalance(city.gen?.biome ?? "temperate"));
    const runs = routes.filter((route) => route.path.length > 40).map((route) => this.lay(city, route, sprays));
    this.boards(city, runs, routes, sprays);
    this.riders = [];
    for (const run of runs) {
      const free = run.to - run.from;
      if (free < 35) continue;
      this.gates(city, run);
      const count = Math.min(RIDERS_PER_RUN, Math.floor(free / 32) + 1, MAX_RIDERS - this.riders.length);
      for (let i = 0; i < count; i += 1) {
        const k = i + (run.route.liftCell % 7);
        this.riders.push({ run, look: k % PISTE_LOOKS, at: (free * (i + 0.5)) / count, speed: 7.5 + (k * 1.7) % 4, swing: 2.4 + (k * 1.3) % 3.6, wave: 24 + (k * 5) % 13, shift: ((k * 2.6) % 5) - 2.5, dodge: 0, careless: k % 2 === 0, fall: 0, fallSide: 1 });
      }
      if (free > 60 && (!this.groomed || free > this.groomed.to - this.groomed.from)) this.groomed = run;
    }
    for (let look = 0; look < PISTE_LOOKS && this.riders.length > 0; look += 1) {
      const count = this.riders.filter((rider) => rider.look === look).length;
      const mesh = new THREE.InstancedMesh(this.figure(look), this.solid, Math.max(1, count));
      mesh.count = count;
      mesh.frustumCulled = false;
      this.riderMeshes.push(mesh);
      this.group.add(mesh);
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

  private lay(city: CityState, route: SkiRunRoute, sprays: readonly SnowCannonSpray[]): Run {
    const rows = Math.ceil(route.path.length / STEP) + 1;
    const run: Run = {
      route, rows, y: new Float32Array(rows * COLS), from: 0, to: 0,
    };
    const pos = new Float32Array(rows * COLS * 3);
    const uv = new Float32Array(rows * COLS * 2);
    const color = new Float32Array(rows * COLS * 4).fill(1);
    const index: number[] = [];
    let open = -1;
    for (let r = 0; r < rows; r += 1) {
      const along = r * STEP;
      let clear = true;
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
        if (rim && r > 0 && cover < 0.6) clear = false;
        if (r < rows - 1 && c < COLS - 1) index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1);
      }
      const usable = clear && r > 0 && r < rows - 1;
      if (usable && open < 0) open = r;
      if (!usable && open >= 0) {
        if ((r - 1 - open) * STEP > run.to - run.from) {
          run.from = open * STEP;
          run.to = (r - 1) * STEP;
        }
        open = -1;
      }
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

  update(dt: number): void {
    if (this.riders.length > 0) {
      const used = [0, 0, 0];
      const o = this.dummy;
      for (const rider of this.riders) {
        const { run } = rider;
        const free = run.to - run.from;
        const down = rider.fall > 0;
        if (down) rider.fall -= dt;
        // Falling they slide on a little, then stand up and pick up speed again
        const pace = down ? Math.max(0, rider.fall / FALL_SEC - 0.7) * 1.4 : 1;
        const before = rider.at;
        rider.at = (rider.at + rider.speed * pace * dt) % free;
        if (rider.at < before) rider.careless = Math.random() < 0.55;
        const along = run.to - rider.at;
        const angle = (rider.at / rider.wave) * Math.PI * 2;
        const line = rider.shift + Math.sin(angle) * rider.swing;
        const onRun = run === this.groomed && this.groomer !== null;
        const gap = along - this.groomerAt;
        if (onRun && !down) {
          // Most of them see the machine in time and ride round it on the open side
          const meet = gap > -7 && gap < (rider.careless ? 0 : 26);
          const want = meet ? Math.min(0, GROOMER_LANE - 3.9 - line) : 0;
          rider.dodge += (want - rider.dodge) * Math.min(1, dt * (meet ? 2.2 : 0.8));
          if (Math.abs(gap) < GROOMER_SIZE.z + 0.5 && Math.abs(line + rider.dodge - GROOMER_LANE) < GROOMER_SIZE.x + 0.3) {
            rider.fall = FALL_SEC;
            rider.fallSide = Math.random() < 0.5 ? -1 : 1;
            rider.careless = false;
          }
        }
        // Thrown off to the open side, so the machine does not roll over anybody
        if (down && onRun && Math.abs(gap) < 9) rider.dodge += (Math.min(rider.dodge, GROOMER_LANE - 4.2 - line) - rider.dodge) * Math.min(1, dt * 7);
        const across = line + rider.dodge;
        const swing = (Math.cos(angle) * rider.swing * Math.PI * 2) / rider.wave;
        const y = this.height(run, along, across);
        const ahead = this.height(run, along - 1.6, across + swing * 1.6);
        const past = 1 - rider.fall / FALL_SEC;
        // One roll over the board, a moment on the side, then up again
        const lying = !down ? 0 : past < 0.25 ? (past / 0.25) * (Math.PI * 2 + 1.35) : past < 0.68 ? Math.PI * 2 + 1.35 : Math.PI * 2 + 1.35 * (1 - (past - 0.68) / 0.32);
        const hop = !down ? 0 : past < 0.25 ? Math.sin((past / 0.25) * Math.PI) * 0.9 + 0.2 * (past / 0.25) : past < 0.68 ? 0.2 : 0.2 * (1 - (past - 0.68) / 0.32);
        const at = pistePoint(run.route, along, across);
        o.position.set(at.x, y + 0.08 + hop, at.z);
        o.rotation.set(Math.atan2(y - ahead, 1.6 * Math.hypot(1, swing)), pisteDownYaw(run.route, along) - Math.atan(swing), down ? lying * rider.fallSide : Math.sin(angle) * -0.34, "YXZ");
        // They push off at the start gate and leave the run behind the finish
        o.scale.setScalar(Math.min(1, rider.at / 3, (free - rider.at) / 3));
        o.updateMatrix();
        this.riderMeshes[rider.look]!.setMatrixAt(used[rider.look]!++, o.matrix);
      }
      for (const mesh of this.riderMeshes) mesh.instanceMatrix.needsUpdate = true;
      o.rotation.set(0, 0, 0, "XYZ");
      o.scale.setScalar(1);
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
    for (const mesh of this.riderMeshes) {
      this.group.remove(mesh);
      mesh.dispose();
    }
    this.riderMeshes = [];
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
    this.snow.map?.dispose();
    this.snow.dispose();
    this.solid.dispose();
  }
}
