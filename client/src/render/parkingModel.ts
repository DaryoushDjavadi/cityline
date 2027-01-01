/** 0.137 / 0.201: Parkplatz – clean non-overlapping slab, separated paint layers, spacious bays with zero clipping. */
import { box, compose, type Part } from "./models.ts";

export const PARKING_MODEL_KEY = "parking";
export const PARKING_MODEL_HEIGHT = 3.6;
/** Half the width of the entrance, and the height of the asphalt above the lot. */
export const PARKING_GATE = 1.4;
export const PARKING_TOP = 0.28;
/** 6 spacious bay centres in local lot coordinates (cell = 10 units), clear of kiosk, barrier, sign & planters. */
export const PARKING_BAYS: { x: number; z: number; rot: number }[] = [
  ...[-2.2, 0, 2.2].map((x) => ({ x, z: 2.35, rot: 0 })),
  ...[-2.2, 0, 2.2].map((x) => ({ x, z: -2.35, rot: Math.PI })),
];

const asphalt = 0x645d6e;
const curb = 0xe4d8c4;
const paint = 0xfaf6ee;

/** Asphalt and lines alone: the city draws them once more without snow, like its streets. */
export function parkingFloor(): Part[] {
  return parkingParts().filter((part) => (part.color === asphalt || part.color === paint) && part.y < 0.32);
}

function parkingParts(): Part[] {
  const blue = 0x2f62a6;
  const pole = 0x5b4c58;
  const lamp = 0xffe4a0;
  // Strictly separated Y layers so neither ground nor adjacent parking lots ever Z-fight:
  // Curb: bottom 0.05 -> top 0.23; Asphalt: bottom 0.23 -> top 0.28; Paint: bottom 0.295 -> top 0.315.
  const parts: Part[] = [
    // Right up to the edge of the cell and down into the ground: no strip of grass beside the pavement
    box(0, -0.43, 0, 9.98, 1.32, 9.98, curb),
    box(0, 0.255, 0, 9.2, 0.05, 9.2, asphalt),
    // The entrance cuts through the kerb
    box(4.8, 0.255, 0, 0.38, 0.05, PARKING_GATE * 2, asphalt),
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
  // Arrow into the car park
  parts.push(box(3.9, 0.305, 0, 0.9, 0.02, 0.14, paint));
  for (const side of [-1, 1]) parts.push(box(3.62, 0.305, side * 0.17, 0.5, 0.02, 0.13, paint, { ry: side * 0.75 }));
  // P sign at the entrance corner (clear of bays)
  parts.push(
    { shape: "cyl", x: 4.05, y: 1.85, z: -1.82, sx: 0.13, sy: 3.15, sz: 0.13, color: pole },
    box(4.05, 3.55, -1.82, 0.12, 1.12, 1.12, blue),
    box(4.12, 3.55, -1.65, 0.06, 0.76, 0.15, paint),
    box(4.12, 3.79, -1.86, 0.06, 0.15, 0.34, paint),
    box(4.12, 3.56, -1.86, 0.06, 0.15, 0.34, paint),
    box(4.12, 3.67, -2.01, 0.06, 0.3, 0.12, paint),
  );
  // Ticket machine: everybody can drive in, there is nothing to open
  parts.push(
    box(3.85, 0.72, 1.82, 0.38, 0.88, 0.38, 0xd9482c),
    box(3.85, 1.2, 1.82, 0.42, 0.09, 0.42, 0x5b4c58),
    box(3.64, 0.95, 1.82, 0.05, 0.2, 0.26, lamp),
    box(3.64, 0.66, 1.82, 0.05, 0.1, 0.2, pole),
  );
  // Compact Parkschild attendant / pay kiosk on the left median (clear of left-most bays)
  parts.push(
    box(-3.88, 1.08, 0, 0.9, 1.56, 1.16, 0xf6ebd9),
    box(-3.88, 0.38, 0, 0.98, 0.2, 1.24, 0xa59a96),
    box(-3.41, 1.24, 0, 0.05, 0.66, 0.76, lamp),
    box(-3.88, 1.96, 0, 1.18, 0.2, 1.42, 0x2f9c9c),
    box(-3.88, 2.13, 0, 0.88, 0.16, 1.12, 0xf5b83a),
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
      box(px, 0.62, pz, 0.46, 0.26, 0.46, 0x5c9a42),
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
