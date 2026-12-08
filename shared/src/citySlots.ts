import { cleanRoom } from "./protocol.ts";
import { isLevelRoom } from "./levels.ts";
import { saveToCity, type CitySave } from "./save.ts";

export const LIBRARY_KEY = "cityline-library";
export const SLOT_PREFIX = "cityline-city:";
export const LEGACY_SOLO_KEY = "cityline-solo";
export const CLIENT_ID_KEY = "cityline-client-id";
export const THUMB_MAX_CHARS = 48_000;

export function profileLibraryKey(profileId: string): string {
  return `${LIBRARY_KEY}:${profileId}`;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CitySlotMeta {
  id: string;
  name: string;
  savedAt: string;
  population: number;
  funds: number;
  thumb?: string;
}

interface LibraryIndex {
  version: 1;
  ids: string[];
  active: string | null;
}

export interface RoomListEntry {
  code: string;
  name?: string;
  players: number;
  population: number;
  funds: number;
  level?: number | null;
  savedAt?: string;
  thumb?: string;
  /** Players currently in the live room (from the server). */
  hosts?: string[];
}

/** Someone currently online in a coop room. */
export interface OnlinePlayerEntry {
  name: string;
  city: string;
  code: string;
  players: number;
}

const CITY_NAME_POOL = [
  "Silberbach",
  "Nordhafen",
  "Eichenruh",
  "Steinbruch",
  "Sonnenfeld",
  "Mooswinkel",
  "Hochufer",
  "Kieferntal",
  "Sanddorn",
  "Waldheim",
  "Birkenau",
  "Klarwasser",
  "Rotenberg",
  "Seeblick",
  "Falkenhorst",
  "Lindenhof",
  "Grauwald",
  "Blumenfeld",
  "Drosselheim",
  "Muehlenbach",
  "Sternhafen",
  "Tannendorf",
  "Weidenbruck",
  "Goldacker",
  "Nebelkamp",
  "Ahornstein",
  "Freihafen",
  "Quellenau",
  "Bergfried",
  "Schilfbucht",
];

/** Random display name for the new-city field; avoids codes already taken when possible. */
export function suggestCityName(taken: Iterable<string> = []): string {
  const used = new Set([...taken].map((code) => code.toLowerCase()));
  const pool = CITY_NAME_POOL.filter((name) => !used.has(name.toLowerCase()));
  const choices = pool.length > 0 ? pool : CITY_NAME_POOL;
  const pick = choices[Math.floor(Math.random() * choices.length)] ?? "Neustadt";
  if (!used.has(pick.toLowerCase())) return pick;
  for (let n = 2; n < 100; n += 1) {
    const candidate = `${pick}${n}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${pick}${Math.floor(Math.random() * 900 + 100)}`;
}

/** Unique storage/room key. Display names may collide; keys must not. */
export function allocateCityCode(name: string, taken: Iterable<string>): string | null {
  const cleaned = cleanRoom(name);
  if (!cleaned) return null;
  const used = new Set([...taken].map((code) => code.toLowerCase()));
  const root = isLevelRoom(cleaned) ? `s-${cleaned}`.slice(0, 24) : cleaned;
  const fits = (code: string) =>
    code.length >= 2 && code.length <= 24 && !used.has(code) && !isLevelRoom(code);
  if (fits(root)) return root;
  for (let n = 2; n < 10000; n += 1) {
    const suffix = `-${n}`;
    const stem = root.slice(0, Math.max(1, 24 - suffix.length));
    const candidate = `${stem}${suffix}`;
    if (fits(candidate)) return candidate;
  }
  return null;
}

export function slotKey(id: string): string {
  return `${SLOT_PREFIX}${id}`;
}

export function listCitySlots(storage: KeyValueStore, profileId?: string): CitySlotMeta[] {
  migrateLegacySolo(storage);
  const ids = readIndex(storage, profileId).ids;
  const rows: CitySlotMeta[] = [];
  for (const id of ids) {
    const save = loadCitySlot(id, storage);
    if (!save) continue;
    const row: CitySlotMeta = {
      id,
      name: save.name || id,
      savedAt: save.savedAt,
      population: save.meta?.stats?.population ?? 0,
      funds: save.meta?.funds ?? 0,
    };
    const thumb = readThumb(save.thumb);
    if (thumb) row.thumb = thumb;
    rows.push(row);
  }
  return rows;
}

/** Union of city ids in the legacy library and the given profile libraries. */
export function listAllCityIds(storage: KeyValueStore, profileIds: readonly string[] = []): string[] {
  migrateLegacySolo(storage);
  const ids = new Set(readIndex(storage).ids);
  for (const profileId of profileIds) {
    for (const id of readIndex(storage, profileId).ids) ids.add(id);
  }
  return [...ids];
}

/** Copy the unscoped library onto a new profile once, so existing cities stay visible. */
export function adoptLegacyLibrary(storage: KeyValueStore, profileId: string): void {
  if (!profileId) return;
  migrateLegacySolo(storage);
  const next = readIndex(storage, profileId);
  if (next.ids.length > 0) return;
  const legacy = readIndex(storage);
  if (legacy.ids.length === 0) return;
  writeIndex(storage, { version: 1, ids: [...legacy.ids], active: legacy.active }, profileId);
}

export function loadCitySlot(id: string, storage: KeyValueStore): CitySave | null {
  if (!cleanRoom(id)) return null;
  try {
    const raw = storage.getItem(slotKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!saveToCity(parsed)) return null;
    return parsed as CitySave;
  } catch {
    return null;
  }
}

/**
 * Write one slot. Refuses a different city's id, and refuses a blank/stale
 * snapshot over a developed city (never clobber city A with an empty B).
 */
export function writeCitySlot(id: string, save: CitySave, storage: KeyValueStore, profileId?: string): boolean {
  const saveProfile = profileId;
  const code = cleanRoom(id);
  if (!code || isLevelRoom(code)) return false;
  if (save.id && save.id !== code) return false;
  const existing = loadCitySlot(code, storage);
  if (existing && isDeveloped(existing) && !isDeveloped(save) && (save.meta?.tick ?? 0) < (existing.meta?.tick ?? 0)) {
    return false;
  }
  const next: CitySave = { ...save, id: code, name: save.name || existing?.name || code };
  if (!next.thumb && existing?.thumb) next.thumb = existing.thumb;
  storage.setItem(slotKey(code), JSON.stringify(next));
  const index = readIndex(storage, saveProfile);
  if (!index.ids.includes(code)) index.ids.push(code);
  index.active = code;
  writeIndex(storage, index, saveProfile);
  return true;
}

export function deleteCitySlot(id: string, storage: KeyValueStore, profileId?: string): void {
  const code = cleanRoom(id);
  if (!code) return;
  storage.removeItem(slotKey(code));
  const drop = (key?: string) => {
    const index = readIndex(storage, key);
    index.ids = index.ids.filter((entry) => entry !== code);
    if (index.active === code) index.active = index.ids[0] ?? null;
    writeIndex(storage, index, key);
  };
  drop(profileId);
  if (profileId) drop(undefined);
}

export function getActiveCityId(storage: KeyValueStore, profileId?: string): string | null {
  migrateLegacySolo(storage);
  return readIndex(storage, profileId).active;
}

export function setActiveCityId(id: string | null, storage: KeyValueStore, profileId?: string): void {
  const index = readIndex(storage, profileId);
  index.active = id && index.ids.includes(id) ? id : index.ids[0] ?? null;
  writeIndex(storage, index, profileId);
}

export function migrateLegacySolo(storage: KeyValueStore): void {
  const index = readIndex(storage);
  if (index.ids.length > 0) return;
  const raw = storage.getItem(LEGACY_SOLO_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as unknown;
    const city = saveToCity(parsed);
    if (!city) return;
    const save = parsed as CitySave;
    const id = allocateCityCode(save.name || "lokal", index.ids) ?? "lokal";
    writeCitySlot(id, { ...save, id, name: save.name || "lokal" }, storage);
  } catch {
    // Keep the legacy blob; a later visit can try again.
  }
}

export function mergeRoomLists(local: RoomListEntry[], remote: RoomListEntry[]): RoomListEntry[] {
  const map = new Map<string, RoomListEntry>();
  for (const row of local) map.set(row.code, { ...row });
  for (const row of remote) {
    const prev = map.get(row.code);
    const savedAt = [prev?.savedAt, row.savedAt].filter((value): value is string => !!value).sort().at(-1);
    map.set(row.code, {
      code: row.code,
      name: row.name || prev?.name,
      players: row.players,
      population: row.players > 0 ? row.population : row.population || prev?.population || 0,
      funds: row.funds || prev?.funds || 0,
      level: row.level ?? prev?.level ?? null,
      savedAt,
      thumb: prev?.thumb || row.thumb,
      ...(row.hosts && row.hosts.length > 0 ? { hosts: row.hosts } : {}),
    });
  }
  return [...map.values()].sort((a, b) => {
    if (b.players !== a.players) return b.players - a.players;
    const byTime = stamp(b.savedAt) - stamp(a.savedAt);
    if (byTime !== 0) return byTime;
    return (a.name ?? a.code).localeCompare(b.name ?? b.code, "de");
  });
}

function stamp(value?: string): number {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

export function loadOrCreateClientId(storage: KeyValueStore, randomId: () => string): string {
  const existing = storage.getItem(CLIENT_ID_KEY);
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
  const id = randomId().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || `c${Date.now()}`;
  storage.setItem(CLIENT_ID_KEY, id);
  return id;
}

function isDeveloped(save: CitySave): boolean {
  const stats = save.meta?.stats;
  return (stats?.population ?? 0) > 0 || (stats?.jobs ?? 0) > 0;
}

function libraryKey(profileId?: string): string {
  return profileId ? profileLibraryKey(profileId) : LIBRARY_KEY;
}

function readIndex(storage: KeyValueStore, profileId?: string): LibraryIndex {
  try {
    const raw = storage.getItem(libraryKey(profileId));
    if (!raw) return { version: 1, ids: [], active: null };
    const parsed = JSON.parse(raw) as Partial<LibraryIndex>;
    const ids = Array.isArray(parsed.ids)
      ? parsed.ids.filter((id): id is string => typeof id === "string" && !!cleanRoom(id) && !isLevelRoom(id))
      : [];
    const active = typeof parsed.active === "string" && ids.includes(parsed.active) ? parsed.active : ids[0] ?? null;
    return { version: 1, ids, active };
  } catch {
    return { version: 1, ids: [], active: null };
  }
}

function writeIndex(storage: KeyValueStore, index: LibraryIndex, profileId?: string): void {
  storage.setItem(libraryKey(profileId), JSON.stringify(index));
}

function readThumb(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("data:image/") || value.length > THUMB_MAX_CHARS) return undefined;
  return value;
}

export class MemoryStore implements KeyValueStore {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}
