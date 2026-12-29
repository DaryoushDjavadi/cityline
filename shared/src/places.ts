/** Places with a name: favourite views, districts and streets. Everybody in the city sees the same list. */
export const PLACE_KINDS = ["Lieblingsort", "Viertel", "Straße"] as const;
export const PLACES_MAX = 40;

export interface Place {
  id: number;
  name: string;
  /** Index into PLACE_KINDS. */
  kind: number;
  x: number;
  z: number;
  /** How the camera looked at it: distance, tilt, direction. */
  view?: [distance: number, polar: number, azimuth: number];
}

export function cleanPlace(raw: unknown): Place | null {
  if (!raw || typeof raw !== "object") return null;
  const { id, name, kind, x, z, view } = raw as Record<string, unknown>;
  if (!Number.isInteger(id) || (id as number) < 1 || (id as number) > 9999 || typeof name !== "string") return null;
  if (!Number.isInteger(kind) || !PLACE_KINDS[kind as number] || typeof x !== "number" || typeof z !== "number" || !(Math.abs(x) <= 1500 && Math.abs(z) <= 1500)) return null;
  const text = name.replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 28);
  if (!text) return null;
  const round = (v: number): number => Math.round(v * 100) / 100;
  const eye = Array.isArray(view) && view.length === 3 && view.every((v) => typeof v === "number" && Number.isFinite(v)) ? view as number[] : null;
  return {
    id: id as number, name: text, kind: kind as number, x: round(x), z: round(z),
    ...(eye ? { view: [Math.round(Math.max(20, Math.min(1400, eye[0]!))), round(Math.max(0.05, Math.min(1.55, eye[1]!))), round(eye[2]! % (Math.PI * 2))] as Place["view"] } : {}),
  };
}

export function cleanPlaces(raw: unknown): Place[] {
  const seen = new Set<number>();
  return (Array.isArray(raw) ? raw : []).map(cleanPlace).filter((place): place is Place => place !== null && !seen.has(place.id) && !!seen.add(place.id)).slice(0, PLACES_MAX);
}

/** The list after adding, changing (same id) or removing; null = not possible. */
export function changePlaces(list: readonly Place[], id: number, place: Place | null): Place[] | null {
  const known = list.some((entry) => entry.id === id);
  if (!place) return known ? list.filter((entry) => entry.id !== id) : null;
  if (place.id !== id || (!known && list.length >= PLACES_MAX)) return null;
  return known ? list.map((entry) => (entry.id === id ? place : entry)) : [...list, place];
}

export const freePlaceId = (list: readonly Place[]): number => list.reduce((most, place) => Math.max(most, place.id), 0) + 1;

/* ---------------------------------------------------------------- album */

export const ALBUM_MAX = 24;
/** Characters of the data URL. */
export const ALBUM_PHOTO_CHARS = 460_000;

export interface AlbumPhoto { id: string; text: string; by: string; at: string }
