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
  const asphalt = 0x484d54;
  const curb = 0xbdb8ac;
  const paint = 0xf4f0e4;
  const blue = 0x2a66c4;
  const pole = 0x3b424a;
  const lamp = 0xffe4a0;
  const parts: Part[] = [
    box(0, 0.06, 0, 9.6, 0.12, 9.6, curb),
    box(0, 0.1, 0, 9.0, 0.12, 9.0, asphalt),
  ];
  for (const z of [2.55, -2.55]) {
    for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) parts.push(box(x, 0.17, z + (z > 0 ? 0.25 : -0.25), 0.12, 0.02, 3.4, paint));
    parts.push(box(0, 0.17, z > 0 ? 4.3 : -4.3, 8.9, 0.02, 0.12, paint));
    // Wheel-stop concrete curbs in every bay
    for (const bx of [-3.3, -1.1, 1.1, 3.3]) {
      parts.push(box(bx, 0.21, z > 0 ? 3.95 : -3.95, 1.35, 0.12, 0.22, curb));
    }
  }
  // Aisle lane markings & entrance pedestrian zebra strip
  parts.push(box(-1.5, 0.17, 0, 1.5, 0.02, 0.14, paint), box(1.5, 0.17, 0, 1.5, 0.02, 0.14, paint));
  for (const wz of [-0.55, -0.18, 0.18, 0.55]) {
    parts.push(box(4.15, 0.17, wz, 0.65, 0.02, 0.18, paint));
  }
  // P sign at the entrance corner
  parts.push(
    { shape: "cyl", x: 4.35, y: 1.7, z: -0.95, sx: 0.14, sy: 3.4, sz: 0.14, color: pole },
    box(4.35, 3.55, -0.95, 0.12, 1.18, 1.18, blue),
    box(4.42, 3.55, -1.13, 0.06, 0.8, 0.16, paint),
    box(4.42, 3.8, -0.91, 0.06, 0.16, 0.36, paint),
    box(4.42, 3.56, -0.91, 0.06, 0.16, 0.36, paint),
    box(4.42, 3.68, -0.75, 0.06, 0.32, 0.12, paint),
  );
  // Entrance barrier gate housing & red-white striped arm (slightly raised to welcome cars)
  parts.push(
    box(3.75, 0.62, 0.82, 0.42, 1.0, 0.42, 0xd84c38),
    box(3.75, 1.16, 0.82, 0.46, 0.1, 0.46, 0x3b424a),
    box(3.75, 1.38, 0.18, 0.08, 0.1, 1.55, paint, { rx: 0.35 }),
    box(3.75, 1.24, 0.46, 0.09, 0.11, 0.42, 0xd84c38, { rx: 0.35 }),
    box(3.75, 1.52, -0.1, 0.09, 0.11, 0.42, 0xd84c38, { rx: 0.35 }),
  );
  // Parkschild attendant / pay kiosk with pitched canopy & warm glowing window
  parts.push(
    box(-4.2, 0.98, -0.15, 1.05, 1.72, 1.35, 0xf2e6cc),
    box(-4.2, 0.24, -0.15, 1.15, 0.24, 1.45, 0x7b756a),
    box(-3.66, 1.18, -0.15, 0.06, 0.72, 0.88, lamp),
    box(-4.2, 1.94, -0.15, 1.4, 0.22, 1.65, 0x265446),
    box(-4.2, 2.12, -0.15, 1.05, 0.18, 1.3, 0xdca542),
  );
  // Central double-arm warm parking-lot lantern
  parts.push(
    { shape: "cyl", x: 0, y: 1.9, z: 0, sx: 0.16, sy: 3.6, sz: 0.16, color: pole },
    box(0, 0.24, 0, 0.56, 0.28, 0.56, curb),
    box(0, 3.65, 0, 1.35, 0.1, 0.1, pole),
    { shape: "sphere", x: -0.62, y: 3.55, z: 0, sx: 0.26, sy: 0.26, sz: 0.26, color: lamp },
    { shape: "sphere", x: 0.62, y: 3.55, z: 0, sx: 0.26, sy: 0.26, sz: 0.26, color: lamp },
  );
  // Corner stone planters with greenery
  for (const [px, pz] of [[-4.25, 4.25], [4.25, 4.25], [-4.25, -4.25], [4.25, -4.25]] as const) {
    parts.push(
      box(px, 0.28, pz, 0.78, 0.34, 0.78, curb),
      box(px, 0.54, pz, 0.62, 0.34, 0.62, 0x4f7f44),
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
