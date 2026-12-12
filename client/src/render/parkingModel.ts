/** 0.137: Parkplatz – flat lot with painted bays and a blue P sign (models.ts stays untouched). */
import { box, compose, type Part } from "./models.ts";

export const PARKING_MODEL_KEY = "parking";
export const PARKING_MODEL_HEIGHT = 3.6;
/** Bay centres in local lot coordinates (cell = 10 units), and the yaw a parked car faces. */
export const PARKING_BAYS: { x: number; z: number; rot: number }[] = [
  ...[-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, z: 2.55, rot: 0 })),
  ...[-3.3, -1.1, 1.1, 3.3].map((x) => ({ x, z: -2.55, rot: Math.PI })),
];

function parkingParts(): Part[] {
  const asphalt = 0x4b4f55;
  const curb = 0xb9b6ae;
  const paint = 0xf2f0e6;
  const blue = 0x2f6fd0;
  const pole = 0x8a8f96;
  const parts: Part[] = [
    box(0, 0.06, 0, 9.6, 0.12, 9.6, curb),
    box(0, 0.1, 0, 9.0, 0.12, 9.0, asphalt),
  ];
  for (const z of [2.55, -2.55]) {
    for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) parts.push(box(x, 0.17, z + (z > 0 ? 0.25 : -0.25), 0.12, 0.02, 3.4, paint));
    parts.push(box(0, 0.17, z > 0 ? 4.3 : -4.3, 8.9, 0.02, 0.12, paint));
  }
  // Aisle arrows.
  parts.push(box(-1.4, 0.17, 0, 1.6, 0.02, 0.14, paint), box(1.4, 0.17, 0, 1.6, 0.02, 0.14, paint));
  // P sign at the corner.
  parts.push(
    { shape: "cyl", x: 4.35, y: 1.6, z: -0.6, sx: 0.12, sy: 3.2, sz: 0.12, color: pole },
    box(4.35, 3.35, -0.6, 0.1, 1.15, 1.15, blue),
    box(4.42, 3.35, -0.78, 0.06, 0.8, 0.16, paint),
    box(4.42, 3.6, -0.56, 0.06, 0.16, 0.36, paint),
    box(4.42, 3.36, -0.56, 0.06, 0.16, 0.36, paint),
    box(4.42, 3.48, -0.4, 0.06, 0.32, 0.12, paint),
  );
  // Ticket machine.
  parts.push(box(-4.3, 0.75, -0.6, 0.5, 1.3, 0.45, 0x5d6670), box(-4.3, 1.2, -0.37, 0.36, 0.3, 0.04, 0x9fd0ff));
  return parts;
}

export function buildParkingModel(): { key: string; height: number; geometry: ReturnType<typeof compose> } {
  return { key: PARKING_MODEL_KEY, height: PARKING_MODEL_HEIGHT, geometry: compose(parkingParts()) };
}

export function modelForParking(): { key: string; height: number } {
  return { key: PARKING_MODEL_KEY, height: PARKING_MODEL_HEIGHT };
}
