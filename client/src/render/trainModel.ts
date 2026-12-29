/** Cars of the monorail: a rounded shell, drawn out along the car, in four styles. The origin is the top of the beam. */
import * as THREE from "three";
import { Soup } from "./boxSoup.ts";

const LONG = 5.2;

type Band = "skirt" | "low" | "body" | "window" | "crown" | "roof";
/** Half of the cross-section from below to the middle of the roof: across, up, and what lies between this point and the next. */
type Cut = [x: number, y: number, band: Band][];

interface Style {
  cut: Cut;
  colors: Record<Band, number | "paint">;
  /** How far the nose reaches out and how much of the height is left at its tip. */
  nose: number;
  tip: number;
  windows: number;
}

const CREAM = 0xf6ebd9;
const PLUM = 0x5b4c58;
const GLASS = 0x2b4a57;

const STYLES: Style[] = [
  // Stadtbahn
  { cut: [[0.86, -0.85, "skirt"], [1.16, -0.4, "low"], [1.25, 0.45, "body"], [1.25, 0.95, "window"], [1.2, 1.85, "crown"], [0.98, 2.3, "roof"], [0.5, 2.48, "roof"], [0, 2.52, "roof"]], colors: { skirt: PLUM, low: "paint", body: CREAM, window: CREAM, crown: "paint", roof: CREAM }, nose: 0.9, tip: 0.72, windows: 3 },
  // Panorama: glass up to the roof
  { cut: [[0.86, -0.85, "skirt"], [1.18, -0.35, "low"], [1.28, 0.5, "window"], [1.28, 1.5, "window"], [1.12, 2.25, "window"], [0.7, 2.62, "roof"], [0, 2.75, "roof"]], colors: { skirt: PLUM, low: "paint", body: CREAM, window: CREAM, crown: CREAM, roof: "paint" }, nose: 0.7, tip: 0.86, windows: 4 },
  // Express: low and long in the nose
  { cut: [[0.86, -0.9, "skirt"], [1.2, -0.45, "body"], [1.26, 0.35, "low"], [1.25, 0.62, "body"], [1.24, 1.05, "window"], [1.14, 1.7, "body"], [0.8, 2.12, "body"], [0, 2.3, "body"]], colors: { skirt: PLUM, low: CREAM, body: "paint", window: PLUM, crown: "paint", roof: "paint" }, nose: 2.6, tip: 0.3, windows: 5 },
  // Nostalgie: wood below, cream above, a dark roof with a lantern on top
  { cut: [[0.95, -0.8, "skirt"], [1.2, -0.4, "low"], [1.2, 0.85, "body"], [1.24, 0.97, "window"], [1.2, 1.9, "crown"], [1.34, 2.1, "roof"], [0.62, 2.42, "roof"], [0.58, 2.7, "roof"], [0, 2.8, "roof"]], colors: { skirt: PLUM, low: "paint", body: 0xf5b83a, window: 0x9a6a42, crown: CREAM, roof: PLUM }, nose: 0.25, tip: 0.95, windows: 4 },
];

export interface CarParts { body: THREE.BufferGeometry; glass: THREE.BufferGeometry; door: THREE.BufferGeometry; doorX: number }

export function buildCar(model: number, paint: number, head: boolean): CarParts {
  const style = STYLES[model] ?? STYLES[0]!;
  const color = (band: Band): number => (style.colors[band] === "paint" ? paint : style.colors[band] as number);
  const body = new Soup();
  const glass = new Soup();
  const half = LONG / 2;
  // Along the car: window, post, window …, the door lies in the middle
  const rows: { z: number; tall: number; wide: number; pane: boolean }[] = [{ z: -half, tall: 1, wide: 1, pane: false }];
  const inner = LONG - 0.5;
  for (let i = 0; i < style.windows; i += 1) {
    const from = -half + 0.25 + (inner * i) / style.windows;
    rows.push({ z: from + 0.09, tall: 1, wide: 1, pane: true }, { z: from + inner / style.windows - 0.09, tall: 1, wide: 1, pane: false });
  }
  rows.push({ z: half, tall: 1, wide: 1, pane: false });
  if (head) for (let k = 1; k <= 5; k += 1) {
    const t = k / 5;
    const round = Math.sqrt(1 - t * t);
    // The windscreen is the upper part of the nose
    rows.push({ z: half + style.nose * t, tall: style.tip + (1 - style.tip) * round, wide: 0.55 + 0.45 * round, pane: false });
    rows[rows.length - 2]!.pane = k > 1 && k < 5;
  }
  const point = (side: number, c: Cut[number], row: (typeof rows)[number]): THREE.Vector3 => new THREE.Vector3(side * c[0] * row.wide, c[1] > 0 ? c[1] * row.tall : c[1], row.z);
  for (let r = 0; r + 1 < rows.length; r += 1) {
    const [a, b] = [rows[r]!, rows[r + 1]!];
    for (let i = 0; i + 1 < style.cut.length; i += 1) {
      const [c, d] = [style.cut[i]!, style.cut[i + 1]!];
      const nose = a.z >= half;
      const pane = a.pane && (c[2] === "window" || (nose && (c[2] === "crown" || c[2] === "roof") && model !== 3));
      const into = pane ? glass : body;
      for (const side of [-1, 1]) {
        const hint = new THREE.Vector3(side * (Math.abs(d[1] - c[1]) + 0.05), Math.abs(c[0] - d[0]), nose ? 0.4 : 0);
        into.quad(point(side, c, a), point(side, d, a), point(side, d, b), point(side, c, b), hint, pane ? GLASS : color(c[2]));
      }
    }
  }
  // Both ends closed
  for (const [row, dir] of [[rows[0]!, -1], [rows[rows.length - 1]!, 1]] as const) {
    for (let i = 0; i + 1 < style.cut.length; i += 1) {
      const [c, d] = [style.cut[i]!, style.cut[i + 1]!];
      const front = dir > 0 && head;
      const pane = front && c[2] === "window";
      (pane ? glass : body).quad(point(-1, c, row), point(1, c, row), point(1, d, row), point(-1, d, row), new THREE.Vector3(0, 0, dir), pane ? GLASS : front ? color(c[2]) : PLUM);
    }
  }
  // Bellows to the next car
  body.box(0, 0.95, -half - 0.08, 1.7, 1.9, 0.3, 0, PLUM);
  if (head) {
    const z = half + style.nose * (model === 2 ? 0.86 : 0.97);
    for (const side of [-1, 1]) glass.box(side * 0.55, model === 2 ? 0.2 : 0.3, z, 0.34, 0.2, 0.22, 0, 0xfff0b8);
    if (model === 3) {
      body.box(0, 0.2, half + 0.42, 1.8, 0.24, 0.3, 0, 0xf5b83a);
      glass.box(0, 2.35, half + 0.25, 0.4, 0.4, 0.4, 0, 0xfff0b8);
    }
  }
  if (model === 0) for (const z of [-1.2, 1.2]) body.box(0, 2.55, z, 1.1, 0.16, 1.3, 0, 0xd9ccb4);
  if (model === 3) for (const z of [-2.3, 2.3]) body.box(0, 0.02, z, 2.5, 0.1, 0.12, 0, 0xf5b83a);
  // One wing of the door
  const door = new Soup();
  door.box(0, 1.08, 0, 0.08, 2.1, 0.82, 0, model === 3 ? 0x9a6a42 : model === 2 ? CREAM : paint);
  door.box(0, 1.4, 0, 0.1, 0.95, 0.5, 0, GLASS);
  return { body: body.geometry(), glass: glass.geometry(), door: door.geometry(), doorX: 1.27 };
}
