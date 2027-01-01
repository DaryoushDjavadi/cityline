/**
 * Fences and walls: short pieces between the points of a fine grid, two to a side of a cell. They take no cell, so they
 * can run along a street, around a house or across a meadow. A piece that a house or a street swallowed stays saved and
 * comes back when the spot is free again.
 */
import { CELL_SIZE } from "./grid.ts";
import { ServiceKind, type CityState } from "./types.ts";

export interface FenceKind { id: string; name: string; blurb: string; cost: number; /** Height in metres. */ tall: number; /** A wall, not a fence: thicker and with other words. */ wall?: true }
/** The order is saved: only add at the end. */
export const FENCE_KINDS: readonly FenceKind[] = [
  { id: "holz", name: "Holzzaun", blurb: "Spitze Bretter aus warmem Holz.", tall: 1.4, cost: 20 },
  { id: "garten", name: "Gartenzaun", blurb: "Niedrig und weiß, für Vorgärten.", tall: 1, cost: 20 },
  { id: "weide", name: "Weidezaun", blurb: "Drei Balken, für Wiesen und Höfe.", tall: 1.3, cost: 15 },
  { id: "hecke", name: "Hecke", blurb: "Dicht und grün.", tall: 1.5, cost: 25 },
  { id: "eisen", name: "Eisenzaun", blurb: "Schwarze Stäbe mit goldenen Spitzen.", tall: 1.8, cost: 40 },
  { id: "piste", name: "Pistenzaun", blurb: "Orangenes Fangnetz für das Skigebiet.", tall: 1.6, cost: 20 },
  { id: "feldstein", name: "Steinmauer", blurb: "Niedrig, aus runden Feldsteinen.", tall: 1, cost: 35, wall: true },
  { id: "ziegel", name: "Ziegelmauer", blurb: "Mannshoch, mit heller Abdeckung.", tall: 2, cost: 45, wall: true },
  { id: "burg", name: "Burgmauer", blurb: "Hoch und dick, mit Zinnen und Türmen.", tall: 3.5, cost: 90, wall: true },
];
/** Added to the kind when the piece is a gate. */
export const FENCE_GATE = 16;
export const FENCE_GATE_COST = 60;
export const FENCE_STEP = CELL_SIZE / 2;
export const FENCE_MAX = 3000;
/** Pieces in one command. */
export const FENCE_LINE = 260;

export const fenceValid = (value: number): boolean => Number.isInteger(value) && value >= 0 && (value & 15) < FENCE_KINDS.length && value < FENCE_GATE * 2;
export const fenceCost = (value: number): number => FENCE_KINDS[value & 15]!.cost + (value & FENCE_GATE ? FENCE_GATE_COST : 0);

/** Grid point plus direction (0 = east, 1 = south) as one number. */
export const fenceId = (city: { width: number }, gx: number, gy: number, dir: number): number => (gy * (city.width * 2 + 1) + gx) * 2 + dir;
export function fenceAt(city: { width: number }, id: number): { gx: number; gy: number; dir: 0 | 1 } {
  const row = city.width * 2 + 1;
  const point = id >> 1;
  return { gx: point % row, gy: Math.floor(point / row), dir: (id & 1) as 0 | 1 };
}
export const fencePoint = (city: { width: number; height: number }, gx: number, gy: number): { x: number; z: number } => ({ x: gx * FENCE_STEP - (city.width * CELL_SIZE) / 2, z: gy * FENCE_STEP - (city.height * CELL_SIZE) / 2 });
export const nearestFencePoint = (city: { width: number; height: number }, x: number, z: number): { gx: number; gy: number } => ({
  gx: Math.max(0, Math.min(city.width * 2, Math.round((x + (city.width * CELL_SIZE) / 2) / FENCE_STEP))),
  gy: Math.max(0, Math.min(city.height * 2, Math.round((z + (city.height * CELL_SIZE) / 2) / FENCE_STEP))),
});

/** The piece whose middle lies nearest to a spot. */
export function nearestFence(city: { width: number; height: number }, x: number, z: number): number {
  const u = (x + (city.width * CELL_SIZE) / 2) / FENCE_STEP;
  const v = (z + (city.height * CELL_SIZE) / 2) / FENCE_STEP;
  const clamp = (n: number, top: number): number => Math.max(0, Math.min(top, n));
  const east = [clamp(Math.floor(u), city.width * 2 - 1), clamp(Math.round(v), city.height * 2)] as const;
  const south = [clamp(Math.round(u), city.width * 2), clamp(Math.floor(v), city.height * 2 - 1)] as const;
  return Math.abs(v - Math.round(v)) <= Math.abs(u - Math.round(u)) ? fenceId(city, east[0], east[1], 0) : fenceId(city, south[0], south[1], 1);
}

/** Pieces from one grid point to another: straight, or with one corner, the longer leg first. */
export function fenceLine(city: { width: number }, ax: number, ay: number, bx: number, by: number): number[] {
  const out: number[] = [];
  const along = (from: number, to: number, fixed: number, dir: 0 | 1): void => {
    for (let i = Math.min(from, to); i < Math.max(from, to); i += 1) out.push(dir === 0 ? fenceId(city, i, fixed, 0) : fenceId(city, fixed, i, 1));
  };
  if (Math.abs(bx - ax) >= Math.abs(by - ay)) {
    along(ax, bx, ay, 0);
    along(ay, by, bx, 1);
  } else {
    along(ay, by, ax, 1);
    along(ax, bx, by, 0);
  }
  return out.slice(0, FENCE_LINE);
}

/** The one or two cells a piece touches: both sides of a cell border, twice the same inside a cell. -1 = beyond the island. */
function sides(city: CityState, id: number): [number, number] {
  const { gx, gy, dir } = fenceAt(city, id);
  const cell = (cx: number, cy: number): number => (cx < 0 || cy < 0 || cx >= city.width || cy >= city.height ? -1 : cy * city.width + cx);
  if (dir === 0) {
    const cx = gx >> 1;
    return gy % 2 === 0 ? [cell(cx, gy / 2 - 1), cell(cx, gy / 2)] : [cell(cx, gy >> 1), cell(cx, gy >> 1)];
  }
  const cy = gy >> 1;
  return gx % 2 === 0 ? [cell(gx / 2 - 1, cy), cell(gx / 2, cy)] : [cell(gx >> 1, cy), cell(gx >> 1, cy)];
}

/** Lots of several cells: nothing may run through them. */
const wide = (kind: number): boolean => ([ServiceKind.Tierpark, ServiceKind.TierparkPart, ServiceKind.Airport, ServiceKind.AirportPart, ServiceKind.Skatepark, ServiceKind.SkateparkPart, ServiceKind.Seaworld, ServiceKind.SeaworldPart] as number[]).includes(kind);

/** Why a piece cannot stand there, or null. */
export function fenceProblem(city: CityState, id: number): string | null {
  const { gx, gy, dir } = fenceAt(city, id);
  if (!Number.isInteger(id) || id < 0 || gx + (dir ? 0 : 1) > city.width * 2 || gy + (dir ? 1 : 0) > city.height * 2) return "Hier hört die Insel auf.";
  const [a, b] = sides(city, id);
  if (a < 0 || b < 0) return "Hier hört die Insel auf.";
  const wet = (i: number): boolean => city.terrain[i] === 1;
  if (wet(a) || wet(b)) return "Im Wasser hält das nicht.";
  const road = (i: number): boolean => (city.roads[i]! & 0b10000) !== 0;
  if (road(a) && road(b)) return "Hier läuft eine Straße. Lass eine Lücke.";
  if (a === b) return city.zones[a] !== 0 || city.levels[a] !== 0 || city.services[a] !== ServiceKind.None ? "Hier steht schon etwas." : null;
  return wide(city.services[a]!) && wide(city.services[b]!) ? "Hier steht schon etwas." : null;
}

/** Saved pieces as they may be used: known kinds only, not too many. */
export function cleanFences(raw: unknown): Record<number, number> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<number, number> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 0 || id > 4_000_000 || typeof value !== "number" || !fenceValid(value)) continue;
    out[id] = value;
    if ((count += 1) >= FENCE_MAX) break;
  }
  return count > 0 ? out : null;
}

export interface FenceChange { /** What is saved afterwards, null = nothing left. */ next: Record<number, number> | null; spent: number; changed: number }
/** Pairs of piece and value, -1 takes it away. What does not fit is left out; the price of what goes comes back. */
export function changeFences(city: CityState, set: readonly number[]): FenceChange {
  const next = { ...(city.progress?.fences ?? {}) };
  let count = Object.keys(next).length;
  let [spent, changed] = [0, 0];
  for (let i = 0; i + 1 < set.length; i += 2) {
    const [id, value] = [set[i]!, set[i + 1]!];
    const old = next[id];
    if (value < 0) {
      if (old === undefined) continue;
      spent -= fenceCost(old);
      delete next[id];
      count -= 1;
    } else {
      if (old === value || fenceProblem(city, id) || (old === undefined && count >= FENCE_MAX)) continue;
      spent += fenceCost(value) - (old === undefined ? 0 : fenceCost(old));
      if (old === undefined) count += 1;
      next[id] = value;
    }
    changed += 1;
  }
  return { next: count > 0 ? next : null, spent, changed };
}
