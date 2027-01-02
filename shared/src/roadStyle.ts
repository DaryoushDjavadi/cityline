/** How a street looks, cell by cell: trees, lanterns and the surface. Kept apart from the roads, so cities without it stay as they were. */
import { AVENUE_FLAG, BRIDGE_FLAG, DIRT_FLAG, ROAD_FLAG } from "./grid.ts";
import type { CityState } from "./types.ts";

// city.ts itself needs this file, so the flags are read here directly
const flag = (bit: number) => (city: CityState, index: number): boolean => index >= 0 && index < city.roads.length && (city.roads[index]! & bit) !== 0;
const [isRoad, isBridge, isAvenue, isDirt] = [flag(ROAD_FLAG), flag(BRIDGE_FLAG), flag(AVENUE_FLAG), flag(DIRT_FLAG)];

/** 0 = as the street comes (an avenue has trees and lanterns, a plain street none). */
export const ROAD_TREES = ["Wie gebaut", "Keine", "Laubbaum", "Tanne", "Zypresse", "Palme"] as const;
export const ROAD_LAMPS = ["Wie gebaut", "Keine", "Kugel", "Altstadt", "Bogen"] as const;
export const ROAD_MUCH = ["Normal", "Wenig", "Viel"] as const;
export const ROAD_TOPS = ["Asphalt", "Betonplatz"] as const;
export interface RoadStyle { trees: number; treeMuch: number; lamps: number; lampMuch: number; top: number }
export const PLAIN_STYLE: RoadStyle = { trees: 0, treeMuch: 0, lamps: 0, lampMuch: 0, top: 0 };
const PARTS = [["trees", 8, ROAD_TREES.length], ["treeMuch", 4, ROAD_MUCH.length], ["lamps", 8, ROAD_LAMPS.length], ["lampMuch", 4, ROAD_MUCH.length], ["top", 2, ROAD_TOPS.length]] as const;
/** At most so many cells in one change. */
export const ROAD_STYLE_CELLS = 400;

export function packRoad(style: RoadStyle): number {
  let out = 0;
  let step = 1;
  for (const [key, room] of PARTS) { out += style[key] * step; step *= room; }
  return out;
}
export function readRoad(packed: number): RoadStyle {
  const out = { ...PLAIN_STYLE };
  let rest = packed;
  for (const [key, room, kinds] of PARTS) { const value = rest % room; out[key] = value < kinds ? value : 0; rest = Math.floor(rest / room); }
  return out;
}
const MOST = PARTS.reduce((all, [, room]) => all * room, 1);
/** The same number for the same look, null = no such look. */
export const cleanRoadStyle = (raw: unknown): number | null => (Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) < MOST ? packRoad(readRoad(raw as number)) : null);

export function cleanRoadStyles(raw: unknown): Record<number, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, number> = {};
  for (const [cell, style] of Object.entries(raw).slice(0, 20_000)) {
    const clean = cleanRoadStyle(style);
    if (clean && /^\d{1,7}$/.test(cell)) out[Number(cell)] = clean;
  }
  return Object.keys(out).length ? out : undefined;
}

export const roadStyle = (city: CityState, index: number): RoadStyle => {
  const packed = city.progress?.roads?.[index];
  return packed ? readRoad(packed) : PLAIN_STYLE;
};
export const canStyleRoad = (city: CityState, index: number): boolean => isRoad(city, index) && !isDirt(city, index) && !isBridge(city, index);
export const isPlaza = (city: CityState, index: number): boolean => {
  const packed = city.progress?.roads?.[index];
  return !!packed && readRoad(packed).top === 1 && canStyleRoad(city, index);
};

/** Trees along one side of a cell (their places from the middle) and the kind, null = none. */
export function roadTrees(city: CityState, index: number): { kind: number; at: readonly number[] } | null {
  const style = roadStyle(city, index);
  const kind = style.trees || (isAvenue(city, index) ? 0 : 1);
  return kind === 1 ? null : { kind, at: style.treeMuch === 1 ? [0] : style.treeMuch === 2 ? [-3.6, -1.2, 1.2, 3.6] : [-2.6, 2.6] };
}
/** The lantern on this cell: 2 globe, 3 old town, 4 arm; 0 = none here. */
export function roadLamp(city: CityState, index: number): number {
  const style = roadStyle(city, index);
  if (style.lamps === 1 || (!style.lamps && !isAvenue(city, index)) || !isRoad(city, index) || isBridge(city, index)) return 0;
  const every = [3, 5, 1][style.lampMuch]!;
  return (index % city.width + Math.floor(index / city.width)) % every === 0 ? style.lamps || 2 : 0;
}

/** The cells of a change as they are afterwards; streets that are gone lose their look. */
export function changeRoadStyles(city: CityState, cells: readonly number[], style: number): { next: Record<number, number> | undefined; changed: number[] } {
  const next: Record<number, number> = {};
  for (const [cell, packed] of Object.entries(city.progress?.roads ?? {})) if (canStyleRoad(city, Number(cell))) next[Number(cell)] = packed;
  const changed = [...new Set(cells)].filter((cell) => canStyleRoad(city, cell) && (next[cell] ?? 0) !== style);
  for (const cell of changed) { if (style) next[cell] = style; else delete next[cell]; }
  return { next: Object.keys(next).length ? next : undefined, changed };
}

const STEPS = [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]] as const;
/** The street a cell belongs to: straight on at crossings, around bends, until it ends. */
export function streetOf(city: CityState, index: number): number[] {
  const seen = new Set([index]);
  const mask = (cell: number): number => city.roads[cell]! & 15;
  const straight = (cell: number): readonly number[] => ((mask(cell) & 5) === 5 || !(mask(cell) & 10) ? [1, 4] : [2, 8]);
  for (const first of mask(index) === 0 ? [] : bits(mask(index)) === 2 ? [1, 2, 4, 8] : straight(index)) {
    let [cell, way] = [index, first];
    while (seen.size < ROAD_STYLE_CELLS && mask(cell) & way) {
      const [, dx, dz] = STEPS.find(([bit]) => bit === way)!;
      const next = cell + dx + dz * city.width;
      if (seen.has(next) || !isRoad(city, next) || isDirt(city, next)) break;
      seen.add(next);
      const back = way === 1 ? 4 : way === 4 ? 1 : way === 2 ? 8 : 2;
      const rest = mask(next) & ~back;
      cell = next;
      if (!(rest & way)) {
        if (bits(rest) !== 1) break;
        way = rest;
      }
    }
  }
  return [...seen].filter((cell) => canStyleRoad(city, cell));
}
const bits = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);

/** Streets side by side around a cell: everything that is part of a square of four. */
export function squareOf(city: CityState, index: number): number[] {
  const w = city.width;
  const road = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < city.height && canStyleRoad(city, y * w + x);
  const wide = (x: number, y: number): boolean => road(x, y) && [[1, 1], [1, -1], [-1, 1], [-1, -1]].some(([dx, dy]) => road(x + dx!, y) && road(x, y + dy!) && road(x + dx!, y + dy!));
  const start = [index % w, Math.floor(index / w)] as const;
  if (!wide(...start)) return [];
  const seen = new Set([index]);
  const open: (readonly [number, number])[] = [start];
  while (open.length && seen.size < ROAD_STYLE_CELLS) {
    const [x, y] = open.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const next = (y + dy) * w + x + dx;
      if (seen.has(next) || !wide(x + dx, y + dy)) continue;
      seen.add(next);
      open.push([x + dx, y + dy]);
    }
  }
  return [...seen];
}
