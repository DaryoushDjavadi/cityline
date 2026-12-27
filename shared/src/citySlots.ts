import { cleanRoom } from "./protocol.ts";
import { isLevelRoom } from "./levels.ts";
import { cityToSave, saveToCity, type CitySave } from "./save.ts";
import { createMoneytownCity, MONEYTOWN_ID, MONEYTOWN_NAME, MONEYTOWN_START_FUNDS } from "./moneytown.ts";
import {
  CORRUPT_PREFIX,
  EMPTY_SUBSTANCE,
  SHRINK_KEEP,
  TMP_SUFFIX,
  atomicSet,
  backupKey,
  backupToSave,
  backupUsable,
  bestBackup,
  evictBackup,
  needsRestore,
  overwriteVerdict,
  pushBackup,
  readBackups,
  saveSubstance,
  stashCorrupt,
  storageKeys,
  type BackupInfo,
} from "./saveGuard.ts";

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
  /** Set when the saved city looks wiped but a backup still holds a real one. */
  backup?: { savedAt: string; population: number };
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
  /** A local backup of this city is much bigger than the saved one. */
  backup?: { savedAt: string; population: number };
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
  const ids = adoptOrphanSlots(storage, profileId);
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
    const backup = needsRestore(save, storage, id);
    if (backup) row.backup = { savedAt: backup.savedAt, population: backup.population };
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

/**
 * Reading and checking a city takes a while, and the library asks for every one of them every few seconds.
 * The same text always gives the same answer, so it is checked once. Treat the result as read-only.
 */
const readSlots = new Map<string, CitySave | null>();
const READ_SLOTS_KEPT = 24;

function parseSlot(raw: string | null): CitySave | null {
  if (!raw) return null;
  const known = readSlots.get(raw);
  if (known !== undefined) {
    readSlots.delete(raw);
    readSlots.set(raw, known);
    return known;
  }
  let save: CitySave | null = null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (saveToCity(parsed)) save = parsed as CitySave;
  } catch {
    save = null;
  }
  readSlots.set(raw, save);
  if (readSlots.size > READ_SLOTS_KEPT) readSlots.delete(readSlots.keys().next().value!);
  return save;
}

/**
 * Read one slot. If the main key is missing or unreadable, an interrupted write (`:tmp`) or the
 * best backup is returned instead, so a bad key never looks like an empty or missing city.
 */
export function loadCitySlot(id: string, storage: KeyValueStore): CitySave | null {
  if (!cleanRoom(id)) return null;
  try {
    const main = parseSlot(storage.getItem(slotKey(id)));
    if (main) return main;
    const tmp = parseSlot(storage.getItem(`${slotKey(id)}${TMP_SUFFIX}`));
    if (tmp) return tmp;
    const best = bestBackup(storage, id);
    return best ? backupToSave(best.entry, id) : null;
  } catch {
    return null;
  }
}

export type WriteResult = "ok" | "shrink" | "older" | "quota" | "invalid";

/**
 * Write one slot. Refuses a different city's id, and refuses an empty, much smaller or older
 * snapshot over a built city (`force` is for restoring a backup only). The old state goes into
 * a rolling backup first; the write itself is atomic and survives a full storage by dropping
 * the thumbnail and old backups first.
 */
export function writeCitySlotResult(
  id: string,
  save: CitySave,
  storage: KeyValueStore,
  profileId?: string,
  options: { force?: boolean } = {},
): WriteResult {
  const code = cleanRoom(id);
  if (!code || isLevelRoom(code)) return "invalid";
  if (save.id && save.id !== code) return "invalid";
  const key = slotKey(code);
  const rawBefore = safeGet(storage, key);
  const existing = loadCitySlot(code, storage);
  if (existing && !options.force) {
    const verdict = overwriteVerdict(existing, save);
    if (verdict !== "ok") return verdict;
  }
  if (rawBefore && !parseSlot(rawBefore)) stashCorrupt(storage, code, rawBefore);
  const next: CitySave = { ...save, id: code, name: save.name || existing?.name || code };
  if (!next.thumb && existing?.thumb) next.thumb = existing.thumb;
  if (existing) pushBackup(storage, code, existing, next);
  let written = false;
  let current = next;
  for (let attempt = 0; attempt < 16 && !written; attempt += 1) {
    if (atomicSet(storage, key, JSON.stringify(current))) {
      written = true;
      break;
    }
    if (current.thumb) {
      const { thumb: _drop, ...rest } = current;
      current = rest;
      continue;
    }
    if (!evictBackup(storage, code)) break;
  }
  if (!written) return "quota";
  try {
    const index = readIndex(storage, profileId);
    if (!index.ids.includes(code)) index.ids.push(code);
    index.active = code;
    writeIndex(storage, index, profileId);
  } catch {
    // The slot is safe; an unlisted slot is re-adopted by listCitySlots.
  }
  return "ok";
}

export function writeCitySlot(id: string, save: CitySave, storage: KeyValueStore, profileId?: string): boolean {
  return writeCitySlotResult(id, save, storage, profileId) === "ok";
}

/** Put the best snapshot back as the saved city. The replaced state becomes a snapshot itself. */
export function restoreCityBackup(id: string, storage: KeyValueStore, profileId?: string): CitySave | null {
  const code = cleanRoom(id);
  if (!code) return null;
  const best = bestBackup(storage, code);
  const save = best ? backupToSave(best.entry, code) : null;
  if (!save) return null;
  // Last check before anything is overwritten: the restored city must really hold what was promised.
  if (saveSubstance(save) < (best?.entry.sub ?? 0) * SHRINK_KEEP) return null;
  const current = loadCitySlot(code, storage);
  const thumb = current?.thumb;
  const restored: CitySave = { ...save, savedAt: new Date().toISOString() };
  if (thumb) restored.thumb = thumb;
  const result = writeCitySlotResult(code, restored, storage, profileId, { force: true });
  return result === "ok" ? restored : null;
}

export function cityBackups(id: string, storage: KeyValueStore): BackupInfo[] {
  return readBackups(storage, id).map((entry, index) => ({
    index,
    savedAt: entry.savedAt,
    population: entry.population,
    substance: entry.sub,
  }));
}

/** How big (built cells) the saved city is. 0 when missing. */
export function citySlotSubstance(id: string, storage: KeyValueStore): number {
  return saveSubstance(loadCitySlot(id, storage));
}

function safeGet(storage: KeyValueStore, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Slots that exist on disk but are in no library (a lost or unreadable index) join this
 * profile's library, so a damaged index never makes cities disappear.
 */
function adoptOrphanSlots(storage: KeyValueStore, profileId?: string): string[] {
  const index = readIndex(storage, profileId);
  const known = new Set(index.ids);
  const keys = storageKeys(storage);
  if (keys.length === 0) return index.ids;
  for (const key of keys) {
    if (key.startsWith(`${LIBRARY_KEY}:`)) for (const id of readIndexKey(storage, key)) known.add(id);
  }
  for (const id of readIndexKey(storage, LIBRARY_KEY)) known.add(id);
  let changed = false;
  for (const key of keys) {
    if (!key.startsWith(SLOT_PREFIX) || key.endsWith(TMP_SUFFIX)) continue;
    const id = key.slice(SLOT_PREFIX.length);
    if (!cleanRoom(id) || isLevelRoom(id) || known.has(id)) continue;
    index.ids.push(id);
    known.add(id);
    changed = true;
  }
  if (changed) {
    try {
      writeIndex(storage, index, profileId);
    } catch {
      // Listed in memory for this call only.
    }
  }
  return index.ids;
}

function readIndexKey(storage: KeyValueStore, key: string): string[] {
  try {
    const parsed = JSON.parse(storage.getItem(key) ?? "null") as Partial<LibraryIndex> | null;
    return Array.isArray(parsed?.ids) ? parsed.ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function deleteCitySlot(id: string, storage: KeyValueStore, profileId?: string): void {
  const code = cleanRoom(id);
  if (!code) return;
  storage.removeItem(slotKey(code));
  for (const extra of [`${slotKey(code)}${TMP_SUFFIX}`, backupKey(code), `${CORRUPT_PREFIX}${code}`]) {
    try { storage.removeItem(extra); } catch { /* ignore */ }
  }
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
    const hosts = row.players > 0
      ? (row.hosts?.length ? row.hosts : prev?.hosts)
      : undefined;
    map.set(row.code, {
      code: row.code,
      name: row.name || prev?.name,
      players: row.players,
      population: row.players > 0 ? row.population : row.population || prev?.population || 0,
      funds: row.funds || prev?.funds || 0,
      level: row.level ?? prev?.level ?? null,
      savedAt,
      thumb: row.thumb || prev?.thumb,
      ...(row.backup || prev?.backup ? { backup: row.backup ?? prev?.backup } : {}),
      ...(row.hosts && row.hosts.length > 0 ? { hosts: row.hosts } : hosts ? { hosts } : {}),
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
  /** Max total characters (keys + values); 0 = unlimited. Mimics a full localStorage in tests. */
  constructor(private readonly quota = 0) {}
  get length(): number {
    return this.data.size;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  chars(): number {
    let total = 0;
    for (const [key, value] of this.data) total += key.length + value.length;
    return total;
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.quota > 0) {
      const old = this.data.get(key);
      const next = this.chars() - (old === undefined ? 0 : key.length + old.length) + key.length + value.length;
      if (next > this.quota) throw new Error("QuotaExceededError");
    }
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

const MONEYTOWN_SEEDED_KEY = "cityline-moneytown-v2";
const MONEYTOWN_FUNDS_FIX_KEY = "cityline-moneytown-10m-fix-v1";

/**
 * 0.211: Set aside incompatible legacy slots and ensure the ready-to-play sandbox city
 * "Moneytown" is present in the player's city list. Nothing the player built is deleted here.
 */
export function ensureMoneytownSlot(storage: KeyValueStore, profileId?: string): void {
  try {
    // 1. Slots this version cannot read stay out of the list, but their text is kept.
    for (const key of storageKeys(storage)) {
      if (!key.startsWith(SLOT_PREFIX) || key.endsWith(TMP_SUFFIX)) continue;
      const raw = storage.getItem(key);
      if (!raw || parseSlot(raw)) continue;
      const kept = `${CORRUPT_PREFIX}${key.slice(SLOT_PREFIX.length)}`;
      if (atomicSet(storage, kept, raw)) storage.removeItem(key);
    }
    dropEmptyShells(storage);

    // 2. Seed Moneytown once per profile (or if library is empty after the 0.211 reset)
    const seededKey = profileId ? `${MONEYTOWN_SEEDED_KEY}:${profileId}` : MONEYTOWN_SEEDED_KEY;
    const existing = loadCitySlot(MONEYTOWN_ID, storage);
    const alreadySeeded = storage.getItem(seededKey) === "1";
    if (!existing && !alreadySeeded) {
      const city = createMoneytownCity();
      const save = cityToSave(city, MONEYTOWN_NAME, MONEYTOWN_ID);
      writeCitySlotResult(MONEYTOWN_ID, save, storage, profileId, { force: true });
      storage.setItem(seededKey, "1");
    } else if (existing) {
      if (!alreadySeeded) storage.setItem(seededKey, "1");
      // 0.211.2: Restore 10 Mio € once if Moneytown was clamped to 5 Mio € by the old MONEY_CAP.
      const fundsFixKey = profileId ? `${MONEYTOWN_FUNDS_FIX_KEY}:${profileId}` : MONEYTOWN_FUNDS_FIX_KEY;
      if (storage.getItem(fundsFixKey) !== "1") {
        const loaded = saveToCity(existing);
        if (loaded && loaded.funds <= 5_000_000 && loaded.funds >= 4_500_000) {
          loaded.funds = MONEYTOWN_START_FUNDS;
          const updated = cityToSave(loaded, existing.name || MONEYTOWN_NAME, MONEYTOWN_ID);
          writeCitySlotResult(MONEYTOWN_ID, updated, storage, profileId, { force: true });
        }
        storage.setItem(fundsFixKey, "1");
      }
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

const SHELLS_CLEARED_KEY = "cityline-empty-shells-cleared-v1";

/**
 * 0.215.2: "Backup wiederherstellen" used to turn snapshots of the old 64×64 map into empty islands.
 * Remove those empty shells once. A shell carries the clock of its old snapshot, so a city that was
 * only just founded under the same name is never touched. The old snapshots themselves are kept.
 */
export function dropEmptyShells(storage: KeyValueStore): string[] {
  if (storage.getItem(SHELLS_CLEARED_KEY) === "1") return [];
  const dropped: string[] = [];
  for (const key of storageKeys(storage)) {
    if (!key.startsWith(SLOT_PREFIX) || key.endsWith(TMP_SUFFIX)) continue;
    const id = key.slice(SLOT_PREFIX.length);
    const items = readBackups(storage, id);
    if (items.length === 0 || items.some((entry) => backupUsable(entry))) continue;
    const save = parseSlot(safeGet(storage, key));
    if (!save || saveSubstance(save) >= EMPTY_SUBSTANCE) continue;
    const tick = Number(save.meta?.tick) || 0;
    const revision = Number(save.meta?.revision) || 0;
    if (!items.some((entry) => entry.sub >= 10 && entry.tick > 0 && tick >= entry.tick && revision >= entry.revision)) continue;
    storage.removeItem(key);
    dropped.push(id);
  }
  storage.setItem(SHELLS_CLEARED_KEY, "1");
  return dropped;
}
