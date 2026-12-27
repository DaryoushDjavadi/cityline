import { SAVE_VERSION, base64ToBytes, bytesToBase64, saveToCity, type CitySave } from "./save.ts";
import { GRID_SIZE } from "./grid.ts";
import type { CityState } from "./types.ts";

/**
 * Save safety for local cities (and the server): "substance" counts player-built cells, so an
 * empty or freshly generated city can never replace a developed one by accident.
 */

/** Fewer built cells than this counts as "empty" (a fresh map has 0). */
export const EMPTY_SUBSTANCE = 6;
/** A write that keeps less than this share of the stored city's substance is refused. */
export const SHRINK_KEEP = 0.5;
/** A backup is offered once the saved city holds less than this share of the best backup. */
export const RESTORE_BELOW = 0.35;
export const BACKUP_COUNT = 3;
/** Rolling backups are taken at most this often (a shrink always forces one). */
export const BACKUP_EVERY_MS = 10 * 60 * 1000;
export const BACKUP_PREFIX = "cityline-backup:";
export const TMP_SUFFIX = ":tmp";
export const CORRUPT_PREFIX = "cityline-corrupt:";

export interface StoreLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function backupKey(id: string): string {
  return `${BACKUP_PREFIX}${id}`;
}

/** Number of cells with a road, zone, service, cable, pipe or monorail. Terrain and trees do not count. */
export function citySubstance(city: CityState): number {
  let total = 0;
  for (let index = 0; index < city.roads.length; index += 1) {
    if (city.roads[index] || city.zones[index] || city.services[index] || city.lines[index] || city.pipes[index] || city.rail[index]) total += 1;
  }
  return total;
}

const STRIDES = [12, 11, 10, 9, 8, 5];

/** Same count straight from packed cells (no city object needed). Returns -1 if the layout is unknown. */
export function packedSubstance(packed: Uint8Array, count = GRID_SIZE * GRID_SIZE): number {
  const postTail = count * 8 * 2;
  let stride = 0;
  for (const candidate of STRIDES) {
    if (packed.length === count * candidate || packed.length === count * candidate + postTail) {
      stride = candidate;
      break;
    }
  }
  if (!stride) return -1;
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const offset = index * stride;
    if (packed[offset] || packed[offset + 1] || packed[offset + 4] || (stride >= 8 && (packed[offset + 5] || packed[offset + 6])) || (stride >= 12 && packed[offset + 11])) total += 1;
  }
  return total;
}

const substanceCache = new WeakMap<object, number>();

export function saveSubstance(save: CitySave | null | undefined): number {
  if (!save || typeof save.cells !== "string") return 0;
  const cached = substanceCache.get(save);
  if (cached !== undefined) return cached;
  let value = -1;
  try {
    value = packedSubstance(base64ToBytes(save.cells));
    if (value < 0) {
      const city = saveToCity(save);
      value = city ? citySubstance(city) : 0;
    }
  } catch {
    value = 0;
  }
  substanceCache.set(save, value);
  return value;
}

export type WriteVerdict = "ok" | "shrink" | "older";

/**
 * May `next` replace `existing`? Refuses an empty or much smaller city over a built one, and an
 * older revision (stale tab, stale room) that is not bigger.
 */
export function overwriteVerdict(existing: CitySave | null, next: CitySave): WriteVerdict {
  if (!existing) return "ok";
  const before = saveSubstance(existing);
  if (before < EMPTY_SUBSTANCE) return "ok";
  const after = saveSubstance(next);
  if (after < before * SHRINK_KEEP) return "shrink";
  const oldRev = Number(existing.meta?.revision) || 0;
  const newRev = Number(next.meta?.revision) || 0;
  if (newRev < oldRev && after <= before) return "older";
  return "ok";
}

// ── compact snapshots ────────────────────────────────────────────────

export interface BackupEntry {
  /** Wall clock (ms) when the snapshot was taken. */
  at: number;
  savedAt: string;
  name: string;
  id: string;
  sub: number;
  population: number;
  tick: number;
  revision: number;
  meta: CitySave["meta"];
  gen?: CitySave["gen"];
  /** Map width when the snapshot was taken. Older snapshots omit it; then the cell data decides. */
  grid?: number;
  /** Run-length encoded packed cells (base64). */
  rle: string;
}

export interface BackupInfo {
  index: number;
  savedAt: string;
  population: number;
  substance: number;
}

export function rleEncode(bytes: Uint8Array): string {
  const out: number[] = [];
  let index = 0;
  while (index < bytes.length) {
    const value = bytes[index];
    let run = 1;
    while (index + run < bytes.length && bytes[index + run] === value) run += 1;
    index += run;
    let rest = run;
    while (rest >= 0x80) {
      out.push((rest & 0x7f) | 0x80);
      rest = Math.floor(rest / 128);
    }
    out.push(rest, value);
  }
  return bytesToBase64(Uint8Array.from(out));
}

export function rleDecode(text: string): Uint8Array {
  const data = base64ToBytes(text);
  const out: number[] = [];
  let index = 0;
  while (index < data.length) {
    let run = 0;
    let shift = 1;
    for (;;) {
      const byte = data[index];
      index += 1;
      run += (byte & 0x7f) * shift;
      if (byte < 0x80) break;
      shift *= 128;
    }
    const value = data[index];
    index += 1;
    for (let n = 0; n < run; n += 1) out.push(value);
  }
  return Uint8Array.from(out);
}

export function makeBackup(save: CitySave, id: string): BackupEntry {
  return {
    at: Date.now(),
    savedAt: save.savedAt,
    name: save.name,
    id,
    sub: saveSubstance(save),
    population: save.meta?.stats?.population ?? 0,
    tick: Number(save.meta?.tick) || 0,
    revision: Number(save.meta?.revision) || 0,
    meta: save.meta,
    ...(save.gen ? { gen: save.gen } : {}),
    ...(save.gridSize ? { grid: save.gridSize } : {}),
    rle: rleEncode(base64ToBytes(save.cells)),
  };
}

const usableCache = new Map<string, boolean>();

/**
 * Does this snapshot fit today's map? Snapshots from before a map change (64×64 until 0.210) hold cells of
 * another layout. Read as if they were current they turn into an empty island, so they are never restored.
 */
export function backupUsable(entry: BackupEntry): boolean {
  if (typeof entry.grid === "number" && entry.grid !== GRID_SIZE) return false;
  const key = `${entry.id}:${entry.at}:${entry.sub}:${entry.rle.length}`;
  const cached = usableCache.get(key);
  if (cached !== undefined) return cached;
  let usable = false;
  try {
    const kept = packedSubstance(rleDecode(entry.rle));
    // The cells must still hold the city the snapshot claims to be.
    usable = kept >= 0 && kept >= entry.sub * SHRINK_KEEP;
  } catch {
    usable = false;
  }
  usableCache.set(key, usable);
  return usable;
}

export function backupToSave(entry: BackupEntry, id: string): CitySave | null {
  try {
    if (!backupUsable(entry)) return null;
    const save: CitySave = {
      version: SAVE_VERSION,
      gridSize: GRID_SIZE,
      savedAt: entry.savedAt,
      name: entry.name,
      id,
      meta: entry.meta,
      cells: bytesToBase64(rleDecode(entry.rle)),
    };
    if (entry.gen) save.gen = entry.gen;
    return saveToCity(save) ? save : null;
  } catch {
    return null;
  }
}

function isEntry(value: unknown): value is BackupEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<BackupEntry>;
  return typeof row.rle === "string" && typeof row.sub === "number" && typeof row.at === "number" && !!row.meta;
}

/** Last snapshots read per city: the library asks for them every few seconds. */
const backupMemo = new Map<string, { raw: string; items: BackupEntry[] }>();

export function readBackups(storage: StoreLike, id: string): BackupEntry[] {
  try {
    const raw = storage.getItem(backupKey(id));
    if (!raw) return [];
    const known = backupMemo.get(id);
    if (known?.raw === raw) return [...known.items];
    const parsed = JSON.parse(raw) as { items?: unknown };
    const items = Array.isArray(parsed.items) ? parsed.items.filter(isEntry) : [];
    backupMemo.set(id, { raw, items });
    return [...items];
  } catch {
    return [];
  }
}

function writeBackups(storage: StoreLike, id: string, items: BackupEntry[]): void {
  if (items.length === 0) storage.removeItem(backupKey(id));
  else storage.setItem(backupKey(id), JSON.stringify({ v: 1, items }));
}

/** Index of the entry to drop when over the limit: old-map snapshots first, then the oldest one that is not the biggest city. */
function dropIndex(items: BackupEntry[]): number {
  for (let index = items.length - 1; index >= 0; index -= 1) if (!backupUsable(items[index])) return index;
  let best = 0;
  for (let index = 1; index < items.length; index += 1) {
    if (items[index].sub > items[best].sub) best = index;
  }
  for (let index = items.length - 1; index >= 0; index -= 1) if (index !== best) return index;
  return items.length - 1;
}

export function listBackups(storage: StoreLike, id: string): BackupInfo[] {
  return readBackups(storage, id).map((entry, index) => ({
    index,
    savedAt: entry.savedAt,
    population: entry.population,
    substance: entry.sub,
  }));
}

/** The fullest snapshot that fits today's map (ties: newest). */
export function bestBackup(storage: StoreLike, id: string): { entry: BackupEntry; index: number } | null {
  const items = readBackups(storage, id);
  let best = -1;
  for (let index = 0; index < items.length; index += 1) {
    if (!backupUsable(items[index])) continue;
    if (best < 0 || items[index].sub > items[best].sub) best = index;
  }
  return best < 0 ? null : { entry: items[best], index: best };
}

/**
 * Take a snapshot of `existing` before it is replaced. Rolling (≤ BACKUP_COUNT, throttled);
 * a big shrink always snapshots. Never throws; quota trouble just skips the snapshot.
 */
export function pushBackup(storage: StoreLike, id: string, existing: CitySave, next?: CitySave, now = Date.now()): void {
  try {
    const sub = saveSubstance(existing);
    if (sub < EMPTY_SUBSTANCE) return;
    const items = readBackups(storage, id);
    const newest = items[0];
    if (newest && newest.savedAt === existing.savedAt && newest.sub === sub) return;
    const shrinking = next ? saveSubstance(next) < sub * 0.8 : false;
    if (newest && !shrinking && now - newest.at < BACKUP_EVERY_MS) return;
    const entry = makeBackup(existing, id);
    entry.at = now;
    const merged = [entry, ...items];
    while (merged.length > BACKUP_COUNT) merged.splice(dropIndex(merged), 1);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        writeBackups(storage, id, merged);
        return;
      } catch {
        if (!evictBackup(storage, id)) {
          if (merged.length > 1) merged.splice(dropIndex(merged), 1);
          else return;
        }
      }
    }
  } catch {
    // A missing snapshot is never worth losing the real save.
  }
}

export function storageKeys(storage: StoreLike): string[] {
  const store = storage as StoreLike & { length?: number; key?: (index: number) => string | null };
  const keys: string[] = [];
  if (typeof store.length !== "number" || typeof store.key !== "function") return keys;
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (key) keys.push(key);
  }
  return keys;
}

/**
 * Free space by dropping one snapshot: other cities' oldest first, then this city's older
 * ones (its newest and its biggest stay as long as possible). False when nothing is left to drop.
 */
export function evictBackup(storage: StoreLike, keepId: string): boolean {
  const others: { id: string; items: BackupEntry[] }[] = [];
  for (const key of storageKeys(storage)) {
    if (!key.startsWith(BACKUP_PREFIX)) continue;
    const id = key.slice(BACKUP_PREFIX.length);
    if (id === keepId) continue;
    const items = readBackups(storage, id);
    if (items.length === 0) {
      try { storage.removeItem(key); } catch { /* ignore */ }
      continue;
    }
    others.push({ id, items });
  }
  // Pass 1: a city with several snapshots loses its oldest spare; pass 2: a single snapshot.
  for (const minimum of [2, 1]) {
    let victim: { id: string; items: BackupEntry[] } | null = null;
    for (const row of others) {
      if (row.items.length < minimum) continue;
      if (!victim || (row.items[row.items.length - 1].at < victim.items[victim.items.length - 1].at)) victim = row;
    }
    if (victim) {
      const items = victim.items.slice();
      items.splice(minimum >= 2 ? dropIndex(items) : 0, 1);
      writeBackups(storage, victim.id, items);
      return true;
    }
  }
  const own = readBackups(storage, keepId);
  if (own.length > 1) {
    own.splice(dropIndex(own), 1);
    writeBackups(storage, keepId, own);
    return true;
  }
  return false;
}

/** Keep the raw text of a slot that no longer parses, so a bad version never silently vanishes. */
export function stashCorrupt(storage: StoreLike, id: string, raw: string): void {
  try {
    storage.setItem(`${CORRUPT_PREFIX}${id}`, raw.slice(0, 400_000));
  } catch {
    // Quota: nothing more to do.
  }
}

/**
 * Atomic swap: write a temp key, read it back, then write the real key. A failed or partial
 * write never touches the old value.
 */
export function atomicSet(storage: StoreLike, key: string, value: string): boolean {
  const tmp = `${key}${TMP_SUFFIX}`;
  try {
    storage.setItem(tmp, value);
    if (storage.getItem(tmp) !== value) throw new Error("verify");
    storage.setItem(key, value);
    try { storage.removeItem(tmp); } catch { /* ignore */ }
    return storage.getItem(key) === value;
  } catch {
    try { storage.removeItem(tmp); } catch { /* ignore */ }
    return false;
  }
}

/** True when the saved city looks wiped while a snapshot still holds a real one. */
export function needsRestore(save: CitySave | null, storage: StoreLike, id: string): BackupInfo | null {
  const best = bestBackup(storage, id);
  if (!best || best.entry.sub < 10) return null;
  const current = save ? saveSubstance(save) : 0;
  if (current >= best.entry.sub * RESTORE_BELOW) return null;
  return { index: best.index, savedAt: best.entry.savedAt, population: best.entry.population, substance: best.entry.sub };
}
