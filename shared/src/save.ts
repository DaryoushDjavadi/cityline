import { afterLoadCity, createCity } from "./city.ts";
import { goalMask } from "./goals.ts";
import { buildMeta } from "./sim.ts";
import { asUint8Array, packCells, writeCity, type CityState, type SimMeta } from "./types.ts";

/** 0.211: Bumped to version 2 for 128x128 big map reset (discards legacy 64x64 v1 saves cleanly). */
export const SAVE_VERSION = 2 as const;

export interface CitySave {
  version: typeof SAVE_VERSION;
  gridSize?: number;
  savedAt: string;
  name: string;
  /** Stable slot/room key. Distinct even when two cities share a display name. */
  id?: string;
  meta: SimMeta;
  cells: string;
  gen?: CityState["gen"];
  /** Small JPEG data URL for the lobby card. Optional; older saves omit it. */
  thumb?: string;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const size = 0x8000;
  for (let index = 0; index < bytes.length; index += size) {
    binary += String.fromCharCode(...bytes.subarray(index, index + size));
  }
  return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function cityToSave(city: CityState, name: string, id?: string, thumb?: string): CitySave {
  const save: CitySave = {
    version: SAVE_VERSION,
    gridSize: city.width,
    savedAt: new Date().toISOString(),
    name,
    meta: buildMeta(city),
    cells: bytesToBase64(packCells(city)),
  };
  if (id) save.id = id;
  if (city.gen) save.gen = { ...city.gen };
  if (thumb && thumb.startsWith("data:image/") && thumb.length <= 48_000) save.thumb = thumb;
  return save;
}

export function saveToCity(raw: unknown): CityState | null {
  if (!raw || typeof raw !== "object") return null;
  const save = raw as Partial<CitySave>;
  if (save.version !== SAVE_VERSION || typeof save.cells !== "string" || !save.meta) return null;
  const city = createCity();
  if (typeof save.gridSize === "number" && save.gridSize !== city.width) return null;
  const cells = asUint8Array(base64ToBytes(save.cells));
  if (!cells) return null;
  const count = city.width * city.height;
  const minBytes = count * 5;
  if (cells.length < minBytes) return null;
  writeCity(city, cells, save.meta);
  if (typeof save.meta.goals !== "number") city.goals = goalMask(city);
  if (save.gen && typeof save.gen === "object") city.gen = save.gen as CityState["gen"];
  if (typeof city.tradeHeat !== "number") city.tradeHeat = 0;
  if (!Array.isArray(city.shipments)) city.shipments = [];
  afterLoadCity(city);
  return city;
}
