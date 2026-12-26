/** Stand-alone Tourismuszentrum mesh so models.ts (CRLF) stays untouched. */
import { box, compose, type Part } from "./models.ts";

export const TOURISM_MODEL_KEY = "tourism";
export const TOURISM_MODEL_HEIGHT = 6.6;

function tourismParts(): Part[] {
  const wall = 0xefe1c8;
  const trim = 0xc8a478;
  const roof = 0xba5838;
  const roofDark = 0x8a3d26;
  const dark = 0x5c3a2a;
  const gold = 0xf0c96a;
  const ink = 0x2f2620;
  const glass = 0x7cb4cc;
  const plaza = 0xd9cdb4;
  const bush = 0x5d9448;
  return [
    // Flagstone terrace & entrance steps
    box(0, 0.1, 0, 9.0, 0.2, 8.4, plaza),
    box(0, 0.22, 3.85, 3.4, 0.16, 0.85, 0xcabfa8),
    // Main warm-sandstone pavilion + double-tiered terracotta roof
    box(0, 1.75, 0.1, 6.8, 3.2, 5.2, wall),
    box(0, 3.48, 0.1, 7.4, 0.26, 5.8, roofDark),
    box(0, 3.74, 0.1, 6.9, 0.34, 5.3, roof),
    // Upper skylight lantern pavilion with golden globe finial
    box(0, 4.6, 0.1, 2.7, 1.45, 2.7, wall),
    { ...box(0, 4.6, 1.48, 1.8, 0.72, 0.08, glass), window: true },
    box(0, 5.45, 0.1, 3.2, 0.26, 3.2, roof),
    { shape: "cyl", x: 0, y: 6.0, z: 0.1, sx: 0.14, sy: 0.75, sz: 0.14, color: ink },
    { shape: "sphere", x: 0, y: 6.45, z: 0.1, sx: 0.42, sy: 0.42, sz: 0.42, color: gold },
    // Welcoming entrance foyer with timber pergola pillars & arched glass
    box(0, 1.4, 2.9, 4.6, 2.45, 1.45, wall),
    box(0, 2.75, 2.95, 5.1, 0.22, 1.95, roof),
    box(-2.1, 1.35, 3.72, 0.2, 2.4, 0.2, trim),
    box(2.1, 1.35, 3.72, 0.2, 2.4, 0.2, trim),
    { ...box(-1.5, 1.55, 3.65, 1.15, 1.5, 0.08, glass), window: true },
    { ...box(1.5, 1.55, 3.65, 1.15, 1.5, 0.08, glass), window: true },
    box(0, 1.0, 3.66, 1.2, 1.75, 0.1, dark),
    // Parkschild-style golden info crest above entrance
    box(0, 3.45, 2.72, 3.0, 0.96, 0.14, ink),
    box(0, 3.45, 2.8, 2.6, 0.68, 0.08, gold),
    // Planter boxes with flowers & ornamental pavilion kiosk in rear
    box(-3.55, 0.48, 3.3, 1.2, 0.68, 1.0, trim),
    { shape: "sphere", x: -3.55, y: 0.96, z: 3.3, sx: 0.55, sy: 0.45, sz: 0.55, color: 0xe87b68 },
    box(3.55, 0.48, 3.3, 1.2, 0.68, 1.0, trim),
    { shape: "sphere", x: 3.55, y: 1.0, z: 3.3, sx: 0.65, sy: 0.55, sz: 0.65, color: bush },
    { shape: "sphere", x: -3.7, y: 0.95, z: -2.6, sx: 0.72, sy: 0.72, sz: 0.72, color: 0x72a454 },
    box(2.85, 1.65, -2.4, 1.0, 1.55, 1.0, trim),
    { shape: "cone", x: 2.85, y: 2.68, z: -2.4, sx: 0.92, sy: 0.72, sz: 0.92, color: roof },
  ];
}

export function buildTourismModel(): { key: string; height: number; geometry: ReturnType<typeof compose> } {
  return { key: TOURISM_MODEL_KEY, height: TOURISM_MODEL_HEIGHT, geometry: compose(tourismParts()) };
}

export function modelForTourism(): { key: string; height: number } {
  return { key: TOURISM_MODEL_KEY, height: TOURISM_MODEL_HEIGHT };
}
