/**
 * Baukasten für Figuren: klare, kantige Flächen mit weichem Farbverlauf (docs/STYLE.md §5).
 * Rumpf und Glieder sind Achtecke, der Kopf ist ein fester Körper aus wenigen Flächen. Alles, was aufliegt
 * (Kleidung, Haare, Hüte), fragt dieselben Flächen ab und sitzt darum bündig.
 *
 * `Profile`  Querschnitte übereinander (Rumpf, Arme, Beine, Röcke); daraus entstehen Haut, Bänder und aufgenähte Flächen.
 * `strand`   sich verjüngender Schlauch (Finger, Haarsträhnen, Brauen, Mund, Kordeln).
 * `headPoint` geformter Kopf (Kiefer, Kinn, Wangen, Augenhöhlen); Haare, Bart und Mützen liegen als Schalen darauf.
 * `Sculptor` sammelt alles, was sich gemeinsam bewegt, in ein einziges Netz.
 */
import * as THREE from "three";
import { moveShape, normalsOf } from "./fastGeometry.ts";

export interface Ring {
  y: number;
  /** Halbe Breite (x) und halbe Tiefe (z). */
  rx: number;
  rz: number;
  x?: number;
  z?: number;
  /** 2 = Ellipse, größer = kantiger. */
  e?: number;
}

/** Feinheit der Netze: 1 = Spielfigur aus der Nähe, kleiner für Leute im Hintergrund. */
let grain = 1;
export function withGrain<T>(value: number, make: () => T): T {
  const before = grain;
  grain = value;
  try {
    return make();
  } finally {
    grain = before;
  }
}
/** Sparfiguren geben ihre Teilung selbst exakt vor, damit Streifen und Rumpf dieselben Ecken treffen. */
export const EXACT = 0;
const FACETS = 8;
/** Few, large faces: fine divisions in the shapes above only say how much a part is worth. */
const fine = (count: number, least: number): number => (grain === EXACT || count <= least ? count : Math.max(least, Math.round(count * 0.42 * Math.max(0.6, grain))));

type AngleAt = number | ((y: number) => number);
const at = (value: AngleAt, y: number): number => (typeof value === "number" ? value : value(y));
const smooth = (k: number): number => k * k * (3 - 2 * k);
export const ramp = (from: number, to: number, value: number): number => smooth(Math.min(1, Math.max(0, (value - from) / (to - from))));

/** Weiche Kurve durch Stützpunkte [x, y], x aufsteigend, ohne Überschwinger. */
export function curveOf(points: readonly (readonly [number, number])[]): (x: number) => number {
  return (x) => {
    let k = 0;
    while (k < points.length - 2 && x > points[k + 1]![0]) k += 1;
    const [x0, y0] = points[k]!;
    const [x1, y1] = points[k + 1]!;
    return y0 + (y1 - y0) * ramp(x0, x1, x);
  };
}

export class Profile {
  readonly rings: Required<Ring>[];

  constructor(rings: Ring[]) {
    this.rings = rings.map((ring) => ({ x: 0, z: 0, e: 2, ...ring })).sort((a, b) => a.y - b.y);
  }

  get bottom(): number {
    return this.rings[0]!.y;
  }

  get top(): number {
    return this.rings[this.rings.length - 1]!.y;
  }

  private ring(y: number): Required<Ring> {
    const list = this.rings;
    let k = 0;
    while (k < list.length - 2 && y > list[k + 1]!.y) k += 1;
    const p1 = list[k]!;
    const p2 = list[k + 1]!;
    const t = Math.min(1, Math.max(0, (y - p1.y) / (p2.y - p1.y || 1)));
    const mix = (key: "rx" | "rz" | "x" | "z" | "e"): number => p1[key] + (p2[key] - p1[key]) * t;
    return { y, rx: Math.max(0.001, mix("rx")), rz: Math.max(0.001, mix("rz")), x: mix("x"), z: mix("z"), e: Math.max(1.6, mix("e")) };
  }

  /** Punkt auf der Fläche; Winkel 0 = vorn (+z), 90° = rechts im Bild (+x). */
  point(y: number, angle: number, off = 0): THREE.Vector3 {
    const r = this.ring(y);
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    // Between two corners of the octagon the surface is a straight line
    const step = (Math.PI * 2) / FACETS;
    const from = (Math.floor(angle / step - 0.5) + 0.5) * step;
    const corner = (a: number): [number, number] => {
      const [x, z] = [Math.sin(a), Math.cos(a)];
      const e = r.e + 0.7;
      const len = (Math.abs(x / (r.rx + off)) ** e + Math.abs(z / (r.rz + off)) ** e) ** (-1 / e);
      return [x * len, z * len];
    };
    const [ax, az] = corner(from);
    const [bx, bz] = corner(from + step);
    const [nx, nz] = [az - bz, bx - ax];
    const len = (ax * nx + az * nz) / (s * nx + c * nz);
    return new THREE.Vector3(r.x + s * len, y, r.z + c * len);
  }

  /** Geschlossene Haut mit rund auslaufenden Enden. */
  skin(options: { from?: number; to?: number; seg?: number; rows?: number; off?: number; round?: number; wave?: (y: number, angle: number) => number } = {}): THREE.BufferGeometry {
    const { from = this.bottom, to = this.top, off = 0, round = 0.4, wave } = options;
    const seg = FACETS;
    // Only bends of the profile need an edge around it; waves get a few more
    const bends = this.rings.map((ring) => ring.y).filter((y) => y > from + 0.004 && y < to - 0.004);
    const extra = wave && (options.rows ?? 10) > 20 ? Array.from({ length: 13 }, (_, i) => from + ((to - from) * (i + 1)) / 14) : [];
    const stops = [from, ...[...bends, ...extra].sort((a, b) => a - b), to];
    const levels: { y: number; k: number }[] = [];
    // Enden: zwei zusätzliche, kleiner werdende Ringe
    const cap = (y: number, dir: number): { y: number; k: number }[] => {
      const r = this.ring(y);
      const size = Math.min(r.rx, r.rz) * round;
      return [{ y: y + dir * size, k: 0.02 }, { y: y + dir * size * 0.86, k: 0.6 }];
    };
    levels.push(...cap(from, -1));
    for (const y of stops) levels.push({ y, k: 1 });
    levels.push(...cap(to, 1).reverse());
    const position: number[] = [];
    for (const level of levels) {
      const y = Math.min(to, Math.max(from, level.y));
      const r = this.ring(y);
      for (let j = 0; j < seg; j += 1) {
        const a = ((j + 0.5) / seg) * Math.PI * 2;
        const p = this.point(y, a, off + (wave ? wave(y, a) : 0));
        position.push(r.x + (p.x - r.x) * level.k, level.y, r.z + (p.z - r.z) * level.k);
      }
    }
    const index: number[] = [];
    for (let i = 0; i < levels.length - 1; i += 1) {
      for (let j = 0; j < seg; j += 1) {
        const a = i * seg + j;
        const b = i * seg + ((j + 1) % seg);
        index.push(a, b, a + seg, b, b + seg, a + seg);
      }
    }
    return build(position, index);
  }

  /** Band um den ganzen Körper: Bund, Kragen, Streifen, Gürtel. */
  band(from: number, to: number, off: number, seg = 24, rows = 1): THREE.BufferGeometry {
    return this.patch(from, to, 0, Math.PI * 2, off, off + 0.004, seg, rows, grain !== EXACT);
  }

  /** Aufgelegte Fläche mit Kante: Tasche, Latz, Revers, Westenteil. Winkelgrenzen dürfen mit der Höhe wandern. */
  patch(from: number, to: number, left: AngleAt, right: AngleAt, off: number, thick = 0.012, _cols = 8, _rows = 6, rim = true): THREE.BufferGeometry {
    // Edges of the patch follow the corners of the body, so it lies flat on every face
    const step = (Math.PI * 2) / FACETS;
    const mid = (from + to) / 2;
    const [l, r] = [at(left, mid), at(right, mid)];
    const us = [0];
    for (let c = Math.floor(Math.min(l, r) / step - 0.5) + 0.5; c * step < Math.max(l, r); c += 1) {
      const u = (c * step - l) / (r - l);
      if (u > 0.04 && u < 0.96) us.push(u);
    }
    us.push(1);
    us.sort((a, b) => a - b);
    const bends = this.rings.map((ring) => ring.y).filter((y) => y > Math.min(from, to) + 0.004 && y < Math.max(from, to) - 0.004);
    const vs = [0, ...bends.map((y) => (y - from) / (to - from)).sort((a, b) => a - b), 1];
    const moving = typeof left === "function" || typeof right === "function";
    return grid(us, vs, (u, v, lift) => {
      const y = from + (to - from) * v;
      // Moving borders: inner edges stay on the corners of the body
      const [a0, a1] = [at(left, y), at(right, y)];
      const fixed = l + (r - l) * u;
      const a = moving && u > 0 && u < 1 && fixed > Math.min(a0, a1) && fixed < Math.max(a0, a1) ? fixed : a0 + (a1 - a0) * u;
      return this.point(y, a, lift ? off : off - thick);
    }, rim);
  }
}

function build(position: number[], index: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const points = new Float32Array(position);
  geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normalsOf(points, index), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
  return geo;
}

/** Fläche aus einem Raster (u nach rechts, v nach oben) mit umlaufender Kante nach innen. */
export function sheet(colsWanted: number, rowsWanted: number, place: (u: number, v: number, lift: boolean) => THREE.Vector3, rim = true): THREE.BufferGeometry {
  const even = (count: number): number[] => Array.from({ length: count + 1 }, (_, i) => i / count);
  return grid(even(fine(colsWanted, 4)), even(fine(rowsWanted, 3)), place, rim);
}

function grid(us: number[], vs: number[], place: (u: number, v: number, lift: boolean) => THREE.Vector3, rim: boolean): THREE.BufferGeometry {
  const cols = us.length - 1;
  const rows = vs.length - 1;
  const position: number[] = [];
  const index: number[] = [];
  for (const v of vs) for (const u of us) position.push(...place(u, v, true).toArray());
  const w = cols + 1;
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const a = i * w + j;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  if (!rim) return build(position, index);
  const edge = (points: [number, number][]): void => {
    const base = position.length / 3;
    for (const [u, v] of points) position.push(...place(u, v, true).toArray(), ...place(u, v, false).toArray());
    for (let k = 0; k < points.length - 1; k += 1) {
      const a = base + k * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  edge(us.map((u) => [u, 0]));
  edge(vs.map((v) => [1, v]));
  edge(us.map((u): [number, number] => [u, 1]).reverse());
  edge(vs.map((v): [number, number] => [0, v]).reverse());
  return build(position, index);
}

type Point = readonly [number, number, number] | THREE.Vector3;

/** Schlauch durch Punkte mit wechselnder Dicke; `flat` < 1 drückt ihn platt. */
export function strand(points: Point[], radii: number[], options: { seg?: number; rows?: number; flat?: number } = {}): THREE.BufferGeometry {
  const { flat = 1 } = options;
  const seg = grain === EXACT ? options.seg ?? 4 : (options.seg ?? 7) > 9 ? 6 : 4;
  const rows = fine(options.rows ?? Math.max(4, points.length * 3), 3);
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(...p))), false, "centripetal");
  const frames = curve.computeFrenetFrames(rows, false);
  const position: number[] = [];
  const p = new THREE.Vector3();
  for (let i = 0; i <= rows; i += 1) {
    const t = i / rows;
    curve.getPoint(t, p);
    const f = t * (radii.length - 1);
    const k = Math.min(radii.length - 2, Math.floor(f));
    const r = radii[k]! + (radii[k + 1]! - radii[k]!) * (f - k);
    const n = frames.normals[i]!;
    const b = frames.binormals[i]!;
    for (let j = 0; j < seg; j += 1) {
      const a = (j / seg) * Math.PI * 2;
      const c = Math.cos(a) * r * flat;
      const s = Math.sin(a) * r;
      position.push(p.x + n.x * c + b.x * s, p.y + n.y * c + b.y * s, p.z + n.z * c + b.z * s);
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < seg; j += 1) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      index.push(a, b, a + seg, b, b + seg, a + seg);
    }
  }
  // Enden rund schließen
  for (const [ring, t, dir] of [[0, 0, -1], [rows, 1, 1]] as const) {
    const r = (ring === 0 ? radii[0]! : radii[radii.length - 1]!) * 0.75;
    curve.getPoint(t, p).addScaledVector(frames.tangents[ring]!, dir * r);
    const tip = position.length / 3;
    position.push(p.x, p.y, p.z);
    for (let j = 0; j < seg; j += 1) {
      const a = ring * seg + j;
      const b = ring * seg + ((j + 1) % seg);
      index.push(...(ring === 0 ? [b, a, tip] : [a, b, tip]));
    }
  }
  return build(position, index);
}

/** Kissen mit runden Kanten: `k` 1 = Ellipsoid, kleiner = kastiger. */
export function pillow(w: number, h: number, d: number, k = 0.45, segWanted = 14): THREE.BufferGeometry {
  const seg = grain === EXACT ? segWanted : segWanted > 11 ? 8 : 6;
  const geo = new THREE.SphereGeometry(1, seg, seg > 6 ? 5 : 4);
  geo.rotateY(Math.PI / seg);
  const position = geo.getAttribute("position") as THREE.BufferAttribute;
  const soft = (v: number): number => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < position.count; i += 1) position.setXYZ(i, soft(position.getX(i)) * w * 0.5, soft(position.getY(i)) * h * 0.5, soft(position.getZ(i)) * d * 0.5);
  geo.setAttribute("normal", new THREE.BufferAttribute(normalsOf(position.array, geo.getIndex()!.array), 3));
  return geo;
}

// ------------------------------------------------------------------ Kopf

/** The head from the chin upwards: [height, half front and its z, half cheek and its z, half back and its z]. */
const HEAD_ROWS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [-0.2, 0.05, 0.148, 0.08, 0.09, 0.062, 0.0],
  [-0.142, 0.068, 0.166, 0.122, 0.074, 0.09, 0.096],
  [-0.04, 0.084, 0.162, 0.154, 0.068, 0.104, 0.168],
  [0.07, 0.09, 0.158, 0.153, 0.066, 0.11, 0.184],
  [0.136, 0.083, 0.145, 0.146, 0.054, 0.106, 0.174],
  [0.188, 0.054, 0.078, 0.092, 0.028, 0.068, 0.106],
];

interface HeadFace { a: THREE.Vector3; b: THREE.Vector3; c: THREE.Vector3; n: THREE.Vector3; reach: number }
const headFaces: HeadFace[] = (() => {
  const rings = HEAD_ROWS.map(([y, fw, fz, cw, cz, bw, bz]) => ([[fw, fz], [cw, cz], [cw, -0.046], [bw, -bz], [-bw, -bz], [-cw, -0.046], [-cw, cz], [-fw, fz]] as const).map(([x, z]) => new THREE.Vector3(x, y, z)));
  const list: HeadFace[] = [];
  const add = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3): void => {
    const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    list.push({ a, b, c, n, reach: n.dot(a) });
  };
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let k = 0; k < 8; k += 1) {
      const m = (k + 1) % 8;
      const [a, b, c, d] = [rings[r]![k]!, rings[r]![m]!, rings[r + 1]![m]!, rings[r + 1]![k]!];
      // Same cut on the left and on the right
      if (k < 4) { add(a, b, c); add(a, c, d); } else { add(a, b, d); add(b, c, d); }
    }
  }
  const [low, high] = [new THREE.Vector3(0, -0.206, 0.07), new THREE.Vector3(0, 0.197, -0.012)];
  for (let k = 0; k < 8; k += 1) {
    const m = (k + 1) % 8;
    add(rings[0]![m]!, rings[0]![k]!, low);
    add(rings[rings.length - 1]![k]!, rings[rings.length - 1]![m]!, high);
  }
  return list;
})();

export function headDir(azimuth: number, elevation: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuth);
  const e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

const hitAt = new THREE.Vector3();
const side1 = new THREE.Vector3();
const side2 = new THREE.Vector3();
/** Fläche des Kopfes in Blickrichtung `d` (Einheitsvektor), `off` darüber. */
export function headPoint(d: THREE.Vector3, off = 0): THREE.Vector3 {
  let far = 0;
  for (const { a, b, c, n, reach } of headFaces) {
    const along = n.dot(d);
    if (along <= 1e-6) continue;
    const t = reach / along;
    if (t <= far) continue;
    hitAt.copy(d).multiplyScalar(t);
    const inside = (from: THREE.Vector3, to: THREE.Vector3): boolean => side1.subVectors(to, from).cross(side2.subVectors(hitAt, from)).dot(n) >= -1e-7;
    if (inside(a, b) && inside(b, c) && inside(c, a)) far = t;
  }
  return d.clone().multiplyScalar((far || 0.17) + off);
}

export const onHead = (azimuth: number, elevation: number, off = 0): THREE.Vector3 => headPoint(headDir(azimuth, elevation), off);

/** The bare head; `paint` colours one face at a time. */
export function headSkin(paint: (d: THREE.Vector3, color: THREE.Color) => void): THREE.BufferGeometry {
  const points = new Float32Array(headFaces.length * 9);
  const colors = new Float32Array(headFaces.length * 9);
  const d = new THREE.Vector3();
  const color = new THREE.Color();
  headFaces.forEach(({ a, b, c }, k) => {
    paint(d.copy(a).add(b).add(c).normalize(), color);
    [a, b, c].forEach((p, m) => {
      p.toArray(points, k * 9 + m * 3);
      color.toArray(colors, k * 9 + m * 3);
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(points, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A small solid from corner points and triangles (nose, collar tips, blades of hair). */
export function solid(points: Point[], faces: readonly (readonly [number, number, number])[]): THREE.BufferGeometry {
  const list = points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(...p)));
  const geo = new THREE.BufferGeometry().setFromPoints(faces.flatMap((face) => face.map((k) => list[k]!)));
  geo.computeVertexNormals();
  return geo;
}

const SHELL_TURNS = [-180, -150, -128, -107, -87, -67, -47, -28, -14, 0, 14, 28, 47, 67, 87, 107, 128, 150];
/** Schale von oben über den Kopf bis zur Kante `line` (Grad vom Scheitel, je Richtung): Haare, Mützen, Helme. */
export function headShell(
  line: (azimuth: number) => number,
  thick: (azimuth: number, t: number) => number,
  options: { cols?: number; rows?: number; sink?: number; colors?: (azimuth: number, t: number) => THREE.Color } = {},
): THREE.BufferGeometry {
  const { sink = 0.012 } = options;
  const wanted = fine(options.cols ?? 48, 16);
  // Plain shells follow the edges of the head, so no corner pokes through
  const turns = wanted <= 24 ? SHELL_TURNS : Array.from({ length: wanted }, (_, j) => (j / wanted) * 360 - 180);
  const cols = turns.length;
  const rows = fine(options.rows ?? 13, 5);
  const position: number[] = [];
  const color: number[] = [];
  for (let i = 0; i <= rows + 1; i += 1) {
    const t = Math.min(1, i / rows);
    for (let j = 0; j < cols; j += 1) {
      const azimuth = turns[j]!;
      const p = onHead(azimuth, 90 - line(azimuth) * t, i > rows ? -sink : thick(azimuth, t));
      position.push(p.x, p.y, p.z);
      if (options.colors) color.push(...options.colors(azimuth, t).toArray());
    }
  }
  const index: number[] = [];
  for (let i = 0; i <= rows; i += 1) {
    for (let j = 0; j < cols; j += 1) {
      const a = i * cols + j;
      const b = i * cols + ((j + 1) % cols);
      if (i > 0) index.push(a, a + cols, b);
      index.push(b, a + cols, b + cols);
    }
  }
  const geo = build(position, index);
  if (options.colors) geo.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  return geo;
}

/** Aufgelegte Fläche am Kopf: Bart, Mundinneres, Zähne. */
export function headPatch(left: number, right: number, top: (azimuth: number) => number, bottom: (azimuth: number) => number, off: (u: number, v: number) => number, cols = 14, rows = 6): THREE.BufferGeometry {
  return sheet(cols, rows, (u, v, lift) => {
    const azimuth = left + (right - left) * u;
    return onHead(azimuth, bottom(azimuth) + (top(azimuth) - bottom(azimuth)) * v, lift ? off(u, v) : -0.01);
  });
}

// ------------------------------------------------------------------ Zusammensetzen

export type Finish = "matt" | "gloss" | "glass";

const finishes: Partial<Record<Finish, THREE.MeshStandardMaterial>> = {};

/** Gemeinsame Materialien für alle Figuren: Farbe steckt in den Ecken. */
function finish(kind: Finish): THREE.MeshStandardMaterial {
  let material = finishes[kind];
  if (!material) {
    material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: kind === "matt" ? 0.86 : 0.3, metalness: kind === "matt" ? 0 : 0.05 });
    if (kind === "glass") Object.assign(material, { transparent: true, opacity: 0.28, depthWrite: false });
    material.userData.shared = true;
    finishes[kind] = material;
  }
  return material;
}

export interface Place {
  at?: readonly [number, number, number] | THREE.Vector3;
  turn?: readonly [number, number, number];
  size?: number | readonly [number, number, number];
  finish?: Finish;
}

const matrix = new THREE.Matrix4();
const normalMatrix = new THREE.Matrix3();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const spot = new THREE.Vector3();

/** Sammelt Formen, die sich gemeinsam bewegen, und hängt sie als ein Netz je Oberfläche an die Gruppe. */
export class Sculptor {
  private readonly parts: { geo: THREE.BufferGeometry; finish: Finish }[] = [];

  /** `userData.bake` stretches everything modelled for a joint (longer legs) without stretching the joints below it. */
  constructor(readonly group: THREE.Object3D) {}

  private join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const bake = this.group.userData.bake as THREE.Vector3 | undefined;
    const geo = mergeShapes(list);
    return bake ? moveShape(geo, matrix.makeScale(bake.x, bake.y, bake.z)) : geo;
  }

  add(geo: THREE.BufferGeometry, color: number, place: Place = {}): this {
    const { at: where, turn, size } = place;
    if (where || turn || size) {
      if (where instanceof THREE.Vector3) spot.copy(where);
      else spot.set(...((where ?? [0, 0, 0]) as [number, number, number]));
      quat.setFromEuler(euler.set(...((turn ?? [0, 0, 0]) as [number, number, number])));
      if (typeof size === "object") scale.set(...(size as [number, number, number]));
      else scale.setScalar(size ?? 1);
      moveShape(geo, matrix.compose(spot, quat, scale));
    }
    const count = geo.getAttribute("position").count;
    if (!geo.getAttribute("color")) {
      const tint = new THREE.Color(color);
      const colors = new Float32Array(count * 3);
      // Large pieces grow a little darker towards the ground, like painted by hand
      const points = geo.getAttribute("position").array;
      let [low, high] = [Infinity, -Infinity];
      for (let i = 1; i < points.length; i += 3) {
        low = Math.min(low, points[i]!);
        high = Math.max(high, points[i]!);
      }
      const deep = Math.min(0.24, Math.max(0, high - low - 0.08) * 0.9);
      for (let i = 0; i < colors.length; i += 3) {
        const k = 1 + deep * 0.25 - deep * ((high - points[i + 1]!) / (high - low || 1));
        colors[i] = tint.r * k;
        colors[i + 1] = tint.g * k;
        colors[i + 2] = tint.b * k;
      }
      geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    this.parts.push({ geo, finish: place.finish ?? "matt" });
    return this;
  }

  /** Alles als eine Form, ohne ein Netz anzulegen (für gebackene Posen). */
  merge(): THREE.BufferGeometry | null {
    const list = this.parts.map((part) => part.geo);
    this.parts.length = 0;
    return list.length > 0 ? this.join(list) : null;
  }

  close(): void {
    for (const kind of ["matt", "gloss", "glass"] as const) {
      const list = this.parts.filter((part) => part.finish === kind).map((part) => part.geo);
      if (list.length === 0) continue;
      const mesh = new THREE.Mesh(this.join(list), finish(kind));
      if (kind === "glass") mesh.renderOrder = 2;
      this.group.add(mesh);
    }
    this.parts.length = 0;
  }
}

export function mergeShapes(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertices = 0;
  let indices = 0;
  for (const geo of list) {
    vertices += geo.getAttribute("position").count;
    indices += geo.getIndex()?.count ?? geo.getAttribute("position").count;
  }
  const out = new THREE.BufferGeometry();
  const index = vertices > 65_535 ? new Uint32Array(indices) : new Uint16Array(indices);
  for (const name of ["position", "normal", "color"] as const) {
    const all = new Float32Array(vertices * 3);
    let offset = 0;
    for (const geo of list) {
      const source = geo.getAttribute(name) as THREE.BufferAttribute;
      all.set(source.array as Float32Array, offset);
      offset += source.count * 3;
    }
    out.setAttribute(name, new THREE.BufferAttribute(all, 3));
  }
  let v = 0;
  let c = 0;
  for (const geo of list) {
    const source = geo.getIndex();
    const count = geo.getAttribute("position").count;
    if (source) for (let i = 0; i < source.count; i += 1) index[c++] = source.array[i]! + v;
    else for (let i = 0; i < count; i += 1) index[c++] = i + v;
    v += count;
    geo.dispose();
  }
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

/** Form an der Mittelebene spiegeln (für die andere Körperseite). */
export function mirrored(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  geo.applyMatrix4(matrix.makeScale(-1, 1, 1));
  const index = geo.getIndex();
  if (index) for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  const normal = geo.getAttribute("normal") as THREE.BufferAttribute | undefined;
  if (normal) {
    normalMatrix.getNormalMatrix(matrix.identity());
    geo.computeVertexNormals();
  }
  return geo;
}

/** Flat faces for a figure whose material is shared with smooth things. */
export function faceted<T extends THREE.BufferGeometry | null>(geometry: T): T {
  if (!geometry) return geometry;
  const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  flat.computeVertexNormals();
  flat.setIndex(Array.from({ length: flat.getAttribute("position").count }, (_, i) => i));
  return flat as T;
}
