/** Stand-alone Tourismuszentrum mesh so models.ts (CRLF) stays untouched. */
import { box, compose, type Part } from "./models.ts";

export const TOURISM_MODEL_KEY = "tourism";
export const TOURISM_MODEL_HEIGHT = 6.4;

function tourismParts(): Part[] {
  const wall = 0xe8d7bf;
  const trim = 0xc4a07a;
  const roof = 0xb85a3a;
  const dark = 0x5c3a2a;
  const gold = 0xf0cd7d;
  const ink = 0x3a2a1e;
  const glass = 0x8eb4c8;
  const plaza = 0xd9cdb4;
  const bush = 0x6e9854;
  return [
    box(0, 0.08, 0, 9.0, 0.16, 8.4, plaza),
    box(0, 1.7, 0.15, 6.6, 3.2, 5.2, wall),
    box(0, 3.45, 0.15, 7.1, 0.28, 5.7, roof, { rx: 0.18 }),
    box(0, 4.55, 0.15, 2.4, 1.5, 2.6, wall),
    box(0, 5.45, 0.15, 2.9, 0.24, 3.1, roof, { rx: 0.2 }),
    { shape: "cyl", x: 0, y: 5.95, z: 0.15, sx: 0.18, sy: 0.7, sz: 0.18, color: ink },
    { shape: "sphere", x: 0, y: 6.35, z: 0.15, sx: 0.42, sy: 0.42, sz: 0.42, color: gold },
    box(0, 1.35, 2.85, 4.2, 2.4, 1.4, wall),
    box(0, 2.65, 2.85, 4.6, 0.22, 1.8, roof, { rx: 0.28 }),
    box(-1.6, 1.55, 3.56, 1.1, 1.5, 0.08, glass),
    box(1.6, 1.55, 3.56, 1.1, 1.5, 0.08, glass),
    box(0, 0.95, 3.58, 1.15, 1.7, 0.1, dark),
    box(0, 3.55, 2.5, 2.8, 1.0, 0.12, ink),
    box(0, 3.55, 2.58, 2.4, 0.7, 0.08, gold),
    box(-3.5, 0.45, 3.4, 1.1, 0.7, 1.0, trim),
    { shape: "sphere", x: 3.6, y: 1.05, z: 3.2, sx: 0.85, sy: 0.85, sz: 0.85, color: bush },
    { shape: "sphere", x: -3.7, y: 0.95, z: -2.6, sx: 0.7, sy: 0.7, sz: 0.7, color: 0x7da85e },
    box(2.8, 1.7, -2.4, 0.9, 1.6, 0.9, trim),
    { shape: "cone", x: 2.8, y: 2.7, z: -2.4, sx: 0.85, sy: 0.7, sz: 0.85, color: roof },
  ];
}

export function buildTourismModel(): { key: string; height: number; geometry: ReturnType<typeof compose> } {
  return { key: TOURISM_MODEL_KEY, height: TOURISM_MODEL_HEIGHT, geometry: compose(tourismParts()) };
}

export function modelForTourism(): { key: string; height: number } {
  return { key: TOURISM_MODEL_KEY, height: TOURISM_MODEL_HEIGHT };
}
