/**
 * Roller coasters in the park scene: one merged mesh for every track (rails, spine, ties, support
 * pillars, stations), one instanced mesh for all cars and one for their riders, plus the editor
 * preview (next piece, station footprint). Trains follow the smooth centre line from coaster.ts
 * with the same speed profile the ratings use (gravity, friction, chain lift, station tyres).
 */
import { uploadUsed } from "./instanceUpload.ts";
import * as THREE from "three";
import {
  CARS_MAX,
  PAINT_COLORS,
  PARK_SIZE,
  PARK_TILE,
  STATION_LEN,
  UNIT_M,
  coasterCars,
  coasterLayout,
  coasterPaint,
  findSupportFoot,
  LOOP_FRAME_HEAD,
  loopFrames,
  loopSupportFeet,
  parkXY,
  pointAt,
  simulate,
  trackPath,
  walkable,
  isRafting,
  splashSpots,
  type Coaster,
  type CoasterKind,
  type PieceKind,
  type RideRun,
  type RideState,
  type TrackPath,
  type TrackPoint,
} from "../../../shared/src/index.ts";
import { buildAvatarRig, RIDER_JOINTS } from "./avatarBuilder.ts";
import { poseSitting } from "./riderRig.ts";
import { defaultAvatarForSeed, type AvatarConfig } from "../ui/avatarConfig.ts";
import { disposeObject3D } from "./dispose3d.ts";
import { ballPart as ball, box, compose as merge, type Part } from "./models.ts";
import { parkStyle, STYLE } from "./modelStyle.ts";

const compose = (parts: Part[]): THREE.BufferGeometry => merge(parkStyle(parts));
import { waterNormalTexture } from "./look.ts";

/** Paint of a coaster as hex colours: rails/roof, centre beam, supports, cars. */
export function paintHex(coaster: Pick<Coaster, "id" | "paint">): { rail: number; spine: number; support: number; train: number } {
  const paint = coasterPaint(coaster);
  return { rail: PAINT_COLORS[paint.rail].rail, spine: PAINT_COLORS[paint.rail].spine, support: PAINT_COLORS[paint.support].rail, train: PAINT_COLORS[paint.train].rail };
}
const HALF = (PARK_SIZE * PARK_TILE) / 2;
const CAR_GAP = 1.12;
const CAR_X = new THREE.Vector3();
const CAR_Y = new THREE.Vector3();
const CAR_Z = new THREE.Vector3();
/** Where the front car stops in the station (arc length). */
const STOP_S = STATION_LEN * PARK_TILE - 0.75;
/** Where the front car stops for a train of n cars: today's spot, further forward only when a long train needs it to fit in the station. */
const stopFor = (cars: number): number => Math.max(STOP_S, 1 + CAR_GAP * (cars - 1));
const CAR_CAP = 48 * CARS_MAX + 4;

/** One cross-section of a pipe: centre, sideways and up (unit vectors). */
interface Ring { c: THREE.Vector3; s: THREE.Vector3; u: THREE.Vector3 }

/** Track cross-section: gauge (half), rail and spine radius, depth of the spine under the rails. */
const GAUGE = 0.27;
const RAIL_R = 0.052;
const RAIL_Y = 0.045;
const SPINE_R = 0.105;
const SPINE_Y = -0.25;
/** Where a column meets the track: just inside the spine. */
const POST_TOP = -SPINE_Y + SPINE_R * 0.6;

class MeshBuilder {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  private readonly c = new THREE.Color();

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number): number {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.c.setHex(color);
    this.col.push(this.c.r, this.c.g, this.c.b);
    return this.pos.length / 3 - 1;
  }

  /** Box with its own axes (unit vectors) and half sizes. */
  orientedBox(c: THREE.Vector3, ax: THREE.Vector3, ay: THREE.Vector3, az: THREE.Vector3, hx: number, hy: number, hz: number, color: number): void {
    const faces: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number, number, number][] = [
      [ax, ay, az, hx, hy, hz],
      [ay, az, ax, hy, hz, hx],
      [az, ax, ay, hz, hx, hy],
    ];
    for (const [n, u, v, hn, hu, hv] of faces) {
      for (const sign of [1, -1]) {
        const base = this.pos.length / 3;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const su = sign > 0 ? a : -a;
          this.vertex(
            c.x + n.x * hn * sign + u.x * hu * su + v.x * hv * b,
            c.y + n.y * hn * sign + u.y * hu * su + v.y * hv * b,
            c.z + n.z * hn * sign + u.z * hu * su + v.z * hv * b,
            n.x * sign, n.y * sign, n.z * sign, color,
          );
        }
        this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  /** Four-sided tube through rings (each ring: centre, side, up, half width, half height). */
  tube(rings: Ring[], hw: number, hh: number, color: number, closed: boolean): void {
    const n = rings.length;
    if (n < 2) return;
    const base = this.pos.length / 3;
    const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (const ring of rings) {
      for (const [a, b] of corners) {
        const nx = ring.s.x * a + ring.u.x * b;
        const ny = ring.s.y * a + ring.u.y * b;
        const nz = ring.s.z * a + ring.u.z * b;
        const l = Math.hypot(nx, ny, nz) || 1;
        this.vertex(ring.c.x + ring.s.x * hw * a + ring.u.x * hh * b, ring.c.y + ring.s.y * hw * a + ring.u.y * hh * b, ring.c.z + ring.s.z * hw * a + ring.u.z * hh * b, nx / l, ny / l, nz / l, color);
      }
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i += 1) {
      const a = base + i * 4;
      const b = base + ((i + 1) % n) * 4;
      for (let k = 0; k < 4; k += 1) {
        const k2 = (k + 1) % 4;
        this.idx.push(a + k, b + k2, b + k, a + k, a + k2, b + k2);
      }
    }
  }

  /** Round pipe through rings (smooth normals): rails, spines, handrails. */
  pipe(rings: Ring[], radius: number, color: number, closed: boolean, sides = 8): void {
    const n = rings.length;
    if (n < 2) return;
    const base = this.pos.length / 3;
    for (const { c, s, u } of rings) {
      for (let k = 0; k < sides; k += 1) {
        const a = ((k + 0.5) / sides) * Math.PI * 2;
        const x = Math.cos(a);
        const y = Math.sin(a);
        const nx = s.x * x + u.x * y;
        const ny = s.y * x + u.y * y;
        const nz = s.z * x + u.z * y;
        this.vertex(c.x + nx * radius, c.y + ny * radius, c.z + nz * radius, nx, ny, nz, color);
      }
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i += 1) {
      const a = base + i * sides;
      const b = base + ((i + 1) % n) * sides;
      for (let k = 0; k < sides; k += 1) {
        const k2 = (k + 1) % sides;
        this.idx.push(a + k, b + k2, b + k, a + k, a + k2, b + k2);
      }
    }
  }

  /** Round bar between two points (columns, struts); `r1` tapers the far end. */
  rod(from: THREE.Vector3, to: THREE.Vector3, r0: number, color: number, sides = 6, r1 = r0): void {
    const d = to.clone().sub(from);
    if (d.lengthSq() < 1e-6) return;
    d.normalize();
    const s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize();
    const u = new THREE.Vector3().crossVectors(d, s);
    const base = this.pos.length / 3;
    for (const [at, r] of [[from, r0], [to, r1]] as const) {
      for (let k = 0; k < sides; k += 1) {
        const a = (k / sides) * Math.PI * 2;
        const nx = s.x * Math.cos(a) + u.x * Math.sin(a);
        const ny = s.y * Math.cos(a) + u.y * Math.sin(a);
        const nz = s.z * Math.cos(a) + u.z * Math.sin(a);
        this.vertex(at.x + nx * r, at.y + ny * r, at.z + nz * r, nx, ny, nz, color);
      }
    }
    for (let k = 0; k < sides; k += 1) {
      const k2 = (k + 1) % sides;
      this.idx.push(base + k, base + k2, base + sides + k2, base + k, base + sides + k2, base + sides + k);
    }
  }

  /** Append a (vertex-coloured) geometry with a transform. */
  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, tint?: number): void {
    const p = geometry.getAttribute("position");
    const n = geometry.getAttribute("normal");
    const c = geometry.getAttribute("color");
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const base = this.pos.length / 3;
    const v = new THREE.Vector3();
    const tintColor = tint !== undefined ? new THREE.Color(tint) : null;
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
      this.nor.push(v.x, v.y, v.z);
      let r = c.getX(i);
      let g = c.getY(i);
      let b = c.getZ(i);
      // Neutral white and light grey parts take the coaster colour (grey = a darker shade of it).
      if (tintColor && r > 0.5 && r === g && g === b) {
        r *= tintColor.r;
        g *= tintColor.g;
        b *= tintColor.b;
      }
      this.col.push(r, g, b);
    }
    const index = geometry.getIndex();
    if (index) for (let i = 0; i < index.count; i += 1) this.idx.push(base + index.getX(i));
    else for (let i = 0; i < p.count; i += 1) this.idx.push(base + i);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    geometry.setIndex(this.idx);
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** The track frame at a path point (same axes as the trains). */
function ringAt(p: { x: number; y: number; z: number; t: [number, number, number]; up: [number, number, number] }): Ring {
  const u = new THREE.Vector3(...p.up);
  const s = new THREE.Vector3().crossVectors(u, new THREE.Vector3(...p.t)).normalize();
  return { c: new THREE.Vector3(p.x, p.y, p.z), s, u };
}

/** A pipe line running along the track, `x` sideways and `y` above its centre line. */
const beside = (rings: Ring[], x: number, y: number): Ring[] => rings.map((ring) => ({ c: ring.c.clone().addScaledVector(ring.s, x).addScaledVector(ring.u, y), s: ring.s, u: ring.u }));

/**
 * Path points worth a cross-section: every one where the track bends, twists or changes height, and
 * only a few along straights. Round pipes cost no more triangles this way than square ones did.
 */
function trackRings(pts: readonly TrackPoint[]): Ring[] {
  const out: Ring[] = [];
  let last: TrackPoint | null = null;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const next = pts[i + 1];
    const bends = (q: TrackPoint, limit: number) => q.t[0] * p.t[0] + q.t[1] * p.t[1] + q.t[2] * p.t[2] < limit || q.up[0] * p.up[0] + q.up[1] * p.up[1] + q.up[2] * p.up[2] < limit;
    if (last && next && p.s - last.s < 2.5 && !bends(last, 0.9975) && !bends(next, 0.9985)) continue;
    out.push(ringAt(p));
    last = p;
  }
  return out;
}

/** Rails, spine and evenly spaced triangular ties of a steel coaster. */
function steelTrack(b: MeshBuilder, path: Pick<TrackPath, "points" | "length" | "closed">, rail: number, spine: number, tie: number): void {
  const pts = path.points;
  if (pts.length < 2) return;
  const rings = trackRings(pts);
  b.pipe(beside(rings, GAUGE, RAIL_Y), RAIL_R, rail, path.closed);
  b.pipe(beside(rings, -GAUGE, RAIL_Y), RAIL_R, rail, path.closed);
  b.pipe(beside(rings, 0, SPINE_Y), SPINE_R, spine, path.closed);
  const from = pts[0].s;
  const length = path.closed ? path.length : pts[pts.length - 1].s - from;
  const count = Math.max(1, Math.round(length / 0.62));
  const t = new THREE.Vector3();
  for (let i = 0; i < count; i += 1) {
    const q = pointOn(pts, from + ((i + 0.5) / count) * length, path.length, path.closed);
    const ring = ringAt(q);
    t.crossVectors(ring.s, ring.u);
    const foot = ring.c.clone().addScaledVector(ring.u, SPINE_Y);
    for (const side of [-1, 1]) {
      // Strut from the spine up to the rail; it ends inside both pipes.
      const head = ring.c.clone().addScaledVector(ring.s, side * GAUGE).addScaledVector(ring.u, RAIL_Y);
      const dir = head.clone().sub(foot);
      const len = dir.length();
      dir.divideScalar(len);
      const across = new THREE.Vector3().crossVectors(dir, t).normalize();
      b.orientedBox(foot.clone().addScaledVector(dir, len / 2), across, dir, t, 0.028, len / 2 - 0.01, 0.045, tie);
    }
    b.orientedBox(ring.c.clone().addScaledVector(ring.u, RAIL_Y - 0.03), ring.s, ring.u, t, GAUGE, 0.022, 0.04, tie);
  }
}

/** Interpolated track frame at arc length s of a (partial) list of path points. */
function pointOn(pts: readonly TrackPoint[], s: number, length: number, closed: boolean): { x: number; y: number; z: number; t: [number, number, number]; up: [number, number, number] } {
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= s) lo = mid;
    else hi = mid;
  }
  const a = pts[hi].s <= s ? pts[hi] : pts[lo];
  const wrap = a === pts[pts.length - 1];
  const b = wrap ? (closed ? pts[0] : a) : pts[lo + 1];
  const span = (wrap ? length : b.s) - a.s;
  const k = span > 1e-6 ? Math.min(1, (s - a.s) / span) : 0;
  const mix = (p: number, q: number) => p + (q - p) * k;
  const unit = (v: [number, number, number]): [number, number, number] => {
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  return {
    x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z),
    t: unit([mix(a.t[0], b.t[0]), mix(a.t[1], b.t[1]), mix(a.t[2], b.t[2])]),
    up: unit([mix(a.up[0], b.up[0]), mix(a.up[1], b.up[1]), mix(a.up[2], b.up[2])]),
  };
}

/** Chain-lift stretches as separate runs (a coaster can have several lifts). */
function liftRuns(pts: readonly TrackPoint[]): TrackPoint[][] {
  const runs: TrackPoint[][] = [];
  let run: TrackPoint[] | null = null;
  for (const p of pts) {
    if (!p.lift || p.station) run = null;
    else if (run) run.push(p);
    else runs.push((run = [p]));
  }
  return runs.filter((entry) => entry.length >= 2);
}

/** 0.151: Parkschild studio station house — stone platforms, scalloped striped valance, braces, entry/exit gates & night lanterns. */
let stationGeo: THREE.BufferGeometry | null = null;
function stationGeometry(): THREE.BufferGeometry {
  if (stationGeo) return stationGeo;
  const L = STATION_LEN * PARK_TILE;
  const stone = 0xcfc2a8;
  const stoneDark = 0x9b8f7a;
  const timber = 0x5c402c;
  const timberLight = 0x8a603e;
  const cream = 0xf6eddb;
  const forest = 0x26543e;
  const brass = 0xe2b15a;
  const parts: Part[] = [
    // Stepped stone foundation & warm sandstone boarding platforms on both sides
    box(-0.86, 0.08, L / 2, 0.72, 0.16, L + 0.04, stoneDark),
    box(0.86, 0.08, L / 2, 0.72, 0.16, L + 0.04, stoneDark),
    box(-0.84, 0.28, L / 2, 0.64, 0.26, L - 0.06, stone),
    box(0.84, 0.28, L / 2, 0.64, 0.26, L - 0.06, stone),
    box(-0.84, 0.425, L / 2, 0.68, 0.035, L - 0.02, 0xeae0ca),
    box(0.84, 0.425, L / 2, 0.68, 0.035, L - 0.02, 0xeae0ca),
    // Crisp yellow-ochre safety boarding strip with dark accent ticks
    box(-0.53, 0.448, L / 2, 0.055, 0.018, L - 0.08, 0xf2c64a),
    box(0.53, 0.448, L / 2, 0.055, 0.018, L - 0.08, 0xf2c64a),
  ];

  // Sturdy side posts with stone plinth bases and diagonal Parkschild knee braces
  const postZs = [0.28, L * 0.34, L * 0.66, L - 0.28];
  for (const z of postZs) {
    for (const x of [-1.08, 1.08]) {
      const inward = x < 0 ? 1 : -1;
      parts.push(box(x, 0.56, z, 0.18, 0.26, 0.18, stoneDark));
      parts.push(box(x, 1.56, z, 0.11, 1.98, 0.11, timber));
      // Decorative diagonal knee braces up into the eave beam
      parts.push(box(x + inward * 0.14, 2.28, z, 0.06, 0.36, 0.07, timberLight, { rz: inward * 0.65 }));
    }
    // Cross tie beam across the rafters
    parts.push(box(0, 2.52, z, 2.16, 0.08, 0.09, timber));
  }
  // Longitudinal eave beams
  for (const x of [-1.08, 1.08]) {
    parts.push(box(x, 2.46, L / 2, 0.1, 0.12, L + 0.2, timber));
  }

  // Pitched roof in coaster tint (white → tinted) + cream ridge trim & brass finials
  parts.push(box(-0.64, 2.68, L / 2, 1.4, 0.085, L + 0.36, 0xffffff, { rz: 0.3 }));
  parts.push(box(0.64, 2.68, L / 2, 1.4, 0.085, L + 0.36, 0xffffff, { rz: -0.3 }));
  // Rows of shingles, each a little darker or lighter
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 9; k += 1) {
        const w = (L + 0.34) / 9;
        const shade = 0xff - 0x0b * ((row * 5 + k * 7 + (side > 0 ? 3 : 0)) % 4);
        const u = -0.52 + row * 0.35;
        const across = 0.64 + u * Math.cos(0.3);
        parts.push(box(side * across, 2.735 - u * Math.sin(0.3), -0.17 + w * (k + 0.5) + (row % 2 ? 0.05 : -0.05), 0.35, 0.03, w * 0.95, shade * 0x10101, { rz: -side * 0.36 }));
      }
    }
  }
  parts.push(box(0, 2.9, L / 2, 0.16, 0.12, L + 0.4, timber));
  parts.push(box(0, 2.97, L / 2, 0.08, 0.04, L + 0.42, brass));
  parts.push(ball(0, 3.06, 0.0, 0.075, brass));
  parts.push(ball(0, 3.06, L, 0.075, brass));

  // Striped scalloped Parkschild roof valance (gezackte/gestreifte Dachblende) along both eaves
  const segs = 12;
  const segLen = (L + 0.28) / segs;
  for (const x of [-1.24, 1.24]) {
    for (let i = 0; i < segs; i += 1) {
      const z = -0.14 + (i + 0.5) * segLen;
      const col = i % 2 === 0 ? 0xffffff : cream;
      parts.push(box(x, 2.38, z, 0.045, 0.2, segLen - 0.015, col));
      parts.push(ball(x, 2.27, z, segLen * 0.36, col, 0.09));
    }
  }

  // Gable pediment boards front & back nested cleanly beneath the pitched roof eaves
  for (const gz of [-0.06, L + 0.06]) {
    parts.push(box(0, 2.58, gz, 1.48, 0.2, 0.06, cream));
    parts.push(box(0, 2.58, gz + (gz > L / 2 ? 0.035 : -0.035), 1.28, 0.11, 0.03, forest));
  }

  // Outer platform railings + Entry (left, forest green) & Exit (right, terracotta) air-gates
  for (const x of [-1.12, 1.12]) {
    parts.push(box(x, 0.86, L / 2, 0.045, 0.045, L - 0.18, cream));
    parts.push(box(x, 0.66, L / 2, 0.035, 0.03, L - 0.18, timberLight));
    for (let z = 0.3; z < L; z += 0.85) parts.push(box(x, 0.65, z, 0.045, 0.44, 0.045, timber));
  }
  // Inner boarding air-gates aligned to car rows (left = boarding green, right = exit terracotta)
  for (let row = 0; row < 4; row += 1) {
    const gz = 0.95 + row * 1.12;
    parts.push(box(-0.62, 0.68, gz, 0.05, 0.46, 0.05, 0x3b4854));
    parts.push(box(-0.62, 0.72, gz + 0.34, 0.035, 0.32, 0.56, forest));
    parts.push(box(-0.62, 0.88, gz + 0.34, 0.045, 0.04, 0.58, brass));
    parts.push(box(0.62, 0.68, gz, 0.05, 0.46, 0.05, 0x3b4854));
    parts.push(box(0.62, 0.72, gz + 0.34, 0.035, 0.32, 0.56, 0xc8583c));
    parts.push(box(0.62, 0.88, gz + 0.34, 0.045, 0.04, 0.58, cream));
  }
  // Entry / Exit portal arch pillars at platform middle
  parts.push(box(-1.12, 1.38, L * 0.5, 0.09, 0.24, 0.76, forest));
  parts.push(box(-1.12, 1.38, L * 0.5, 0.11, 0.14, 0.62, cream));
  parts.push(box(1.12, 1.38, L * 0.5, 0.09, 0.24, 0.76, 0xc8583c));
  parts.push(box(1.12, 1.38, L * 0.5, 0.11, 0.14, 0.62, cream));

  // Warm brass hanging pendant lanterns under both eaves (lit at night via ParkNightLights)
  for (const z of [1.1, L * 0.5, L - 1.1]) {
    for (const x of [-0.9, 0.9]) {
      parts.push(box(x, 2.34, z, 0.03, 0.2, 0.03, timber));
      parts.push(box(x, 2.22, z, 0.12, 0.04, 0.12, brass));
      parts.push(ball(x, 2.13, z, 0.075, 0xffe8a6));
    }
  }

  // Front Parkschild station crest plaque nested neatly at the front gable peak
  parts.push(box(0, 2.86, L + 0.1, 1.18, 0.36, 0.07, timber));
  parts.push(box(0, 2.86, L + 0.125, 1.06, 0.26, 0.05, cream));
  parts.push(box(-0.22, 2.86, L + 0.16, 0.4, 0.055, 0.02, 0xffffff, { rz: 0.48 }));
  parts.push(box(0.18, 2.84, L + 0.16, 0.4, 0.055, 0.02, 0xffffff, { rz: -0.4 }));
  // 0.174: Warm ceiling lantern globes along the ridge + RCT-style boarding air-gates on platforms.
  for (const lz of [L * 0.22, L * 0.5, L * 0.78]) {
    parts.push(box(0, 2.74, lz, 0.04, 0.18, 0.04, 0x2c3038));
    parts.push(ball(0, 2.6, lz, 0.09, 0xfff0c4));
  }
  for (const gz of [L * 0.28, L * 0.52, L * 0.76]) {
    for (const side of [-1, 1]) {
      parts.push(box(side * 0.62, 0.62, gz - 0.18, 0.04, 0.34, 0.04, 0x3b434d));
      parts.push(box(side * 0.62, 0.68, gz, 0.03, 0.22, 0.34, 0xf2c64a));
    }
  }
  stationGeo = compose(parts);
  return stationGeo;
}

/** Posts and backing board of the name sign on the station ridge (the lettering is a texture plane, see CoasterLayer.signs). */
const SIGN_W = 4.4;
const SIGN_H = 0.86;
const SIGN_Y = 3.5;
let signFrame: THREE.BufferGeometry | null = null;
function signFrameGeometry(): THREE.BufferGeometry {
  if (signFrame) return signFrame;
  const L = STATION_LEN * PARK_TILE;
  const parts: Part[] = [];
  for (const dz of [-1.7, 1.7]) parts.push(box(0, 3.0, L / 2 + dz, 0.1, 0.5, 0.1, 0x5a3a2a));
  parts.push(box(0, SIGN_Y, L / 2, 0.08, SIGN_H + 0.1, SIGN_W + 0.12, 0x5a3a2a));
  parts.push(box(0, SIGN_Y, L / 2, 0.12, SIGN_H, SIGN_W, 0xf6eddb));
  signFrame = compose(parts);
  return signFrame;
}

/** Arch where the queue starts (faces +z): two striped posts, a scalloped board with a star, lamps. White takes the ride's colour. */
let rideGate: THREE.BufferGeometry | null = null;
function rideGateGeometry(): THREE.BufferGeometry {
  if (rideGate) return rideGate;
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    const x = s * 0.84;
    parts.push(box(x, 0.12, 0, 0.36, 0.24, 0.36, STYLE.stone));
    for (let i = 0; i < 5; i += 1) parts.push({ shape: "cyl", x, y: 0.42 + i * 0.36, z: 0, sx: 0.12, sy: 0.36, sz: 0.12, color: i % 2 ? STYLE.cream : 0xffffff });
    parts.push(box(x, 2.08, 0, 0.32, 0.1, 0.32, STYLE.plum), box(x, 2.24, 0, 0.2, 0.24, 0.2, STYLE.lamp));
    parts.push({ shape: "cone", x, y: 2.46, z: 0, sx: 0.24, sy: 0.24, sz: 0.24, color: 0xffffff });
  }
  parts.push(box(0, 2.0, 0, 1.5, 0.42, 0.14, STYLE.plum), box(0, 2.0, 0, 1.4, 0.32, 0.2, STYLE.cream));
  for (let i = 0; i < 6; i += 1) parts.push(box(-0.625 + i * 0.25, 1.74, 0, 0.24, 0.16, 0.12, i % 2 ? STYLE.cream : 0xffffff));
  // arrow down to the entrance on both faces, bulbs beside it
  for (const f of [-1, 1]) {
    parts.push(box(0, 2.05, f * 0.11, 0.1, 0.16, 0.02, 0xffffff), box(0, 1.95, f * 0.11, 0.16, 0.16, 0.02, 0xffffff, { rz: Math.PI / 4 }));
    for (const x of [-0.55, -0.35, 0.35, 0.55]) parts.push(ball(x, 2.0, f * 0.11, 0.05, STYLE.lamp));
  }
  rideGate = compose(parts);
  return rideGate;
}

/** The lettering of a name sign: cream board, dark ink, a stripe in the coaster's colour (concept-art look). */
function signTexture(name: string, accent: number): THREE.CanvasTexture {
  const w = 1024;
  const h = Math.round((w * SIGN_H) / SIGN_W);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d")!;
  const tint = `#${accent.toString(16).padStart(6, "0")}`;
  g.fillStyle = tint;
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#faf6ee";
  g.fillRect(16, 16, w - 32, h - 32);
  // bulbs along the coloured edge, like a fairground board
  g.fillStyle = "#ffd27a";
  for (let x = 24; x <= w - 24; x += 61) for (const y of [8, h - 8]) {
    g.beginPath();
    g.arc(x, y, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#4a3b47";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let size = 92;
  const family = '"CL Sign", "Bungee", "Arial Black", sans-serif';
  g.font = `${size}px ${family}`;
  while (g.measureText(name).width > w - 100 && size > 30) {
    size -= 4;
    g.font = `${size}px ${family}`;
  }
  g.fillText(name, w / 2, h / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 0.151: Handcrafted Studio coaster car — aerodynamic nose, Parkschild trim stripes, contoured seats, lap bars & rail bogies. */
let carGeo: THREE.BufferGeometry | null = null;
export function carGeometry(): THREE.BufferGeometry {
  if (carGeo) return carGeo;
  const chassis = 0x2b3038;
  const wheel = 0x454d58;
  const seat = 0x2f343d;
  const cushion = 0x464d59;
  const brass = 0xf2c64a;
  const cream = 0xf6eddb;
  const parts: Part[] = [
    // Undercarriage & wheel bogies hugging the two rails cleanly (rails at x = ±GAUGE, no Z-fighting)
    box(0, 0.07, 0, 0.54, 0.07, 0.86, chassis),
    box(-GAUGE, 0.05, 0.28, 0.13, 0.13, 0.2, wheel),
    box(GAUGE, 0.05, 0.28, 0.13, 0.13, 0.2, wheel),
    box(-GAUGE, 0.05, -0.28, 0.13, 0.13, 0.2, wheel),
    box(GAUGE, 0.05, -0.28, 0.13, 0.13, 0.2, wheel),
    // Front/rear coupler bar
    box(0, 0.1, -0.52, 0.1, 0.06, 0.14, chassis),
    // Sculpted main hull (white → tinted by coaster train colour)
    box(0, 0.26, -0.02, 0.88, 0.3, 0.96, 0xffffff),
    // Sleek tapered front nose cone & bumper
    box(0, 0.25, 0.51, 0.78, 0.24, 0.16, 0xffffff, { rx: -0.32 }),
    box(0, 0.16, 0.57, 0.7, 0.08, 0.08, brass),
    // Front headlight housings (left & right; soft night glow sprites attach here)
    ball(-0.24, 0.28, 0.58, 0.055, 0xfff3c8),
    ball(0.24, 0.28, 0.58, 0.055, 0xfff3c8),
    // Parkschild racing side stripes & chrome side grab rails
    box(-0.448, 0.27, 0.02, 0.018, 0.075, 0.94, cream),
    box(0.448, 0.27, 0.02, 0.018, 0.075, 0.94, cream),
    box(-0.448, 0.2, 0.02, 0.018, 0.035, 0.94, brass),
    box(0.448, 0.2, 0.02, 0.018, 0.035, 0.94, brass),
    box(-0.44, 0.44, -0.02, 0.045, 0.07, 0.9, 0xdce0e6),
    box(0.44, 0.44, -0.02, 0.045, 0.07, 0.9, 0xdce0e6),
    // Contoured seat backs, headrests & seat cushions (2 rows of 2)
    box(0, 0.46, -0.44, 0.76, 0.36, 0.08, seat),
    box(0, 0.46, 0.0, 0.76, 0.34, 0.08, seat),
    box(-0.18, 0.66, -0.44, 0.24, 0.1, 0.07, cushion),
    box(0.18, 0.66, -0.44, 0.24, 0.1, 0.07, cushion),
    box(-0.18, 0.64, 0.0, 0.24, 0.1, 0.07, cushion),
    box(0.18, 0.64, 0.0, 0.24, 0.1, 0.07, cushion),
    box(0, 0.41, 0.22, 0.72, 0.05, 0.36, cushion),
    box(0, 0.41, -0.22, 0.72, 0.05, 0.34, cushion),
    // Raised brass safety lap bars with side hinge posts
    box(0, 0.56, 0.28, 0.68, 0.05, 0.05, brass),
    box(0, 0.56, -0.18, 0.68, 0.05, 0.05, brass),
    box(-0.34, 0.48, 0.28, 0.04, 0.16, 0.04, chassis),
    box(0.34, 0.48, 0.28, 0.04, 0.16, 0.04, chassis),
    box(-0.34, 0.48, -0.18, 0.04, 0.16, 0.04, chassis),
    box(0.34, 0.48, -0.18, 0.04, 0.16, 0.04, chassis),
  ];
  carGeo = compose(parts);
  return carGeo;
}

/** Local x/z of the four seats in a car (two rows of two), matching the NPC rider mesh. */
let raftGeo: THREE.BufferGeometry | null = null;
/** 0.174: Round inflatable Wasserrafting boat (8-sided bright ring, dark inner floor, central grab ring). */
export function raftBoatGeometry(): THREE.BufferGeometry {
  if (raftGeo) return raftGeo;
  const floor = 0x2a3542;
  const rope = 0xf4ead2;
  const steel = 0xd4dce4;
  const accent = 0x1d2630;
  const parts: Part[] = [
    // Inner circular floor & low bench pads
    box(0, 0.14, 0, 0.86, 0.1, 0.86, floor),
    box(0, 0.14, 0, 0.86, 0.1, 0.86, floor, { ry: Math.PI / 4 }),
    // Central stainless grab-wheel hub
    box(0, 0.34, 0, 0.1, 0.34, 0.1, accent),
    box(0, 0.5, 0, 0.34, 0.05, 0.06, steel),
    box(0, 0.5, 0, 0.06, 0.05, 0.34, steel),
  ];
  const segs = 8;
  const R = 0.52;
  for (let i = 0; i < segs; i += 1) {
    const a = (i / segs) * Math.PI * 2;
    const cx = Math.sin(a) * R;
    const cz = Math.cos(a) * R;
    // Inflatable tube segment (white → tinted by train color, default bright orange/yellow)
    parts.push(box(cx, 0.28, cz, 0.44, 0.26, 0.24, 0xffffff, { ry: a }));
    // Dark rubber rub-strake & cream grab-rope loops around the outside
    parts.push(box(Math.sin(a) * (R + 0.125), 0.28, Math.cos(a) * (R + 0.125), 0.42, 0.06, 0.03, accent, { ry: a }));
    if (i % 2 === 0) {
      parts.push(box(Math.sin(a) * (R + 0.13), 0.36, Math.cos(a) * (R + 0.13), 0.28, 0.035, 0.03, rope, { ry: a }));
    }
    // Inner seat cushion
    parts.push(box(Math.sin(a) * (R - 0.15), 0.24, Math.cos(a) * (R - 0.15), 0.22, 0.08, 0.16, 0x3b4858, { ry: a }));
  }
  raftGeo = compose(parts);
  return raftGeo;
}

/** 0.174: Flowing Wasserrafting canal water shader with shared procedural bump/normal map & whitewater foam. */
function raftWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uNormalMap: { value: waterNormalTexture() },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vSlope;
      varying vec3 vWorld;
      attribute float aSlope;
      void main() {
        vUv = uv;
        vSlope = aSlope;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uNormalMap;
      varying vec2 vUv;
      varying float vSlope;
      varying vec3 vWorld;
      void main() {
        float flow = uTime * (1.35 + vSlope * 1.4);
        vec2 uv1 = vec2(vUv.x * 1.6, vUv.y * 0.42 - flow * 0.38);
        vec2 uv2 = vec2(vUv.x * 2.4 + 0.3, vUv.y * 0.68 - flow * 0.56);
        vec2 bn1 = texture2D(uNormalMap, uv1).xy * 2.0 - 1.0;
        vec2 bn2 = texture2D(uNormalMap, uv2).xy * 2.0 - 1.0;
        vec3 n = normalize(vec3((bn1.x + bn2.x) * 0.28, 1.0, (bn1.y + bn2.y) * 0.28));
        vec3 view = normalize(cameraPosition - vWorld);
        vec3 sun = normalize(vec3(0.45, 0.82, 0.35));
        float spec = pow(max(dot(n, normalize(sun + view)), 0.001), 64.0);
        // Deep turquoise center, brighter foamy edges + frothy whitewater on drops!
        float edge = smoothstep(0.32, 0.5, abs(vUv.x - 0.5));
        float streak = smoothstep(0.25, 0.85, sin(vUv.y * 3.8 - flow * 4.2 + bn1.x * 4.0) * 0.5 + 0.5);
        float rapids = clamp(edge * 0.55 + vSlope * 0.72 * (0.45 + 0.55 * streak) + streak * 0.14, 0.0, 1.0);
        vec3 base = mix(vec3(0.11, 0.49, 0.66), vec3(0.22, 0.69, 0.78), 0.5 + 0.5 * bn1.y);
        vec3 col = mix(base, vec3(0.92, 0.98, 1.0), rapids * 0.76);
        col += vec3(1.0, 0.96, 0.88) * spec * 0.42;
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
}

const SEAT_LOCAL: readonly [number, number][] = [[-0.18, 0.12], [0.18, 0.12], [-0.18, -0.32], [0.18, -0.32]];
const RAFT_SEAT_LOCAL: readonly [number, number][] = [[-0.24, 0.22], [0.24, 0.22], [-0.24, -0.22], [0.24, -0.22]];
const PLAYER_SHIRTS = [0x3d88c8, 0xe2b15a, 0xe98a5a, 0x3d8a4a];

/** Two rows of two riders with raised arms (vertex colours, no tint). */
const riderGeos: THREE.BufferGeometry[] = [];
/** The first `count` (1…4) of a car's riders: two rows of two, arms up (vertex colours, no tint). */
function riderGeometry(count = 4): THREE.BufferGeometry {
  if (riderGeos[count]) return riderGeos[count];
  const shirts = [0x3d88c8, 0xf0b43c, 0xe98a5a, 0x3d8a4a];
  const hair = [0x3a2418, 0xe0c070, 0x6a3a1a, 0x1a1a1a];
  const skins = [0xf0c8a0, 0xc98d62, 0xf3d2b2, 0x8a5a3c];
  const parts: Part[] = [];
  SEAT_LOCAL.slice(0, count).forEach(([x, z], k) => {
    const skin = skins[k % 4]!;
    parts.push({ shape: "cyl", x, y: 0.64, z, sx: 0.125, sy: 0.34, sz: 0.095, color: shirts[k % 4]! });
    parts.push(ball(x, 0.8, z, 0.12, shirts[k % 4]!, 0.07), ball(x, 0.95, z + 0.01, 0.115, skin, 0.125));
    parts.push(ball(x, 1.01, z - 0.025, 0.122, hair[k % 4]!, 0.085));
    // Wide eyes and an open mouth: everybody screams
    for (const side of [-1, 1]) {
      parts.push(ball(x + side * 0.042, 0.965, z + 0.112, 0.017, 0x33262f));
      parts.push({ shape: "cyl", x: x + side * 0.155, y: 0.94, z: z + 0.02, sx: 0.032, sy: 0.32, sz: 0.032, color: shirts[k % 4]!, rz: -side * 0.28 });
      parts.push(ball(x + side * 0.205, 1.13, z + 0.02, 0.042, skin));
    }
    parts.push(ball(x, 0.905, z + 0.108, 0.026, 0x8c2f2a, 0.034));
  });
  riderGeos[count] = compose(parts);
  return riderGeos[count];
}

/** One coop player sitting in a car (body + nametag). */
export interface PlayerRider {
  id: string;
  name: string;
  coasterId: number;
  seat: number;
  slot: number;
  /** Own looks; other players get steady ones from their name. */
  avatar?: AvatarConfig;
  /** Hide the body (seat camera sits here); nametag stays for chase cams only when false. */
  hideBody?: boolean;
}

/** Size of a person in a car, and where the seat is. */
const FIGURE = 0.6;
const SEAT_Y = 0.5;

/** The player as they look everywhere else, arms up. */
function playerFigure(rider: PlayerRider): THREE.Group {
  const group = new THREE.Group();
  const avatar = buildAvatarRig(rider.avatar ?? defaultAvatarForSeed("mitfahrer-" + rider.name), { articulated: true, detail: 0.6 });
  poseSitting(avatar, { foot: [0.12, 0.36, 0.44], hand: [0.36, 1.86, 0.16], bend: 0.04, kneesOut: 0.08 });
  avatar.scale.setScalar(FIGURE);
  avatar.position.y = SEAT_Y - RIDER_JOINTS.hipsY * FIGURE;
  group.add(avatar);
  return group;
}

function nameTagTexture(name: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.clearRect(0, 0, 256, 64);
  g.fillStyle = "rgba(18, 24, 16, 0.88)";
  g.strokeStyle = "rgba(226, 177, 90, 0.7)";
  g.lineWidth = 3;
  const round = 14;
  g.beginPath();
  g.moveTo(round, 8);
  g.arcTo(248, 8, 248, 56, round);
  g.arcTo(248, 56, 8, 56, round);
  g.arcTo(8, 56, 8, 8, round);
  g.arcTo(8, 8, 248, 8, round);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#f6f1e6";
  g.font = "bold 28px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const label = name.trim().slice(0, 18) || "Spieler";
  g.fillText(label, 128, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function nameTagSprite(name: string): THREE.Sprite {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: nameTagTexture(name),
    transparent: true,
    depthWrite: false,
    depthTest: false,
  }));
  sprite.center.set(0.5, 0);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.position.set(0, 1.35, 0);
  sprite.renderOrder = 12;
  sprite.userData.name = name;
  return sprite;
}

interface Train {
  key: string;
  path: TrackPath;
  run: RideRun;
  state: RideState;
  s: number;
  dwell: number;
  speed: number;
  color: number;
  riders: boolean;
  cars: number;
  stop: number;
  kind: CoasterKind;
  splashes: number[];
  spin: number;
  splashCd: number;
}

/** 0.137: input for the coaster audio (one train: the ridden one or the loudest nearby). */
export interface RideSound {
  /** km/h. */
  kmh: number;
  /** On a chain lift. */
  lift: boolean;
  /** Slowing down hard (brakes / station tyres). */
  braking: boolean;
  /** Steepness of a drop 0..1 (0 when level or climbing). */
  drop: number;
  /** Turning rate 0..1 (curves add wind). */
  curve: number;
  /** 1 = riding, otherwise falls off with distance. */
  near: number;
  onRide: boolean;
}

export interface RidePose {
  position: THREE.Vector3;
  forward: THREE.Vector3;
  up: THREE.Vector3;
  kmh: number;
}

export class CoasterLayer {
  private readonly track: THREE.Mesh;
  private readonly cars: THREE.InstancedMesh;
  private readonly rafts: THREE.InstancedMesh;
  private readonly raftWater: THREE.Mesh;
  private readonly raftWaterMat: THREE.ShaderMaterial;
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly droplets: { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; size: number }[] = [];
  private readonly spinMat = new THREE.Matrix4();
  /** 0.174: Called when a Wasserrafting boat hits a splashdown after a drop. */
  onSplash?: () => void;
  /** Legacy fallback riders (used only until Quaternius visitor models finish loading). */
  private readonly riders: THREE.InstancedMesh[] = [];
  /** 0.171: High-detail seated visitor models in coaster cars (same GLB models as walking guests). */
  private externalRiderMeshes: THREE.InstancedMesh[] = [];
  private readonly riderSeatMat = new THREE.Matrix4();
  private readonly riderLocalMat = new THREE.Matrix4();
  private readonly riderScaleVec = new THREE.Vector3(0.62, 0.62, 0.62);
  private readonly riderPosVec = new THREE.Vector3();
  private readonly riderQuat = new THREE.Quaternion();
  private readonly matRef: THREE.Material;
  /** Called when a train pulls into the station (riders get off, the next ones board). */
  onDock: ((id: number) => void) | null = null;
  /** How many people sit in the train (undefined = full train, no queue line). */
  seats: ((id: number) => number | undefined) | null = null;
  private readonly preview: THREE.Mesh;
  private readonly marker: THREE.Mesh;
  private readonly stationGhost: THREE.Mesh;
  private readonly trains = new Map<number, Train>();
  private readonly tracksideCache = new Map<number, { path: TrackPath; spot: { position: THREE.Vector3 } | null }>();
  private trackKey = "";
  /** Lettering planes of the station name signs (rebuilt when a name, paint or station changes). */
  private readonly signs = new THREE.Group();
  private signKey = "";
  private readonly signMaterials: THREE.MeshBasicMaterial[] = [];
  /** Support posts (world x/z) for the first-person collision. */
  posts: { x: number; z: number; top: number }[] = [];
  /** Occupancy grid from the last setCoasters, used to keep ghost supports off illegal ground. */
  private grid: Uint8Array | null = null;
  /** Coaster ridden in first person: NPC riders in the local seat car are thinned; player body may hide. */
  riding = -1;
  /** Local seat while Mitfahren (−1 = none); used to hide the own body in the seat camera. */
  ridingSeat = -1;
  private playerRiders: PlayerRider[] = [];
  private readonly playerNodes = new Map<string, { root: THREE.Group; body: THREE.Group; tag: THREE.Sprite; name: string; shirt: number }>();
  private readonly playersRoot = new THREE.Group();
  /** 0.151: Soft warm front headlights on the lead car of each coaster train at night. */
  private readonly headlights: THREE.Points;
  private readonly headlightPos = new Float32Array(48 * 2 * 3);
  private readonly headlightMat: THREE.PointsMaterial;
  private nightLevel = 0;
  /** Station world transforms for night lighting in ParkNightLights. */
  private stations: { x: number; z: number; fx: number; fz: number; length: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly seatBasis = new THREE.Matrix4();
  private readonly seatPos = new THREE.Vector3();
  private readonly seatX = new THREE.Vector3();
  private readonly seatY = new THREE.Vector3();
  private readonly seatZ = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene, material: THREE.Material, low: boolean) {
    this.matRef = material;
    this.track = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.track.castShadow = !low;
    this.track.receiveShadow = true;
    this.cars = new THREE.InstancedMesh(carGeometry(), material, CAR_CAP);
    this.cars.count = 0;
    this.cars.frustumCulled = false;
    this.cars.castShadow = !low;
    this.rafts = new THREE.InstancedMesh(raftBoatGeometry(), material, CAR_CAP);
    this.rafts.count = 0;
    this.rafts.frustumCulled = false;
    this.rafts.castShadow = !low;
    this.raftWaterMat = raftWaterMaterial();
    this.raftWater = new THREE.Mesh(new THREE.BufferGeometry(), this.raftWaterMat);
    this.raftWater.visible = false;
    this.raftWater.renderOrder = 2;
    const dropGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0.88, depthWrite: false });
    this.splashMesh = new THREE.InstancedMesh(dropGeo, dropMat, 140);
    this.splashMesh.count = 0;
    this.splashMesh.visible = false;
    this.splashMesh.frustumCulled = false;
    this.splashMesh.renderOrder = 7;
    for (let k = 1; k <= 4; k += 1) {
      const mesh = new THREE.InstancedMesh(riderGeometry(k), material, CAR_CAP);
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.riders.push(mesh);
    }
    this.preview = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x7cd67c, transparent: true, opacity: 0.6, depthWrite: false }));
    this.preview.visible = false;
    this.preview.renderOrder = 4;
    const cone = new THREE.ConeGeometry(0.42, 0.9, 4).rotateX(Math.PI / 2);
    this.marker = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.85, depthWrite: false }));
    this.marker.visible = false;
    this.marker.renderOrder = 5;
    const ghostGeo = new THREE.BoxGeometry(PARK_TILE * 0.94, 0.5, STATION_LEN * PARK_TILE - 0.1).translate(0, 0.25, (STATION_LEN * PARK_TILE) / 2);
    const arrow = new THREE.ConeGeometry(0.6, 1.2, 3).rotateX(Math.PI / 2).translate(0, 0.9, STATION_LEN * PARK_TILE + 0.2);
    this.stationGhost = new THREE.Mesh(mergeSimple([ghostGeo, arrow]), new THREE.MeshBasicMaterial({ color: 0x7cd67c, transparent: true, opacity: 0.5, depthWrite: false }));
    this.stationGhost.visible = false;
    this.stationGhost.renderOrder = 4;
    const hlGeo = new THREE.BufferGeometry();
    hlGeo.setAttribute("position", new THREE.BufferAttribute(this.headlightPos, 3));
    hlGeo.setDrawRange(0, 0);
    this.headlightMat = new THREE.PointsMaterial({
      color: 0xffe8a8,
      size: 0.42,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.headlights = new THREE.Points(hlGeo, this.headlightMat);
    this.headlights.frustumCulled = false;
    this.headlights.visible = false;
    this.headlights.renderOrder = 6;
    scene.add(this.track, this.raftWater, this.cars, this.rafts, this.splashMesh, ...this.riders, this.preview, this.marker, this.stationGhost, this.signs, this.playersRoot, this.headlights);
  }

  /** Coop Mitfahrer: who sits where (nametag over the head). */
  setPlayerRiders(riders: PlayerRider[]): void {
    this.playerRiders = riders;
    const kept = new Set(riders.map((rider) => rider.id));
    for (const [id, node] of this.playerNodes) {
      if (kept.has(id)) continue;
      this.playersRoot.remove(node.root);
      const map = node.tag.material.map;
      node.tag.material.dispose();
      map?.dispose();
      disposeObject3D(node.body);
      this.playerNodes.delete(id);
    }
    for (const rider of riders) {
      let node = this.playerNodes.get(rider.id);
      const shirt = PLAYER_SHIRTS[rider.slot % PLAYER_SHIRTS.length];
      if (!node) {
        const body = playerFigure(rider);
        const tag = nameTagSprite(rider.name);
        const root = new THREE.Group();
        root.add(body, tag);
        this.playersRoot.add(root);
        node = { root, body, tag, name: rider.name, shirt };
        this.playerNodes.set(rider.id, node);
      } else if (node.name !== rider.name) {
        const map = node.tag.material.map;
        node.tag.material.map = nameTagTexture(rider.name);
        node.tag.material.needsUpdate = true;
        map?.dispose();
        node.tag.userData.name = rider.name;
        node.name = rider.name;
      }
    }
  }

  /** The name signs on the stations: lettering on both sides of the roof ridge. */
  private setSigns(coasters: Coaster[]): void {
    const key = coasters.map((c) => `${c.id}:${c.name}:${c.station}:${c.dir}:${c.pieces.length > 0 ? 1 : 0}:${coasterPaint(c).rail}`).join("|");
    if (key === this.signKey) return;
    this.signKey = key;
    for (const mat of this.signMaterials.splice(0)) {
      mat.map?.dispose();
      mat.dispose();
    }
    for (const child of [...this.signs.children]) {
      this.signs.remove(child);
      child.traverse((object) => (object as THREE.Mesh).geometry?.dispose());
    }
    const L = STATION_LEN * PARK_TILE;
    for (const coaster of coasters) {
      if (coasterLayout(coaster).tiles.length < STATION_LEN) continue;
      const first = trackPath(coaster).points[0];
      if (!first) continue;
      const material = new THREE.MeshBasicMaterial({ map: signTexture(coaster.name, paintHex(coaster).rail), color: 0xeeeae2 });
      this.signMaterials.push(material);
      const holder = new THREE.Group();
      holder.position.set(first.x, 0, first.z);
      holder.rotation.y = Math.atan2(first.t[0], first.t[2]);
      for (const side of [1, -1]) {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W - 0.3, SIGN_H - 0.14), material);
        plane.position.set(side * 0.07, SIGN_Y, L / 2);
        plane.rotation.y = (side * Math.PI) / 2;
        holder.add(plane);
      }
      this.signs.add(holder);
    }
  }

  /** Rebuild tracks when they change; keep trains running where the track stayed the same. */
  setCoasters(coasters: Coaster[], grid: Uint8Array): void {
    this.grid = grid;
    // 0.138: posts step around whatever stands below the track, so a stand or bench built under it
    // (or removed again) re-plans them — the ground layout is part of the key.
    let ground = 2166136261;
    for (let i = 0; i < grid.length; i += 1) ground = Math.imul(ground ^ grid[i], 16777619);
    const key = (ground >>> 0) + "#" + coasters.map((c) => `${c.id}:${c.kind ?? "c"}:${c.station}:${c.dir}:${c.pieces.join("")}:${(c.queue ?? []).join(".")}:${coasterPaint(c).rail}.${coasterPaint(c).support}`).join("|");
    if (key !== this.trackKey) {
      this.trackKey = key;
      this.track.geometry.dispose();
      this.track.geometry = this.buildTracks(coasters, grid);
    }
    this.setSigns(coasters);
    const seen = new Set<number>();
    for (const coaster of coasters) {
      seen.add(coaster.id);
      const kind: CoasterKind = isRafting(coaster) ? "rafting" : "coaster";
      const k = `${kind}:${coaster.station}:${coaster.dir}:${coaster.pieces.join("")}`;
      let train = this.trains.get(coaster.id);
      if (!train || train.key !== k) {
        const path = trackPath(coaster);
        const cars = coasterCars(coaster);
        const splashes = kind === "rafting" ? splashSpots(coaster, path) : [];
        train = { key: k, path, run: simulate(path), state: coaster.state, s: stopFor(cars), dwell: 1, speed: 0, color: paintHex(coaster).train, riders: false, cars, stop: stopFor(cars), kind, splashes, spin: 0, splashCd: 0 };
        this.trains.set(coaster.id, train);
      }
      train.color = paintHex(coaster).train;
      const cars = coasterCars(coaster);
      if (cars !== train.cars) {
        const wasStopped = Math.abs(train.s - train.stop) < 0.02;
        train.cars = cars;
        train.stop = stopFor(cars);
        if (wasStopped) train.s = train.stop;
      }
      if (train.state !== coaster.state && coaster.state !== "closed" && train.state === "closed") {
        // Leaving the station for a test run or opening: start right away.
        train.dwell = 0.6;
      }
      train.state = coaster.state;
      train.riders = coaster.state === "open";
    }
    for (const id of [...this.trains.keys()]) if (!seen.has(id)) this.trains.delete(id);
  }

  private buildTracks(coasters: Coaster[], grid: Uint8Array): THREE.BufferGeometry {
    const b = new MeshBuilder();
    const wPos: number[] = [];
    const wUv: number[] = [];
    const wSlope: number[] = [];
    const wIdx: number[] = [];
    this.posts = [];
    this.stations = [];
    const c = new THREE.Vector3();
    const s = new THREE.Vector3();
    const u = new THREE.Vector3();
    const t = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0);
    for (const coaster of coasters) {
      const hex = paintHex(coaster);
      const colors = { rail: hex.rail, spine: hex.spine, roof: hex.rail };
      const SUPPORT = hex.support;
      const path = trackPath(coaster);
      const pts = path.points;
      const rafting = isRafting(coaster);
      if (rafting) {
        // 0.174: U-shaped Wasserrafting water channel (stone/slate floor & angled walls + timber/steel rim + animated water ribbon).
        const floorRing: Ring[] = [];
        const wallL: Ring[] = [];
        const wallR: Ring[] = [];
        const rimL: Ring[] = [];
        const rimR: Ring[] = [];
        const wBase = wPos.length / 3;
        for (let pi = 0; pi < pts.length; pi += 1) {
          const p = pts[pi];
          t.set(...p.t);
          u.set(...p.up);
          s.crossVectors(u, t).normalize();
          const base = new THREE.Vector3(p.x, p.y, p.z);
          floorRing.push({ c: base.clone().addScaledVector(u, -0.12), s: s.clone(), u: u.clone() });
          wallL.push({ c: base.clone().addScaledVector(s, -0.78).addScaledVector(u, 0.16), s: s.clone(), u: u.clone() });
          wallR.push({ c: base.clone().addScaledVector(s, 0.78).addScaledVector(u, 0.16), s: s.clone(), u: u.clone() });
          rimL.push({ c: base.clone().addScaledVector(s, -0.82).addScaledVector(u, 0.44), s: s.clone(), u: u.clone() });
          rimR.push({ c: base.clone().addScaledVector(s, 0.82).addScaledVector(u, 0.44), s: s.clone(), u: u.clone() });
          // Flowing water surface strip inside the trough
          const slope = Math.max(0, -p.t[1]);
          const wl = base.clone().addScaledVector(s, -0.68).addScaledVector(u, 0.11);
          const wr = base.clone().addScaledVector(s, 0.68).addScaledVector(u, 0.11);
          wPos.push(wl.x, wl.y, wl.z, wr.x, wr.y, wr.z);
          wUv.push(0, p.s, 1, p.s);
          wSlope.push(slope, slope);
          if (pi > 0) {
            const i0 = wBase + (pi - 1) * 2;
            const i1 = wBase + pi * 2;
            wIdx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
          }
        }
        if (path.closed && pts.length > 2) {
          const i0 = wBase + (pts.length - 1) * 2;
          const i1 = wBase;
          wIdx.push(i0, i0 + 1, i1, i0 + 1, i1 + 1, i1);
        }
        b.tube(floorRing, 0.76, 0.09, 0xcdbda6, path.closed);
        b.tube(wallL, 0.09, 0.28, colors.spine, path.closed);
        b.tube(wallR, 0.09, 0.28, colors.spine, path.closed);
        b.tube(rimL, 0.11, 0.055, colors.rail, path.closed);
        b.tube(rimR, 0.11, 0.055, colors.rail, path.closed);
      } else {
        steelTrack(b, path, colors.rail, colors.spine, colors.spine);
      }

      // Chain lift: a dark trough and repeating links between the rails (straight and curved lifts).
      for (const run of liftRuns(pts)) {
        b.tube(beside(run.map(ringAt), 0, rafting ? -0.02 : 0.03), 0.05, 0.03, 0x3f343d, false);
        let nextLink = run[0].s;
        for (const p of run) {
          if (p.s < nextLink) continue;
          nextLink = p.s + 0.16;
          const ring = ringAt(p);
          t.crossVectors(ring.s, ring.u);
          c.copy(ring.c).addScaledVector(ring.u, rafting ? 0.02 : 0.06);
          b.orientedBox(c, ring.s, ring.u, t, rafting ? 0.38 : 0.07, 0.025, rafting ? 0.075 : 0.055, 0x5b4c58);
        }
        // Lift drive motor at the crest, catwalk with a handrail beside the chain.
        const top = ringAt(run[run.length - 1]);
        t.crossVectors(top.s, top.u);
        c.copy(top.c).addScaledVector(top.u, rafting ? -0.22 : -0.3);
        b.orientedBox(c, top.s, top.u, t, 0.24, 0.13, 0.24, 0x5b4c58);
        if (!rafting) {
          const rings = run.map(ringAt);
          b.tube(beside(rings, 0.58, -0.06), 0.16, 0.02, 0x9a5f3a, false);
          b.pipe(beside(rings, 0.74, 0.42), 0.022, 0xf5b83a, false, 5);
          b.pipe(beside(rings, 0.74, 0.18), 0.016, 0x5b4c58, false, 5);
          let nextWalk = run[0].s;
          for (let k = 0; k < run.length; k += 1) {
            if (run[k].s < nextWalk) continue;
            nextWalk = run[k].s + 0.9;
            const ring = rings[k];
            const at = (x: number, y: number) => ring.c.clone().addScaledVector(ring.s, x).addScaledVector(ring.u, y);
            b.rod(at(0.74, -0.06), at(0.74, 0.42), 0.02, 0x5b4c58, 5);
            // Bracket from the spine out to the walkway.
            b.rod(at(0, SPINE_Y), at(0.6, -0.08), 0.025, colors.spine, 5);
          }
        }
      }
      // Cradle ribs (rafting) and support columns by arc length.
      let nextTie = 0;
      let nextPost = 0.9;
      // Tall columns beside each other are braced like a trestle
      let neighbour: { x: number; z: number; top: number } | null = null;
      for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i];
        t.set(...p.t);
        u.set(...p.up);
        s.crossVectors(u, t).normalize();
        if (rafting && p.s >= nextTie) {
          nextTie = p.s + 0.95;
          // Outer structural timber/steel cradle rib under the water trough
          c.set(p.x, p.y, p.z).addScaledVector(u, -0.21);
          b.orientedBox(c, s, u, t, 0.92, 0.055, 0.08, 0x7a4a30);
        }
        // The climbing and falling strands of a loop pass over each other: no column between them.
        const inLoop = coaster.pieces[p.piece] === "loop" && Math.abs(p.t[1]) > 0.12;
        if (p.s >= nextPost && !p.station && !inLoop) {
          // Upright track only (not upside down in a loop). Posts stand on grass, never in a
          // habitat, on a path or on a building; they step aside if the tile under the rail is taken.
          const tx = Math.floor((p.x + HALF) / PARK_TILE);
          const tz = Math.floor((p.z + HALF) / PARK_TILE);
          const tile = tz * PARK_SIZE + tx;
          const foot = tx >= 0 && tz >= 0 && tx < PARK_SIZE && tz < PARK_SIZE ? findSupportFoot(grid, tile) : null;
          if (u.y > 0.75 && foot !== null) {
            const top = p.y - (rafting ? 0.24 : POST_TOP);
            nextPost = p.s + (top > 11 ? 3 : 1.7);
            if (top > 0.05) {
              const at = parkXY(foot);
              const fx = foot === tile ? p.x : (at.x + 0.5) * PARK_TILE - HALF;
              const fz = foot === tile ? p.z : (at.y + 0.5) * PARK_TILE - HALF;
              this.posts.push({ x: fx, z: fz, top });
              const X0 = new THREE.Vector3(1, 0, 0);
              const Z0 = new THREE.Vector3(0, 0, 1);
              // Round steel column, stouter and tapered the taller it is, on a flanged concrete footing.
              const thick = 0.07 + Math.min(0.06, top * 0.008) + Math.min(0.1, Math.max(0, top - 9) * 0.007);
              b.rod(new THREE.Vector3(fx, 0.08, fz), new THREE.Vector3(fx, top, fz), thick, SUPPORT, 8, 0.065);
              c.set(fx, 0.04, fz);
              b.orientedBox(c, X0, Y, Z0, 0.22, 0.06, 0.22, 0xd8cab2);
              c.set(fx, 0.12, fz);
              b.orientedBox(c, X0, Y, Z0, 0.14, 0.03, 0.14, 0x5b4c58);
              const near = neighbour && Math.min(neighbour.top, top) > 9 && Math.hypot(neighbour.x - fx, neighbour.z - fz) < 5.5 ? neighbour : null;
              if (near) {
                const high = Math.min(near.top, top) - 0.6;
                const steps = Math.max(1, Math.round(high / 6));
                for (let k = 0; k < steps; k += 1) {
                  const [y0, y1] = [1.2 + ((high - 1.2) * k) / steps, 1.2 + ((high - 1.2) * (k + 1)) / steps];
                  b.rod(new THREE.Vector3(near.x, k % 2 ? y1 : y0, near.z), new THREE.Vector3(fx, k % 2 ? y0 : y1, fz), 0.05, SUPPORT, 6);
                  b.rod(new THREE.Vector3(near.x, y1, near.z), new THREE.Vector3(fx, y1, fz), 0.05, SUPPORT, 6);
                }
              }
              neighbour = { x: fx, z: fz, top };
              if (foot !== tile) {
                // Short arm from the offset post to the rail, so the span is visible.
                b.rod(new THREE.Vector3(fx, top - 0.03, fz), new THREE.Vector3(p.x, top, p.z), 0.055, SUPPORT, 8);
              }
            }
          }
        }
      }
      // Loops are held by two small A-frames at the ring's widest points (front and back), standing
      // outside the ring and beside the rails, never in the opening. Feet stand only on grass (same rule
      // as regular posts): the intended spot if it is grass, else a neighbour within one tile. If a foot
      // cannot find grass the piece is refused in coasterLayout (coaster_support); for an old save we
      // skip the A-frames rather than plant a leg on illegal ground.
      const loops = new Set<number>();
      coaster.pieces.forEach((piece, index) => piece === "loop" && loops.add(index));
      for (const index of loops) {
        const own = pts.filter((p) => p.piece === index);
        if (own.length < 4) continue;
        const feet = loopSupportFeet(grid, coaster, index);
        if (!feet || feet.length < 4) continue;
        const frames = loopFrames(own);
        if (frames.length < 2) continue;
        frames.forEach((frame, fi) => {
          t.set(frame.t.x, 0, frame.t.z);
          s.set(frame.s.x, 0, frame.s.z);
          const sn = s.clone().negate(); // (−s, Y, t) is right-handed
          const bx = frame.base.x;
          const bz = frame.base.z;
          const beamY = frame.edge.y;
          for (let k = 0; k < 2; k += 1) {
            const planted = feet[fi * 2 + k];
            const sign = k === 0 ? -1 : 1;
            const foot = new THREE.Vector3(planted.x, 0, planted.z);
            const head = new THREE.Vector3(bx, beamY, bz).addScaledVector(s, sign * LOOP_FRAME_HEAD);
            b.rod(foot.clone().setY(0.08), head, 0.085, SUPPORT, 8, 0.065);
            // 0.151: Concrete footing + steel anchor collar under each loop A-frame leg.
            c.copy(foot).setY(0.04);
            b.orientedBox(c, sn, Y, t, 0.24, 0.06, 0.24, 0xd8cab2);
            c.copy(foot).setY(0.12);
            b.orientedBox(c, sn, Y, t, 0.15, 0.04, 0.15, 0x5b4c58);
          }
          // Cross beam between the two legs, and a short arm back to the ring's rail line.
          const beam = (side: number) => new THREE.Vector3(bx, beamY, bz).addScaledVector(s, side * (LOOP_FRAME_HEAD + 0.08));
          b.rod(beam(-1), beam(1), 0.065, SUPPORT, 8);
          c.set(bx, beamY, bz);
          b.rod(c, new THREE.Vector3(frame.edge.x + t.x * frame.out * -SPINE_Y, beamY, frame.edge.z + t.z * frame.out * -SPINE_Y), 0.065, SUPPORT, 8);
        });
      }
      // Queue line: sandy floor, wooden fence along the open sides, a sign at the entrance.
      const line = coaster.queue ?? [];
      if (line.length > 0) {
        const own = new Set(line);
        const st = new Set(coasterLayout(coaster).tiles.map((entry) => entry.tile));
        const X = new THREE.Vector3(1, 0, 0);
        const Z = new THREE.Vector3(0, 0, 1);
        line.forEach((tile, index) => {
          const tx = tile % PARK_SIZE;
          const ty = Math.floor(tile / PARK_SIZE);
          const cx = (tx + 0.5) * PARK_TILE - HALF;
          const cz = (ty + 0.5) * PARK_TILE - HALF;
          c.set(cx, 0.03, cz);
          b.orientedBox(c, X, Y, Z, PARK_TILE * 0.5, 0.03, PARK_TILE * 0.5, 0xe9c98f);
          for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
            const nx = tx + dx;
            const ny = ty + dz;
            if (nx < 0 || ny < 0 || nx >= PARK_SIZE || ny >= PARK_SIZE) continue;
            const next = ny * PARK_SIZE + nx;
            // Open towards the line itself, the station, and the path the line starts from.
            if (own.has(next) || st.has(next) || (index === line.length - 1 && walkable(grid[next]))) continue;
            const horizontal = dz !== 0;
            const ex = cx + dx * PARK_TILE * 0.48;
            const ez = cz + dz * PARK_TILE * 0.48;
            // Railing: white rails with a wooden handrail, plum posts every half tile.
            const half = PARK_TILE * 0.5;
            const rail = (y: number, thick: number, color: number) => {
              c.set(ex, y, ez);
              if (horizontal) b.orientedBox(c, X, Y, Z, half, thick, 0.035, color);
              else b.orientedBox(c, X, Y, Z, 0.035, thick, half, color);
            };
            rail(0.64, 0.035, 0x9a5f3a);
            rail(0.42, 0.025, 0xfaf6ee);
            rail(0.22, 0.025, 0xfaf6ee);
            for (const side of [-1, 0, 1]) {
              c.set(ex + (horizontal ? side * half * 0.98 : 0), 0.33, ez + (horizontal ? 0 : side * half * 0.98));
              b.orientedBox(c, X, Y, Z, 0.05, 0.34, 0.05, 0x5b4c58);
            }
          }
        });
        // Entrance: arch in the colours of the ride.
        const tail = line[line.length - 1];
        const tx = tail % PARK_SIZE;
        const ty = Math.floor(tail / PARK_SIZE);
        const open = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).find(([dx, dz]) => walkable(grid[(ty + dz) * PARK_SIZE + tx + dx]) && !own.has((ty + dz) * PARK_SIZE + tx + dx));
        if (open) {
          const px = (tx + 0.5 + open[0] * 0.5) * PARK_TILE - HALF;
          const pz = (ty + 0.5 + open[1] * 0.5) * PARK_TILE - HALF;
          this.m.makeRotationY(Math.atan2(open[0], open[1]));
          this.m.setPosition(px, 0, pz);
          b.add(rideGateGeometry(), this.m, colors.roof);
        }
      }
      // Station building.
      const layout = coasterLayout(coaster);
      if (layout.tiles.length >= STATION_LEN) {
        const first = pts[0];
        this.m.makeRotationY(Math.atan2(first.t[0], first.t[2]));
        this.m.setPosition(first.x, 0, first.z);
        b.add(stationGeometry(), this.m, colors.roof);
        b.add(signFrameGeometry(), this.m, 0xffffff);
        this.stations.push({ x: first.x, z: first.z, fx: first.t[0], fz: first.t[2], length: STATION_LEN * PARK_TILE });
      }
    }
    // 0.174: Upload merged Wasserrafting animated water ribbon geometry
    this.raftWater.geometry.dispose();
    if (wPos.length > 0) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute("position", new THREE.Float32BufferAttribute(wPos, 3));
      wg.setAttribute("uv", new THREE.Float32BufferAttribute(wUv, 2));
      wg.setAttribute("aSlope", new THREE.Float32BufferAttribute(wSlope, 1));
      wg.setIndex(wIdx);
      wg.computeVertexNormals();
      this.raftWater.geometry = wg;
      this.raftWater.visible = true;
    } else {
      this.raftWater.geometry = new THREE.BufferGeometry();
      this.raftWater.visible = false;
    }
    return b.build();
  }

  /** 0.171: Use the exact same seated Quaternius visitor models inside coaster cars as outside on the paths. */
  setRiderGeometries(geometries: THREE.BufferGeometry[]): void {
    const valid = geometries.filter(Boolean);
    if (valid.length === 0 || this.externalRiderMeshes.length > 0) return;
    const cap = Math.max(32, Math.ceil((CAR_CAP * 4) / valid.length) + 16);
    for (const geo of valid) {
      const mesh = new THREE.InstancedMesh(geo, this.matRef, cap);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.scene.add(mesh);
      this.externalRiderMeshes.push(mesh);
    }
    for (const legacy of this.riders) {
      legacy.count = 0;
      legacy.visible = false;
    }
  }

  /** Station placements for warm night lighting in ParkNightLights. */
  stationSpots(): { x: number; z: number; fx: number; fz: number; length: number }[] {
    return this.stations;
  }

  /** Set night intensity (0..1) for soft front car headlights. */
  setNight(night: number): void {
    this.nightLevel = Math.max(0, Math.min(1, (night - 0.08) / 0.5));
    this.headlightMat.opacity = this.nightLevel * 0.85;
    this.headlights.visible = this.nightLevel > 0.02;
  }

  /** Advance the trains and place cars and riders. */
  update(dt: number): void {
    const docks = this.step(dt);
    for (const id of docks) this.onDock?.(id);
    this.paintTrains();
  }

  /**
   * Advance motion by dt without painting. Returns open-ride ids that just docked
   * (for multiplayer-locked crowd boarding).
   */
  step(dt: number): number[] {
    this.raftWaterMat.uniforms.uTime.value += dt;
    this.stepSplashes(dt);
    const docks: number[] = [];
    for (const [id, train] of this.trains) {
      const path = train.path;
      if (!path.closed || path.points.length < 2) continue;
      const running = train.state !== "closed" && train.run.ok;
      const hold = (): number => (train.state === "open" ? (this.seats ? 6.5 : 2.4) : 1.2);
      if (running) {
        if (train.dwell > 0) {
          train.dwell -= dt;
          train.speed = 0;
        } else {
          const at = pointAt(path, train.s);
          const v = train.run.speed[at.i] ?? 2;
          train.speed = v;
          const before = train.s;
          train.s += v * dt;
          if (train.kind === "rafting") {
            train.spin += dt * (0.45 + v * 0.22);
            if (train.splashCd > 0) train.splashCd -= dt;
            for (const spot of train.splashes) {
              if (before < spot && train.s >= spot) {
                this.spawnSplash(path, spot, v);
                if (train.splashCd <= 0) {
                  train.splashCd = 0.7;
                  this.onSplash?.();
                }
              }
            }
          }
          let docked = false;
          if (before < train.stop && train.s >= train.stop) {
            train.s = train.stop;
            docked = true;
          }
          if (train.s >= path.length) {
            train.s -= path.length;
            if (train.s >= train.stop) {
              train.s = train.stop;
              docked = true;
            }
          }
          if (docked) {
            train.dwell = hold();
            if (train.state === "open") docks.push(id);
          }
        }
      } else {
        train.s = train.stop;
        train.speed = 0;
      }
    }
    return docks;
  }

  /** Place cars/riders from the current train poses. */
  paintTrains(): void {
    let n = 0;
    let rn = 0;
    let hl = 0;
    const useExt = this.externalRiderMeshes.length > 0;
    const r = [0, 0, 0, 0];
    const extCounts = useExt ? this.externalRiderMeshes.map(() => 0) : null;
    for (const [id, train] of this.trains) {
      const path = train.path;
      if (!path.closed || path.points.length < 2) continue;
      const seated = train.riders ? this.seats?.(id) ?? train.cars * 4 : 0;
      const isRaft = train.kind === "rafting";
      const gap = isRaft ? 1.55 : CAR_GAP;
      for (let k = 0; k < train.cars && (isRaft ? rn < CAR_CAP : n < CAR_CAP); k += 1) {
        this.carMatrix(path, train.s - k * gap - 0.5, this.m);
        if (isRaft) {
          this.spinMat.makeRotationY(train.spin + k * 1.7);
          this.m.multiply(this.spinMat);
          this.rafts.setMatrixAt(rn, this.m);
          this.rafts.setColorAt(rn, this.color.setHex(train.color));
          rn += 1;
        } else {
          this.cars.setMatrixAt(n, this.m);
          this.cars.setColorAt(n, this.color.setHex(train.color));
          n += 1;
        }
        if (k === 0 && hl + 2 <= 48 * 2) {
          const e = this.m.elements;
          for (const side of [-0.24, 0.24]) {
            const lx = side, ly = 0.28, lz = 0.62;
            const o = hl * 3;
            this.headlightPos[o] = e[0] * lx + e[4] * ly + e[8] * lz + e[12];
            this.headlightPos[o + 1] = e[1] * lx + e[5] * ly + e[9] * lz + e[13];
            this.headlightPos[o + 2] = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
            hl += 1;
          }
        }
        const here = Math.min(4, Math.max(0, seated - k * 4));
        if (here > 0 && !(k === 0 && id === this.riding)) {
          if (useExt && extCounts) {
            const countLooks = this.externalRiderMeshes.length;
            for (let s = 0; s < here; s += 1) {
              const [sx, sz] = (isRaft ? RAFT_SEAT_LOCAL : SEAT_LOCAL)[s]!;
              const lookIdx = Math.abs(id * 7 + k * 5 + s) % countLooks;
              const mesh = this.externalRiderMeshes[lookIdx]!;
              const idx = extCounts[lookIdx]!;
              if (idx >= mesh.instanceMatrix.count) continue;
              // Feet tucked inside car hull (y = 0.18), hips rest directly on seat cushion (y = 0.43)
              this.riderPosVec.set(sx, 0.18, sz + 0.04);
              this.riderLocalMat.compose(this.riderPosVec, this.riderQuat, this.riderScaleVec);
              this.riderSeatMat.multiplyMatrices(this.m, this.riderLocalMat);
              mesh.setMatrixAt(idx, this.riderSeatMat);
              mesh.setColorAt(idx, this.color.setHex(0xffffff));
              extCounts[lookIdx] = idx + 1;
            }
          } else {
            const mesh = this.riders[here - 1]!;
            mesh.setMatrixAt(r[here - 1], this.m);
            mesh.setColorAt(r[here - 1], this.color.setHex(0xffffff));
            r[here - 1] += 1;
          }
        }
      }
    }
    this.cars.count = n;
    this.cars.visible = n > 0;
    uploadUsed(this.cars.instanceMatrix, this.cars.count);
    if (this.cars.instanceColor) uploadUsed(this.cars.instanceColor, this.cars.count);
    this.rafts.count = rn;
    this.rafts.visible = rn > 0;
    uploadUsed(this.rafts.instanceMatrix, this.rafts.count);
    if (this.rafts.instanceColor) uploadUsed(this.rafts.instanceColor, this.rafts.count);
    if (useExt && extCounts) {
      for (let i = 0; i < this.externalRiderMeshes.length; i += 1) {
        const mesh = this.externalRiderMeshes[i]!;
        const c = extCounts[i]!;
        mesh.count = c;
        mesh.visible = c > 0;
        if (c > 0) {
          uploadUsed(mesh.instanceMatrix, mesh.count);
          if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
        }
      }
    } else {
      this.riders.forEach((mesh, k) => {
        mesh.count = r[k];
        mesh.visible = r[k] > 0;
        if (r[k] > 0) {
          uploadUsed(mesh.instanceMatrix, mesh.count);
          if (mesh.instanceColor) uploadUsed(mesh.instanceColor, mesh.count);
        }
      });
    }
    const hlAttr = this.headlights.geometry.getAttribute("position") as THREE.BufferAttribute;
    hlAttr.needsUpdate = true;
    this.headlights.geometry.setDrawRange(0, hl);
    this.placePlayerRiders();
  }

  /** 0.174: Burst of 3D water spray plumes on both sides when a Wasserrafting boat splashes down after a drop. */
  private spawnSplash(path: TrackPath, s: number, speed: number): void {
    const at = pointAt(path, s);
    const z = CAR_Z.set(at.t[0], at.t[1], at.t[2]).normalize();
    const y = CAR_Y.set(at.up[0], at.up[1], at.up[2]).normalize();
    const x = CAR_X.crossVectors(y, z).normalize();
    const power = Math.min(1.5, Math.max(0.75, speed / 4.2));
    for (let i = 0; i < 18; i += 1) {
      if (this.droplets.length >= 140) this.droplets.shift();
      const side = i % 2 === 0 ? 1 : -1;
      const spread = (Math.random() - 0.5) * 0.7;
      const outV = (1.35 + Math.random() * 1.35) * power * side;
      const upV = (2.6 + Math.random() * 1.9) * power;
      const fwdV = (0.4 + Math.random() * 1.1) * power;
      this.droplets.push({
        x: at.x + x.x * side * 0.55 + z.x * spread,
        y: at.y + 0.25,
        z: at.z + x.z * side * 0.55 + z.z * spread,
        vx: x.x * outV + z.x * fwdV,
        vy: upV,
        vz: x.z * outV + z.z * fwdV,
        age: 0,
        life: 0.55 + Math.random() * 0.35,
        size: 0.85 + Math.random() * 0.9,
      });
    }
  }

  private stepSplashes(dt: number): void {
    if (this.droplets.length === 0) {
      if (this.splashMesh.visible) {
        this.splashMesh.count = 0;
        this.splashMesh.visible = false;
      }
      return;
    }
    let alive = 0;
    const g = 9.2;
    for (let i = 0; i < this.droplets.length; i += 1) {
      const d = this.droplets[i];
      d.age += dt;
      if (d.age >= d.life) continue;
      d.vy -= g * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      if (d.y < 0.05) continue;
      const k = 1 - d.age / d.life;
      const sc = d.size * (0.45 + 0.9 * Math.sin(k * Math.PI));
      this.m.makeScale(sc, sc * 1.15, sc);
      this.m.setPosition(d.x, d.y, d.z);
      this.splashMesh.setMatrixAt(alive, this.m);
      this.droplets[alive] = d;
      alive += 1;
    }
    this.droplets.length = alive;
    this.splashMesh.count = alive;
    this.splashMesh.visible = alive > 0;
    if (alive > 0) uploadUsed(this.splashMesh.instanceMatrix, this.splashMesh.count);
  }

    private carMatrix(path: TrackPath, s: number, out: THREE.Matrix4): void {
    const at = pointAt(path, s);
    // 0.138: scratch vectors (this ran per car per frame with three new vectors each time).
    const z = CAR_Z.set(at.t[0], at.t[1], at.t[2]);
    const y = CAR_Y.set(at.up[0], at.up[1], at.up[2]);
    const x = CAR_X.crossVectors(y, z).normalize();
    y.crossVectors(z, x).normalize();
    out.makeBasis(x, y, z);
    out.setPosition(at.x + y.x * 0.08, at.y + y.y * 0.08, at.z + y.z * 0.08);
  }

  /** Place coop player figures + nametags in their seats. */
  private placePlayerRiders(): void {
    for (const rider of this.playerRiders) {
      const node = this.playerNodes.get(rider.id);
      const train = this.trains.get(rider.coasterId);
      if (!node || !train || !train.path.closed) {
        if (node) node.root.visible = false;
        continue;
      }
      const maxSeats = Math.max(1, train.cars * 4);
      const seat = ((rider.seat % maxSeats) + maxSeats) % maxSeats;
      if (!this.seatMatrix(train, seat, this.seatBasis)) {
        node.root.visible = false;
        continue;
      }
      node.root.visible = true;
      node.root.matrixAutoUpdate = false;
      node.root.matrix.copy(this.seatBasis);
      const hide = !!rider.hideBody;
      node.body.visible = !hide;
      node.tag.visible = !hide;
    }
  }

  /** For the on-ride photo: put the hidden bodies back in their seats. Returns the way back. */
  showRiddenSeat(): () => void {
    const hidden = this.playerRiders.flatMap((rider) => (rider.hideBody ? [this.playerNodes.get(rider.id)?.body] : [])).filter((body) => body && !body.visible);
    for (const body of hidden) body!.visible = true;
    return () => { for (const body of hidden) body!.visible = false; };
  }

  /** World matrix of a seat (car orientation at the seat's arc). */
  private seatMatrix(train: Train, seat: number, out: THREE.Matrix4): boolean {
    const car = Math.floor(seat / 4);
    const local = seat % 4;
    const [lx, lz] = SEAT_LOCAL[local] ?? SEAT_LOCAL[0];
    const arc = train.s - car * CAR_GAP - 0.5;
    this.carMatrix(train.path, arc, out);
    this.seatX.setFromMatrixColumn(out, 0);
    this.seatY.setFromMatrixColumn(out, 1);
    this.seatZ.setFromMatrixColumn(out, 2);
    this.seatPos.setFromMatrixPosition(out);
    this.seatPos.addScaledVector(this.seatX, lx).addScaledVector(this.seatZ, lz);
    out.setPosition(this.seatPos);
    return true;
  }

  /**
   * Seat camera pose for Mitfahren. Seat 0 matches the classic front-left view; other seats sit
   * beside/behind in the same car layout.
   */
  pose(id: number, seat = 0): RidePose | null {
    const train = this.trains.get(id);
    if (!train || !train.path.closed) return null;
    const maxSeats = Math.max(1, train.cars * 4);
    const index = ((seat % maxSeats) + maxSeats) % maxSeats;
    if (!this.seatMatrix(train, index, this.seatBasis)) return null;
    this.seatX.setFromMatrixColumn(this.seatBasis, 0);
    this.seatY.setFromMatrixColumn(this.seatBasis, 1);
    this.seatZ.setFromMatrixColumn(this.seatBasis, 2);
    this.seatPos.setFromMatrixPosition(this.seatBasis);
    const ahead = pointAt(train.path, train.s - Math.floor(index / 4) * CAR_GAP + 0.9);
    const forward = this.seatZ.clone().multiplyScalar(0.55).add(new THREE.Vector3(...ahead.t).multiplyScalar(0.45)).normalize();
    const position = this.seatPos.clone().addScaledVector(this.seatY, 0.86).addScaledVector(forward, 0.08);
    return { position, forward, up: this.seatY.clone(), kmh: Math.round(train.speed * UNIT_M * 3.6) };
  }

  /** A point on the centre line, `ds` along the arc from the train's lead position (negative = behind). */
  frame(id: number, ds: number): { position: THREE.Vector3; forward: THREE.Vector3; up: THREE.Vector3 } | null {
    const train = this.trains.get(id);
    if (!train || !train.path.closed) return null;
    const at = pointAt(train.path, train.s + ds);
    return { position: new THREE.Vector3(at.x, at.y, at.z), forward: new THREE.Vector3(...at.t), up: new THREE.Vector3(...at.up) };
  }

  /** Moves `at` away from the nearest rail point until it is at least `min` away (two passes). */
  keepClear(id: number, at: THREE.Vector3, min: number): THREE.Vector3 {
    const train = this.trains.get(id);
    if (!train) return at;
    for (let pass = 0; pass < 2; pass += 1) {
      let best = Infinity;
      let bx = 0;
      let by = 0;
      let bz = 0;
      for (const point of train.path.points) {
        const d = Math.hypot(point.x - at.x, point.y - at.y, point.z - at.z);
        if (d < best) {
          best = d;
          bx = point.x;
          by = point.y;
          bz = point.z;
        }
      }
      if (best >= min) break;
      const away = new THREE.Vector3(at.x - bx, at.y - by, at.z - bz);
      if (away.lengthSq() < 1e-6) away.set(0, 1, 0);
      at.copy(new THREE.Vector3(bx, by, bz)).addScaledVector(away.normalize(), min);
    }
    return at;
  }

  /** Highest rail point of a ridden coaster (the helicopter camera stays above it). */
  topY(id: number): number {
    const train = this.trains.get(id);
    if (!train) return 0;
    let top = 0;
    for (const point of train.path.points) top = Math.max(top, point.y);
    return top;
  }

  /** Distance from a point to the nearest rail point and to the nearest support post (camera tests). */
  clearance(id: number, at: THREE.Vector3): { track: number; post: number } {
    const train = this.trains.get(id);
    let track = Infinity;
    let post = Infinity;
    if (train) {
      for (const point of train.path.points) track = Math.min(track, Math.hypot(point.x - at.x, point.y - at.y, point.z - at.z));
    }
    // A post only matters below its top (a camera hovering over it is fine).
    for (const entry of this.posts) if (at.y < entry.top + 0.2) post = Math.min(post, Math.hypot(entry.x - at.x, at.z - entry.z));
    return { track, post };
  }

  /**
   * A fixed camera spot beside a calm stretch of track (the train passes it once per lap), or null when the
   * layout leaves no clear spot. Cached per track shape.
   */
  trackside(id: number): { position: THREE.Vector3 } | null {
    const train = this.trains.get(id);
    if (!train || !train.path.closed || train.path.points.length < 40) return null;
    const cached = this.tracksideCache.get(id);
    if (cached && cached.path === train.path) return cached.spot;
    const path = train.path;
    const pts = path.points;
    let best: { position: THREE.Vector3; score: number } | null = null;
    for (let k = 0; k < 24; k += 1) {
      const s = path.length * (0.12 + (k / 24) * 0.8);
      const here = pointAt(path, s);
      if (pts[here.i].lift || pts[here.i].station) continue;
      const before = pointAt(path, s - 2.4);
      const after = pointAt(path, s + 2.4);
      const turn = Math.acos(Math.max(-1, Math.min(1, before.t[0] * after.t[0] + before.t[1] * after.t[1] + before.t[2] * after.t[2])));
      const tangent = new THREE.Vector3(...here.t);
      const lateral = tangent.clone().cross(new THREE.Vector3(...here.up)).normalize();
      if (!(lateral.lengthSq() > 0.5)) continue;
      for (const sign of [1, -1]) {
        const position = new THREE.Vector3(here.x, 0, here.z).addScaledVector(lateral, 4.6 * sign);
        position.y = Math.max(here.y, 0) + 1.5;
        const room = this.clearance(id, position);
        if (room.track < 3.4 || room.post < 1.4) continue;
        const score = turn + Math.abs(here.y - 2) * 0.05;
        if (!best || score < best.score) best = { position, score };
      }
    }
    const spot = best ? { position: best.position } : null;
    this.tracksideCache.set(id, { path, spot });
    return spot;
  }

  running(id: number): boolean {
    const train = this.trains.get(id);
    return !!train && train.state !== "closed" && train.run.ok;
  }

  /** Train counts for tests. */
  stats(): { trains: number; cars: number; riders: number; moving: number } {
    return {
      trains: this.trains.size,
      cars: this.cars.count,
      riders: this.externalRiderMeshes.length > 0
        ? this.externalRiderMeshes.reduce((sum, mesh) => sum + mesh.count, 0)
        : this.riders.reduce((sum, mesh) => sum + mesh.count, 0),
      moving: [...this.trains.values()].filter((train) => train.speed > 0).length,
    };
  }

  /** Piece index under the front car (−1 = station), and the track height there. */
  trainPiece(id: number): { piece: number; y: number; upY: number } {
    const train = this.trains.get(id);
    if (!train || train.path.points.length === 0) return { piece: -2, y: 0, upY: 1 };
    const at = pointAt(train.path, train.s);
    return { piece: train.path.points[at.i].piece, y: at.y, upY: at.up[1] };
  }

  private readonly lastSpeed = new Map<string, number>();

  /** 0.137: sound parameters for the ridden train, or the loudest moving train near the listener. */
  soundSample(listener: THREE.Vector3, ridingId: number, viewDistance: number): RideSound | null {
    let best: RideSound | null = null;
    let bestScore = 0;
    for (const [id, train] of this.trains) {
      const path = train.path;
      if (!path.closed || path.points.length < 3) continue;
      const prev = this.lastSpeed.get(train.key) ?? train.speed;
      this.lastSpeed.set(train.key, train.speed);
      const at = pointAt(path, train.s);
      const onRide = id === ridingId;
      const dist = Math.hypot(at.x - listener.x, at.y - listener.y, at.z - listener.z) + viewDistance * 0.35;
      const near = onRide ? 1 : Math.max(0, 1 - dist / 70);
      if (near <= 0.01) continue;
      const kmh = train.speed * UNIT_M * 3.6;
      const here = path.points[at.i];
      const ahead = pointAt(path, train.s + 2);
      const dy = ahead.y - at.y;
      const drop = dy < 0 ? Math.min(1, -dy / 1.6) : 0;
      const turn = Math.abs(at.t[0] * ahead.t[2] - at.t[2] * ahead.t[0]);
      const braking = train.speed > 0.2 && prev - train.speed > 0.06 && (here?.station || prev - train.speed > 0.25);
      const sound: RideSound = { kmh, lift: Boolean(here?.lift && !here.station && train.speed > 0), braking: Boolean(braking), drop, curve: Math.min(1, turn * 3), near, onRide };
      const score = onRide ? 99 : near * (0.3 + Math.min(1, kmh / 60));
      if (train.speed <= 0 && !onRide) continue;
      if (score > bestScore) {
        bestScore = score;
        best = sound;
      }
    }
    return best;
  }

  /** Rider seat on the path (arc position and total length), for the ride mini-game; null while the train is not running. */
  riderAt(id: number): { s: number; length: number } | null {
    const train = this.trains.get(id);
    if (!train || !train.path.closed || train.path.points.length === 0) return null;
    const length = train.path.length;
    return { s: (((train.s - 0.45) % length) + length) % length, length };
  }

  /** Arc span of one piece of a train's path (null when the piece has no points). */
  pieceSpan(id: number, index: number): { s0: number; s1: number } | null {
    const train = this.trains.get(id);
    if (!train) return null;
    const own = train.path.points.filter((point) => point.piece === index);
    if (own.length === 0) return null;
    const last = own[own.length - 1];
    const next = train.path.points[train.path.points.indexOf(last) + 1];
    return { s0: own[0].s, s1: next ? next.s : train.path.length };
  }

  /** Arc position of a train (tests: the train moves). */
  trainS(id: number): number {
    return this.trains.get(id)?.s ?? -1;
  }

  /** Where the train is relative to its station stop (tests: wait until it is docked). */
  trainAt(id: number): { s: number; stop: number; dwell: number; cars: number } | null {
    const train = this.trains.get(id);
    return train ? { s: train.s, stop: train.stop, dwell: train.dwell, cars: train.cars } : null;
  }

  /** Editor: the next piece as a translucent ribbon (green fits, red blocked), marker at the open end. */
  setPreview(coaster: Pick<Coaster, "station" | "dir" | "pieces"> | null, piece: PieceKind | null, ok: boolean): void {
    this.preview.visible = false;
    this.marker.visible = false;
    (this.preview.material as THREE.MeshBasicMaterial).opacity = 0.6;
    if (!coaster) return;
    const base = trackPath(coaster);
    if (base.closed) return;
    const end = base.points[base.points.length - 1];
    if (end) {
      this.marker.visible = true;
      this.marker.position.set(end.x, end.y + 0.9, end.z);
      this.marker.lookAt(end.x + end.t[0], end.y + 0.9, end.z + end.t[2]);
    }
    if (!piece) return;
    const next = trackPath({ ...coaster, pieces: [...coaster.pieces, piece] });
    const index = coaster.pieces.length;
    const own = next.points.filter((p) => p.piece === index || (p.piece === index - 1 && p === next.points[next.points.length - 1]));
    if (coasterLayout({ ...coaster, pieces: [...coaster.pieces, piece] }).valid <= index) {
      (this.marker.material as THREE.MeshBasicMaterial).color.setHex(0xe8604c);
      return;
    }
    (this.marker.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0xffe27a : 0xe8604c);
    // Include the end point of the new piece (next piece's start or the closing point).
    const after = next.points.find((p) => p.piece > index);
    const pts = after ? [...own, after] : next.closed ? [...own, next.points[0]] : own;
    if (pts.length < 2) return;
    this.preview.geometry.dispose();
    this.preview.geometry = ghostTrack(pts, this.grid);
    const mat = this.preview.material as THREE.MeshBasicMaterial;
    mat.color.setHex(ok ? 0x7cd67c : 0xe8604c);
    mat.opacity = 0.72;
    this.preview.visible = true;
    if (after) this.marker.position.set(after.x, after.y + 0.9, after.z);
  }

  /** Ready-made layout ghost: the whole circuit as a translucent ribbon (green fits, red does not). */
  setBlueprintGhost(layout: Pick<Coaster, "station" | "dir" | "pieces"> | null, ok: boolean): void {
    this.preview.visible = false;
    this.marker.visible = false;
    if (!layout) return;
    const path = trackPath(layout);
    if (path.points.length < 2) return;
    const pts = path.closed ? [...path.points, path.points[0]] : path.points;
    this.preview.geometry.dispose();
    this.preview.geometry = ghostTrack(pts, this.grid);
    const mat = this.preview.material as THREE.MeshBasicMaterial;
    mat.color.setHex(ok ? 0x7cd67c : 0xe8604c);
    mat.opacity = 0.7;
    this.preview.visible = true;
  }

  /** Station placement preview: footprint from a tile in a direction, arrow = travel direction. */
  setStationGhost(tile: number, dir: number, ok: boolean): void {
    this.stationGhost.visible = tile >= 0;
    if (tile < 0) return;
    const x = (tile % PARK_SIZE + 0.5) * PARK_TILE - HALF;
    const z = (Math.floor(tile / PARK_SIZE) + 0.5) * PARK_TILE - HALF;
    const fx = [0, 1, 0, -1][dir];
    const fz = [-1, 0, 1, 0][dir];
    this.stationGhost.position.set(x - fx * (PARK_TILE / 2), 0.02, z - fz * (PARK_TILE / 2));
    this.stationGhost.rotation.set(0, Math.atan2(fx, fz), 0);
    (this.stationGhost.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0x7cd67c : 0xe8604c);
  }

  meshes(): number {
    return 3 + this.riders.length;
  }

  dispose(): void {
    this.setPlayerRiders([]);
    this.track.geometry.dispose();
    this.preview.geometry.dispose();
    this.scene.remove(this.track, this.cars, ...this.riders, ...this.externalRiderMeshes, this.preview, this.marker, this.stationGhost, this.signs, this.playersRoot, this.headlights);
    for (const m of this.externalRiderMeshes) m.dispose();
    this.externalRiderMeshes = [];
    this.headlights.geometry.dispose();
    this.headlightMat.dispose();
    this.signKey = "";
    for (const mat of this.signMaterials.splice(0)) {
      mat.map?.dispose();
      mat.dispose();
    }
  }
}

/** Translucent 3D track for ghosts: two rails, spine, ties and support posts (tinted by the material). */
function ghostTrack(pts: TrackPoint[], grid: Uint8Array | null = null): THREE.BufferGeometry {
  const b = new MeshBuilder();
  steelTrack(b, { points: pts, length: pts[pts.length - 1]?.s ?? 0, closed: false }, 0xffffff, 0xffffff, 0xffffff);
  for (const run of liftRuns(pts)) b.tube(beside(run.map(ringAt), 0, 0.03), 0.06, 0.04, 0xffffff, false);
  let nextPost = (pts[0]?.s ?? 0) + 0.4;
  for (const p of pts) {
    if (p.s >= nextPost && p.up[1] > 0.75 && p.y - POST_TOP > 0.05) {
      const tx = Math.floor((p.x + HALF) / PARK_TILE);
      const tz = Math.floor((p.z + HALF) / PARK_TILE);
      const tile = tz * PARK_SIZE + tx;
      const foot = grid && tx >= 0 && tz >= 0 && tx < PARK_SIZE && tz < PARK_SIZE ? findSupportFoot(grid, tile) : (tx >= 0 && tz >= 0 && tx < PARK_SIZE && tz < PARK_SIZE ? tile : null);
      // Without a grid, keep the old post under the rail; with a grid, never plant one on illegal ground.
      if (foot === null) continue;
      if (grid && findSupportFoot(grid, tile) === null) continue;
      nextPost = p.s + 1.3;
      const height = p.y - POST_TOP;
      const at = parkXY(foot);
      const fx = !grid || foot === tile ? p.x : (at.x + 0.5) * PARK_TILE - HALF;
      const fz = !grid || foot === tile ? p.z : (at.y + 0.5) * PARK_TILE - HALF;
      b.rod(new THREE.Vector3(fx, 0, fz), new THREE.Vector3(fx, height, fz), 0.08, 0xffffff, 8);
      if (grid && foot !== tile) b.rod(new THREE.Vector3(fx, height, fz), new THREE.Vector3(p.x, height, p.z), 0.055, 0xffffff, 8);
    }
  }
  return b.build();
}

function mergeSimple(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const m = new THREE.Matrix4();
  for (const g of list) {
    const geo = g.index ? g : g;
    if (!geo.getAttribute("color")) {
      const count = geo.getAttribute("position").count;
      geo.setAttribute("color", new THREE.Float32BufferAttribute(new Array(count * 3).fill(1), 3));
    }
    b.add(geo, m);
  }
  return b.build();
}

