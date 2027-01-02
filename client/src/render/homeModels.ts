/** Furniture for the own home. Every model stands on y = 0, looks to +z and keeps to the size in shared/home.ts. */
import * as THREE from "three";
import { FISH_SPECIES, PIECE_PAINTS, homeKind, paintOf } from "../../../shared/src/index.ts";
import { fishGeometry } from "./diveScene.ts";
import { wallModel, type Honours } from "./trophies.ts";
import { rampGeometry } from "./skateModels.ts";
import { HUE, Yard, spread, type P3 } from "./shipyard.ts";

/** `glow` shines by itself and goes out when the thing is switched off; `move` is stirred by the scene. */
export interface HomeModel { /** A finished shape instead of `solid`. */ shape?: THREE.BufferGeometry; solid: Yard; glow: Yard; move?: { solid: Yard; at: P3; how: "flame" | "spin" | "fish" | "tail" | "sway" | "rest" } }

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

/** One cinema chair around x. */
function cinemaSeat(y: Yard, x: number, c: number): void {
  y.block([x, 0.08, 0.05], [0.6, 0.3, 0.66], DARK, 0.04).block([x, 0.36, 0.12], [0.58, 0.14, 0.62], c, 0.06);
  y.geo(new THREE.BoxGeometry(0.58, 0.72, 0.16), c, [x, 0.74, -0.28], [-0.16, 0, 0]).geo(new THREE.BoxGeometry(0.44, 0.2, 0.1), shade(c, 1.12), [x, 0.98, -0.25], [-0.16, 0, 0]);
  for (const h of [0.58, 0.72, 0.86]) y.geo(new THREE.BoxGeometry(0.54, 0.012, 0.02), shade(c, 0.72), [x, h, -0.215 - (h - 0.58) * 0.16], [-0.16, 0, 0]);
}
const armrest = (y: Yard, x: number, cup = true): void => {
  y.block([x, 0.1, 0.08], [0.16, 0.5, 0.7], DARK, 0.03);
  if (cup) y.cyl([x, 0.63, 0.3], 0.05, 0.1, HUE.cream, undefined, 12).cyl([x, 0.685, 0.3], 0.052, 0.012, HUE.brick, undefined, 12);
};

const BUILD: Record<string, (y: Yard, c: number, m: HomeModel, n?: number) => void> = {
  crossbock(y, c) {
    // Stand
    y.box([0, 0.38, 0], [0.36, 0.06, 0.56], HUE.yellow).box([0, 0.03, 0], [0.66, 0.06, 0.8], DARK);
    for (const a of [-1, 1]) for (const b of [-1, 1]) y.bar([a * 0.28, 0.05, b * 0.34], [a * 0.14, 0.36, b * 0.22], 0.024, HUE.steel, 7);
    // Wheels with knobs
    for (const z of [0.66, -0.62]) {
      y.geo(new THREE.TorusGeometry(0.27, 0.06, 8, 22).rotateY(H), DARK, [0, 0.72, z]).geo(new THREE.TorusGeometry(0.2, 0.014, 6, 20).rotateY(H), HUE.yellow, [0, 0.72, z]).cyl([0, 0.72, z], 0.05, 0.16, HUE.steel, [0, 0, H], 10);
      for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; y.box([0, 0.72 + Math.sin(a) * 0.335, z + Math.cos(a) * 0.335], [0.1, 0.035, 0.035], DARK, [-a, 0, 0]); }
      for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI; y.bar([0, 0.72 + Math.sin(a) * 0.2, z + Math.cos(a) * 0.2], [0, 0.72 - Math.sin(a) * 0.2, z - Math.cos(a) * 0.2], 0.006, HUE.steel, 4); }
    }
    // Engine, frame, tank, seat, fenders
    y.block([0, 0.5, 0.02], [0.24, 0.3, 0.34], HUE.steel, 0.05).cyl([0, 0.84, 0.1], 0.09, 0.2, 0x8c8f92, [0.3, 0, 0], 12).cyl([0.13, 0.62, 0], 0.09, 0.05, DARK, [0, 0, H], 14);
    y.bar([0, 0.5, 0.2], [0, 1.12, 0.36], 0.03, c, 8).bar([0, 0.98, -0.3], [0, 1.1, 0.34], 0.03, c, 8).bar([0, 0.62, -0.1], [0, 0.98, -0.34], 0.026, c, 8);
    for (const x of [-0.08, 0.08]) y.bar([x, 0.62, -0.08], [x, 0.72, -0.62], 0.024, HUE.steel, 7).bar([x, 0.72, 0.66], [x, 1.2, 0.42], 0.026, HUE.steel, 8).bar([x, 0.9, 0.57], [x, 1.2, 0.42], 0.034, c, 8);
    y.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.13, 0.13, 0.24), c, [0, 1.1, 0.16]).block([0, 1.06, -0.24], [0.2, 0.08, 0.62], DARK, 0.03);
    for (const x of [-0.14, 0.14]) y.box([x, 0.98, 0.24], [0.03, 0.24, 0.3], c, [0.25, 0, 0]).box([x * 0.95, 0.94, -0.4], [0.03, 0.2, 0.3], HUE.white);
    y.geo(new THREE.BoxGeometry(0.16, 0.025, 0.56), c, [0, 1.09, 0.72], [-0.1, 0, 0]).geo(new THREE.BoxGeometry(0.17, 0.025, 0.46), c, [0, 1.14, -0.68], [0.3, 0, 0]);
    y.bar([-0.34, 1.34, 0.32], [0.34, 1.34, 0.32], 0.016, HUE.steel, 7).box([0, 1.2, 0.5], [0.22, 0.24, 0.025], HUE.white, [-0.25, 0, 0]);
    for (const x of [-0.31, 0.31]) y.bar([x - 0.06, 1.34, 0.32], [x + 0.06, 1.34, 0.32], 0.024, DARK, 7);
    y.bar([0.13, 0.7, 0.1], [0.14, 0.74, -0.2], 0.03, HUE.steel, 8).bar([0.14, 0.74, -0.2], [0.14, 0.92, -0.6], 0.045, 0xb8bcc0, 9);
  },
  toolwagen(y, c) {
    for (const x of [-0.38, 0.38]) for (const z of [-0.15, 0.15]) y.cyl([x, 0.06, z], 0.06, 0.05, DARK, [0, 0, H], 12);
    y.block([0, 0.12, 0], [0.92, 0.78, 0.44], c, 0.03).block([0, 0.9, 0], [0.96, 0.05, 0.48], DARK, 0.02);
    for (const [h, tall] of [[0.24, 0.18], [0.44, 0.15], [0.6, 0.12], [0.74, 0.1]] as const) y.box([0, h, 0.225], [0.84, tall, 0.02], shade(c, 1.12)).box([0, h + tall * 0.28, 0.245], [0.6, 0.02, 0.025], HUE.steel);
    y.bar([0.5, 0.72, -0.16], [0.5, 0.72, 0.16], 0.016, HUE.steel, 7);
    y.box([-0.25, 0.97, 0.05], [0.3, 0.03, 0.05], HUE.steel, [0, 0.4, 0]).cyl([0.2, 1.01, -0.06], 0.05, 0.14, HUE.teal, undefined, 12).cyl([0.33, 0.99, 0.04], 0.045, 0.1, HUE.yellow, undefined, 12);
  },
  reifenregal(y, c) {
    for (const x of [-0.7, 0.7]) for (const z of [-0.26, 0.26]) y.box([x, 0.95, z], [0.05, 1.9, 0.05], c);
    for (const h of [0.14, 0.78, 1.42]) {
      for (const z of [-0.2, 0.2]) y.bar([-0.7, h, z], [0.7, h, z], 0.024, HUE.steel, 7);
      for (const [i, x] of [-0.5, -0.17, 0.17, 0.5].entries()) y.geo(new THREE.TorusGeometry(0.2, 0.08, 8, 20).rotateY(H), DARK, [x, h + 0.25, 0]).cyl([x, h + 0.25, 0], 0.14, 0.1, i % 2 ? HUE.steel : HUE.yellow, [0, 0, H], 14);
    }
  },
  kompressor(y, c) {
    y.cyl([0, 0.34, 0], 0.2, 0.8, c, [0, 0, H], 20).ball([-0.4, 0.34, 0], [0.08, 0.2, 0.2], c).ball([0.4, 0.34, 0], [0.08, 0.2, 0.2], c);
    for (const x of [-0.3, 0.3]) y.cyl([x, 0.09, 0.15], 0.09, 0.05, DARK, [0, 0, H], 14).cyl([x, 0.09, -0.15], 0.09, 0.05, DARK, [0, 0, H], 14);
    y.block([-0.12, 0.54, 0], [0.36, 0.24, 0.26], DARK, 0.03).cyl([0.2, 0.66, 0], 0.07, 0.22, HUE.steel, undefined, 12);
    for (const h of [0.6, 0.66, 0.72]) y.cyl([0.2, h, 0], 0.1, 0.014, HUE.steel, undefined, 14);
    y.cyl([0.36, 0.6, 0.06], 0.05, 0.03, HUE.cream, [H, 0, 0], 14).bar([0.47, 0.5, -0.12], [0.47, 0.86, -0.12], 0.016, HUE.steel, 7).bar([0.47, 0.86, -0.12], [0.47, 0.86, 0.12], 0.018, DARK, 7);
    y.geo(new THREE.TorusGeometry(0.13, 0.018, 7, 22), HUE.orange, [-0.12, 0.34, 0.215]);
  },
  werkzeugwand(y, c) {
    y.box([0, 1.85, -0.1], [1.46, 0.86, 0.03], shade(c, 1.06)).box([0, 2.29, -0.08], [1.5, 0.04, 0.07], OAK).box([0, 1.42, -0.06], [1.5, 0.04, 0.12], OAK);
    for (const [i, x] of [-0.62, -0.5, -0.38, -0.27].entries()) y.bar([x, 1.68, -0.06], [x, 2.1 - i * 0.05, -0.06], 0.014, HUE.steel, 6).geo(new THREE.TorusGeometry(0.035, 0.013, 6, 12), HUE.steel, [x, 2.13 - i * 0.05, -0.06]);
    y.box([0, 1.84, -0.06], [0.04, 0.44, 0.03], OAK).box([0, 2.08, -0.05], [0.22, 0.09, 0.06], HUE.steel);
    for (let i = 0; i < 4; i += 1) y.cyl([0.24 + i * 0.1, 2.06, -0.06], 0.022, 0.14, [HUE.brick, HUE.yellow, HUE.teal, HUE.orange][i]!, undefined, 8).bar([0.24 + i * 0.1, 1.99, -0.06], [0.24 + i * 0.1, 1.82, -0.06], 0.008, HUE.steel);
    for (let i = 0; i < 4; i += 1) y.cyl([0.24 + i * 0.11, 1.5, -0.05], 0.042, 0.12, [HUE.teal, HUE.cream, HUE.brick, HUE.yellow][i]!, undefined, 10);
  },
  zapfsaeule(y, c, m) {
    y.block([0, 0, 0], [0.64, 0.12, 0.56], DARK, 0.03).block([0, 0.12, 0], [0.54, 1.28, 0.42], c, 0.07).box([0, 1.02, 0.215], [0.4, 0.38, 0.02], HUE.cream);
    for (const [i, h] of [1.1, 0.98].entries()) for (let k = 0; k < 4; k += 1) y.box([-0.12 + k * 0.08, h, 0.23], [0.06, 0.08, 0.01], i ? HUE.brick : DARK);
    y.box([0, 0.55, 0.215], [0.4, 0.4, 0.02], shade(c, 0.85)).box([0, 1.44, 0], [0.4, 0.1, 0.26], HUE.steel);
    y.bar([0.3, 1.16, 0], [0.34, 0.7, 0.08], 0.022, DARK, 7).bar([0.34, 0.7, 0.08], [0.3, 0.3, 0.04], 0.022, DARK, 7).box([0.31, 1.16, 0.03], [0.05, 0.2, 0.07], HUE.steel);
    m.glow.ball([0, 1.7, 0], [0.24, 0.23, 0.1], 0xfff0cc).box([0, 1.7, 0.1], [0.24, 0.07, 0.02], HUE.brick);
  },
  neon(y, c, m) {
    y.box([0, 1.85, -0.105], [1.4, 0.62, 0.03], DARK);
    // Wave and bolt
    const wave = (h: number, color: number): void => { for (let i = 0; i < 12; i += 1) { const p = (k: number): P3 => [-0.58 + k * 0.055, h + Math.sin(k * 0.95) * 0.055, -0.05]; m.glow.bar(p(i), p(i + 1), 0.016, color, 6); } };
    wave(1.95, c); wave(1.82, 0x8fe6e0); wave(1.69, 0xfff0c0);
    const bolt: P3[] = [[0.42, 2.08, -0.05], [0.24, 1.84, -0.05], [0.4, 1.84, -0.05], [0.3, 1.62, -0.05], [0.56, 1.92, -0.05], [0.4, 1.92, -0.05], [0.5, 2.08, -0.05], [0.42, 2.08, -0.05]];
    for (let i = 0; i < 7; i += 1) m.glow.bar(bolt[i]!, bolt[i + 1]!, 0.017, 0xffd35e, 6);
  },
  leinwand(y, c, m) {
    y.box([0, 0.06, 0], [2.96, 0.12, 0.44], DARK).box([0, 1.5, -0.08], [2.9, 1.86, 0.06], DARK).box([0, 2.5, -0.05], [3, 0.16, 0.16], DARK);
    for (const x of [-1.42, 1.42]) { y.box([x, 1.3, 0.02], [0.14, 2.4, 0.2], c); for (const d of [-0.045, 0, 0.045]) y.cyl([x + d, 1.3, 0.13], 0.028, 2.36, shade(c, d ? 0.9 : 1.1), undefined, 8); }
    y.box([0, 0.3, 0.02], [2.7, 0.34, 0.2], shade(DARK, 1.3));
    const g = m.glow;
    const rect = (a: number, b: number, d: number, e: number, z: number, color: number): void => void g.quad([a, d, z], [b, d, z], [b, e, z], [a, e, z], color);
    // A big wave with somebody riding it at sunset
    rect(-1.3, 1.3, 0.66, 2.34, -0.044, 0xffc98a); rect(-1.3, 1.3, 1.9, 2.34, -0.043, 0xff9f6e); rect(-1.3, 1.3, 0.66, 1.2, -0.042, 0x2f9c9c);
    g.geo(new THREE.CircleGeometry(0.26, 26), 0xfff0c0, [0.62, 1.36, -0.041]);
    const crest = (k: number): number => 1.12 + Math.exp(-(((k + 0.5) / 0.42) ** 2)) * 0.86;
    for (let i = 0; i < 24; i += 1) { const [a, b] = [-1.3 + (i * 2.6) / 24, -1.3 + ((i + 1) * 2.6) / 24]; g.quad([a, 0.66, -0.039], [b, 0.66, -0.039], [b, crest(b), -0.039], [a, crest(a), -0.039], i % 2 ? 0x258a90 : 0x2b9499); g.quad([a, crest(a) - 0.07, -0.037], [b, crest(b) - 0.07, -0.037], [b, crest(b) + 0.02, -0.037], [a, crest(a) + 0.02, -0.037], HUE.white); }
    g.geo(new THREE.CircleGeometry(1, 18).scale(0.26, 0.03, 1).rotateZ(-0.5), HUE.yellow, [0.05, 1.3, -0.034]);
    g.bar([0.0, 1.34, -0.032], [0.04, 1.46, -0.032], 0.022, DARK).bar([0.1, 1.28, -0.032], [0.04, 1.46, -0.032], 0.022, DARK).bar([0.04, 1.46, -0.032], [0.1, 1.64, -0.032], 0.032, HUE.brick).bar([0.08, 1.6, -0.032], [-0.1, 1.66, -0.032], 0.016, 0xe8b48a).bar([0.08, 1.6, -0.032], [0.26, 1.56, -0.032], 0.016, 0xe8b48a).geo(new THREE.CircleGeometry(0.05, 14), 0xe8b48a, [0.12, 1.71, -0.03]);
  },
  kinosessel(y, c) { cinemaSeat(y, 0, c); armrest(y, -0.39); armrest(y, 0.39, false); },
  kinoreihe(y, c) { for (const x of [-0.8, 0, 0.8]) cinemaSeat(y, x, c); for (const x of [-1.16, -0.4, 0.4, 1.16]) armrest(y, x, x !== 1.16); },
  popcorn(y, c, m) {
    y.block([0, 0.1, 0], [0.62, 0.66, 0.56], c, 0.03).box([0, 0.42, 0.285], [0.46, 0.34, 0.01], HUE.cream);
    for (const x of [-0.3, 0.3]) y.geo(new THREE.TorusGeometry(0.15, 0.025, 7, 20).rotateY(H), DARK, [x, 0.16, 0.1]);
    for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.26]) y.box([x, 1.14, z], [0.04, 0.76, 0.04], HUE.yellow);
    y.box([0, 0.77, 0], [0.68, 0.04, 0.62], HUE.yellow).box([0, 1.53, 0], [0.7, 0.06, 0.64], HUE.yellow);
    for (let i = 0; i < 6; i += 1) y.geo(new THREE.CylinderGeometry(0.02, 0.06, 0.2, 4).rotateY(Math.PI / 4), i % 2 ? HUE.cream : c, [-0.27 + i * 0.108, 1.66, 0.28]);
    y.geo(new THREE.ConeGeometry(0.42, 0.22, 4).rotateY(Math.PI / 4), c, [0, 1.67, 0]);
    for (let i = 0; i < 46; i += 1) { const [a, r] = [i * 2.4, Math.sqrt(i / 46) * 0.25]; y.ball([Math.sin(a) * r, 0.84 + (0.25 - r) * 0.7 + (i % 3) * 0.02, Math.cos(a) * r], 0.045, i % 4 ? 0xfff0c4 : 0xffdf94); }
    y.cyl([0, 1.34, 0], 0.1, 0.14, HUE.steel, undefined, 14, 0.07);
    m.glow.ball([0, 1.47, 0], [0.16, 0.03, 0.1], 0xfff0c0);
  },
  beamer(y, c, m) {
    for (let i = 0; i < 3; i += 1) { const a = i * 2.094 + 0.5; y.bar([Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], [0, 0.86, 0], 0.016, DARK, 6); }
    y.block([0, 0.88, 0], [0.36, 0.16, 0.34], HUE.cream, 0.04).box([0, 0.97, -0.172], [0.24, 0.06, 0.01], DARK).cyl([0.07, 0.97, 0.18], 0.06, 0.06, DARK, [H, 0, 0], 16).box([-0.1, 0.97, 0.173], [0.09, 0.05, 0.01], c);
    m.glow.cyl([0.07, 0.97, 0.212], 0.045, 0.008, 0xe6f6ff, [H, 0, 0], 16);
  },
  lautsprecher(y, c) {
    y.block([0, 0.04, 0], [0.36, 1.14, 0.38], DARK, 0.03).box([0, 0.02, 0], [0.44, 0.04, 0.44], OAK);
    for (const [h, r] of [[0.36, 0.14], [0.7, 0.14], [0.98, 0.07]] as const) y.cyl([0, h, 0.192], r, 0.02, shade(DARK, 1.5), [H, 0, 0], 22).cyl([0, h, 0.204], r * 0.45, 0.02, c, [H, 0, 0], 16);
  },
  filmplakat(y, c, _m, n = 0) {
    y.box([0, 1.95, -0.1], [0.84, 1.14, 0.04], DARK);
    const z = -0.076;
    const sky = [0xffc98a, 0x2c3a5e, 0xbfe3e6][n] ?? 0xffc98a;
    y.box([0, 1.95, z], [0.74, 1.04, 0.01], sky).box([0, 1.53, z + 0.006], [0.74, 0.2, 0.01], c);
    for (const [w, h] of [[0.56, 1.56], [0.36, 1.5]] as const) y.box([0, h, z + 0.014], [w, 0.035, 0.01], HUE.cream);
    if (n === 1) {
      y.cyl([0.14, 2.24, z + 0.01], 0.13, 0.01, 0xfff0c0, [H, 0, 0], 22);
      for (const [x, tall] of [[-0.28, 0.34], [-0.12, 0.5], [0.06, 0.28], [0.24, 0.42]] as const) { y.box([x, 1.63 + tall / 2, z + 0.012], [0.15, tall, 0.01], 0x46557e); for (let i = 0; i < 3; i += 1) y.box([x - 0.03 + (i % 2) * 0.06, 1.7 + i * 0.08, z + 0.019], [0.03, 0.04, 0.005], 0xffd35e); }
    } else if (n === 2) {
      for (const [x, r] of [[-0.14, 0.34], [0.16, 0.26]] as const) y.geo(new THREE.ConeGeometry(r, r * 1.7, 3).scale(1, 1, 0.02), 0x6f8fa6, [x, 1.63 + r * 0.6, z + 0.014]).geo(new THREE.ConeGeometry(r * 0.38, r * 0.64, 3).scale(1, 1, 0.03), HUE.white, [x, 1.63 + r * 1.13, z + 0.022]);
    } else {
      y.cyl([0.12, 2.16, z + 0.01], 0.15, 0.01, 0xff8f5a, [H, 0, 0], 22).box([0, 1.72, z + 0.012], [0.74, 0.18, 0.01], HUE.teal);
      y.geo(new THREE.ConeGeometry(0.16, 0.34, 3).scale(1, 1, 0.03), HUE.white, [-0.12, 1.96, z + 0.02]).box([-0.12, 1.79, z + 0.02], [0.3, 0.05, 0.012], HUE.brick);
    }
  },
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
    // Only for the picture, from above and upstairs: on the ground floor the real one walks around (homePet.ts)
    const cat = new Yard();
    cat.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.24, 0.13, 0.19), fur, [0, 0.16, 0]).geo(new THREE.IcosahedronGeometry(1, 2).scale(0.1, 0.09, 0.1), fur, [0.17, 0.26, 0.1]);
    for (const x of [0.115, 0.225]) cat.geo(new THREE.ConeGeometry(0.035, 0.07, 4), shade(fur, 0.8), [x, 0.35, 0.09]).ball([x, 0.27, 0.19], 0.011, DARK);
    cat.ball([0.17, 0.245, 0.2], 0.012, 0xff9a86).ball([0.17, 0.225, 0.165], [0.05, 0.035, 0.04], HUE.cream);
    for (const x of [-0.12, -0.03, 0.06]) cat.box([x, 0.28, 0], [0.03, 0.02, 0.2], shade(fur, 0.72));
    cat.bar([-0.2, 0.14, 0.02], [-0.3, 0.16, 0.14], 0.03, fur, 7).bar([-0.3, 0.16, 0.14], [-0.23, 0.19, 0.24], 0.028, fur, 7).ball([-0.23, 0.19, 0.24], 0.032, HUE.cream);
    m.move = { solid: cat, at: [0, 0, 0], how: "rest" };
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
  ecksofa(y, c) {
    // Long side at the back, the short one comes forward on the right
    y.block([0, 0.12, -0.5], [2.7, 0.26, 0.92], shade(c, 0.86), 0.05).block([0.9, 0.12, 0.45], [0.9, 0.26, 1], shade(c, 0.86), 0.05);
    for (const x of [-0.75, 0.05]) y.block([x, 0.36, -0.4], [0.78, 0.16, 0.72], c, 0.06).geo(new THREE.BoxGeometry(0.76, 0.46, 0.2), c, [x, 0.68, -0.8], [-0.16, 0, 0]);
    y.block([0.84, 0.36, -0.4], [0.76, 0.16, 0.72], c, 0.06).block([0.84, 0.36, 0.44], [0.76, 0.16, 0.9], c, 0.06);
    y.block([0, 0.3, -0.93], [2.7, 0.5, 0.13], shade(c, 0.8), 0.05).block([1.29, 0.3, 0], [0.13, 0.5, 1.9], shade(c, 0.8), 0.05);
    for (const z of [-0.35, 0.42]) y.geo(new THREE.BoxGeometry(0.2, 0.44, 0.72), shade(c, 0.97), [1.14, 0.67, z], [0, 0, -0.16]);
    y.block([-1.25, 0.12, -0.46], [0.18, 0.5, 0.94], shade(c, 0.92), 0.06);
    y.box([-0.95, 0.68, -0.52], [0.38, 0.36, 0.13], HUE.cream, [-0.35, 0.25, 0.12]).box([0.96, 0.66, 0.68], [0.13, 0.36, 0.38], HUE.yellow, [0.1, 0.2, -0.3]);
    for (const [x, z] of [[-1.2, -0.85], [-1.2, -0.12], [1.2, -0.85], [0.52, 0.86], [1.2, 0.86]] as const) y.bar([x, 0, z], [x, 0.14, z], 0.03, OAK);
  },
  zweisitzer(y, c) {
    y.block([0, 0.16, 0], [1.62, 0.2, 0.86], shade(OAK, 0.9), 0.04);
    for (const x of [-0.38, 0.38]) y.block([x, 0.34, 0.06], [0.74, 0.18, 0.74], c, 0.07).geo(new THREE.BoxGeometry(0.72, 0.5, 0.18), c, [x, 0.7, -0.3], [-0.2, 0, 0]);
    for (const x of [-0.8, 0.8]) y.bar([x, 0.1, 0.34], [x, 0.64, 0.34], 0.03, OAK, 6).bar([x, 0.1, -0.36], [x, 0.86, -0.42], 0.03, OAK, 6).box([x, 0.64, 0], [0.08, 0.05, 0.84], OAK);
    y.geo(new THREE.CylinderGeometry(0.09, 0.09, 0.5, 12), HUE.cream, [0.42, 0.62, -0.12], [0, 0, H]);
    legs(y, 0.7, 0.34, 0.18, 0.028, OAK, 0.03);
  },
  hocker(y, c) { y.geo(lathe([[0, 0.3], [0.2, 0.3], [0.235, 0.36], [0.235, 0.42], [0.2, 0.46], [0, 0.465]], 20), c); legs(y, 0.13, 0.13, 0.32, 0.022, OAK, 0.05); },
  schaukelstuhl(y, c) {
    for (const x of [-0.28, 0.28]) {
      const p = (t: number): P3 => [x, 0.03 + (t * 2 - 1) ** 2 * 0.1, -0.48 + t * 0.94];
      for (let i = 0; i < 8; i += 1) y.bar(p(i / 8), p((i + 1) / 8), 0.022, shade(OAK, 0.75), 6);
      y.bar([x, 0.04, 0.24], [x, 0.66, 0.2], 0.022, OAK, 6).bar([x, 0.05, -0.24], [x, 1.08, -0.42], 0.022, OAK, 6).box([x, 0.67, -0.03], [0.07, 0.035, 0.56], OAK);
    }
    y.block([0, 0.38, 0], [0.54, 0.09, 0.5], c, 0.04);
    for (let i = 0; i < 5; i += 1) y.bar([-0.2 + i * 0.1, 0.44, -0.27], [-0.2 + i * 0.1, 1.02, -0.4], 0.014, OAK);
    y.box([0, 1.03, -0.41], [0.58, 0.1, 0.04], OAK, [-0.2, 0, 0]).box([0, 0.76, -0.31], [0.42, 0.34, 0.07], c, [-0.22, 0, 0]);
  },
  rundtisch(y, c) {
    y.cyl([0, 0.73, 0], 0.6, 0.05, OAK, undefined, 28).geo(lathe([[0, 0], [0.3, 0], [0.28, 0.05], [0.07, 0.12], [0.05, 0.4], [0.12, 0.7], [0, 0.7]], 16), shade(OAK, 0.78));
    y.cyl([0, 0.759, 0], 0.3, 0.008, c, undefined, 20).geo(lathe([[0, 0], [0.05, 0], [0.08, 0.08], [0.03, 0.18], [0.045, 0.21], [0, 0.2]]), HUE.teal, [0, 0.763, 0]);
    for (let i = 0; i < 5; i += 1) y.bar([0, 0.94, 0], [Math.sin(i * 1.26) * 0.09, 1.1, Math.cos(i * 1.26) * 0.09], 0.006, LEAF).ball([Math.sin(i * 1.26) * 0.09, 1.11, Math.cos(i * 1.26) * 0.09], 0.035, i % 2 ? HUE.brick : HUE.yellow);
  },
  bartisch(y, c) { y.cyl([0, 1.07, 0], 0.35, 0.05, c, undefined, 24).cyl([0, 0.55, 0], 0.035, 1.04, DARK, undefined, 10).cyl([0, 0.02, 0], 0.26, 0.04, DARK, undefined, 20).cyl([0.12, 1.16, 0.06], 0.035, 0.14, HUE.orange, undefined, 10, 0.045); },
  barhocker(y, c) {
    y.geo(lathe([[0, 0.7], [0.18, 0.7], [0.21, 0.75], [0.19, 0.8], [0, 0.8]], 18), c).geo(new THREE.TorusGeometry(0.16, 0.014, 6, 18).rotateX(H), HUE.steel, [0, 0.28, 0]);
    legs(y, 0.11, 0.11, 0.71, 0.018, DARK, 0.06);
  },
  vitrine(y, c, m) {
    y.block([0, 0.06, 0], [0.94, 0.5, 0.42], c, 0.02).box([0, 1.84, 0], [0.96, 0.08, 0.44], c).box([0, 1.2, -0.19], [0.9, 1.3, 0.03], shade(c, 0.75));
    for (const x of [-0.45, 0.45]) for (const z of [-0.18, 0.18]) y.box([x, 1.18, z], [0.045, 1.28, 0.045], c);
    y.box([0, 1.18, 0.18], [0.035, 1.28, 0.03], c);
    for (const h of [0.58, 1, 1.42]) y.box([0, h, 0], [0.88, 0.02, 0.36], OAK);
    for (const [x, h, col] of [[-0.25, 0.6, HUE.teal], [0.22, 0.6, HUE.brick], [-0.2, 1.02, HUE.yellow], [0.25, 1.02, HUE.cream], [0, 1.44, HUE.plum]] as const) y.geo(lathe([[0, 0], [0.06, 0], [0.09, 0.09], [0.04, 0.17], [0.05, 0.2], [0, 0.19]]), col, [x, h, 0]);
    for (const x of [-0.23, 0.23]) y.ball([x + (x > 0 ? -0.16 : 0.16), 0.32, 0.22], 0.02, HUE.yellow);
    m.glow.box([0, 1.785, 0], [0.7, 0.02, 0.1], 0xffe9b8);
  },
  wuerfel(y, c) {
    for (const h of [0.03, 0.62, 1.21]) y.box([0, h, 0], [1.22, 0.05, 0.4], HUE.cream);
    for (const x of [-0.59, 0, 0.59]) y.box([x, 0.62, 0], [0.05, 1.2, 0.4], HUE.cream);
    y.box([0, 0.62, -0.19], [1.18, 1.18, 0.02], shade(HUE.cream, 0.85));
    y.block([-0.295, 0.06, 0.02], [0.5, 0.46, 0.34], c, 0.03).block([0.295, 0.65, 0.02], [0.5, 0.46, 0.34], shade(c, 0.85), 0.03);
    for (const [x, h] of [[-0.295, 0.3], [0.295, 0.89]] as const) y.box([x, h, 0.2], [0.16, 0.03, 0.02], HUE.cream);
    for (let i = 0; i < 6; i += 1) y.box([0.1 + i * 0.065, 0.2 + (i % 3) * 0.02, 0.02], [0.05, 0.3 + (i % 3) * 0.04, 0.24], [HUE.teal, HUE.brick, HUE.yellow, HUE.plum][i % 4]!);
    y.ball([-0.3, 0.77, 0.02], 0.12, HUE.ochre);
    for (let i = 0; i < 6; i += 1) leaf(y, [0.3, 1.24, 0], i * 1.05, 0.26, 0.1, 0.12, LEAF);
  },
  einzelbett(y, c) {
    y.box([0, 0.22, 0.05], [1.14, 0.2, 2.08], shade(OAK, 0.92)).box([0, 0.5, -1.06], [1.2, 0.8, 0.08], OAK);
    y.block([0, 0.32, 0.03], [1.06, 0.2, 2], HUE.white, 0.06).block([0, 0.4, 0.36], [1.14, 0.17, 1.4], c, 0.07, shade(c, 1.08)).block([0, 0.5, -0.3], [1.14, 0.09, 0.3], HUE.cream, 0.03);
    y.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.38, 0.11, 0.22), HUE.white, [0, 0.6, -0.72], [0.3, 0, 0]);
    legs(y, 0.5, 0.96, 0.14, 0.04, shade(OAK, 0.7));
  },
  himmelbett(y, c) {
    y.box([0, 0.22, 0], [1.9, 0.2, 2.1], shade(OAK, 0.8)).box([0, 0.66, -1.04], [1.86, 0.9, 0.08], shade(OAK, 0.8));
    y.block([0, 0.32, 0.03], [1.76, 0.2, 1.96], HUE.white, 0.06).block([0, 0.4, 0.38], [1.84, 0.17, 1.3], c, 0.07, shade(c, 1.08));
    for (const x of [-0.45, 0.45]) y.geo(new THREE.IcosahedronGeometry(1, 2).scale(0.38, 0.11, 0.22), HUE.white, [x, 0.6, -0.72], [0.3, 0, 0]);
    for (const x of [-0.93, 0.93]) for (const z of [-1.04, 1.04]) y.bar([x, 0, z], [x, 2.14, z], 0.04, shade(OAK, 0.8), 8).ball([x, 2.17, z], 0.055, HUE.yellow);
    for (const z of [-1.04, 1.04]) y.bar([-0.93, 2.08, z], [0.93, 2.08, z], 0.025, shade(OAK, 0.8), 6);
    for (const x of [-0.93, 0.93]) y.bar([x, 2.08, -1.04], [x, 2.08, 1.04], 0.025, shade(OAK, 0.8), 6);
    // Cloth on top with a hanging edge, tied at the posts
    y.box([0, 2.11, 0], [1.9, 0.02, 2.12], HUE.cream);
    for (const x of [-0.96, 0.96]) for (const z of [-0.94, 0.94]) y.geo(lathe([[0.13, 0], [0.05, 0.75], [0.15, 1.5], [0, 1.5]], 8), shade(c, 1.1), [x * 0.99, 0.58, z]);
    for (let i = 0; i < 8; i += 1) y.box([-0.82 + i * 0.235, 2.01, 1.07], [0.225, 0.16, 0.015], i % 2 ? c : shade(c, 1.12));
  },
  kommode(y, c) {
    y.block([0, 0.1, 0], [1.2, 0.76, 0.44], OAK, 0.02);
    for (const h of [0.25, 0.48, 0.71]) for (const x of [-0.29, 0.29]) y.box([x, h, 0.225], [0.55, 0.2, 0.02], c).ball([x, h, 0.245], 0.02, HUE.yellow);
    legs(y, 0.52, 0.15, 0.12, 0.024, shade(OAK, 0.7));
    y.box([-0.3, 1, -0.08], [0.24, 0.28, 0.025], HUE.yellow, [-0.12, 0, 0]).box([-0.3, 1, -0.065], [0.18, 0.22, 0.02], HUE.teal, [-0.12, 0, 0]);
  },
  spiegel(y, c) {
    for (const x of [-0.3, 0.3]) y.bar([x, 0, 0.16], [x, 1.72, -0.04], 0.022, c, 6).bar([x, 0, -0.2], [x, 1.2, 0.02], 0.016, c, 6);
    y.box([0, 0.98, 0.045], [0.62, 1.5, 0.04], c, [-0.115, 0, 0]).box([0, 0.982, 0.068], [0.53, 1.4, 0.012], 0xcfe6e6, [-0.115, 0, 0]);
    for (const [x, w] of [[-0.12, 0.05], [0, 0.11]] as const) y.box([x, 1.08, 0.066], [w, 1.1, 0.004], 0xeaf6f4, [-0.115, 0, 0.16]);
  },
  bogenlampe(y, c, m) {
    y.cyl([-0.42, 0.04, 0], 0.19, 0.08, HUE.cream, undefined, 20);
    const p = (t: number): P3 => [-0.42 + (1 - Math.cos(t * 2.1)) * 0.56, 0.08 + Math.sin(t * 2.1) * 1.86, 0];
    for (let i = 0; i < 14; i += 1) y.bar(p(i / 14), p((i + 1) / 14), 0.016, HUE.steel, 6);
    const end = p(1);
    y.geo(new THREE.SphereGeometry(0.2, 18, 9, 0, Math.PI * 2, 0, H), c, [end[0], end[1] - 0.1, 0]);
    m.glow.ball([end[0], end[1] - 0.1, 0], 0.09, 0xffe3a6);
  },
  papierlampe(y, _c, m) {
    legs(y, 0.1, 0.1, 0.24, 0.012, DARK, 0.06);
    m.glow.geo(new THREE.IcosahedronGeometry(1, 3).scale(0.21, 0.42, 0.21), 0xffecc8, [0, 0.64, 0]);
    for (let i = 0; i < 8; i += 1) { const h = -0.35 + i * 0.1; m.glow.geo(new THREE.TorusGeometry(0.212 * Math.sqrt(1 - (h / 0.42) ** 2), 0.006, 4, 20).rotateX(H), 0xe3bb83, [0, 0.64 + h, 0]); }
  },
  lavalampe(y, c, m) {
    y.geo(lathe([[0, 0], [0.13, 0], [0.07, 0.2], [0.1, 0.3], [0, 0.3]], 18), HUE.steel).geo(lathe([[0, 0], [0.05, 0], [0.02, 0.1], [0, 0.1]], 14), HUE.steel, [0, 0.78, 0]);
    m.glow.geo(lathe([[0.095, 0], [0.11, 0.12], [0.05, 0.49], [0, 0.49]], 18), shade(c, 0.62), [0, 0.3, 0]);
    for (const [x, h, r] of [[0.02, 0.37, 0.05], [-0.01, 0.48, 0.04], [0.015, 0.58, 0.032], [0, 0.68, 0.024]] as const) m.glow.ball([x, h, 0.05 - (h - 0.37) * 0.06], r * 1.35, shade(c, 1.5));
  },
  rundteppich(y, c) {
    for (const [r, h, col] of [[1.1, 0.008, shade(c, 0.8)], [1, 0.0125, c], [0.72, 0.017, HUE.cream], [0.62, 0.021, c], [0.3, 0.0245, HUE.cream]] as const) y.cyl([0, h, 0], r, 0.012, col, undefined, 40);
    for (let i = 0; i < 12; i += 1) y.cyl([Math.sin(i * 0.5236) * 0.86, 0.0165, Math.cos(i * 0.5236) * 0.86], 0.07, 0.012, HUE.cream, undefined, 12);
  },
  laeufer(y, c) {
    y.box([0, 0.008, 0], [0.96, 0.012, 2.9], shade(c, 0.8)).box([0, 0.0125, 0], [0.8, 0.012, 2.8], c);
    for (let i = 0; i < 9; i += 1) y.geo(new THREE.CylinderGeometry(0.19, 0.19, 0.01, 4), i % 2 ? HUE.cream : shade(c, 1.3), [0, 0.0195, -1.2 + i * 0.3]);
    for (const z of [-1.47, 1.47]) for (const x of spread(-0.44, 0.44, 12)) y.box([x, 0.006, z], [0.025, 0.008, 0.06], HUE.cream);
  },
  standuhr(y, c, m) {
    y.block([0, 0, 0], [0.46, 0.36, 0.36], c, 0.03).block([0, 0.34, 0], [0.36, 1.1, 0.28], c, 0.02).block([0, 1.42, 0], [0.48, 0.46, 0.36], c, 0.03).block([0, 1.88, 0], [0.5, 0.08, 0.38], shade(c, 0.8), 0.03);
    y.box([0, 0.88, 0.143], [0.24, 0.9, 0.01], DARK).cyl([0, 1.65, 0.185], 0.17, 0.02, HUE.cream, [H, 0, 0], 26).bar([0, 1.65, 0.2], [0, 1.77, 0.2], 0.008, DARK).bar([0, 1.65, 0.2], [0.07, 1.61, 0.2], 0.01, DARK);
    for (let i = 0; i < 12; i += 1) y.box([Math.sin(i * 0.5236) * 0.14, 1.65 + Math.cos(i * 0.5236) * 0.14, 0.197], [0.012, 0.012, 0.006], DARK);
    const swing = new Yard();
    swing.bar([0, 0, 0], [0, -0.6, 0], 0.008, HUE.yellow).cyl([0, -0.64, 0], 0.07, 0.015, HUE.yellow, [H, 0, 0], 18);
    m.move = { solid: swing, at: [0, 1.28, 0.16], how: "sway" };
  },
  globus(y, c) {
    y.cyl([0, 0.02, 0], 0.18, 0.04, shade(OAK, 0.8), undefined, 18).bar([0, 0, 0], [0, 0.58, 0], 0.025, shade(OAK, 0.8), 8).geo(new THREE.TorusGeometry(0.25, 0.014, 6, 26), HUE.yellow, [0, 0.82, 0], [0, 0, 0.4]);
    y.geo(new THREE.IcosahedronGeometry(0.22, 3), c === PIECE_PAINTS[0] ? HUE.teal : c, [0, 0.82, 0]);
    for (const [a, b, r] of [[0.4, 0.4, 0.1], [0.9, -0.2, 0.08], [2.4, 0.3, 0.11], [3.6, -0.3, 0.1], [5, 0.5, 0.09], [4.5, -0.1, 0.07]] as const) y.ball([Math.sin(a) * Math.cos(b) * 0.175, 0.82 + Math.sin(b) * 0.175, Math.cos(a) * Math.cos(b) * 0.175], r * 0.85, LEAF);
  },
  staffelei(y, c) {
    for (const x of [-0.26, 0.26]) y.bar([x, 0, 0.2], [x * 0.3, 1.58, -0.08], 0.018, OAK, 6);
    y.bar([0, 0, -0.32], [0, 1.45, -0.07], 0.018, OAK, 6).box([0, 0.62, 0.13], [0.66, 0.035, 0.09], OAK);
    y.box([0, 0.98, 0.06], [0.64, 0.66, 0.03], HUE.cream, [-0.17, 0, 0]).box([0, 0.87, 0.096], [0.58, 0.36, 0.004], c, [-0.17, 0, 0]).box([0, 1.16, 0.046], [0.58, 0.22, 0.004], HUE.yellow, [-0.17, 0, 0]).ball([0.14, 1.1, 0.062], [0.075, 0.075, 0.012], HUE.orange);
    y.cyl([0.24, 0.69, 0.14], 0.035, 0.1, HUE.teal, undefined, 10);
  },
  gartentisch(y, c) { for (let i = 0; i < 6; i += 1) y.box([0, 0.71, -0.4 + i * 0.16], [1.44, 0.04, 0.14], c); for (const x of [-0.55, 0.55]) y.bar([x, 0, -0.36], [x, 0.7, 0.3], 0.028, HUE.plum, 6).bar([x, 0, 0.36], [x, 0.7, -0.3], 0.028, HUE.plum, 6); y.bar([-0.55, 0.35, 0], [0.55, 0.35, 0], 0.022, HUE.plum, 6); },
  gartenstuhl(y, c) { for (let i = 0; i < 4; i += 1) y.box([0, 0.45, -0.16 + i * 0.11], [0.44, 0.03, 0.09], c); for (const h of [0.62, 0.74, 0.86]) y.box([0, h, -0.21 - (h - 0.6) * 0.15], [0.44, 0.08, 0.025], c, [-0.15, 0, 0]); for (const x of [-0.2, 0.2]) y.bar([x, 0, 0.18], [x, 0.44, 0.18], 0.018, HUE.plum, 6).bar([x, 0, -0.16], [x, 0.9, -0.26], 0.018, HUE.plum, 6); },
  hochbeet(y, c) {
    y.block([0, 0, 0], [1.68, 0.6, 0.68], shade(OAK, 0.9), 0.03).box([0, 0.59, 0], [1.56, 0.03, 0.56], 0x5a4034);
    for (const h of [0.2, 0.4]) y.box([0, h, 0], [1.69, 0.014, 0.69], shade(OAK, 0.65));
    for (let i = 0; i < 4; i += 1) { const x = -0.6 + i * 0.4; for (let k = 0; k < 5; k += 1) leaf(y, [x, 0.62, -0.08], k * 1.26 + i, 0.24, 0.1, 0.16, k % 2 ? LEAF : 0x7ab04f); y.ball([x + 0.08, 0.72, 0.14], 0.065, i % 2 ? c : HUE.brick).ball([x - 0.08, 0.7, 0.18], 0.055, i % 2 ? HUE.orange : c); }
    for (const x of [-0.72, 0.72]) y.bar([x, 0.6, -0.26], [x, 1, -0.26], 0.014, OAK);
    y.bar([-0.72, 0.95, -0.26], [0.72, 0.95, -0.26], 0.01, OAK);
  },
  werkbank(y, c, m) {
    y.block([0, 0.82, 0], [1.7, 0.09, 0.7], OAK, 0.02).box([0, 0.2, 0], [1.5, 0.04, 0.56], shade(OAK, 0.85));
    for (const x of [-0.76, 0.76]) for (const z of [-0.27, 0.27]) y.box([x, 0.41, z], [0.1, 0.82, 0.1], shade(OAK, 0.75));
    for (const x of [-0.27, 0.27]) y.box([x, 0.7, 0.28], [0.5, 0.18, 0.1], c).box([x, 0.7, 0.34], [0.16, 0.025, 0.02], HUE.yellow);
    y.block([-0.42, 0.22, 0], [0.5, 0.26, 0.36], HUE.brick, 0.03).box([-0.42, 0.52, 0], [0.2, 0.03, 0.03], HUE.steel).block([0.35, 0.22, 0], [0.62, 0.2, 0.4], shade(OAK, 1.1), 0.02);
    // Board with the tools
    y.box([0, 1.3, -0.32], [1.66, 0.78, 0.03], shade(c, 1.1));
    y.box([-0.6, 1.28, -0.28], [0.045, 0.42, 0.03], OAK).box([-0.6, 1.5, -0.27], [0.24, 0.09, 0.06], HUE.steel);
    y.prism([[1.12, -0.38], [1.12, 0.02], [1.24, 0.02], [1.18, -0.38]], () => 0.012, HUE.steel, 0).bar([-0.2, 1.1, -0.29], [-0.2, 1.52, -0.29], 0.018, HUE.steel, 6).geo(new THREE.TorusGeometry(0.045, 0.016, 6, 12), HUE.steel, [-0.2, 1.56, -0.29]);
    for (let i = 0; i < 4; i += 1) y.cyl([0.06 + i * 0.11, 1.42, -0.28], 0.022, 0.13, [HUE.brick, HUE.yellow, HUE.teal, HUE.orange][i]!, undefined, 8).bar([0.06 + i * 0.11, 1.35, -0.28], [0.06 + i * 0.11, 1.2, -0.28], 0.008, HUE.steel);
    // Vice, feathers and a half finished lure
    y.block([-0.6, 0.91, 0.18], [0.2, 0.14, 0.22], HUE.teal, 0.03).bar([-0.72, 0.97, 0.34], [-0.48, 0.97, 0.34], 0.012, HUE.steel);
    y.cyl([0.62, 1.0, -0.12], 0.06, 0.18, HUE.cream, undefined, 12);
    for (let i = 0; i < 4; i += 1) leaf(y, [0.62, 1.05, -0.12], i * 1.5, 0.12, 0.05, 0.3, i % 2 ? HUE.orange : HUE.teal);
    y.ball([0.12, 0.945, 0.14], [0.12, 0.035, 0.035], HUE.yellow).ball([0.05, 0.945, 0.14], [0.04, 0.03, 0.03], HUE.brick);
    y.bar([0.7, 0.9, -0.28], [0.7, 1.5, -0.28], 0.014, DARK).bar([0.7, 1.5, -0.28], [0.42, 1.62, -0.05], 0.014, DARK).cyl([0.42, 1.58, -0.05], 0.1, 0.1, HUE.yellow, undefined, 14, 0.05);
    m.glow.ball([0.42, 1.54, -0.05], 0.05, 0xfff0c0);
  },
  station: (y, c, m) => stationModel(y, c, m, 0),
  platte: (y, c) => slab(y, c, 3),
  platz: (y, c) => slab(y, c, 6),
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

/** Makes money by itself. Every improvement shows: bigger coin, pipes, lamps, a second drum and a golden roof. */
function stationModel(y: Yard, c: number, m: HomeModel, n: number): void {
  const gold = HUE.yellow;
  y.block([0, 0, 0], [0.68, 0.16, 0.62], DARK, 0.03).block([0, 0.14, 0], [0.6, 0.62, 0.54], c, 0.05).box([0, 0.3, 0.28], [0.34, 0.12, 0.02], DARK).block([0, 0.16, 0.3], [0.38, 0.05, 0.12], HUE.steel, 0.02);
  for (let i = 0; i < 2 + n; i += 1) y.cyl([-0.11 + (i % 3) * 0.11, 0.225 + Math.floor(i / 3) * 0.022, 0.31], 0.05, 0.02, gold, undefined, 14);
  // Glass drum with coins
  const tall = 0.5 + Math.min(2, n) * 0.06;
  for (const a of [0.8, 2.35, 3.93, 5.5]) y.bar([Math.sin(a) * 0.24, 0.76, Math.cos(a) * 0.24], [Math.sin(a) * 0.24, 0.78 + tall, Math.cos(a) * 0.24], 0.016, HUE.steel, 6);
  for (let i = 0; i < 12 + n * 6; i += 1) y.cyl([Math.sin(i * 2.4) * 0.13, 0.79 + (i / (12 + n * 6)) * tall * 0.62, Math.cos(i * 2.4) * 0.13], 0.055, 0.02, i % 3 ? gold : HUE.ochre, [i * 0.7, 0, i * 1.1], 12);
  y.cyl([0, 0.77, 0], 0.28, 0.04, shade(c, 0.8), undefined, 20).geo(lathe([[0.29, 0], [0.27, 0.06], [0.08, 0.14], [0, 0.14]], 20), n >= 4 ? gold : shade(c, 0.85), [0, 0.78 + tall, 0]);
  if (n >= 1) for (const x of [-1, 1]) y.bar([x * 0.33, 0.3, -0.1], [x * 0.33, 0.9, -0.1], 0.03, HUE.steel, 8).bar([x * 0.33, 0.9, -0.1], [x * 0.2, 1, -0.1], 0.03, HUE.steel, 8);
  if (n >= 3) for (const x of [-1, 1]) y.cyl([x * 0.3, 0.2, 0.24], 0.06, 0.4, gold, undefined, 12);
  m.glow.cyl([0, 0.52, 0.275], 0.1 + n * 0.012, 0.015, 0xffd35e, [H, 0, 0], 20);
  if (n >= 2) for (let i = 0; i < 5; i += 1) m.glow.ball([-0.22 + i * 0.11, 0.7, 0.28], 0.022, i % 2 ? 0xff8f3f : 0xfff0b0);
  const coin = new Yard();
  const r = 0.1 + n * 0.014;
  coin.cyl([0, 0, 0], r, 0.03, gold, [H, 0, 0], 22).cyl([0, 0, 0], r * 0.72, 0.036, HUE.ochre, [H, 0, 0], 20).box([0, 0, 0], [r * 0.22, r * 0.9, 0.044], gold);
  m.move = { solid: coin, at: [0, 0.97 + tall + n * 0.014, 0], how: "spin" };
}

/** Concrete without an edge, so that several of them become one place. Joints every three metres. */
function slab(y: Yard, c: number, size: number): void {
  const grey = c === PIECE_PAINTS[0] ? 0xb9b4ac : c;
  y.box([0, 0, 0], [size, 0.06, size], grey);
  for (let a = -size / 2; a <= size / 2; a += 3) y.box([a, 0.0305, 0], [0.03, 0.002, size], shade(grey, 0.84)).box([0, 0.0305, a], [size, 0.002, 0.03], shade(grey, 0.84));
}

function flame(): Yard {
  const y = new Yard();
  for (const [x, z, h, r, color] of [[0, 0, 0.44, 0.13, 0xff7a35], [0.13, 0.05, 0.3, 0.09, 0xff8f3f], [-0.13, -0.03, 0.33, 0.1, 0xff6a2c], [0, 0.03, 0.27, 0.075, 0xffd35e], [0.06, 0.07, 0.17, 0.05, 0xfff0b0]] as const) y.geo(lathe([[0, 0], [r, h * 0.18], [r * 0.72, h * 0.5], [0, h]], 7), color, [x, 0, z]);
  return y;
}

/** Examples for the picture in the list. */
const SHOW: Honours = { cups: [{ place: 1, text: "" }], fish: { lachs: { count: 1, maxCm: 100, maxKg: 9 } }, game: { deer: { count: 1, maxCm: 120, maxKg: 90 } } };
export function homeModel(id: string, color: number, better = 0, has: Honours | null = null): HomeModel {
  const m: HomeModel = { solid: new Yard(), glow: new Yard() };
  const kind = homeKind(id);
  if (kind?.ramp) m.shape = rampGeometry(kind.ramp, paintOf(color));
  else if (kind?.area === "wall" && BUILD[id]) BUILD[id]!(m.solid, paintOf(color), m, better);
  else if (kind?.area === "wall") wallModel(m.solid, { k: id, n: has ? better : id === "t_fisch" ? FISH_SPECIES.findIndex((fish) => fish.id === "lachs") : 0 }, paintOf(color), has ?? SHOW);
  else if (id === "station") stationModel(m.solid, paintOf(color), m, better);
  else if (kind) BUILD[id]?.(m.solid, paintOf(color), m);
  return m;
}
/** Whether another colour makes a difference. */
export const hasPaint = (id: string): boolean => !["lampe", "disco", "feuerschale", "lichterkette", "ente", "papierlampe"].includes(id);
