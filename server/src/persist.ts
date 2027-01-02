import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseIsle } from "../../shared/src/npcTowns.ts";
import { cleanRoom } from "../../shared/src/protocol.ts";
import { SAVE_VERSION, cityToSave, saveToCity, type CitySave } from "../../shared/src/save.ts";
import { MONEYTOWN_ID, MONEYTOWN_NAME, createMoneytownCity } from "../../shared/src/moneytown.ts";
import { BACKUP_COUNT, BACKUP_EVERY_MS, EMPTY_SUBSTANCE, citySubstance, saveSubstance } from "../../shared/src/saveGuard.ts";
import { refreshUtilities } from "../../shared/src/sim.ts";
import type { CityState } from "../../shared/src/types.ts";

// Cloudflare has no file URL; DATA_DIR is always set there
const serverRoot = import.meta.url?.startsWith("file:") ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..") : "/";
// DATA_DIR (e.g. a Render persistent disk at /var/data/rooms) wins; otherwise <repo>/data/rooms.
const directory = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(serverRoot, "../data/rooms");
const seedDirectory = path.join(serverRoot, "seed", "rooms");

seedRooms();

export function storageInfo(): { directory: string; envConfigured: boolean; roomCount: number } {
  let roomCount = 0;
  try {
    roomCount = readdirSync(directory).filter((n) => n.endsWith(".json") && n !== "feedback-status.json").length;
  } catch { /* ignore */ }
  return { directory, envConfigured: Boolean(process.env.DATA_DIR), roomCount };
}

/**
 * 0.211: Set aside room saves of another format (never delete them), copy any valid v2 seeds,
 * and ensure the starter sandbox city "Moneytown" is always ready in the data dir.
 */
function seedRooms(): void {
  try {
    mkdirSync(directory, { recursive: true });

    // 1. Files of another save format are renamed, so they leave the list but stay on disk
    for (const name of readdirSync(directory)) {
      if (name === "feedback-status.json") continue;
      if (!name.includes(".json") || name.includes(".alt-")) continue;
      const full = path.join(directory, name);
      try {
        const parsed = JSON.parse(readFileSync(full, "utf8")) as { version?: unknown; gridSize?: unknown };
        if (parsed?.version !== SAVE_VERSION) {
          renameSync(full, `${full}.alt-v${Number(parsed?.version) || 0}`);
        }
      } catch {
        // Unreadable: loadCityDetailed keeps it aside and falls back to a backup.
      }
    }

    // 2. Copy any valid v2 bundled seeds
    if (existsSync(seedDirectory)) {
      for (const name of readdirSync(seedDirectory)) {
        if (!name.endsWith(".json")) continue;
        const target = path.join(directory, name);
        if (!existsSync(target)) copyFileSync(path.join(seedDirectory, name), target);
      }
    }

    // 3. Auto-seed "Moneytown" if missing
    const mtTarget = path.join(directory, `${MONEYTOWN_ID}.json`);
    if (!existsSync(mtTarget)) {
      const mtCity = createMoneytownCity();
      const stored: CitySave & StoredAuth = {
        ...cityToSave(mtCity, MONEYTOWN_NAME, MONEYTOWN_ID),
        rev: randomUUID(),
      };
      writeFileSync(mtTarget, JSON.stringify(stored));
    }
  } catch (error) {
    console.warn("Seed-Städte konnten nicht initialisiert werden:", error);
  }
}

export interface RoomListing {
  code: string;
  name: string;
  savedAt: string;
  population: number;
  funds: number;
  players: number;
  level?: number | null;
  /** Address of the city's photo (not the photo itself, so the list stays small). */
  thumb?: string;
  /** Names of players currently in the room. */
  hosts?: string[];
}

/** Someone currently connected in any live room (free play or level). */
export interface OnlinePlayerListing {
  name: string;
  city: string;
  code: string;
  players: number;
}

/** How a room's city was found: a readable file, a rolling backup, or nothing usable. */
export type LoadSource = "file" | "backup" | "missing" | "corrupt";

export function loadCity(code: string): CityState | null {
  return loadCityDetailed(code).city;
}

/**
 * Load a room's city. An unreadable main file falls back to the newest readable `.bakN`. A
 * file that exists but cannot be read at all is kept aside (`.corrupt`) and reported, so the
 * caller never treats it as "new city" and overwrites it.
 */
export function loadCityDetailed(code: string): { city: CityState | null; source: LoadSource } {
  const safe = cleanRoom(code);
  if (!safe) return { city: null, source: "missing" };
  const main = fileFor(safe);
  const hasMain = existsSync(main);
  const found = readValid(safe);
  if (!found) {
    const any = hasMain || backupPaths(safe).some((file) => existsSync(file));
    if (any && hasMain) {
      try { renameSync(main, `${main}.corrupt-${Date.now()}`); } catch { /* keep in place */ }
    }
    return { city: null, source: any ? "corrupt" : "missing" };
  }
  const city = saveToCity(found.save);
  if (!city) return { city: null, source: "corrupt" };
  refreshUtilities(city);
  return { city, source: found.path === main ? "file" : "backup" };
}

export function peekSave(code: string): CitySave | null {
  try {
    const safe = cleanRoom(code);
    return safe ? readValid(safe)?.save ?? null : null;
  } catch {
    return null;
  }
}

function backupPaths(safe: string): string[] {
  const main = fileFor(safe);
  return Array.from({ length: BACKUP_COUNT }, (_unused, index) => `${main}.bak${index + 1}`);
}

function readValid(safe: string): { save: CitySave; path: string } | null {
  for (const file of [fileFor(safe), ...backupPaths(safe)]) {
    try {
      if (!existsSync(file)) continue;
      const parsed = JSON.parse(readFileSync(file, "utf8")) as unknown;
      if (parsed && typeof parsed === "object" && saveToCity(parsed)) return { save: parsed as CitySave, path: file };
    } catch {
      // try the next copy
    }
  }
  return null;
}

/** Rolling copies of the previous file (.bak1 newest). A big shrink always snapshots. */
function rotateBackups(safe: string, before: number, next: CityState): void {
  try {
    const main = fileFor(safe);
    if (!existsSync(main)) return;
    if (before < EMPTY_SUBSTANCE) return;
    const shrinking = citySubstance(next) < before * 0.8;
    const [first, second, third] = backupPaths(safe);
    const age = existsSync(first) ? Date.now() - statSync(first).mtimeMs : Infinity;
    if (!shrinking && age < BACKUP_EVERY_MS) return;
    if (existsSync(second)) copyFileSync(second, third);
    if (existsSync(first)) copyFileSync(first, second);
    copyFileSync(main, first);
  } catch (error) {
    console.warn("Backup der Stadt fehlgeschlagen:", error);
  }
}

/** Server-only fields stored next to a save. Never sent to clients via /api/rooms. */
interface StoredAuth {
  /** sha256 (hex) of the owner key handed out when the city was created or claimed. */
  owner?: string;
  /** Changes on every content save; a POST must name the current rev to overwrite. */
  rev?: string;
}

export interface SaveAuth {
  /** File was written before revisions existed (pre coop-overwrite fix). */
  legacy: boolean;
  owner: string | null;
  rev: string | null;
  tick: number;
}

export interface SaveOptions {
  /** Keep the current rev (content did not change, e.g. evicting an idle room). */
  keepRev?: boolean;
  /** Set a new owner hash (create/claim). Otherwise the stored owner is kept. */
  owner?: string;
  /** Lobby screenshot; when omitted the previous thumb is kept. */
  thumb?: string;
}

export function peekAuth(code: string): SaveAuth | null {
  const raw = peekSave(code) as (CitySave & StoredAuth) | null;
  if (!raw) return null;
  return {
    legacy: typeof raw.rev !== "string",
    owner: typeof raw.owner === "string" ? raw.owner : null,
    rev: typeof raw.rev === "string" ? raw.rev : null,
    tick: Number(raw.meta?.tick) || 0,
  };
}

/** Write the city to disk and return the revision that now identifies it. */
/** What saveCity needs from the previous file (name, owner, revision, thumb, size for the backup rule). */
interface SaveMeta {
  name?: string;
  owner?: string;
  rev?: string;
  thumb?: string;
  substance: number;
}

/**
 * 0.138: the running server saved every room every 8 ticks by first reading, parsing and fully validating the
 * previous file just to learn its name, owner, revision and size. Now it remembers what it wrote itself; when
 * the file on disk is still exactly that write (same mtime and size), the read is skipped. Any other writer
 * changes the file, and then it is read from disk as before.
 */
const lastWritten = new Map<string, { mtimeMs: number; size: number; meta: SaveMeta }>();

function previousMeta(safe: string): SaveMeta | null {
  const hit = lastWritten.get(safe);
  if (hit) {
    try {
      const stat = statSync(fileFor(safe));
      if (stat.mtimeMs === hit.mtimeMs && stat.size === hit.size) return hit.meta;
    } catch {
      // fall through to the disk read
    }
    lastWritten.delete(safe);
  }
  const previous = peekSave(safe) as (CitySave & StoredAuth) | null;
  return previous ? { name: previous.name, owner: previous.owner, rev: previous.rev, thumb: previous.thumb, substance: saveSubstance(previous) } : null;
}

export function saveCity(code: string, city: CityState, name?: string, options: SaveOptions = {}): string | null {
  const safe = cleanRoom(code);
  // Islands of computer people follow from their code: nothing to keep
  if (!safe || parseIsle(safe)) return null;
  mkdirSync(directory, { recursive: true });
  const previous = previousMeta(safe);
  const label = (name && name.trim()) || previous?.name || safe;
  const owner = options.owner ?? previous?.owner;
  const rev = options.keepRev && typeof previous?.rev === "string" ? previous.rev : randomUUID();
  const thumb = readThumb(options.thumb) ?? readThumb(previous?.thumb);
  const stored: CitySave & StoredAuth = { ...cityToSave(city, label, safe, thumb ?? undefined), rev };
  if (owner) stored.owner = owner;
  if (previous) rotateBackups(safe, previous.substance, city);
  // Write next to the file and rename, so a crash never leaves half a city behind.
  const target = fileFor(safe);
  const temp = `${target}.tmp`;
  const text = JSON.stringify(stored);
  writeFileSync(temp, text);
  renameSync(temp, target);
  try {
    const stat = statSync(target);
    lastWritten.set(safe, { mtimeMs: stat.mtimeMs, size: stat.size, meta: { name: stored.name, owner: stored.owner, rev: stored.rev, thumb: stored.thumb, substance: saveSubstance(stored) } });
  } catch {
    lastWritten.delete(safe);
  }
  return rev;
}

/** Accept a small lobby JPEG/PNG data URL; reject anything else. */
/** Address of a city's photo; it changes with the photo, so the browser may keep it for good. */
export function thumbUrl(code: string, thumb: string): string {
  let hash = 2166136261;
  for (let i = 0; i < thumb.length; i += 7) hash = Math.imul(hash ^ thumb.charCodeAt(i), 16777619);
  return `/api/thumb/${encodeURIComponent(code)}?v=${(hash >>> 0).toString(36)}${thumb.length.toString(36)}`;
}

export function readThumb(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (!value.startsWith("data:image/") || value.length > 48_000) return undefined;
  return value;
}

/** Deleted cities: a device that still has a copy must not put them back by itself. No .json name, so it is never listed as a city. */
const GONE_FILE = "deleted-cities.list";

function goneCities(): string[] {
  try {
    const raw = JSON.parse(readFileSync(path.join(directory, GONE_FILE), "utf8")) as unknown;
    return Array.isArray(raw) ? raw.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

export function cityWasDeleted(code: string): boolean {
  return goneCities().includes(code);
}

export function deleteCity(code: string): boolean {
  const safe = cleanRoom(code);
  if (!safe) return false;
  try {
    writeFileSync(path.join(directory, GONE_FILE), JSON.stringify([safe, ...goneCities().filter((entry) => entry !== safe)].slice(0, 400)));
  } catch { /* the city itself still goes */ }
  let removed = false;
  try {
    rmSync(fileFor(safe));
    removed = true;
  } catch {
    removed = false;
  }
  // A deleted city must not come back from its own backups.
  for (const file of backupPaths(safe)) {
    try { rmSync(file, { force: true }); } catch { /* ignore */ }
  }
  return removed;
}

const listed = new Map<string, { mtimeMs: number; size: number; entry: RoomListing }>();

export function savedRooms(): RoomListing[] {
  try {
    return readdirSync(directory)
      .filter((name) => name.endsWith(".json") && name !== "feedback-status.json")
      .flatMap((name) => {
        const code = name.slice(0, -5);
        // Reading and checking every whole city for each visit of the lobby is slow: only changed files are read
        const { mtimeMs, size } = statSync(path.join(directory, name));
        const known = listed.get(code);
        if (known && known.mtimeMs === mtimeMs && known.size === size) return [{ ...known.entry }];
        const raw = peekSave(code);
        if (!raw) return [];
        const city = loadCity(code);
        const entry: RoomListing = {
          code,
          name: raw.name || code,
          savedAt: raw.savedAt ?? "",
          population: city ? countPopulation(city) : raw.meta?.stats?.population ?? 0,
          funds: city?.funds ?? raw.meta?.funds ?? 0,
          players: 0,
          ...(readThumb(raw.thumb) ? { thumb: thumbUrl(code, raw.thumb!) } : {}),
        };
        listed.set(code, { mtimeMs, size, entry });
        return [{ ...entry }];
      });
  } catch {
    return [];
  }
}

function countPopulation(city: CityState): number {
  let population = 0;
  for (let index = 0; index < city.levels.length; index += 1) {
    if (city.zones[index] === 1) population += city.levels[index] * 12;
  }
  return population;
}

function fileFor(code: string): string {
  const safe = cleanRoom(code);
  if (!safe) throw new Error("bad city code");
  return path.join(directory, `${safe}.json`);
}
