/** Furniture for the own home. Every model stands on y = 0, looks to +z and keeps to the size in shared/home.ts. */
import * as THREE from "three";
import { PIECE_PAINTS, homeKind } from "../../../shared/src/index.ts";
import { fishGeometry } from "./diveScene.ts";
import { HUE, Yard, spread, type P3 } from "./shipyard.ts";

/** `glow` shines by itself and goes out when the thing is switched off; `move` is stirred by the scene. */
export interface HomeModel { solid: Yard; glow: Yard; move?: { solid: Yard; at: P3; how: "flame" | "spin" | "fish" | "tail" | "sway" | "rest" } }

const tint = new THREE.Color();
export const shade = (hex: number, k: number): number => tint.setHex(hex).multiplyScalar(k).getHex();
const lathe = (points: readonly (readonly [number, number])[], seg = 14): THREE.BufferGeometry => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const H = Math.PI / 2;

const OAK = 0xd7a366;
const LEAF = 0x5c9a42;
const DARK = 0x3a3036;
const SCREEN = 0x8fdcd8;

/** Bent leaf from the middle outwards. */
function leaf(y: Yard, at: P3, turn: number, long: number, wide: number, up: number, color: number): void {
  const rows = [0, 0.35, 0.7, 1].map((t): [P3, P3, P3] => {
    const out = long * t;
    const lift = up * Math.sin(t * 2.3) - long * 0.35 * t * t;
    const w = wide * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 0.5;
    const p = (side: number, sink: number): P3 => [at[0] + Math.sin(turn) * out + Math.cos(turn) * side, at[1] + lift - sink, at[2] + Math.cos(turn) * out - Math.sin(turn) * side];
    return [p(-w, 0.02), p(0, 0), p(w, 0.02)];
  });
  for (let i = 0; i < 3; i += 1) {
    const [a, b] = [rows[i]!, rows[i + 1]!];
    for (const [k, dark] of [[0, 1], [1, 0.86]] as const) {
      const c = shade(color, dark);
      y.quad(a[k]!, a[k + 1]!, b[k + 1]!, b[k]!, c).quad(b[k]!, b[k + 1]!, a[k + 1]!, a[k]!, shade(c, 0.8));
    }
  }
}
const legs = (y: Yard, w: number, d: number, h: number, r: number, color: number, lean = 0): void => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) y.bar([x * (w + lean), 0, z * (d + lean)], [x * w, h, z * d], r, color, 6);
};
const pot = (y: Yard, r: number, h: number, color: number): void => void y.geo(lathe([[0, 0], [r * 0.72, 0], [r, h * 0.92], [r * 1.08, h * 0.92], [r * 1.08, h], [r * 0.9, h], [r * 0.86, h * 0.86], [0, h * 0.86]]), color).cyl([0, h * 0.87, 0], r * 0.86, 0.02, 0x5a4034, undefined, 12);

const BUILD: Record<string, (y: Yard, c: number, m: HomeModel) => void> = {
  sofa(y, c) {
    y.block([0, 0.12, 0], [2.4, 0.26, 0.92], shade(c, 0.86), 0.05);
    for (const x of [-0.53, 0.53]) {
      y.block([x, 0.36, 0.08], [1.03, 0.16, 0.74], c, 0.06);
      y.geo(new THREE.BoxGeometry(1, 0.46, 0.2, 1, 1, 1), c, [x, 0.68, -0.31], [-0.16, 0, 0]);
    }
    y.block([0, 0.3, -0.43], [2.4, 0.5, 0.14], shade(c, 0.8), 0.05);
    for (const x of [-1.15, 1.15]) y.block([x, 0.12, 0], [0.2, 0.5, 0.94], shade(c, 0.92), 0.06);
    y.box([-0.78, 0.68, -0.02], [0.4, 0.38, 0.13], HUE.cream, [-0.35, 0.25, 0.12]).box([0.82, 0.67, -0.04], [0.38, 0.36, 0.13], shade(PIECE_PAINTS[2], 1), [-0.35, -0.3, -0.1]);
    legs(y, 1.05, 0.36, 0.13, 0.03, OAK);
  },
  sessel(y, c) {
    y.block([0, 0.18, 0.02], [0.86, 0.22, 0.84], shade(c, 0.86), 0.06).block([0, 0.38, 0.08], [0.62, 0.13, 0.68], c, 0.05);
    y.geo(new THREE.BoxGeometry(0.76, 0.46, 0.17), c, [0, 0.66, -0.33], [-0.2, 0, 0]);
    for (const x of [-0.39, 0.39]) y.block([x, 0.3, 0.02], [0.14, 0.3, 0.8], shade(c, 0.92), 0.05);
    y.box([0, 0.6, -0.12], [0.36, 0.3, 0.1], HUE.cream, [-0.4, 0, 0.06]);
    legs(y, 0.33, 0.32, 0.19, 0.025, OAK, 0.05);
  },
  tisch(y, c) {
    y.block([0, 0.7, 0], [1.95, 0.06, 0.96], OAK, 0.02);
    legs(y, 0.82, 0.36, 0.7, 0.035, shade(OAK, 0.78), 0.06);
    y.geo(lathe([[0, 0], [0.12, 0], [0.24, 0.1], [0.22, 0.1], [0.1, 0.02]]), c, [0, 0.76, 0]);
    y.ball([-0.05, 0.86, 0.02], 0.07, 0xd9482c).ball([0.08, 0.85, -0.03], 0.065, 0xf5b83a).ball([0.02, 0.87, 0.08], 0.06, LEAF);
  },
  stuhl(y, c) {
    y.block([0, 0.43, 0], [0.44, 0.05, 0.43], c, 0.02);
    legs(y, 0.17, 0.17, 0.43, 0.02, shade(OAK, 0.85), 0.03);
    for (const x of [-0.18, 0.18]) y.bar([x, 0.45, -0.19], [x, 0.92, -0.24], 0.018, shade(OAK, 0.85), 6);
    y.box([0, 0.82, -0.232], [0.42, 0.2, 0.035], c, [-0.1, 0, 0]);
  },
  couchtisch(y, c) {
    y.geo(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 24).scale(1.65, 1, 1), OAK, [0, 0.38, 0]);
    legs(y, 0.36, 0.17, 0.37, 0.024, shade(OAK, 0.75), 0.07);
    y.box([-0.2, 0.417, 0.04], [0.28, 0.03, 0.2], c, [0, 0.3, 0]).box([-0.2, 0.445, 0.04], [0.24, 0.025, 0.17], HUE.cream, [0, 0.1, 0]);
    y.cyl([0.24, 0.45, -0.05], 0.045, 0.1, HUE.teal, undefined, 10);
  },
  regal(y, c) {
    for (const x of [-0.71, 0.71]) y.box([x, 1, 0], [0.05, 2, 0.4], shade(OAK, 0.9));
    y.box([0, 1, -0.185], [1.4, 1.96, 0.02], shade(OAK, 0.72));
    const paints = [c, HUE.teal, HUE.yellow, HUE.cream, HUE.plum, HUE.orange, LEAF];
    for (const [k, h] of [0.05, 0.53, 1.01, 1.49, 1.97].entries()) {
      y.box([0, h, 0], [1.42, 0.045, 0.4], OAK);
      if (k === 4) continue;
      let x = -0.64;
      for (let i = 0; x < (k === 1 ? 0.1 : k === 3 ? 0.25 : 0.56); i += 1) {
        const w = 0.045 + ((i * 7 + k * 5) % 4) * 0.014;
        const tall = 0.27 + ((i * 5 + k * 3) % 5) * 0.025;
        y.box([x + w / 2, h + 0.02 + tall / 2, 0.02], [w * 0.92, tall, 0.25], paints[(i * 3 + k * 2) % 7]!, i % 6 === 5 ? [0, 0, -0.12] : undefined);
        x += w + (i % 6 === 5 ? 0.05 : 0.003);
      }
    }
    y.geo(lathe([[0, 0], [0.08, 0], [0.12, 0.12], [0.05, 0.24], [0.06, 0.28], [0, 0.28]]), HUE.teal, [0.4, 0.56, 0]);
    y.ball([0.46, 1.63, 0], 0.11, HUE.ochre);
    for (let i = 0; i < 6; i += 1) leaf(y, [0.42, 2, 0], i * 1.05, 0.32, 0.1, 0.12, LEAF);
  },
  kueche(y, c) {
    y.box([0, 0.05, -0.03], [2.9, 0.1, 0.58], DARK);
    y.box([-0.35, 0.5, 0], [2.2, 0.8, 0.66], shade(HUE.cream, 0.94));
    for (const [x, w] of [[-1.15, 0.56], [-0.55, 0.56], [0.42, 0.56]] as const) y.box([x, 0.5, 0.34], [w, 0.74, 0.025], c).box([x, 0.78, 0.365], [0.22, 0.02, 0.02], HUE.yellow);
    y.box([-0.06, 0.48, 0.34], [0.38, 0.62, 0.025], DARK).box([-0.06, 0.52, 0.355], [0.28, 0.3, 0.01], 0x6d5a52).box([-0.06, 0.77, 0.37], [0.3, 0.025, 0.03], HUE.steel);
    y.box([-0.35, 0.93, 0], [2.24, 0.05, 0.7], OAK);
    y.box([-1.05, 0.96, 0], [0.5, 0.012, 0.38], HUE.steel).bar([-1.05, 0.95, -0.24], [-1.05, 1.24, -0.24], 0.018, HUE.steel, 6).bar([-1.05, 1.24, -0.25], [-1.05, 1.22, -0.05], 0.015, HUE.steel, 6);
    for (const [x, z] of [[-0.17, -0.13], [0.06, -0.13], [-0.17, 0.13], [0.06, 0.13]] as const) y.cyl([x, 0.965, z], 0.09, 0.015, DARK, undefined, 14);
    y.cyl([0.06, 1.05, -0.13], 0.1, 0.15, HUE.brick, undefined, 14).bar([0.16, 1.1, -0.13], [0.33, 1.1, -0.13], 0.012, DARK);
    y.box([-0.35, 1.38, -0.335], [2.2, 0.8, 0.02], shade(c, 1.1));
    y.box([-0.75, 2, -0.17], [1.4, 0.55, 0.34], shade(HUE.cream, 0.98));
    for (const x of [-1.1, -0.4]) y.box([x, 2, 0.01], [0.66, 0.51, 0.02], c).box([x + 0.24, 1.83, 0.03], [0.02, 0.12, 0.02], HUE.yellow);
    y.prism([[0.1, 1.72], [0.1, 1.84], [-0.12, 2.28], [-0.33, 2.28], [-0.33, 1.72]], (h) => 0.3 - (h - 1.72) * 0.2, HUE.steel, 0.3);
    y.block([1.1, 0, -0.01], [0.68, 1.95, 0.7], HUE.cream, 0.05).box([1.1, 1.24, 0.345], [0.68, 0.015, 0.01], DARK).box([0.84, 1.5, 0.37], [0.03, 0.34, 0.03], HUE.steel).box([0.84, 0.95, 0.37], [0.03, 0.34, 0.03], HUE.steel);
    y.box([1.2, 1.62, 0.352], [0.13, 0.17, 0.008], HUE.yellow, [0, 0, 0.08]).box([1.02, 0.86, 0.352], [0.1, 0.1, 0.008], HUE.teal, [0, 0, -0.1]);
    y.cyl([-0.95 + 0.52, 1.04, -0.2], 0.05, 0.16, HUE.teal, undefined, 10);
  },
  bett(y, c) {
    y.box([0, 0.22, 0.05], [1.66, 0.2, 2.08], shade(OAK, 0.92));
    y.box([0, 0.55, -1.06], [1.72, 1.02, 0.1], OAK).box([0, 0.3, 1.08], [1.7, 0.34, 0.07], OAK);
    y.block([0, 0.32, 0.03], [1.56, 0.2, 2], HUE.white, 0.06);
    y.block([0, 0.4, 0.36], [1.68, 0.17, 1.4], c, 0.07, shade(c, 1.08)).block([0, 0.5, -0.3], [1.68, 0.09, 0.3], HUE.cream, 0.03);
    for (const x of [-0.4, 0.4]) y.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.36, 0.11, 0.22), HUE.white, [x, 0.6, -0.72], [0.3, 0, 0]);
    legs(y, 0.74, 0.96, 0.14, 0.04, shade(OAK, 0.7));
  },
  schrank(y, c) {
    y.block([0, 0.08, 0], [1.7, 2.08, 0.62], OAK, 0.03);
    for (const [k, x] of [-0.56, 0, 0.56].entries()) y.box([x, 1.13, 0.315], [0.54, 1.9, 0.025], k === 1 ? 0xbfd8d6 : c).box([x + (k === 2 ? -0.2 : 0.2), 1.12, 0.34], [0.025, 0.22, 0.025], HUE.yellow);
    legs(y, 0.75, 0.24, 0.1, 0.035, shade(OAK, 0.7));
  },
  nachttisch(y, c, m) {
    y.block([0, 0.1, 0], [0.46, 0.4, 0.42], OAK, 0.02).box([0, 0.31, 0.215], [0.38, 0.24, 0.02], c).ball([0, 0.31, 0.24], 0.022, HUE.yellow);
    legs(y, 0.18, 0.16, 0.12, 0.02, shade(OAK, 0.7));
    y.cyl([0, 0.58, 0], 0.07, 0.16, HUE.teal, undefined, 12, 0.03);
    m.glow.geo(new THREE.CylinderGeometry(0.09, 0.15, 0.17, 14, 1, true), 0xffe0a0, [0, 0.74, 0]);
  },
  lampe(y, _c, m) {
    y.cyl([0, 0.02, 0], 0.17, 0.04, HUE.plum, undefined, 16).bar([0, 0, 0], [0, 1.4, 0], 0.018, HUE.yellow, 6);
    m.glow.geo(new THREE.CylinderGeometry(0.14, 0.24, 0.3, 18, 1, true), 0xffdf9c, [0, 1.5, 0]);
  },
  teppich(y, c) {
    const ring = (w: number, d: number, h: number, color: number): void => void y.box([0, h, 0], [w, 0.012, d], color);
    ring(2.94, 1.94, 0.008, shade(c, 0.86)); ring(2.72, 1.72, 0.0125, HUE.cream); ring(2.58, 1.58, 0.017, c);
    for (const [k, x] of spread(-0.92, 0.92, 4).entries()) y.geo(new THREE.CylinderGeometry(0.3, 0.3, 0.01, 4).scale(0.8, 1, 1.5), k % 2 ? HUE.cream : shade(c, 0.7), [x, 0.0215, 0]);
    for (const x of [-1.49, 1.49]) for (const z of spread(-0.92, 0.92, 17)) y.box([x, 0.006, z], [0.07, 0.008, 0.03], HUE.cream);
  },
  pflanze(y, c) {
    pot(y, 0.22, 0.36, c);
    for (let i = 0; i < 5; i += 1) y.bar([0, 0.3, 0], [Math.sin(i * 1.3) * 0.08, 0.7 + i * 0.1, Math.cos(i * 1.3) * 0.08], 0.012, shade(LEAF, 0.7));
    for (let i = 0; i < 13; i += 1) leaf(y, [Math.sin(i * 2.4) * 0.06, 0.55 + i * 0.058, Math.cos(i * 2.4) * 0.06], i * 2.4, 0.5 - i * 0.017, 0.25, 0.17, i % 3 ? LEAF : 0x7ab04f);
  },
  liege(y, c) {
    for (const x of [-0.3, 0.3]) y.bar([x, 0.3, 0.92], [x, 0.3, -0.25], 0.03, OAK, 6).bar([x, 0.3, -0.25], [x, 0.74, -0.86], 0.03, OAK, 6);
    legs(y, 0.3, 0.7, 0.3, 0.03, OAK);
    y.block([0, 0.32, 0.34], [0.62, 0.09, 1.16], c, 0.04).box([0, 0.58, -0.55], [0.62, 0.09, 0.78], c, [0.625, 0, 0]);
    y.box([0, 0.415, 0.5], [0.63, 0.005, 0.16], HUE.cream).box([0, 0.415, 0.1], [0.63, 0.005, 0.16], HUE.cream);
    y.geo(new THREE.CylinderGeometry(0.075, 0.075, 0.5, 10), HUE.cream, [0, 0.79, -0.74], [0, 0, H]);
  },
  bank(y, c) {
    for (const z of [-0.12, 0.04, 0.2]) y.box([0, 0.45, z], [1.7, 0.04, 0.13], c);
    for (const h of [0.64, 0.82]) y.box([0, h, -0.27 - (h - 0.6) * 0.2], [1.7, 0.13, 0.035], c, [-0.15, 0, 0]);
    for (const x of [-0.7, 0.7]) y.bar([x, 0, 0.22], [x, 0.44, 0.2], 0.03, HUE.plum, 6).bar([x, 0, -0.24], [x, 0.9, -0.32], 0.03, HUE.plum, 6).bar([x, 0.42, 0.24], [x, 0.42, -0.26], 0.025, HUE.plum, 6);
  },
  busch(y, c) {
    y.block([0, 0, 0], [0.9, 0.42, 0.9], shade(OAK, 0.9), 0.04).box([0, 0.4, 0], [0.78, 0.03, 0.78], 0x5a4034);
    for (const h of [0.14, 0.28]) y.box([0, h, 0], [0.915, 0.012, 0.915], shade(OAK, 0.65));
    for (const [x, h, z, r] of [[0, 0.6, 0, 0.32], [0.2, 0.52, 0.18, 0.22], [-0.22, 0.52, -0.14, 0.23], [-0.18, 0.5, 0.2, 0.2], [0.2, 0.5, -0.2, 0.2]] as const) y.ball([x, h, z], r, x ? LEAF : 0x6fae4c);
    for (let i = 0; i < 16; i += 1) y.ball([Math.sin(i * 2.4) * (0.12 + i * 0.018), 0.86 - i * 0.016, Math.cos(i * 2.4) * (0.12 + i * 0.018)], 0.052, i % 4 ? c : HUE.white);
  },
  fernseher(y, c, m) {
    y.block([0, 0.1, 0], [1.9, 0.38, 0.42], OAK, 0.02);
    for (const x of [-0.62, 0, 0.62]) y.box([x, 0.3, 0.215], [0.58, 0.28, 0.02], x ? c : DARK);
    legs(y, 0.85, 0.15, 0.12, 0.025, shade(OAK, 0.7));
    y.box([0, 0.5, 0], [0.5, 0.03, 0.22], DARK).box([0, 0.56, -0.02], [0.08, 0.12, 0.05], DARK).box([0, 1.13, -0.02], [1.8, 1.04, 0.06], DARK);
    m.glow.quad([-0.86, 0.65, 0.016], [0.86, 0.65, 0.016], [0.86, 1.61, 0.016], [-0.86, 1.61, 0.016], SCREEN);
    // Sunset at the sea
    m.glow.quad([-0.86, 0.65, 0.018], [0.86, 0.65, 0.018], [0.86, 1, 0.018], [-0.86, 1, 0.018], 0x2f9c9c).quad([-0.86, 1.0, 0.018], [0.86, 1.0, 0.018], [0.86, 1.2, 0.018], [-0.86, 1.2, 0.018], 0xffc46b).geo(new THREE.CircleGeometry(0.17, 20, 0, Math.PI), 0xff7a45, [0.25, 1.0, 0.02]);
    m.glow.tri([-0.6, 0.86, 0.022], [-0.2, 0.86, 0.022], [-0.36, 1.32, 0.022], HUE.white).quad([-0.68, 0.8, 0.022], [-0.16, 0.8, 0.022], [-0.1, 0.86, 0.022], [-0.74, 0.86, 0.022], HUE.brick);
  },
  kamin(y, c, m) {
    y.box([0, 0.06, 0.05], [1.7, 0.12, 0.7], HUE.stone);
    for (const x of [-0.62, 0.62]) y.box([x, 0.65, 0], [0.4, 1.08, 0.5], c);
    y.box([0, 1.06, 0], [0.9, 0.26, 0.5], c).box([0, 0.62, -0.22], [0.9, 1, 0.06], DARK).box([0, 1.24, 0.03], [1.75, 0.09, 0.62], OAK);
    for (let r = 0; r < 7; r += 1) for (const x of [-0.62, 0.62]) y.box([x + (r % 2 ? 0.08 : -0.07), 0.2 + r * 0.145, 0.253], [0.2, 0.1, 0.012], shade(c, r % 3 ? 0.88 : 1.1));
    for (const [z, a] of [[0.04, 0.4], [-0.05, -0.5], [0, 0.05]] as const) y.geo(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 7), 0x7a5138, [0, 0.19 + Math.abs(a) * 0.12, z], [0, a, H]);
    y.geo(lathe([[0, 0], [0.06, 0], [0.09, 0.1], [0.04, 0.2], [0, 0.2]]), HUE.teal, [-0.6, 1.285, 0]).box([0.5, 1.4, -0.05], [0.26, 0.2, 0.03], HUE.yellow, [-0.12, 0, 0]);
    m.move = { solid: flame(), at: [0, 0.2, 0.02], how: "flame" };
    m.glow.box([0, 0.15, 0], [0.7, 0.03, 0.3], 0xff7a35);
  },
  schreibtisch(y, c, m) {
    y.box([0, 0.73, 0], [1.46, 0.05, 0.72], OAK).box([0.5, 0.42, 0], [0.4, 0.58, 0.62], c);
    for (const h of [0.27, 0.45, 0.62]) y.box([0.5, h, 0.315], [0.35, 0.15, 0.015], shade(c, 1.15)).ball([0.5, h, 0.33], 0.018, HUE.yellow);
    for (const z of [-0.3, 0.3]) y.bar([-0.66, 0, z], [-0.62, 0.71, z], 0.028, shade(OAK, 0.75), 6);
    y.box([-0.1, 0.78, -0.18], [0.24, 0.025, 0.16], DARK).box([-0.1, 0.86, -0.2], [0.05, 0.14, 0.03], DARK).box([-0.1, 1.1, -0.2], [0.78, 0.47, 0.04], DARK).box([-0.1, 0.77, 0.12], [0.44, 0.02, 0.15], HUE.cream).cyl([0.24, 0.77, 0.12], 0.035, 0.02, HUE.cream, undefined, 8);
    m.glow.quad([-0.46, 0.89, -0.177], [0.26, 0.89, -0.177], [0.26, 1.31, -0.177], [-0.46, 1.31, -0.177], 0x9fd9cf);
    for (let i = 0; i < 5; i += 1) m.glow.box([-0.28 + (i % 2) * 0.05, 1.24 - i * 0.07, -0.174], [0.24 + (i % 3) * 0.05, 0.022, 0.002], i % 2 ? HUE.brick : HUE.plum);
  },
  plattenspieler(y, c, m) {
    y.block([0, 0.1, 0], [1.2, 0.56, 0.44], OAK, 0.02);
    for (let i = 0; i < 22; i += 1) y.box([-0.53 + i * 0.026 + (i > 10 ? 0.49 : 0), 0.38, 0.215], [0.018, 0.42, 0.02], [c, HUE.teal, HUE.yellow, HUE.cream, HUE.plum][i % 5]!);
    legs(y, 0.5, 0.15, 0.12, 0.022, shade(OAK, 0.7));
    y.block([-0.22, 0.66, 0], [0.5, 0.09, 0.38], c, 0.02).bar([-0.03, 0.78, -0.12], [-0.13, 0.77, 0.06], 0.008, HUE.steel);
    for (const x of [0.24, 0.48]) y.box([x, 0.8, 0], [0.2, 0.28, 0.24], DARK).cyl([x, 0.76, 0.122], 0.07, 0.01, HUE.steel, [H, 0, 0], 12).cyl([x, 0.88, 0.122], 0.035, 0.01, HUE.steel, [H, 0, 0], 10);
    const disc = new Yard();
    disc.cyl([0, 0, 0], 0.15, 0.012, 0x2a2229, undefined, 20).cyl([0.004, 0.008, 0], 0.05, 0.006, HUE.orange, undefined, 12).box([0.1, 0.0075, 0], [0.09, 0.002, 0.012], 0x6b5f68);
    m.move = { solid: disc, at: [-0.25, 0.765, 0], how: "spin" };
  },
  klavier(y, c) {
    y.box([0, 0.62, -0.16], [1.56, 1.2, 0.32], c).box([0, 1.235, -0.15], [1.6, 0.04, 0.38], shade(c, 0.8)).box([0, 0.66, 0.1], [1.56, 0.1, 0.38], shade(c, 0.85));
    y.box([0, 0.72, 0.16], [1.44, 0.03, 0.18], HUE.white);
    for (let i = 0; i < 27; i += 1) if (![2, 6].includes(i % 7)) y.box([-0.69 + i * 0.0535, 0.742, 0.12], [0.025, 0.025, 0.1], DARK);
    for (const x of [-0.7, 0.7]) y.box([x, 0.32, 0.22], [0.09, 0.62, 0.09], shade(c, 0.8));
    y.box([0, 0.98, 0.03], [0.5, 0.3, 0.015], HUE.cream, [-0.15, 0, 0]);
    for (const h of [0.9, 0.97, 1.04]) y.box([0, h, 0.05 - (h - 0.98) * 0.15], [0.4, 0.008, 0.005], HUE.plum, [-0.15, 0, 0]);
  },
  billard(y, c, m) {
    y.block([0, 0.5, 0], [2.65, 0.3, 1.45], shade(OAK, 0.8), 0.05).box([0, 0.805, 0], [2.4, 0.012, 1.2], c === PIECE_PAINTS[0] ? 0x2f8a63 : c);
    for (const z of [-0.65, 0.65]) y.box([0, 0.825, z], [2.6, 0.06, 0.12], shade(OAK, 0.95));
    for (const x of [-1.25, 1.25]) y.box([x, 0.825, 0], [0.12, 0.06, 1.42], shade(OAK, 0.95));
    for (const x of [-1.16, 0, 1.16]) for (const z of [-0.57, 0.57]) y.cyl([x, 0.835, z], 0.065, 0.05, 0x1f191d, undefined, 12);
    legs(y, 1.05, 0.5, 0.5, 0.08, shade(OAK, 0.7));
    const balls = [HUE.yellow, HUE.brick, HUE.teal, HUE.plum, HUE.orange, LEAF, DARK, HUE.cream, HUE.brick, HUE.yellow];
    // Put away while somebody plays
    const loose = new Yard();
    let i = 0;
    for (let r = 0; r < 4; r += 1) for (let k = 0; k <= r; k += 1) loose.ball([0.5 + r * 0.065, 0.845, (k - r / 2) * 0.075], 0.036, balls[i++]!);
    loose.ball([-0.7, 0.845, 0.05], 0.036, HUE.white).bar([-0.8, 0.86, 0.06], [-1.6 + 0.3, 1.0, 0.13], 0.012, OAK, 6);
    m.move = { solid: loose, at: [0, 0, 0], how: "rest" };
  },
  kicker(y, c, m) {
    const loose = new Yard();
    for (const x of [-0.553, 0.553]) y.box([x, 0.812, 0], [0.006, 0.075, 0.2], 0x2a1f26);
    y.block([0, 0.5, 0], [1.2, 0.265, 0.72], shade(OAK, 0.85), 0.03).box([0, 0.77, 0], [1.08, 0.01, 0.58], LEAF).box([0, 0.776, 0], [0.012, 0.006, 0.58], HUE.white);
    for (const z of [-0.33, 0.33]) y.box([0, 0.84, z], [1.2, 0.18, 0.05], shade(OAK, 0.95));
    for (const x of [-0.58, 0.58]) y.box([x, 0.84, 0], [0.05, 0.18, 0.7], shade(OAK, 0.95));
    legs(y, 0.5, 0.28, 0.5, 0.045, shade(OAK, 0.7));
    for (const [i, x] of spread(-0.46, 0.46, 6).entries()) {
      const mine = i % 2 === 0;
      loose.bar([x, 0.92, -0.5], [x, 0.92, 0.5], 0.01, HUE.steel, 6).cyl([x, 0.92, mine ? 0.54 : -0.54], 0.024, 0.12, DARK, [H, 0, 0], 8);
      const men = i === 0 || i === 5 ? 1 : 3;
      for (let k = 0; k < men; k += 1) loose.box([x, 0.86, (k - (men - 1) / 2) * 0.17], [0.03, 0.13, 0.045], mine ? c : HUE.teal).ball([x, 0.95, (k - (men - 1) / 2) * 0.17], 0.024, 0xf0c39a);
    }
    loose.ball([0.05, 0.79, 0.08], 0.018, HUE.white);
    m.move = { solid: loose, at: [0, 0, 0], how: "rest" };
  },
  automat(y, c, m) {
    y.prism([[0.33, 0], [0.33, 0.85], [0.2, 0.98], [0.1, 1.5], [0.26, 1.6], [0.26, 1.85], [-0.33, 1.85], [-0.33, 0]], () => 0.34, c);
    for (const x of [-0.35, 0.35]) y.prism([[0.36, 0], [0.36, 0.88], [0.24, 1], [0.15, 1.5], [0.3, 1.6], [0.3, 1.87], [-0.35, 1.87], [-0.35, 0]], () => 0.018, HUE.plum, x);
    y.box([-0.12, 0.965, 0.25], [0.02, 0.1, 0.02], DARK, [0.3, 0, 0]).ball([-0.12, 1.02, 0.27], 0.03, HUE.yellow);
    for (const [k, x] of [0.02, 0.1, 0.18].entries()) y.cyl([x, 0.93, 0.26], 0.025, 0.02, [HUE.teal, HUE.yellow, HUE.cream][k]!, [0.75, 0, 0], 10);
    m.glow.quad([-0.27, 1.03, 0.2], [0.27, 1.03, 0.2], [0.27, 1.44, 0.122], [-0.27, 1.44, 0.122], 0x3b2f5c).box([0, 1.73, 0.268], [0.6, 0.19, 0.01], HUE.yellow);
    for (let r = 0; r < 3; r += 1) for (let k = 0; k < 5; k += 1) m.glow.box([-0.18 + k * 0.09, 1.38 - r * 0.07, 0.14 + r * 0.0135], [0.05, 0.035, 0.012], [0xff6a4d, 0x8fe3c8, 0xffd05e][r]!);
    m.glow.box([0.05, 1.08, 0.196], [0.08, 0.03, 0.012], HUE.white).box([0.05, 1.16, 0.182], [0.012, 0.05, 0.012], HUE.white);
  },
  boxsack(y, c, m) {
    y.cyl([0, 0.03, -0.25], 0.3, 0.06, HUE.plum, undefined, 16).bar([0, 0, -0.3], [0, 2.08, -0.3], 0.04, HUE.plum, 8).bar([0, 2.05, -0.32], [0, 2.05, 0.06], 0.035, HUE.plum, 8);
    const sack = new Yard();
    sack.bar([0, 0, 0], [0, -0.35, 0], 0.012, HUE.steel).cyl([0, -0.85, 0], 0.17, 1, c, undefined, 16).cyl([0, -0.5, 0], 0.175, 0.1, HUE.cream, undefined, 16).cyl([0, -1.2, 0], 0.175, 0.1, HUE.cream, undefined, 16);
    m.move = { solid: sack, at: [0, 2.03, 0.04], how: "sway" };
  },
  aquarium(y, c, m) {
    y.block([0, 0, 0], [1.7, 0.7, 0.55], c, 0.03);
    for (const x of [-0.42, 0.42]) y.box([x, 0.36, 0.28], [0.78, 0.58, 0.02], shade(c, 1.15)).ball([x * 0.25, 0.38, 0.3], 0.02, HUE.yellow);
    y.box([0, 0.74, 0], [1.6, 0.07, 0.48], 0xe8c987).box([0, 1.36, 0], [1.66, 0.08, 0.54], DARK);
    for (const x of [-0.81, 0.81]) for (const z of [-0.25, 0.25]) y.box([x, 1.03, z], [0.03, 0.62, 0.03], DARK);
    for (const [x, h] of [[-0.6, 0.38], [-0.5, 0.25], [0.55, 0.42], [0.66, 0.28], [0.1, 0.22]] as const) for (const k of [-1, 0, 1]) leaf(y, [x, 0.77, -0.05], k * 1.8 + x, h * 0.5, 0.07, h, k ? LEAF : 0x7ab04f);
    y.geo(new THREE.DodecahedronGeometry(0.13).scale(1.3, 0.8, 1), HUE.stone, [-0.15, 0.82, 0.02]).cyl([0.3, 0.86, 0], 0.09, 0.2, HUE.orange, undefined, 8);
    m.glow.box([0, 1.03, -0.235], [1.58, 0.56, 0.01], 0x4fb8c4);
    const fish = new Yard();
    for (const [i, x] of [-0.5, -0.15, 0.2, 0.52].entries()) fish.geo(fishGeometry().scale(0.09, 0.09, 0.09), [HUE.orange, HUE.yellow, HUE.brick, HUE.cream][i]!, [x, (i % 3) * 0.13 - 0.1, (i % 2) * 0.12 - 0.05]);
    m.move = { solid: fish, at: [0, 1.03, 0.02], how: "fish" };
  },
  disco(y, _c, m) {
    y.cyl([0, 0.02, 0], 0.2, 0.04, HUE.plum, undefined, 16).bar([0, 0, -0.12], [0, 2.25, -0.12], 0.02, HUE.plum, 6).bar([0, 2.24, -0.12], [0, 2.24, 0.04], 0.015, HUE.plum, 6).bar([0, 2.24, 0.03], [0, 2.1, 0.03], 0.006, HUE.steel);
    const ball = new Yard();
    const cuts = [HUE.white, 0xffe2a4, 0x9fd4dc, 0xffb3a0, HUE.cream];
    for (let r = 0; r < 9; r += 1) for (let k = 0; k < 16; k += 1) {
      const [a, b] = [r, r + 1].map((n) => (n / 9) * Math.PI) as [number, number];
      const [u, v] = [k, k + 0.9].map((n) => (n / 16) * Math.PI * 2) as [number, number];
      const p = (t: number, f: number): P3 => [Math.sin(t) * Math.sin(f) * 0.2, Math.cos(t) * 0.2, Math.sin(t) * Math.cos(f) * 0.2];
      ball.quad(p(b, u), p(b, v), p(a, v), p(a, u), cuts[(r * 7 + k * 3) % 5]!);
    }
    m.move = { solid: ball, at: [0, 1.9, 0.03], how: "spin" };
    m.glow.ball([0, 2.27, -0.12], 0.04, 0xffd27a);
  },
  kaktus(y, c) {
    pot(y, 0.24, 0.34, c);
    const arm = (at: P3, r: number, h: number): void => {
      const g = new THREE.CapsuleGeometry(r, h, 3, 10);
      y.geo(g, 0x4f9a5a, [at[0], at[1] + h / 2, at[2]]);
      for (let i = 0; i < 5; i += 1) y.box([at[0] + Math.sin(i * 1.257) * r, at[1] + h / 2, at[2] + Math.cos(i * 1.257) * r], [0.014, h, 0.014], 0xcfe0a0);
    };
    arm([0, 0.36, 0], 0.14, 0.98);
    y.bar([0.1, 0.8, 0], [0.3, 0.82, 0], 0.07, 0x4f9a5a, 8).bar([-0.1, 0.62, 0], [-0.27, 0.64, 0], 0.065, 0x4f9a5a, 8);
    arm([0.3, 0.84, 0], 0.075, 0.28);
    arm([-0.27, 0.66, 0], 0.07, 0.2);
    y.ball([0, 1.5, 0], 0.07, 0xff7a62).ball([0.3, 1.21, 0], 0.045, HUE.yellow);
  },
  katze(y, c, m) {
    const fur = c === PIECE_PAINTS[0] ? 0xe08a45 : c;
    y.geo(lathe([[0, 0], [0.32, 0], [0.36, 0.1], [0.3, 0.14], [0.24, 0.07], [0, 0.06]], 18), HUE.teal);
    y.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.24, 0.13, 0.19), fur, [0, 0.16, 0]).geo(new THREE.IcosahedronGeometry(1, 2).scale(0.1, 0.09, 0.1), fur, [0.17, 0.26, 0.1]);
    for (const x of [0.115, 0.225]) y.geo(new THREE.ConeGeometry(0.035, 0.07, 4), shade(fur, 0.8), [x, 0.35, 0.09]).ball([x, 0.27, 0.19], 0.011, DARK);
    y.ball([0.17, 0.245, 0.2], 0.012, 0xff9a86).ball([0.17, 0.225, 0.165], [0.05, 0.035, 0.04], HUE.cream);
    for (const x of [-0.12, -0.03, 0.06]) y.box([x, 0.28, 0], [0.03, 0.02, 0.2], shade(fur, 0.72));
    const tail = new Yard();
    tail.bar([0, 0, 0], [-0.1, 0.02, 0.12], 0.03, fur, 7).bar([-0.1, 0.02, 0.12], [-0.03, 0.05, 0.22], 0.028, fur, 7).ball([-0.03, 0.05, 0.22], 0.032, HUE.cream);
    m.move = { solid: tail, at: [-0.2, 0.14, 0.02], how: "tail" };
  },
  hund(y, c, m) {
    const fur = c === PIECE_PAINTS[0] ? 0xc98a4e : c;
    y.geo(lathe([[0, 0], [0.34, 0], [0.38, 0.12], [0.32, 0.16], [0.27, 0.06], [0, 0.05]], 20), HUE.brick);
    y.geo(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 20), HUE.cream, [0, 0.07, 0]);
    // Only for the picture and from above: in the home the real one runs around (homePet.ts)
    const dog = new Yard();
    const blob = (at: P3, size: P3, color: number): Yard => dog.geo(new THREE.IcosahedronGeometry(1, 2).scale(...size), color, at);
    blob([0, 0.24, -0.05], [0.13, 0.15, 0.17], fur); blob([0, 0.33, 0.05], [0.12, 0.16, 0.11], fur); blob([0, 0.29, 0.13], [0.075, 0.1, 0.05], HUE.cream);
    blob([0, 0.54, 0.09], [0.115, 0.105, 0.115], fur); blob([0, 0.5, 0.19], [0.055, 0.05, 0.07], HUE.cream); dog.ball([0, 0.52, 0.26], 0.022, DARK);
    for (const x of [-1, 1]) { dog.ball([x * 0.05, 0.57, 0.19], 0.016, DARK); blob([x * 0.115, 0.52, 0.07], [0.03, 0.085, 0.05], 0x6d4534); dog.bar([x * 0.06, 0.28, 0.13], [x * 0.065, 0.09, 0.17], 0.032, fur, 8); blob([x * 0.065, 0.09, 0.19], [0.04, 0.028, 0.055], HUE.cream); }
    dog.cyl([0, 0.44, 0.08], 0.09, 0.03, 0xd9482c, [0.3, 0, 0], 14).bar([0.02, 0.16, -0.2], [0.12, 0.26, -0.27], 0.022, fur, 7);
    m.move = { solid: dog, at: [0, 0, 0], how: "rest" };
  },
  schirm(y, c) {
    y.cyl([0, 0.05, 0], 0.27, 0.1, HUE.stone, undefined, 16).bar([0, 0, 0], [0, 2.45, 0], 0.03, OAK, 8);
    for (let i = 0; i < 8; i += 1) {
      const [a, b] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4];
      const p = (t: number, r: number, h: number): P3 => [Math.sin(t) * r, h, Math.cos(t) * r];
      const color = i % 2 ? HUE.cream : c;
      y.tri(p(a, 1.24, 2), p(b, 1.24, 2), [0, 2.46, 0], color).tri(p(b, 1.24, 1.99), p(a, 1.24, 1.99), [0, 2.45, 0], shade(color, 0.8));
      y.quad(p(a, 1.24, 1.86), p(b, 1.24, 1.86), p(b, 1.24, 2), p(a, 1.24, 2), color).quad(p(b, 1.235, 1.86), p(a, 1.235, 1.86), p(a, 1.235, 2), p(b, 1.235, 2), shade(color, 0.8));
    }
    y.ball([0, 2.49, 0], 0.05, HUE.yellow);
  },
  grill(y, c, m) {
    for (const [x, z] of [[-0.25, 0.2], [0.25, 0.2], [0, -0.24]] as const) y.bar([x * 1.2, 0, z * 1.2], [x * 0.7, 0.6, z * 0.7], 0.022, HUE.steel, 6);
    y.geo(new THREE.SphereGeometry(0.33, 18, 8, 0, Math.PI * 2, H, H), c, [0, 0.86, 0]).geo(new THREE.CylinderGeometry(0.345, 0.345, 0.03, 20), DARK, [0, 0.86, 0]);
    for (const x of spread(-0.24, 0.24, 9)) y.box([x, 0.885, 0], [0.01, 0.01, Math.sqrt(0.32 ** 2 - x * x) * 2], HUE.steel);
    for (const [x, z] of [[-0.1, -0.08], [0.02, 0.1], [0.14, -0.05]] as const) y.geo(new THREE.CapsuleGeometry(0.026, 0.13, 3, 7), 0xb5512e, [x, 0.915, z], [H, 0, 0.5]);
    y.box([0.42, 0.84, 0], [0.16, 0.02, 0.3], OAK);
    m.glow.cyl([0, 0.868, 0], 0.29, 0.012, 0xff7a35, undefined, 18);
  },
  feuerschale(y, _c, m) {
    y.geo(lathe([[0, 0.14], [0.2, 0.14], [0.44, 0.34], [0.47, 0.34], [0.22, 0.08], [0, 0.08]], 18), 0x6b4a3e);
    for (let i = 0; i < 3; i += 1) y.bar([Math.sin(i * 2.1) * 0.3, 0, Math.cos(i * 2.1) * 0.3], [Math.sin(i * 2.1) * 0.22, 0.16, Math.cos(i * 2.1) * 0.22], 0.025, DARK);
    for (let i = 0; i < 4; i += 1) y.geo(new THREE.CylinderGeometry(0.04, 0.045, 0.5, 7), 0x7a5138, [0, 0.27, 0], [0, i * 0.8, H - 0.3]);
    m.move = { solid: flame(), at: [0, 0.24, 0], how: "flame" };
  },
  haengematte(y, c) {
    for (const s of [-1, 1]) y.bar([s * 0.85, 0.03, -0.45], [s * 0.85, 0.03, 0.45], 0.035, shade(OAK, 0.8), 6).bar([s * 0.85, 0.03, 0], [s * 1.42, 1.32, 0], 0.045, OAK, 8);
    y.bar([-0.9, 0.05, 0], [0.9, 0.05, 0], 0.04, OAK, 8);
    const N = 12;
    const point = (i: number, k: number): P3 => { const u = (i / N) * 2 - 1; return [u * 1.05, 0.98 - 0.52 * (1 - u * u) + k * k * 0.14 * (1 - u * u * 0.5), k * 0.4 * (1 - u ** 4 * 0.4)]; };
    for (let i = 0; i < N; i += 1) for (let k = 0; k < 4; k += 1) {
      const [a, b] = [k / 2 - 1, (k + 1) / 2 - 1];
      const color = i % 3 === 1 ? HUE.cream : c;
      y.quad(point(i, b), point(i + 1, b), point(i + 1, a), point(i, a), color).quad(point(i, a), point(i + 1, a), point(i + 1, b), point(i, b), shade(color, 0.8));
    }
    for (const s of [0, N]) for (const k of [-1, -0.5, 0, 0.5, 1]) y.bar(point(s, k), [s ? 1.4 : -1.4, 1.27, 0], 0.008, HUE.rope);
  },
  palme(y, c) {
    y.geo(lathe([[0, 0], [0.42, 0], [0.46, 0.18], [0.36, 0.2], [0, 0.16]], 12), c === PIECE_PAINTS[0] ? HUE.cream : c);
    let from: P3 = [0, 0, 0];
    for (let i = 1; i <= 8; i += 1) {
      const to: P3 = [Math.sin(i * 0.16) * 0.42 - 0.02, i * 0.45, 0];
      y.bar(from, to, 0.13 - i * 0.007, i % 2 ? 0xa87a4c : 0x94693f, 8);
      from = to;
    }
    for (let i = 0; i < 9; i += 1) leaf(y, from, i * 0.7, 1.5 - (i % 3) * 0.12, 0.42, 0.75, i % 2 ? LEAF : 0x74ad4a);
    for (const a of [0, 2.1, 4.2]) y.ball([from[0] + Math.sin(a) * 0.13, from[1] - 0.12, Math.cos(a) * 0.13], 0.095, 0x8a5a3a);
  },
  whirlpool(y, c, m) {
    y.geo(lathe([[0, 0], [1.08, 0], [1.1, 0.8], [1.1, 0.88], [0.86, 0.88], [0.84, 0.4], [0, 0.4]], 28), OAK);
    for (let i = 0; i < 28; i += 1) { const a = (i / 28) * Math.PI * 2; y.box([Math.sin(a) * 1.095, 0.4, Math.cos(a) * 1.095], [0.02, 0.78, 0.02], shade(OAK, 0.72), [0, a, 0]); }
    for (const h of [0.16, 0.66]) y.geo(new THREE.TorusGeometry(1.105, 0.022, 5, 32).rotateX(H), HUE.steel, [0, h, 0]);
    m.glow.cyl([0, 0.76, 0], 0.85, 0.02, 0x66cfd6, undefined, 26);
    for (let i = 0; i < 22; i += 1) m.glow.ball([Math.sin(i * 2.4) * (0.1 + i * 0.032), 0.77, Math.cos(i * 2.4) * (0.1 + i * 0.032)], [0.07, 0.025, 0.07], 0xf0fbff);
    y.block([0.95, 0, 0.72], [0.5, 0.3, 0.36], shade(OAK, 0.85), 0.03).ball([0.55, 0.95, -0.78], [0.05, 0.09, 0.05], c);
  },
  korb(y, c) {
    y.box([0, 0.06, -0.4], [0.8, 0.12, 0.4], HUE.plum).bar([0, 0, -0.45], [0, 2.7, -0.45], 0.05, HUE.plum, 8).bar([0, 2.6, -0.45], [0, 2.7, -0.12], 0.035, HUE.plum, 6);
    y.box([0, 2.8, -0.1], [0.98, 0.72, 0.04], HUE.white).box([0, 2.72, -0.075], [0.36, 0.28, 0.012], c).box([0, 2.72, -0.07], [0.3, 0.22, 0.012], HUE.white);
    y.geo(new THREE.TorusGeometry(0.21, 0.015, 6, 20).rotateX(H), c, [0, 2.56, 0.16]);
    for (let i = 0; i < 12; i += 1) { const [a, b] = [(i / 12) * 6.283, ((i + 1) / 12) * 6.283]; y.bar([Math.sin(a) * 0.21, 2.56, 0.16 + Math.cos(a) * 0.21], [Math.sin(b) * 0.13, 2.24, 0.16 + Math.cos(b) * 0.13], 0.005, HUE.white).bar([Math.sin(b) * 0.21, 2.56, 0.16 + Math.cos(b) * 0.21], [Math.sin(a) * 0.13, 2.24, 0.16 + Math.cos(a) * 0.13], 0.005, HUE.white); }
    y.geo(new THREE.IcosahedronGeometry(0.12, 2), HUE.orange, [0.3, 0.12, 0.35]);
  },
  zwerg(y, c) {
    y.cyl([0, 0.05, 0], 0.19, 0.1, LEAF, undefined, 12).geo(lathe([[0, 0], [0.15, 0], [0.17, 0.14], [0.1, 0.28], [0, 0.28]], 12), HUE.teal, [0, 0.12, 0]).cyl([0, 0.24, 0], 0.165, 0.035, DARK, undefined, 12).box([0, 0.24, 0.165], [0.05, 0.045, 0.015], HUE.yellow);
    for (const x of [-0.07, 0.07]) y.ball([x, 0.12, 0.08], [0.06, 0.045, 0.09], DARK);
    y.ball([0, 0.44, 0], 0.105, 0xf0bf96).ball([0, 0.38, 0.05], [0.115, 0.12, 0.08], HUE.white).ball([0, 0.45, 0.11], 0.032, 0xe59a78);
    for (const x of [-0.042, 0.042]) y.ball([x, 0.485, 0.085], 0.013, DARK);
    y.geo(new THREE.ConeGeometry(0.13, 0.32, 12), c, [0, 0.64, -0.01], [-0.12, 0, 0]);
    for (const s of [-1, 1]) y.bar([s * 0.11, 0.35, 0], [s * 0.17, 0.24, 0.09], 0.035, HUE.teal, 7).ball([s * 0.17, 0.23, 0.1], 0.035, 0xf0bf96);
    y.bar([0.18, 0.08, 0.11], [0.18, 0.62, 0.11], 0.011, OAK).box([0.18, 0.66, 0.11], [0.08, 0.12, 0.02], HUE.steel);
  },
  lichterkette(y, _c, m) {
    for (const x of [-1.95, 1.95]) y.bar([x, 0, 0], [x, 2.36, 0], 0.035, OAK, 6);
    const p = (t: number): P3 => [-1.95 + 3.9 * t, 2.32 - Math.sin(t * Math.PI) * 0.4, 0];
    for (let i = 0; i < 12; i += 1) y.bar(p(i / 12), p((i + 1) / 12), 0.008, DARK);
    for (let i = 1; i < 12; i += 1) { const [x, h] = p(i / 12); m.glow.ball([x, h - 0.07, 0], 0.055, [0xffd27a, 0xff9a62, 0x8fe3c8, 0xfff0c8][i % 4]!); }
  },
  ente(y) {
    y.geo(new THREE.TorusGeometry(0.34, 0.15, 10, 22).rotateX(H), HUE.yellow, [0, 0.08, 0]).ball([0, 0.12, -0.42], [0.1, 0.12, 0.14], HUE.yellow);
    y.geo(new THREE.CylinderGeometry(0.1, 0.15, 0.35, 12), HUE.yellow, [0, 0.35, 0.32]).geo(new THREE.IcosahedronGeometry(0.19, 2), HUE.yellow, [0, 0.62, 0.34]);
    y.ball([0, 0.58, 0.55], [0.1, 0.04, 0.12], HUE.orange);
    for (const x of [-0.1, 0.1]) y.ball([x, 0.68, 0.48], 0.032, DARK).ball([x * 1.1, 0.695, 0.505], 0.01, HUE.white);
  },
  einhorn(y, c) {
    y.geo(new THREE.TorusGeometry(0.58, 0.22, 10, 26).rotateX(H), HUE.white, [0, 0.12, 0]);
    y.geo(new THREE.CylinderGeometry(0.14, 0.2, 0.6, 12), HUE.white, [0, 0.55, 0.62], [0.25, 0, 0]).geo(new THREE.IcosahedronGeometry(1, 2).scale(0.19, 0.18, 0.28), HUE.white, [0, 0.92, 0.78]).geo(new THREE.ConeGeometry(0.05, 0.32, 8), HUE.yellow, [0, 1.17, 0.82], [0.35, 0, 0]);
    for (const x of [-0.1, 0.1]) y.geo(new THREE.ConeGeometry(0.045, 0.14, 5), HUE.white, [x, 1.1, 0.66]).ball([x * 1.7, 0.96, 0.88], 0.028, DARK);
    for (const [i, col] of [c, HUE.orange, HUE.yellow, HUE.teal, 0xa67ac0].entries()) y.ball([0, 1.02 - i * 0.15, 0.6 - i * 0.045], [0.075, 0.12, 0.1], col).ball([0, 0.24 + i * 0.06, -0.8 - i * 0.03], [0.05, 0.08, 0.07], col);
  },
};

function flame(): Yard {
  const y = new Yard();
  for (const [x, z, h, r, color] of [[0, 0, 0.44, 0.13, 0xff7a35], [0.13, 0.05, 0.3, 0.09, 0xff8f3f], [-0.13, -0.03, 0.33, 0.1, 0xff6a2c], [0, 0.03, 0.27, 0.075, 0xffd35e], [0.06, 0.07, 0.17, 0.05, 0xfff0b0]] as const) y.geo(lathe([[0, 0], [r, h * 0.18], [r * 0.72, h * 0.5], [0, h]], 7), color, [x, 0, z]);
  return y;
}

export function homeModel(id: string, color: number): HomeModel {
  const m: HomeModel = { solid: new Yard(), glow: new Yard() };
  if (homeKind(id)) BUILD[id]?.(m.solid, PIECE_PAINTS[color] ?? PIECE_PAINTS[0], m);
  return m;
}
/** Whether another colour makes a difference. */
export const hasPaint = (id: string): boolean => !["lampe", "disco", "feuerschale", "lichterkette", "ente"].includes(id);
