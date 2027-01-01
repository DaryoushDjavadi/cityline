/**
 * Hunting Stand ("Hochsitz"), Butcher ("Metzgerei") and the hunting dog in the "Modellbau" style (docs/STYLE.md).
 * Pure Part[] builders matching tackleShopParts.ts / skiParts.ts. Front is +z.
 */
import { awning, ball, cone, cyl, framedWindow, lantern, shingleRoof } from "./houseBits.ts";
import { box, signText, type Part } from "./models.ts";
import { STYLE } from "./modelStyle.ts";

const DARK = 0x6a4428;
const OAK = 0x8b5a34;
const PLANKS = [0xa9713f, 0x9a6437, 0xb37c49] as const;
const MOSS = [0x4f7d3c, 0x5c8a45, 0x466f38] as const;
const BONE = 0xefe2c6;
const MEAT = 0xb8452f;
const HAM = 0xd98468;

/** Beam between two points in the plane of one wall. */
const strut = (x0: number, y0: number, x1: number, y1: number, z: number, thick: number, color: number, along: "x" | "z"): Part => {
  const long = Math.hypot(x1 - x0, y1 - y0);
  const a = Math.atan2(y1 - y0, x1 - x0);
  return along === "x"
    ? box((x0 + x1) / 2, (y0 + y1) / 2, z, long, thick, thick, color, { rz: a })
    : box(z, (y0 + y1) / 2, (x0 + x1) / 2, thick, thick, long, color, { rx: -a });
};

/** Hochsitz: splayed legs with cross braces, leaning ladder, plank cabin with open windows, mossy shingle roof. The deck lies at 4.78 m. */
export function huntingStandParts(): Part[] {
  const parts: Part[] = [];
  const foot = 1.85;
  const head = 1.36;
  const lean = Math.atan2(foot - head, 5);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    parts.push(
      box(sx * (foot + 0.02), -0.25, sz * (foot + 0.02), 0.62, 0.8, 0.62, STYLE.stone),
      box(sx * (foot + head) * 0.5, 2.25, sz * (foot + head) * 0.5, 0.3, 4.9, 0.3, DARK, { rx: -sz * lean, rz: sx * lean }),
    );
  }
  // Crossed braces on three sides, the ladder side stays open
  for (const s of [-1, 1]) {
    parts.push(strut(-s * 1.72, 0.9, s * 1.42, 4.1, -1.6, 0.17, OAK, "x"));
    for (const side of [-1, 1]) parts.push(strut(-s * 1.72, 0.9, s * 1.42, 4.1, side * 1.6, 0.17, OAK, "z"));
  }
  for (const side of [-1, 1]) parts.push(box(side * 1.48, 4.3, 0, 0.22, 0.24, 3.5, DARK), box(0, 4.44, side * 1.5, 3.6, 0.24, 0.22, DARK));
  // Floor boards
  for (let i = 0; i < 7; i += 1) parts.push(box(-1.56 + i * 0.52, 4.68, 0.06, 0.49, 0.2, 3.66, PLANKS[i % 3]!));
  // Plank walls up to the sill, each board a little different
  for (let i = 0; i < 4; i += 1) {
    const y = 4.94 + i * 0.28;
    parts.push(
      box(0, y, -1.56, 3.3, 0.26, 0.14, PLANKS[i % 3]!),
      box(-1.56, y, 0, 0.14, 0.26, 3.1, PLANKS[(i + 1) % 3]!),
      box(1.56, y, 0, 0.14, 0.26, 3.1, PLANKS[(i + 2) % 3]!),
      box(-1.05, y, 1.56, 1.16, 0.26, 0.14, PLANKS[(i + 1) % 3]!),
      box(1.05, y, 1.56, 1.16, 0.26, 0.14, PLANKS[i % 3]!),
    );
  }
  for (const side of [-1, 1]) parts.push(box(side * 1.58, 6.06, 0, 0.3, 0.12, 3.44, OAK), box(side * 1.06, 6.06, 1.58, 1.24, 0.12, 0.3, OAK));
  parts.push(box(0, 6.06, -1.58, 3.44, 0.12, 0.3, OAK));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(sx * 1.52, 6.1, sz * 1.52, 0.22, 2.1, 0.22, DARK));
  for (const side of [-1, 1]) parts.push(box(0, 7.08, side * 1.52, 3.5, 0.2, 0.2, DARK), box(side * 1.52, 7.08, 0, 0.2, 0.2, 3.2, DARK));
  parts.push(...shingleRoof({ width: 4.3, half: 1.6, top: 7.14, angle: 0.6, rows: 4, colors: MOSS, eave: 0.55, fill: OAK, fillWidth: 3.2, ridge: DARK }));
  // Camouflage cloth rolled out below two windows
  for (let i = 0; i < 6; i += 1) parts.push(box(-1.3 + i * 0.52, 5.86 - (i % 2) * 0.09, -1.68, 0.5, 0.42 + (i % 3) * 0.1, 0.06, MOSS[i % 3]!), box(1.68, 5.86 - (i % 2) * 0.09, -1.3 + i * 0.52, 0.06, 0.42 + (i % 2) * 0.14, 0.5, MOSS[(i + 1) % 3]!));
  // Leaning ladder up to the door
  const tilt = Math.atan2(1.15, 4.9);
  for (const side of [-1, 1]) parts.push(box(side * 0.42, 2.5, 2.3, 0.13, 5.5, 0.15, OAK, { rx: -tilt }));
  for (let i = 0; i < 10; i += 1) parts.push(box(0, 0.35 + i * 0.48, 2.8 - i * 0.48 * Math.tan(tilt), 0.84, 0.1, 0.12, PLANKS[i % 3]!));
  // Antlers over the door
  parts.push(box(0, 7.36, 2.22, 0.5, 0.56, 0.1, DARK), box(0, 7.3, 2.3, 0.24, 0.3, 0.14, BONE));
  for (const s of [-1, 1]) parts.push(
    box(s * 0.32, 7.62, 2.32, 0.5, 0.08, 0.08, BONE, { rz: s * 0.65 }), box(s * 0.56, 7.95, 2.32, 0.08, 0.44, 0.08, BONE, { rz: -s * 0.12 }),
    box(s * 0.38, 7.86, 2.32, 0.07, 0.3, 0.07, BONE), box(s * 0.72, 7.84, 2.32, 0.3, 0.07, 0.07, BONE, { rz: s * 0.7 }),
  );
  parts.push(...lantern(1.86, 6.5, 1.86));
  // At the foot: log pile, salt lick on a stump, ferns
  for (const [x, y] of [[-0.5, 0.28], [0, 0.28], [0.5, 0.28], [-0.25, 0.68], [0.25, 0.68]] as const) parts.push(cyl(x, y, -2.5, 0.24, 1.5, OAK, { rx: Math.PI / 2 }), cyl(x, y, -2.5, 0.17, 1.54, BONE, { rx: Math.PI / 2 }));
  parts.push(cyl(3.0, 0.3, -0.9, 0.42, 0.7, DARK, undefined, 0.36), cyl(3.0, 0.67, -0.9, 0.34, 0.06, BONE), box(3.0, 0.88, -0.9, 0.36, 0.4, 0.34, STYLE.white));
  for (const [x, z, h] of [[-2.9, 1.5, 0.9], [-2.5, 2.1, 0.6], [2.7, 2.3, 0.75], [-2.8, -2.1, 0.7]] as const) for (let k = 0; k < 4; k += 1) parts.push(cone(x + Math.cos(k * 1.57) * 0.2, h * 0.45, z + Math.sin(k * 1.57) * 0.2, 0.16, h, MOSS[k % 3]!, { rx: Math.sin(k * 1.57) * 0.45, rz: -Math.cos(k * 1.57) * 0.45 }));
  return parts;
}

/** Golden pig above the sign. */
function pigSign(y: number, z: number): Part[] {
  const gold = STYLE.yellow;
  const parts: Part[] = [
    ball(0, y, z, 0.86, 0.5, 0.36, gold), ball(0.82, y + 0.1, z, 0.4, 0.36, 0.3, gold), cyl(1.2, y + 0.02, z, 0.16, 0.2, HAM, { rz: Math.PI / 2 }),
    cone(0.72, y + 0.5, z + 0.14, 0.14, 0.3, HAM, { rz: -0.3 }), cone(0.72, y + 0.5, z - 0.14, 0.14, 0.3, HAM, { rz: -0.3 }),
    box(-0.94, y + 0.2, z, 0.26, 0.1, 0.1, gold, { rz: -0.7 }), box(-1.02, y + 0.36, z, 0.1, 0.2, 0.1, gold),
  ];
  for (const s of [-1, 1]) parts.push(box(1.0, y + 0.2, z + s * 0.25, 0.08, 0.08, 0.06, STYLE.plum));
  for (const x of [-0.5, 0.5]) for (const s of [-1, 1]) parts.push(box(x, y - 0.55, z + s * 0.16, 0.18, 0.4, 0.16, gold));
  parts.push(box(0, y - 0.78, z, 2.3, 0.12, 0.5, DARK));
  return parts;
}

/** Metzgerei: half-timbered house with a tiled roof, sausages in the window, striped awning and a golden pig. */
export function butcherParts(): Part[] {
  const wallZ = 2.75;
  const parts: Part[] = [
    box(0, -0.45, 0, 9.0, 1.3, 8.6, STYLE.stone),
    box(0, 0.24, 0, 8.8, 0.1, 8.4, 0xe4d8c4),
    box(0, 1.98, -0.4, 7.6, 3.5, 6.3, STYLE.cream),
    box(0, 0.62, -0.4, 7.74, 0.76, 6.44, STYLE.brick),
    box(0, 1.03, -0.4, 7.82, 0.1, 6.52, STYLE.white),
    box(0, 3.66, -0.4, 7.86, 0.2, 6.56, DARK),
  ];
  for (const sx of [-1, 1]) for (const z of [wallZ, -3.55]) parts.push(box(sx * 3.78, 2.3, z, 0.26, 2.7, 0.26, DARK));
  parts.push(...shingleRoof({ z: -0.4, width: 8.7, half: 3.15, top: 3.76, angle: 0.62, rows: 6, colors: [STYLE.tile, 0xd9572a, 0xee7a3c], eave: 0.6, fill: STYLE.cream, fillWidth: 7.5, ridge: STYLE.brick }));
  // Timber frame in both gables, with a small window
  for (const side of [-1, 1] as const) {
    const x = side * 3.82;
    parts.push(box(x, 4.7, -0.4, 0.14, 1.9, 0.2, DARK), box(x, 4.62, -0.4, 0.14, 0.18, 3.6, DARK), strut(-2.5, 3.8, -1.2, 4.6, x, 0.17, DARK, "z"), strut(1.7, 3.8, 0.4, 4.6, x, 0.17, DARK, "z"));
    for (const z of [-2.1, 1.1]) parts.push(...framedWindow("x", side, side * 3.8, z, 2.15, 1.15, 1.25, { shutters: STYLE.teal, flowers: true }));
    parts.push(box(x, 2.3, -0.5, 0.14, 2.6, 0.2, DARK));
  }
  // Shop window with the goods behind it
  parts.push(
    box(-1.55, 1.95, wallZ + 0.03, 3.7, 1.9, 0.12, STYLE.white), box(-1.55, 1.95, wallZ + 0.08, 3.44, 1.66, 0.1, 0x8ec8ea),
    box(-1.55, 1.95, wallZ + 0.22, 0.08, 1.66, 0.06, STYLE.white), box(-1.55, 0.96, wallZ + 0.2, 3.9, 0.12, 0.4, STYLE.white), box(-1.55, 2.66, wallZ + 0.2, 3.3, 0.06, 0.06, STYLE.plum),
  );
  for (let i = 0; i < 7; i += 1) {
    const x = -2.98 + i * 0.48;
    if (i % 3 === 2) parts.push(ball(x, 2.26, wallZ + 0.22, 0.17, 0.3, 0.1, HAM), box(x, 2.58, wallZ + 0.2, 0.07, 0.16, 0.07, BONE));
    else for (let k = 0; k < 3; k += 1) parts.push(ball(x + (k % 2 ? 0.05 : -0.03), 2.5 - k * 0.24, wallZ + 0.22, 0.075, 0.14, 0.075, i % 2 ? MEAT : 0x8c3524));
  }
  parts.push(box(-2.3, 1.14, wallZ + 0.24, 1.2, 0.16, 0.16, HAM), box(-0.7, 1.14, wallZ + 0.24, 1.1, 0.16, 0.16, MEAT));
  // Door with a pane, step and bell
  parts.push(
    box(1.85, 1.52, wallZ + 0.03, 1.56, 2.5, 0.12, STYLE.white), box(1.85, 1.46, wallZ + 0.09, 1.28, 2.3, 0.1, STYLE.teal), box(1.85, 1.9, wallZ + 0.15, 0.86, 1.05, 0.06, 0x8ec8ea),
    box(1.85, 0.72, wallZ + 0.16, 0.9, 0.5, 0.05, STYLE.cream), box(2.34, 1.3, wallZ + 0.2, 0.09, 0.36, 0.1, STYLE.yellow), box(1.85, 0.34, wallZ + 0.55, 1.9, 0.18, 0.9, STYLE.stone),
    ...lantern(3.15, 2.2, wallZ + 0.3),
    ...awning(-3.7, 2.85, 3.12, wallZ + 0.06, 1.25, STYLE.brick, STYLE.white),
  );
  // Sign with the pig, in front of the roof
  parts.push(box(0, 4.22, 3.34, 6.5, 0.92, 0.16, DARK), box(0, 4.22, 3.4, 6.26, 0.7, 0.14, STYLE.cream), ...signText("METZGEREI", 0, 4.5, 3.44, 0.108, STYLE.brick), ...pigSign(5.56, 3.3));
  for (const x of [-2.8, 2.8]) parts.push(box(x, 4.2, 3.0, 0.14, 0.14, 0.7, DARK));
  // Smokehouse chimney
  parts.push(box(2.4, 6.0, -1.7, 0.95, 2.3, 0.95, STYLE.brick), box(2.4, 7.15, -1.7, 1.15, 0.18, 1.15, STYLE.cream), cyl(2.2, 7.4, -1.7, 0.16, 0.4, STYLE.plum), cyl(2.62, 7.36, -1.7, 0.16, 0.3, STYLE.plum));
  // Forecourt: board with the offer, barrel table, crates, herbs
  for (const s of [-1, 1]) parts.push(box(3.55, 0.78, 3.6 + s * 0.18, 0.72, 1.0, 0.07, DARK, { rx: -s * 0.2 }), box(3.55, 0.8, 3.6 + s * 0.23, 0.56, 0.74, 0.05, STYLE.plum, { rx: -s * 0.2 }));
  parts.push(box(3.55, 0.94, 3.85, 0.34, 0.08, 0.05, STYLE.white, { rx: -0.2 }), box(3.55, 0.76, 3.89, 0.26, 0.08, 0.05, STYLE.yellow, { rx: -0.2 }));
  parts.push(cyl(-3.55, 0.74, 3.55, 0.42, 0.9, OAK), cyl(-3.55, 0.52, 3.55, 0.45, 0.08, STYLE.plum), cyl(-3.55, 0.96, 3.55, 0.45, 0.08, STYLE.plum), cyl(-3.55, 1.22, 3.55, 0.58, 0.08, PLANKS[2]), box(-3.5, 1.32, 3.5, 0.42, 0.12, 0.24, HAM));
  // Back: windows, door to the yard, crates, wood for the smokehouse
  parts.push(...framedWindow("z", -1, -3.56, -2.1, 2.15, 1.3, 1.25, { shutters: STYLE.teal, flowers: true }), ...framedWindow("z", -1, -3.56, 2.1, 2.15, 1.3, 1.25, { shutters: STYLE.teal, flowers: true }));
  parts.push(box(0, 1.5, -3.6, 1.3, 2.4, 0.12, STYLE.white), box(0, 1.45, -3.66, 1.06, 2.2, 0.1, OAK), box(0.36, 1.35, -3.74, 0.09, 0.28, 0.08, STYLE.yellow), box(1.35, 0.6, -3.95, 0.8, 0.6, 0.6, PLANKS[0]), box(1.3, 1.1, -3.95, 0.6, 0.4, 0.5, PLANKS[2]));
  for (let i = 0; i < 6; i += 1) parts.push(cyl(-1.75 + (i % 3) * 0.34, 0.44 + Math.floor(i / 3) * 0.3, -3.95, 0.16, 0.6, i % 2 ? OAK : DARK, { rx: Math.PI / 2 }));
  return parts;
}

export interface DogParts { body: Part[]; head: Part[]; leg: Part[]; tail: Part[] }
/** Where the moving pieces of the dog hang, in metres. */
export const DOG_JOINTS = { head: [0, 0.68, 0.36], legs: [[-0.12, 0.44, 0.27], [0.12, 0.44, 0.27], [-0.12, 0.44, -0.3], [0.12, 0.44, -0.3]], tail: [0, 0.62, -0.42] } as const;

/** Hunting dog: brown and white hound with hanging ears, red collar and a white tip of the tail. Looks towards +z. */
export function huntingDogParts(): DogParts {
  const coat = 0xa8672f;
  const saddle = 0x5b3820;
  const white = 0xf6ebd9;
  const nose = 0x3a2a2c;
  return {
    body: [
      ball(0, 0.52, 0.2, 0.19, 0.215, 0.26, coat), ball(0, 0.54, -0.06, 0.165, 0.175, 0.32, coat), ball(0, 0.535, -0.3, 0.175, 0.19, 0.2, coat),
      ball(0, 0.605, -0.05, 0.158, 0.135, 0.33, saddle), ball(0, 0.47, 0.33, 0.135, 0.17, 0.14, white), ball(0, 0.43, 0.08, 0.12, 0.1, 0.24, white),
      cyl(0, 0.66, 0.33, 0.125, 0.24, coat, { rx: 0.6 }, 0.1), cyl(0, 0.67, 0.335, 0.125, 0.055, STYLE.brick, { rx: 0.6 }), ball(0, 0.575, 0.455, 0.035, 0.04, 0.02, STYLE.yellow),
    ],
    head: [
      ball(0, 0.1, 0.1, 0.13, 0.125, 0.15, coat), box(0, 0.06, 0.27, 0.13, 0.11, 0.2, coat), box(0, 0.025, 0.28, 0.136, 0.05, 0.19, white), box(0, 0.11, 0.2, 0.05, 0.09, 0.2, white, { rx: 0.35 }),
      box(0, 0.095, 0.38, 0.075, 0.06, 0.05, nose), box(0, -0.008, 0.33, 0.06, 0.02, 0.1, 0xd9707a),
      ...[-1, 1].flatMap((s) => [
        box(s * 0.072, 0.145, 0.205, 0.035, 0.045, 0.03, nose), box(s * 0.066, 0.158, 0.222, 0.012, 0.012, 0.012, STYLE.white), box(s * 0.07, 0.178, 0.195, 0.05, 0.016, 0.03, saddle),
        box(s * 0.142, 0.03, 0.07, 0.045, 0.23, 0.13, saddle, { rz: s * 0.16 }), box(s * 0.152, -0.08, 0.075, 0.04, 0.06, 0.1, saddle, { rz: s * 0.16 }),
      ]),
    ],
    leg: [cyl(0, -0.1, 0, 0.055, 0.26, coat, undefined, 0.075), cyl(0, -0.29, 0.005, 0.04, 0.2, white), box(0, -0.41, 0.03, 0.09, 0.06, 0.13, white)],
    tail: [cyl(0, 0.05, -0.1, 0.035, 0.24, coat, { rx: -1.0 }, 0.045), cyl(0, 0.17, -0.25, 0.026, 0.18, saddle, { rx: -0.75 }), ball(0, 0.25, -0.33, 0.03, 0.06, 0.03, white)],
  };
}
