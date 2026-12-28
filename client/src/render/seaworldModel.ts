/** The Meereswelt from outside: a hall under a wave of roof, a glass dome full of water, a leaping whale in the pool. 3×3 cells, front towards +z. */
import { STYLE } from "./modelStyle.ts";
import type { Part } from "./models.ts";

const SEA = 0x3f9fc4;
const DEEP = 0x2c7fa6;
const PATH = 0xe4d8c4;

const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, more?: Partial<Part>): Part => ({ shape: "box", x, y, z, sx, sy, sz, color, ...more });
const cyl = (x: number, y: number, z: number, r: number, h: number, color: number, more?: Partial<Part>): Part => ({ shape: "cyl", x, y, z, sx: r, sy: h, sz: r, color, ...more });
const ball = (x: number, y: number, z: number, r: number, color: number, more?: Partial<Part>): Part => ({ shape: "sphere", x, y, z, sx: r, sy: r, sz: r, color, ...more });

function palm(x: number, z: number, h: number, lean: number): Part[] {
  const out: Part[] = [];
  for (let k = 0; k < 4; k += 1) out.push(cyl(x + lean * k * k * 0.05, 0.4 + (k + 0.5) * (h / 4), z, 0.2 - k * 0.025, h / 4 + 0.08, k % 2 ? 0xa8703f : 0x945f34));
  const top = x + lean * 0.62;
  for (let k = 0; k < 7; k += 1) {
    const a = (k / 7) * Math.PI * 2;
    out.push(box(top + Math.cos(a) * 1.0, h + 0.42 - (k % 2) * 0.16, z + Math.sin(a) * 1.0, 2.1, 0.12, 0.6, k % 2 ? 0x4f8f4a : STYLE.leaf, { ry: -a, rz: -0.32 }));
  }
  return out;
}

/** Fish cut out of coloured board, on the glass front. */
function boardFish(x: number, y: number, z: number, s: number, color: number, dir: number): Part[] {
  return [
    ball(x, y, z, 0.9 * s, color, { sy: 0.55 * s, sz: 0.14 }),
    box(x - dir * 1.02 * s, y, z, 0.6 * s, 0.6 * s, 0.16, color, { rz: Math.PI / 4 }),
    box(x + dir * 0.1 * s, y, z + 0.06, 0.2 * s, 0.9 * s, 0.14, STYLE.white),
    ball(x + dir * 0.55 * s, y + 0.13 * s, z + 0.12, 0.1 * s, STYLE.plum),
  ];
}

export function seaworldParts(): Part[] {
  const out: Part[] = [
    box(0, 0.15, 0, 29.4, 0.3, 29.4, 0x9fbf6b),
    box(0, 0.33, 7.6, 25, 0.08, 13.6, PATH),
    // A wave runs through the paving
    ...Array.from({ length: 13 }, (_, k) => box(-11.4 + k * 1.9, 0.385, 6.4 + Math.sin(k * 0.9) * 0.9, 1.9, 0.05, 1.0, k % 2 ? STYLE.teal : SEA)),
  ];
  // Hall: cream walls on a teal base, a front of glass
  out.push(
    box(-3.2, 3.4, -6, 20.4, 6.2, 13, STYLE.cream),
    box(-3.2, 0.75, -6, 20.8, 0.9, 13.4, STYLE.teal),
    box(-3.2, 5.95, 0.6, 20.4, 0.5, 0.5, STYLE.white),
    box(-3.2, 3.5, 0.56, 17.6, 4.2, 0.2, SEA, { window: true }),
  );
  for (let k = 0; k <= 6; k += 1) out.push(box(-12 + k * 2.93, 3.5, 0.74, 0.26, 4.4, 0.26, STYLE.white));
  out.push(box(-3.2, 1.35, 0.74, 17.8, 0.26, 0.26, STYLE.white));
  out.push(...boardFish(-9.2, 3.9, 0.95, 1.25, STYLE.tile, 1), ...boardFish(-5.2, 2.7, 0.95, 0.85, STYLE.yellow, 1), ...boardFish(3.6, 4.1, 0.95, 1.05, STYLE.brick, -1));
  for (const x of [-13.44, 7.04]) for (const z of [-10, -6, -2]) out.push(box(x, 3.7, z, 0.12, 2.1, 1.7, SEA, { window: true }), box(x, 2.5, z, 0.3, 0.2, 2, STYLE.white));
  for (const x of [-10, -5.500, -1, 3.500]) out.push(box(x, 3.7, -12.54, 1.9, 2.1, 0.12, SEA, { window: true }), box(x, 2.5, -12.54, 2.2, 0.2, 0.3, STYLE.white));
  // Roof: three waves of blue tiles that curl over the front
  const wave = (x: number): number => 7.15 + Math.sin((x + 13.4) * 0.92) * 0.75;
  for (let k = 0; k < 23; k += 1) {
    const x = -13.4 + (k + 0.5) * 0.9;
    out.push(box(x, wave(x), -5.8, 0.98, 0.42, 14.8, k % 2 ? 0x3a93a6 : STYLE.teal, { rz: Math.atan((wave(x + 0.45) - wave(x - 0.45)) / 0.9) }));
    out.push(box(x, wave(x) + 0.08, 1.66, 0.98, 0.6, 0.34, STYLE.white, { rz: Math.atan((wave(x + 0.45) - wave(x - 0.45)) / 0.9) }));
  }
  // The dome: a tank with a reef, ribs of white steel
  out.push(cyl(9.2, 1.1, -7, 5.0, 1.8, STYLE.teal), cyl(9.2, 2.05, -7, 5.2, 0.3, STYLE.white), ball(9.2, 2.1, -7, 4.7, SEA, { window: true }));
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2;
    for (let n = 0; n < 5; n += 1) {
      const e = ((n + 0.5) / 5) * (Math.PI / 2);
      const r = 4.78 * Math.cos(e);
      out.push(box(9.2 + Math.cos(a) * r, 2.1 + 4.78 * Math.sin(e), -7 - Math.sin(a) * r, 0.2, 1.56, 0.24, STYLE.white, { ry: a, rz: e }));
    }
  }
  out.push(cyl(9.2, 7.0, -7, 0.7, 0.3, STYLE.white), cyl(9.2, 8.2, -7, 0.08, 2.4, STYLE.white), box(9.95, 9.0, -7, 1.4, 0.8, 0.08, STYLE.brick));
  // Door with a red porch and the sign
  out.push(
    box(-1.700, 2.0, 1.0, 3.6, 3.4, 0.7, STYLE.brick), box(-1.7, 1.75, 1.4, 2.7, 2.8, 0.1, DEEP, { window: true }), box(-1.7, 1.75, 1.48, 0.14, 2.8, 0.1, STYLE.white),
    box(-1.7, 3.85, 2.2, 5.0, 0.3, 3.0, STYLE.brick), cyl(-3.9, 2.0, 3.4, 0.16, 3.6, STYLE.white), cyl(0.5, 2.0, 3.4, 0.16, 3.6, STYLE.white),
    box(-1.7, 9.2, 1.7, 7.4, 1.9, 0.5, STYLE.brick), box(-1.7, 9.2, 1.98, 6.9, 1.45, 0.1, STYLE.cream), cyl(-4.6, 8.0, 1.6, 0.14, 1.6, STYLE.plum), cyl(1.2, 8.0, 1.6, 0.14, 1.6, STYLE.plum),
    ...boardFish(-3.5, 9.2, 2.12, 0.62, STYLE.tile, 1), ...boardFish(-0.2, 9.2, 2.12, 0.62, SEA, -1),
    box(-1.85, 9.2, 2.08, 0.9, 0.22, 0.08, STYLE.teal), box(-1.85, 9.56, 2.08, 0.6, 0.18, 0.08, STYLE.teal), box(-1.85, 8.84, 2.08, 0.6, 0.18, 0.08, STYLE.teal),
  );
  // Pool with a whale that leaps out of it
  out.push(cyl(8.2, 0.62, 7.6, 5.0, 0.7, STYLE.white), cyl(8.2, 0.72, 7.6, 4.6, 0.6, SEA), cyl(8.2, 0.99, 7.6, 2.3, 0.1, 0x7cc4dc));
  const spine: [number, number, number][] = [[10.6, 1.2, 0.55], [10.35, 2.4, 0.85], [9.7, 3.5, 1.12], [8.7, 4.3, 1.3], [7.5, 4.6, 1.3], [6.4, 4.35, 1.05]];
  // Close steps, so that the back is one smooth curve
  for (let k = 0; k < spine.length - 1; k += 1) {
    for (let n = 0; n < 4; n += 1) {
      const [x, y, r] = spine[k]!.map((v, i) => v + (spine[k + 1]![i]! - v) * (n / 4)) as [number, number, number];
      out.push(ball(x, y, 7.6, r, DEEP));
      if (n % 2 === 0) out.push(ball(x - 0.24, y - 0.34, 7.6, r * 0.9, STYLE.white));
    }
  }
  out.push(ball(6.4, 4.35, 7.6, 1.05, DEEP), ball(6.2, 4.0, 7.6, 0.92, STYLE.white));
  out.push(
    box(8.6, 5.75, 7.6, 1.0, 0.9, 0.2, DEEP, { rz: 0.5 }),
    box(8.0, 3.5, 9.0, 0.9, 0.2, 1.7, DEEP, { rx: 0.5 }), box(8.0, 3.5, 6.2, 0.9, 0.2, 1.7, DEEP, { rx: -0.5 }),
    ball(6.35, 4.6, 8.5, 0.17, STYLE.plum), ball(6.35, 4.6, 6.7, 0.17, STYLE.plum),
  );
  for (let k = 0; k < 9; k += 1) {
    const a = (k / 9) * Math.PI * 2;
    out.push(ball(10.6 + Math.cos(a) * 1.15, 1.15 + (k % 3) * 0.22, 7.6 + Math.sin(a) * 1.15, 0.3, STYLE.white));
  }
  // Ticket stand with a striped awning
  out.push(box(-10.2, 1.6, 8.2, 3.2, 2.5, 2.4, STYLE.ochre), box(-10.2, 2.0, 9.44, 2.3, 1.1, 0.1, DEEP, { window: true }), box(-10.2, 1.3, 9.6, 2.7, 0.18, 0.6, STYLE.white));
  for (let k = 0; k < 6; k += 1) out.push(box(-11.75 + k * 0.62, 3.1, 9.0, 0.62, 0.16, 2.7, k % 2 ? STYLE.white : STYLE.brick, { rx: 0.22 }));
  // Benches, flowers, lamps, palms
  for (const x of [-6.2, 1.8]) out.push(box(x, 0.8, 11.6, 2.2, 0.16, 0.7, STYLE.wood), box(x, 1.2, 11.95, 2.2, 0.5, 0.12, STYLE.wood), box(x - 0.8, 0.55, 11.6, 0.16, 0.4, 0.6, STYLE.plum), box(x + 0.8, 0.55, 11.6, 0.16, 0.4, 0.6, STYLE.plum));
  for (const x of [-6.6, 3.0]) {
    out.push(cyl(x, 0.6, 3.6, 1.1, 0.5, STYLE.white), cyl(x, 0.8, 3.6, 0.95, 0.3, 0x6a8a46));
    for (let k = 0; k < 6; k += 1) out.push(ball(x + Math.cos(k * 1.05) * 0.6, 1.12, 3.6 + Math.sin(k * 1.05) * 0.6, 0.24, [STYLE.brick, STYLE.yellow, STYLE.white][k % 3]!));
  }
  for (const x of [-13.2, 13.2]) out.push(cyl(x, 2.2, 13.2, 0.1, 3.9, STYLE.plum), ball(x, 4.4, 13.2, 0.42, STYLE.lamp, { window: true }));
  out.push(...palm(-13, 3.4, 4.6, 0.8), ...palm(13, 2.2, 5.0, -0.8), ...palm(-13, 12, 4.0, 0.5), ...palm(2.9, 13, 4.2, -0.4));
  return out;
}
