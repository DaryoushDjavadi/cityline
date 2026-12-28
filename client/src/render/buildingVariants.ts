/**
 * Prozedurale Gebäude-Varianten für die Wohn-, Gewerbe- und Industriestufen.
 * Jede Stufe behält ihr Grundmodell und bekommt weitere Entwürfe mit eigener Form, Farbe und Dach.
 * Die Vorderseite zeigt nach +z, die Grundfläche bleibt innerhalb des bisherigen Fußabdrucks.
 */
import type { Part } from "./models.ts";

export interface BuildingKit {
  box: (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rot?: Partial<Pick<Part, "rx" | "ry" | "rz">>) => Part;
  pitch: (color: number, opts?: { width?: number; half?: number; wallTop?: number; eave?: number; angle?: number; x?: number; z?: number; ridgeColor?: number; gableColor?: number; gableWidth?: number }) => Part[];
  /** Gleiche Fensterfarbe wie im Grundmodell, damit sie nachts leuchten. */
  win: number;
}

export type BuildingDef = { height: number; parts: Part[] };

interface Style {
  w: number;
  d: number;
  floors: number;
  floorH?: number;
  wall: number;
  trim: number;
  roof: number;
  roofKind: "gable" | "flat" | "shed" | "saw" | "step";
  /** Markise oder Vordach über dem Erdgeschoss: zwei Streifenfarben. */
  awning?: [number, number];
  sign?: number;
  shopfront?: boolean;
  balconies?: boolean;
  chimneys?: number;
  stacks?: number;
  tank?: boolean;
  solar?: boolean;
  timber?: boolean;
  gates?: number;
}

function building(kit: BuildingKit, s: Style): BuildingDef {
  const { box, pitch, win } = kit;
  const fh = s.floorH ?? 2.55;
  const h = s.floors * fh;
  const base = 0.4;
  const top = base + h;
  const parts: Part[] = [box(0, base / 2, 0, s.w + 0.7, base, s.d + 0.7, 0x8a8174), box(0, base + h / 2, 0, s.w, h, s.d, s.wall)];
  const front = s.d / 2;

  // Fenster rundum, Geschoss für Geschoss
  const windows = (floor: number, side: "front" | "back" | "left" | "right") => {
    const alongX = side === "front" || side === "back";
    const len = alongX ? s.w : s.d;
    const sign = side === "front" || side === "right" ? 1 : -1;
    const cols = Math.max(1, Math.floor((len - 0.6) / 1.9));
    for (let i = 0; i < cols; i += 1) {
      const off = -len / 2 + (len * (i + 0.5)) / cols;
      const y = base + floor * fh + fh * 0.56;
      const place = (out: number, width: number, height: number, depth: number, color: number, dy = 0) =>
        parts.push(
          alongX
            ? box(off, y + dy, sign * (s.d / 2 + out), width, height, depth, color)
            : box(sign * (s.w / 2 + out), y + dy, off, depth, height, width, color),
        );
      place(0.03, 1.02, 1.12, 0.08, s.trim);
      place(0.07, 0.82, 0.92, 0.08, win);
      place(0.1, 0.07, 0.92, 0.05, s.trim);
      place(0.12, 1.16, 0.12, 0.24, s.trim, -0.62);
    }
  };
  for (let floor = 0; floor < s.floors; floor += 1) {
    for (const side of ["back", "left", "right"] as const) windows(floor, side);
    if (floor > 0) windows(floor, "front");
    if (floor > 0) parts.push(box(0, base + floor * fh, 0, s.w + 0.18, 0.14, s.d + 0.18, s.trim));
  }

  // Erdgeschoss vorn: Tür, Schaufenster, Tore oder normale Fenster
  if (s.gates) {
    for (let i = 0; i < s.gates; i += 1) {
      const x = -s.w / 2 + (s.w * (i + 0.5)) / s.gates;
      parts.push(box(x, base + 1.05, front + 0.05, 1.9, 2.1, 0.1, 0x4a5058));
      for (let k = 0; k < 4; k += 1) parts.push(box(x, base + 0.3 + k * 0.5, front + 0.12, 1.9, 0.07, 0.06, 0x8e969c));
      parts.push(box(x, base + 2.2, front + 0.1, 2.1, 0.18, 0.14, 0xe2b13a));
    }
  } else {
    const doorX = s.shopfront ? s.w / 2 - 1.0 : 0;
    parts.push(box(doorX, base + 0.95, front + 0.04, 1.16, 1.9, 0.1, s.trim), box(doorX, base + 0.9, front + 0.1, 0.94, 1.76, 0.08, 0x6a4532));
    parts.push(box(doorX + 0.28, base + 0.9, front + 0.16, 0.1, 0.1, 0.08, 0xe2b15a), box(doorX, 0.14, front + 0.55, 1.7, 0.28, 0.5, 0xc4b8a4));
    if (s.shopfront) {
      const wide = s.w - 3.0;
      const cx = -s.w / 2 + 0.4 + wide / 2;
      parts.push(box(cx, base + 1.08, front + 0.04, wide + 0.2, 1.7, 0.1, s.trim), box(cx, base + 1.08, front + 0.1, wide, 1.46, 0.08, win));
      for (let x = cx - wide / 2 + 1.2; x < cx + wide / 2 - 0.3; x += 1.2) parts.push(box(x, base + 1.08, front + 0.15, 0.09, 1.46, 0.05, s.trim));
    } else {
      for (const side of [-1, 1]) {
        const x = side * (s.w / 2 - 1.2);
        parts.push(box(x, base + 1.35, front + 0.04, 1.2, 1.12, 0.08, s.trim), box(x, base + 1.35, front + 0.09, 1.0, 0.92, 0.08, win));
      }
    }
  }
  if (s.awning) {
    const n = Math.max(4, Math.round(s.w / 1.0));
    for (let i = 0; i < n; i += 1) {
      const x = -s.w / 2 + (s.w * (i + 0.5)) / n;
      parts.push(box(x, base + 2.22, front + 0.55, s.w / n, 0.14, 1.15, s.awning[i % 2]!, { rx: 0.3 }));
    }
  }
  if (s.sign !== undefined) {
    parts.push(box(0, base + 2.62, front + 0.14, s.w * 0.62, 0.56, 0.16, s.sign));
    for (let i = 0; i < 6; i += 1) parts.push(box(-s.w * 0.22 + i * s.w * 0.088, base + 2.62, front + 0.24, s.w * 0.05, 0.26, 0.04, 0xf6eedd));
  }
  if (s.balconies) {
    for (let floor = 1; floor < s.floors; floor += 1) {
      for (const x of [-s.w * 0.24, s.w * 0.24]) {
        const y = base + floor * fh + 0.12;
        parts.push(box(x, y, front + 0.42, 1.7, 0.14, 0.8, s.trim), box(x, y + 0.62, front + 0.8, 1.7, 0.08, 0.08, 0x3b444c));
        for (let k = 0; k < 6; k += 1) parts.push(box(x - 0.8 + k * 0.32, y + 0.34, front + 0.8, 0.06, 0.56, 0.06, 0x3b444c));
        parts.push(box(x + 0.5, y + 0.22, front + 0.5, 0.4, 0.3, 0.4, 0xa06a42), box(x + 0.5, y + 0.48, front + 0.5, 0.46, 0.26, 0.46, 0x5c8c48));
      }
    }
  }
  if (s.timber) {
    for (const x of [-s.w / 2, -s.w / 4, s.w / 4, s.w / 2]) parts.push(box(x, base + h / 2, front + 0.02, 0.18, h, 0.1, s.trim));
    for (const side of [-1, 1]) parts.push(box(side * s.w * 0.375, base + h - fh * 0.5, front + 0.03, 0.14, fh * 1.05, 0.08, s.trim, { rz: side * 0.7 }));
  }

  // Dach
  let roofTop = top + 0.3;
  if (s.roofKind === "gable") {
    const half = s.d / 2 + 0.05;
    parts.push(...pitch(s.roof, { width: s.w + 0.6, half, wallTop: top, eave: 0.36, angle: 0.58, gableColor: s.wall, gableWidth: s.w - 0.05 }));
    roofTop = top + half * Math.tan(0.58) + 0.4;
  } else if (s.roofKind === "shed") {
    parts.push(box(0, top + 0.55, 0, s.w + 0.6, 0.24, s.d + 0.9, s.roof, { rx: 0.17 }), box(0, top + 0.3, -s.d / 2 + 0.1, s.w, 0.75, 0.2, s.wall));
    roofTop = top + 1.2;
  } else if (s.roofKind === "saw") {
    const n = 3;
    for (let i = 0; i < n; i += 1) {
      const x = -s.w / 2 + (s.w * (i + 0.5)) / n;
      parts.push(box(x, top + 0.55, 0, s.w / n + 0.25, 0.2, s.d + 0.3, s.roof, { rz: 0.42 }), box(x + s.w / n / 2 - 0.08, top + 0.55, 0, 0.14, 0.95, s.d - 0.2, win));
    }
    roofTop = top + 1.2;
  } else {
    // Flachdach mit Attika, optional gestaffeltem Aufbau
    parts.push(box(0, top + 0.08, 0, s.w - 0.1, 0.16, s.d - 0.1, s.roof));
    for (const side of [-1, 1]) {
      parts.push(box(0, top + 0.3, side * (s.d / 2), s.w + 0.24, 0.44, 0.22, s.trim), box(side * (s.w / 2), top + 0.3, 0, 0.22, 0.44, s.d + 0.24, s.trim));
    }
    if (s.roofKind === "step") {
      parts.push(box(0, top + 0.95, -0.3, s.w * 0.62, 1.6, s.d * 0.6, s.wall), box(0, top + 0.95, -0.3 + s.d * 0.3 + 0.03, s.w * 0.5, 0.9, 0.08, win), box(0, top + 1.84, -0.3, s.w * 0.68, 0.18, s.d * 0.66, s.roof));
      roofTop = top + 1.95;
    } else {
      parts.push(box(s.w * 0.24, top + 0.5, -s.d * 0.2, 1.1, 0.68, 1.0, 0xaab2b8), box(s.w * 0.24, top + 0.9, -s.d * 0.2, 0.7, 0.14, 0.7, 0x4a5058));
      parts.push(box(-s.w * 0.28, top + 0.45, s.d * 0.12, 0.8, 0.58, 0.8, 0xc4b8a4));
      roofTop = top + 1.0;
    }
  }
  if (s.solar) for (const x of [-s.w * 0.22, s.w * 0.08]) parts.push(box(x, top + 0.45, s.d * 0.2, 1.3, 0.08, 1.2, 0x28486e, { rx: 0.35 }));
  for (let i = 0; i < (s.chimneys ?? 0); i += 1) {
    const x = (i === 0 ? 1 : -1) * s.w * 0.28;
    parts.push(box(x, roofTop - 0.35, -s.d * 0.18, 0.52, 1.4, 0.52, 0x8e5242), box(x, roofTop + 0.4, -s.d * 0.18, 0.68, 0.16, 0.68, 0x5c4c42));
    roofTop = Math.max(roofTop, top + 1.6);
  }
  for (let i = 0; i < (s.stacks ?? 0); i += 1) {
    const x = s.w / 2 - 0.9 - i * 1.3;
    const z = -s.d / 2 + 0.9;
    for (let k = 0; k < 6; k += 1) parts.push({ shape: "cyl", x, y: top + 0.5 + k * 0.7, z, sx: 0.4 - k * 0.012, sy: 0.7, sz: 0.41 - k * 0.012, color: k % 2 ? 0xd9d2c4 : 0xb4483a });
    roofTop = Math.max(roofTop, top + 4.6);
  }
  if (s.tank) {
    const x = -s.w * 0.25;
    const z = -s.d * 0.18;
    for (const dx of [-0.6, 0.6]) for (const dz of [-0.6, 0.6]) parts.push(box(x + dx, top + 0.75, z + dz, 0.14, 1.4, 0.14, 0x4a5058));
    parts.push({ shape: "cyl", x, y: top + 2.1, z, sx: 0.9, sy: 1.4, sz: 0.9, color: 0x9a6a48 }, { shape: "cone", x, y: top + 3.1, z, sx: 1.0, sy: 0.6, sz: 1.0, color: 0x5c4c42 });
    roofTop = Math.max(roofTop, top + 3.4);
  }
  return { height: Math.round((roofTop + 0.2) * 10) / 10, parts };
}

/** Zusätzliche Entwürfe je Grundmodell (Schlüssel wie im Katalog). */
const STYLES: Record<string, Style[]> = {
  cottage: [
    { w: 5.6, d: 4.6, floors: 2, floorH: 2.2, wall: 0xa8c8d8, trim: 0xf6efe2, roof: 0x4a5a6e, roofKind: "gable", chimneys: 1 },
    { w: 5.4, d: 4.6, floors: 1, floorH: 2.9, wall: 0xf0d890, trim: 0x6a4532, roof: 0x7a3f2c, roofKind: "gable", timber: true, chimneys: 1 },
    { w: 5.8, d: 4.8, floors: 2, floorH: 2.2, wall: 0xf2efe8, trim: 0x3b444c, roof: 0x5c646c, roofKind: "step" },
    { w: 5.6, d: 4.4, floors: 1, floorH: 3.0, wall: 0xc8684a, trim: 0xf4ead8, roof: 0x3e6a50, roofKind: "shed", awning: [0x3e6a50, 0xf4ead8] },
    { w: 5.2, d: 4.4, floors: 2, floorH: 2.2, wall: 0xd8b8d0, trim: 0xf6efe2, roof: 0x8a4a62, roofKind: "gable", balconies: true },
  ],
  apartments: [
    { w: 7.0, d: 5.6, floors: 4, wall: 0xc87a5a, trim: 0xf0e4d0, roof: 0x55504a, roofKind: "flat", balconies: true, tank: true },
    { w: 6.8, d: 5.4, floors: 3, floorH: 2.8, wall: 0x9cc0ac, trim: 0xf6efe2, roof: 0x8a3f34, roofKind: "gable", chimneys: 2 },
    { w: 7.0, d: 5.6, floors: 4, wall: 0xe8e2d6, trim: 0x46627a, roof: 0x4a5058, roofKind: "step", balconies: true },
  ],
  tower: [
    { w: 5.4, d: 5.4, floors: 7, wall: 0x8fa8ba, trim: 0xe8eef2, roof: 0x3b4650, roofKind: "step" },
    { w: 5.2, d: 5.2, floors: 7, wall: 0xb45c46, trim: 0xf0e4d0, roof: 0x55504a, roofKind: "flat", tank: true },
    { w: 5.4, d: 5.0, floors: 6, floorH: 2.8, wall: 0xf0ead8, trim: 0x2a6a5c, roof: 0x2a6a5c, roofKind: "step", balconies: true },
  ],
  shop: [
    { w: 6.6, d: 4.8, floors: 1, floorH: 3.2, wall: 0xf2d6a8, trim: 0x6a4532, roof: 0x8a5a36, roofKind: "gable", shopfront: true, awning: [0xa8622e, 0xf4ead8], sign: 0x6a4532, chimneys: 1 },
    { w: 6.6, d: 4.8, floors: 2, floorH: 2.9, wall: 0xf4c8c0, trim: 0xf6efe2, roof: 0x55504a, roofKind: "flat", shopfront: true, awning: [0xd4546a, 0xf8eedb], sign: 0x8a2e48 },
    { w: 6.8, d: 4.6, floors: 1, floorH: 3.3, wall: 0xcfe0c0, trim: 0x2e5c40, roof: 0x3e6a50, roofKind: "shed", shopfront: true, awning: [0x2e6f56, 0xf4ead8], sign: 0x265842 },
    { w: 6.4, d: 4.8, floors: 2, floorH: 2.9, wall: 0xbcd4e4, trim: 0x2a3e59, roof: 0x2a3e59, roofKind: "gable", shopfront: true, awning: [0x3576a8, 0xf4ead8], sign: 0x2a3e59 },
  ],
  office: [
    { w: 6.8, d: 5.4, floors: 5, floorH: 2.6, wall: 0x6f8ca4, trim: 0xdfe6ea, roof: 0x3b4650, roofKind: "flat", shopfront: true, sign: 0x2a3e59, solar: true },
    { w: 7.0, d: 5.6, floors: 4, floorH: 2.8, wall: 0xd8c8a8, trim: 0x5a4636, roof: 0x55504a, roofKind: "step", shopfront: true, awning: [0x8a3f34, 0xf4ead8] },
  ],
  mall: [
    { w: 8.0, d: 6.2, floors: 2, floorH: 3.2, wall: 0xf0e4d0, trim: 0xb4483a, roof: 0x55504a, roofKind: "step", shopfront: true, awning: [0xb4483a, 0xf8eedb], sign: 0xb4483a },
    { w: 8.0, d: 6.0, floors: 3, floorH: 2.7, wall: 0x4e8a86, trim: 0xf6efe2, roof: 0x2f5a58, roofKind: "flat", shopfront: true, sign: 0xe2a634, solar: true },
  ],
  workshop: [
    { w: 7.2, d: 5.8, floors: 1, floorH: 3.4, wall: 0x9aa4ac, trim: 0x4a5058, roof: 0x8a5a42, roofKind: "shed", gates: 2, stacks: 1 },
    { w: 7.0, d: 5.6, floors: 1, floorH: 3.2, wall: 0xb4684a, trim: 0xf0e4d0, roof: 0x4a5058, roofKind: "gable", gates: 2, chimneys: 1 },
    { w: 7.2, d: 5.8, floors: 2, floorH: 2.7, wall: 0x6e8a6a, trim: 0xe8e2d6, roof: 0x3b4650, roofKind: "flat", gates: 2, tank: true },
  ],
  factory: [
    { w: 8.0, d: 6.6, floors: 2, floorH: 3.0, wall: 0xb05a44, trim: 0xe8dcc4, roof: 0x4a5058, roofKind: "saw", gates: 3, stacks: 2 },
    { w: 8.0, d: 6.4, floors: 2, floorH: 3.2, wall: 0xc4c8c4, trim: 0x3576a8, roof: 0x55606a, roofKind: "step", gates: 3, stacks: 1 },
  ],
  plant: [
    { w: 8.2, d: 6.8, floors: 3, floorH: 2.8, wall: 0x8c9298, trim: 0xe2b13a, roof: 0x3b4650, roofKind: "flat", gates: 3, stacks: 3, tank: true },
    { w: 8.2, d: 6.8, floors: 3, floorH: 3.0, wall: 0x9a5a48, trim: 0xd8d0bc, roof: 0x4a5058, roofKind: "saw", gates: 2, stacks: 3 },
  ],
};

/** Anzahl der Entwürfe inklusive Grundmodell. */
export function variantCount(key: string): number {
  return 1 + (STYLES[key]?.length ?? 0);
}

/** Grundmodell zu einem Entwurf: "cottage~3" gehört zu "cottage". */
export function baseKey(key: string): string {
  const cut = key.indexOf("~");
  return cut < 0 ? key : key.slice(0, cut);
}

/** Solarfeld in Hauskoordinaten: Mitte der Unterseite, Neigung um x (+ = fällt nach vorn ab) und Maßstab. */
export interface SolarMount { x: number; y: number; z: number; tilt: number; scale: number }

const SOLAR_WIDTH = 4.55;
const SOLAR_DEPTH = 1.65;

/** Mitte einer Dachfläche aus pitch(): side 1 = vorn, -1 = hinten. */
function onSlope(wallTop: number, half: number, angle: number, side: 1 | -1, x = 0): SolarMount {
  return { x, y: wallTop + 0.26 / Math.cos(angle) + (half / 2) * Math.tan(angle) + 0.02, z: (side * half) / 2, tilt: side * angle, scale: 1 };
}
/** Schräg aufgestellt: die Vorderkante steht auf der Fläche in Höhe `floor`. */
function onFlat(floor: number, z: number, scale: number, tilt = 0.3): SolarMount {
  return { x: 0, y: floor + (SOLAR_DEPTH / 2) * scale * Math.sin(Math.abs(tilt)) + 0.02, z, tilt, scale };
}

/** Wo das Solarfeld auf diesem Wohnhaus liegt, passend zu Dachform und Aufbauten. */
export function solarMount(key: string): SolarMount {
  const style = STYLES[baseKey(key)]?.[Number(key.split("~")[1] ?? 0) - 1];
  if (!style) {
    // Grundmodelle: hinten sind keine Gauben; beim Hochhaus lehnt es am Dachaufbau
    if (key === "apartments") return onSlope(8.38, 3.05, 0.54, -1, -0.62);
    if (key === "tower") return onFlat(16.53, -2.32, 0.88, -0.95);
    return onSlope(3.22, 2.58, 0.56, -1);
  }
  const top = 0.4 + style.floors * (style.floorH ?? 2.55);
  if (style.roofKind === "gable") return onSlope(top, style.d / 2 + 0.05, 0.58, 1);
  if (style.roofKind === "shed") return { x: 0, y: top + 0.55 + 0.12 / Math.cos(0.17) + 0.02, z: 0, tilt: 0.17, scale: 1 };
  if (style.roofKind === "step") return onFlat(top + 1.93, -0.3, Math.min(1, (style.w * 0.68) / (SOLAR_WIDTH + 0.1)));
  return onFlat(top + 0.16, style.d * 0.32, Math.min(1, (style.w - 0.4) / (SOLAR_WIDTH + 0.1)));
}

export interface SmokeOutlet { x: number; y: number; z: number }

/** Schornsteinköpfe eines Entwurfs (Hauskoordinaten), null beim Grundmodell. Gleiche Maße wie in building(). */
export function variantSmoke(key: string): SmokeOutlet[] | null {
  const s = STYLES[baseKey(key)]?.[Number(key.split("~")[1] ?? 0) - 1];
  if (!s) return null;
  const top = 0.4 + s.floors * (s.floorH ?? 2.55);
  const out: SmokeOutlet[] = [];
  for (let i = 0; i < (s.stacks ?? 0); i += 1) out.push({ x: s.w / 2 - 0.9 - i * 1.3, y: top + 4.35, z: -s.d / 2 + 0.9 });
  if (s.chimneys && s.roofKind === "gable") out.push({ x: s.w * 0.28, y: top + (s.d / 2 + 0.05) * Math.tan(0.58) + 0.88, z: -s.d * 0.18 });
  return out;
}

/** Fester Entwurf je Feld: 0 ist das Grundmodell. */
export function variantKey(key: string, seed: number): string {
  const mixed = Math.imul(seed ^ 0x5bd1e995, 0x27d4eb2d) >>> 0;
  const pick = ((mixed ^ (mixed >>> 15)) >>> 0) % variantCount(key);
  return pick === 0 ? key : `${key}~${pick}`;
}

export function buildingVariants(kit: BuildingKit): Record<string, BuildingDef> {
  const out: Record<string, BuildingDef> = {};
  for (const [key, styles] of Object.entries(STYLES)) styles.forEach((style, i) => (out[`${key}~${i + 1}`] = building(kit, style)));
  return out;
}
