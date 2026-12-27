/**
 * Baukasten für Figuren: weiche, geformte Flächen statt Kästen und Kugeln.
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
const fine = (count: number, least: number): number => (grain === EXACT || count <= least ? count : Math.max(least, Math.round(count * grain)));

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
    const p0 = list[Math.max(0, k - 1)]!;
    const p1 = list[k]!;
    const p2 = list[k + 1]!;
    const p3 = list[Math.min(list.length - 1, k + 2)]!;
    const span = p2.y - p1.y || 1;
    const t = Math.min(1, Math.max(0, (y - p1.y) / span));
    const mix = (key: "rx" | "rz" | "x" | "z" | "e"): number => {
      const m1 = p2 === p0 ? 0 : ((p2[key] - p0[key]) / (p2.y - p0.y)) * span;
      const m2 = p3 === p1 ? 0 : ((p3[key] - p1[key]) / (p3.y - p1.y)) * span;
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p1[key] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[key] + (t3 - t2) * m2;
    };
    return { y, rx: Math.max(0.001, mix("rx")), rz: Math.max(0.001, mix("rz")), x: mix("x"), z: mix("z"), e: Math.max(1.6, mix("e")) };
  }

  /** Punkt auf der Fläche; Winkel 0 = vorn (+z), 90° = rechts im Bild (+x). */
  point(y: number, angle: number, off = 0): THREE.Vector3 {
    const r = this.ring(y);
    const s = Math.sin(angle);
    const c = Math.cos(angle);
    const len = (Math.abs(s / (r.rx + off)) ** r.e + Math.abs(c / (r.rz + off)) ** r.e) ** (-1 / r.e);
    return new THREE.Vector3(r.x + s * len, y, r.z + c * len);
  }

  /** Geschlossene Haut mit rund auslaufenden Enden. */
  skin(options: { from?: number; to?: number; seg?: number; rows?: number; off?: number; round?: number; wave?: (y: number, angle: number) => number } = {}): THREE.BufferGeometry {
    const { from = this.bottom, to = this.top, off = 0, round = 0.4, wave } = options;
    const seg = fine(options.seg ?? 16, 8);
    const rows = fine(options.rows ?? 10, 3);
    const levels: { y: number; k: number }[] = [];
    // Enden: zwei zusätzliche, kleiner werdende Ringe
    const cap = (y: number, dir: number): { y: number; k: number }[] => {
      const r = this.ring(y);
      const size = Math.min(r.rx, r.rz) * round;
      return grain < 0.5 ? [{ y: y + dir * size * 0.8, k: 0.35 }] : [{ y: y + dir * size, k: 0.02 }, { y: y + dir * size * 0.72, k: 0.68 }];
    };
    levels.push(...cap(from, -1));
    for (let i = 0; i <= rows; i += 1) levels.push({ y: from + ((to - from) * i) / rows, k: 1 });
    levels.push(...cap(to, 1).reverse());
    const position: number[] = [];
    for (const level of levels) {
      const y = Math.min(to, Math.max(from, level.y));
      const r = this.ring(y);
      for (let j = 0; j < seg; j += 1) {
        const a = (j / seg) * Math.PI * 2;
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
  patch(from: number, to: number, left: AngleAt, right: AngleAt, off: number, thick = 0.012, cols = 8, rows = 6, rim = true): THREE.BufferGeometry {
    return sheet(cols, rows, (u, v, lift) => {
      const y = from + (to - from) * v;
      const a = at(left, y) + (at(right, y) - at(left, y)) * u;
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
  const cols = fine(colsWanted, 4);
  const rows = fine(rowsWanted, 3);
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i += 1) for (let j = 0; j <= cols; j += 1) position.push(...place(j / cols, i / rows, true).toArray());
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
  const run = (n: number, f: (k: number) => [number, number]): [number, number][] => Array.from({ length: n + 1 }, (_, k) => f(k / n));
  edge(run(cols, (k) => [k, 0]));
  edge(run(rows, (k) => [1, k]));
  edge(run(cols, (k) => [1 - k, 1]));
  edge(run(rows, (k) => [0, 1 - k]));
  return build(position, index);
}

type Point = readonly [number, number, number] | THREE.Vector3;

/** Schlauch durch Punkte mit wechselnder Dicke; `flat` < 1 drückt ihn platt. */
export function strand(points: Point[], radii: number[], options: { seg?: number; rows?: number; flat?: number } = {}): THREE.BufferGeometry {
  const { flat = 1 } = options;
  const seg = fine(options.seg ?? 7, 4);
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
  const seg = fine(segWanted, 6);
  const geo = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7)));
  const position = geo.getAttribute("position") as THREE.BufferAttribute;
  const soft = (v: number): number => Math.sign(v) * Math.abs(v) ** k;
  for (let i = 0; i < position.count; i += 1) position.setXYZ(i, soft(position.getX(i)) * w * 0.5, soft(position.getY(i)) * h * 0.5, soft(position.getZ(i)) * d * 0.5);
  geo.setAttribute("normal", new THREE.BufferAttribute(normalsOf(position.array, geo.getIndex()!.array), 3));
  return geo;
}

// ------------------------------------------------------------------ Kopf

const HEAD = 0.2;
const bump = (d: THREE.Vector3, x: number, y: number, z: number, width: number): number => Math.exp(-((d.x - x) ** 2 + (d.y - y) ** 2 + (d.z - z) ** 2) / (width * width));

export function headDir(azimuth: number, elevation: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(azimuth);
  const e = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
}

/** Fläche des Kopfes in Blickrichtung `d` (Einheitsvektor), `off` darüber. */
export function headPoint(d: THREE.Vector3, off = 0): THREE.Vector3 {
  const low = ramp(0.05, -1, d.y);
  const side = Math.abs(d.x);
  const m = new THREE.Vector3(side, d.y, d.z);
  let r = HEAD + 0.013 * bump(m, 0, -0.78, 0.62, 0.38) + 0.007 * bump(m, 0.55, -0.3, 0.78, 0.36) - 0.011 * bump(m, 0.35, 0.06, 0.93, 0.21) + 0.004 * bump(m, 0.32, 0.32, 0.89, 0.24);
  r += off;
  return new THREE.Vector3(
    d.x * r * (1 - 0.19 * low),
    d.y * r * 1.07,
    d.z * r * (d.z > 0 ? 1 - 0.03 * low : 1.04 - 0.24 * low),
  );
}

export const onHead = (azimuth: number, elevation: number, off = 0): THREE.Vector3 => headPoint(headDir(azimuth, elevation), off);

export function headSkin(paint: (d: THREE.Vector3, color: THREE.Color) => void, cols = fine(34, 14), rows = fine(26, 12)): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, cols, rows);
  const position = geo.getAttribute("position") as THREE.BufferAttribute;
  const colors = new Float32Array(position.count * 3);
  const d = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    d.fromBufferAttribute(position, i).normalize();
    paint(d, color);
    colors.set([color.r, color.g, color.b], i * 3);
    const p = headPoint(d);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Schale von oben über den Kopf bis zur Kante `line` (Grad vom Scheitel, je Richtung): Haare, Mützen, Helme. */
export function headShell(
  line: (azimuth: number) => number,
  thick: (azimuth: number, t: number) => number,
  options: { cols?: number; rows?: number; sink?: number; colors?: (azimuth: number, t: number) => THREE.Color } = {},
): THREE.BufferGeometry {
  const { sink = 0.012 } = options;
  const cols = fine(options.cols ?? 48, 16);
  const rows = fine(options.rows ?? 13, 5);
  const position: number[] = [];
  const color: number[] = [];
  for (let i = 0; i <= rows + 1; i += 1) {
    const t = Math.min(1, i / rows);
    for (let j = 0; j < cols; j += 1) {
      const azimuth = (j / cols) * 360 - 180;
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
    material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === "matt" ? 0.78 : 0.22, metalness: kind === "matt" ? 0 : 0.05 });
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

  constructor(readonly group: THREE.Object3D) {}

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
      for (let i = 0; i < colors.length; i += 3) {
        colors[i] = tint.r;
        colors[i + 1] = tint.g;
        colors[i + 2] = tint.b;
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
    return list.length > 0 ? mergeShapes(list) : null;
  }

  close(): void {
    for (const kind of ["matt", "gloss", "glass"] as const) {
      const list = this.parts.filter((part) => part.finish === kind).map((part) => part.geo);
      if (list.length === 0) continue;
      const mesh = new THREE.Mesh(mergeShapes(list), finish(kind));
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
