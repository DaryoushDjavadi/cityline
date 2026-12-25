/** 0.137 / 0.201: Parkplatz – clean non-overlapping slab, separated paint layers, spacious bays with zero clipping. */
import { box, compose, type Part } from "./models.ts";

export const PARKING_MODEL_KEY = "parking";
export const PARKING_MODEL_HEIGHT = 3.6;
/** 6 spacious bay centres in local lot coordinates (cell = 10 units), clear of kiosk, barrier, sign & planters. */
export const PARKING_BAYS: { x: number; z: number; rot: number }[] = [
  ...[-2.2, 0, 2.2].map((x) => ({ x, z: 2.35, rot: 0 })),
  ...[-2.2, 0, 2.2].map((x) => ({ x, z: -2.35, rot: Math.PI })),
];

function parkingParts(): Part[] {
  const asphalt = 0x484d54;
  const curb = 0xbdb8ac;
  const paint = 0xf4f0e4;
  const blue = 0x2a66c4;
  const pole = 0x3b424a;
  const lamp = 0xffe4a0;
  // Strictly separated Y layers so neither ground nor adjacent parking lots ever Z-fight:
  // Curb: bottom 0.05 -> top 0.23; Asphalt: bottom 0.23 -> top 0.28; Paint: bottom 0.295 -> top 0.315.
  const parts: Part[] = [
    box(0, 0.14, 0, 9.2, 0.18, 9.2, curb),
    box(0, 0.255, 0, 8.6, 0.05, 8.6, asphalt),
  ];
  for (const z of [2.35, -2.35]) {
    // Bay divider lines for 3 wide bays (-3.3, -1.1, +1.1, +3.3)
    for (const x of [-3.3, -1.1, 1.1, 3.3]) {
      parts.push(box(x, 0.305, z + (z > 0 ? 0.18 : -0.18), 0.11, 0.02, 2.85, paint));
    }
    // Back bay border line
    parts.push(box(0, 0.305, z > 0 ? 3.92 : -3.92, 6.72, 0.02, 0.11, paint));
    // Wheel-stop concrete curbs cleanly behind each bay
    for (const bx of [-2.2, 0, 2.2]) {
      parts.push(box(bx, 0.34, z > 0 ? 3.68 : -3.68, 1.25, 0.11, 0.2, curb));
    }
  }
  // Aisle lane markings & entrance pedestrian zebra strip
  parts.push(
    box(-1.55, 0.305, 0, 1.35, 0.02, 0.12, paint),
    box(1.55, 0.305, 0, 1.35, 0.02, 0.12, paint),
  );
  for (const wz of [-0.48, -0.16, 0.16, 0.48]) {
    parts.push(box(3.85, 0.305, wz, 0.56, 0.02, 0.15, paint));
  }
  // P sign at the entrance corner (clear of bays)
  parts.push(
    { shape: "cyl", x: 4.05, y: 1.85, z: -0.92, sx: 0.13, sy: 3.15, sz: 0.13, color: pole },
    box(4.05, 3.55, -0.92, 0.12, 1.12, 1.12, blue),
    box(4.12, 3.55, -1.09, 0.06, 0.76, 0.15, paint),
    box(4.12, 3.79, -0.88, 0.06, 0.15, 0.34, paint),
    box(4.12, 3.56, -0.88, 0.06, 0.15, 0.34, paint),
    box(4.12, 3.67, -0.73, 0.06, 0.3, 0.12, paint),
  );
  // Entrance barrier gate housing & red-white striped arm (clear of right-most bays)
  parts.push(
    box(3.85, 0.72, 0.85, 0.38, 0.88, 0.38, 0xd84c38),
    box(3.85, 1.2, 0.85, 0.42, 0.09, 0.42, 0x3b424a),
    box(3.85, 1.4, 0.24, 0.07, 0.09, 1.38, paint, { rx: 0.34 }),
    box(3.85, 1.28, 0.5, 0.08, 0.1, 0.38, 0xd84c38, { rx: 0.34 }),
    box(3.85, 1.52, -0.02, 0.08, 0.1, 0.38, 0xd84c38, { rx: 0.34 }),
  );
  // Compact Parkschild attendant / pay kiosk on the left median (clear of left-most bays)
  parts.push(
    box(-3.88, 1.08, 0, 0.9, 1.56, 1.16, 0xf2e6cc),
    box(-3.88, 0.38, 0, 0.98, 0.2, 1.24, 0x7b756a),
    box(-3.41, 1.24, 0, 0.05, 0.66, 0.76, lamp),
    box(-3.88, 1.96, 0, 1.18, 0.2, 1.42, 0x265446),
    box(-3.88, 2.13, 0, 0.88, 0.16, 1.12, 0xdca542),
  );
  // Slim central double-arm warm parking-lot lantern in the central driving aisle
  parts.push(
    { shape: "cyl", x: 0, y: 1.98, z: 0, sx: 0.14, sy: 3.4, sz: 0.14, color: pole },
    box(0, 0.4, 0, 0.42, 0.24, 0.42, curb),
    box(0, 3.65, 0, 1.28, 0.09, 0.09, pole),
    { shape: "sphere", x: -0.58, y: 3.56, z: 0, sx: 0.24, sy: 0.24, sz: 0.24, color: lamp },
    { shape: "sphere", x: 0.58, y: 3.56, z: 0, sx: 0.24, sy: 0.24, sz: 0.24, color: lamp },
  );
  // Compact corner stone planters with greenery
  for (const [px, pz] of [[-4.06, 4.06], [4.06, 4.06], [-4.06, -4.06], [4.06, -4.06]] as const) {
    parts.push(
      box(px, 0.4, pz, 0.58, 0.26, 0.58, curb),
      box(px, 0.62, pz, 0.46, 0.26, 0.46, 0x4f7f44),
    );
  }
  return parts;
}

export function buildParkingModel(): { key: string; height: number; geometry: ReturnType<typeof compose> } {
  return { key: PARKING_MODEL_KEY, height: PARKING_MODEL_HEIGHT, geometry: compose(parkingParts()) };
}

export function modelForParking(): { key: string; height: number } {
  return { key: PARKING_MODEL_KEY, height: PARKING_MODEL_HEIGHT };
}
