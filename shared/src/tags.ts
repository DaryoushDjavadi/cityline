/** Graffiti: painted pictures sprayed on the walls of the city. */
import { isArtId } from "./art.ts";

export interface WallTag {
  id: number;
  art: string;
  /** The building it is on. */
  cell: number;
  /** Middle of the picture on the wall, metres of the world. */
  x: number;
  y: number;
  z: number;
  /** Where the wall looks to (0 = +z). */
  yaw: number;
  /** Width; the height follows from the picture. */
  w: number;
  by: string;
}

/** More than that would only cost frames: the oldest is painted over. */
export const TAG_MAX = 60;
export const TAG_SIZES = [3, 2.4, 1.8, 1.3] as const;
/** Height for each metre of width. */
export const TAG_TALL = 0.6;

const round = (value: number): number => Math.round(value * 100) / 100;

export function cleanTag(raw: unknown): WallTag | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, art, cell, x, y, z, yaw, w, by } = raw as Record<string, unknown>;
  for (const value of [x, y, z, yaw, w]) if (typeof value !== "number" || !(Math.abs(value) < 5000)) return null;
  if (!isArtId(art) || !Number.isInteger(id) || (id as number) < 0 || !Number.isInteger(cell) || (cell as number) < 0 || (w as number) < 1 || (w as number) > 4) return null;
  return { id: id as number, art, cell: cell as number, x: round(x as number), y: round(y as number), z: round(z as number), yaw: Math.round((yaw as number) * 1000) / 1000, w: round(w as number), by: typeof by === "string" ? by.replace(/[<>&"]/g, "").trim().slice(0, 24) : "" };
}

export function cleanTags(raw: unknown): WallTag[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  return raw.map(cleanTag).filter((tag): tag is WallTag => tag !== null && !seen.has(tag.id) && (seen.add(tag.id), true)).slice(-TAG_MAX);
}

/** On the same wall, more than a corner over each other. */
export const tagsMeet = (a: WallTag, b: WallTag): boolean =>
  Math.cos(a.yaw - b.yaw) > 0.8 && Math.hypot(a.x - b.x, a.z - b.z) < (a.w + b.w) * 0.36 && Math.abs(a.y - b.y) < (a.w + b.w) * 0.36 * TAG_TALL;

/** A new one covers what was there. */
export function addTag(tags: readonly WallTag[], tag: WallTag): WallTag[] {
  const id = tags.reduce((most, one) => Math.max(most, one.id), 0) + 1;
  return [...tags.filter((one) => !tagsMeet(one, tag)), { ...tag, id }].slice(-TAG_MAX);
}
