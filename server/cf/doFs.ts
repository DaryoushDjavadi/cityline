/**
 * The few node:fs functions the game server uses, on the SQLite storage of the Durable Object (see "alias" in
 * wrangler.jsonc). Writes stay in memory for a moment and reach the database together: a city in play is saved every
 * few seconds, and the free plan counts written rows per day.
 */
interface Entry {
  mtimeMs: number;
  size: number;
  /** Set while the content is not in the database yet. */
  data?: string | Uint8Array;
}

const FLUSH_MS = 15_000;
/** One database row holds at most 2 MB. */
const PART = 500_000;

let storage: DurableObjectStorage | null = null;
const files = new Map<string, Entry>();
const changed = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

const missing = (path: string): Error => Object.assign(new Error(`ENOENT: ${path}`), { code: "ENOENT" });

export function openFiles(from: DurableObjectStorage): void {
  storage = from;
  files.clear();
  changed.clear();
  from.sql.exec("CREATE TABLE IF NOT EXISTS files (path TEXT NOT NULL, part INTEGER NOT NULL, mtime REAL NOT NULL, size INTEGER NOT NULL, data BLOB, PRIMARY KEY (path, part)) WITHOUT ROWID");
  for (const row of from.sql.exec("SELECT path, mtime, size FROM files WHERE part = 0")) {
    files.set(String(row.path), { mtimeMs: Number(row.mtime), size: Number(row.size) });
  }
}

/** Write everything that changed. Called by the timer, after HTTP changes and when a player leaves. */
export function flushFiles(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  const db = storage;
  if (!db || changed.size === 0) return;
  db.transactionSync(() => {
    for (const path of changed) {
      const entry = files.get(path);
      if (entry && entry.data === undefined) continue;
      const parts: (string | Uint8Array)[] = [];
      if (entry?.data !== undefined) {
        for (let at = 0; at === 0 || at < entry.data.length; at += PART) parts.push(entry.data.slice(at, at + PART));
      }
      parts.forEach((data, part) => {
        db.sql.exec("INSERT OR REPLACE INTO files (path, part, mtime, size, data) VALUES (?, ?, ?, ?, ?)", path, part, entry!.mtimeMs, entry!.size, data);
      });
      db.sql.exec("DELETE FROM files WHERE path = ? AND part >= ?", path, parts.length);
    }
  });
  for (const path of changed) {
    const entry = files.get(path);
    if (entry) delete entry.data;
  }
  changed.clear();
}

function touch(path: string): void {
  changed.add(path);
  timer ??= setTimeout(flushFiles, FLUSH_MS);
}

function read(path: string): string | Uint8Array {
  const entry = files.get(path);
  if (!entry || !storage) throw missing(path);
  if (entry.data !== undefined) return entry.data;
  const parts = [...storage.sql.exec("SELECT data FROM files WHERE path = ? ORDER BY part", path)].map((row) => row.data);
  if (typeof parts[0] === "string") return parts.join("");
  return new Uint8Array(Buffer.concat(parts.map((part) => new Uint8Array(part as ArrayBuffer))));
}

export function existsSync(path: string): boolean {
  if (files.has(path)) return true;
  const inside = path.endsWith("/") ? path : `${path}/`;
  for (const name of files.keys()) if (name.startsWith(inside)) return true;
  return false;
}

export function mkdirSync(): void {}

export function readdirSync(path: string): string[] {
  const inside = path.endsWith("/") ? path : `${path}/`;
  const names = new Set<string>();
  for (const name of files.keys()) if (name.startsWith(inside)) names.add(name.slice(inside.length).split("/")[0]!);
  return [...names].sort();
}

export function readFileSync(path: string, encoding?: string): string | Buffer {
  const data = read(path);
  if (encoding) return typeof data === "string" ? data : Buffer.from(data).toString("utf8");
  return Buffer.from(data as string);
}

export function writeFileSync(path: string, data: string | Uint8Array): void {
  // The time also tells two versions of the same size apart
  const mtimeMs = Math.max(Date.now(), (files.get(path)?.mtimeMs ?? 0) + 1);
  files.set(path, { mtimeMs, size: data.length, data: typeof data === "string" ? data : new Uint8Array(data) });
  touch(path);
}

export function copyFileSync(from: string, to: string): void {
  writeFileSync(to, read(from));
}

export function renameSync(from: string, to: string): void {
  const entry = files.get(from);
  if (!entry) throw missing(from);
  files.set(to, { ...entry, data: read(from) });
  files.delete(from);
  // A temporary file that never reached the database costs nothing there
  touch(from);
  touch(to);
}

export function rmSync(path: string, options?: { force?: boolean }): void {
  if (!files.delete(path)) {
    if (options?.force) return;
    throw missing(path);
  }
  touch(path);
}

export function statSync(path: string): { mtimeMs: number; size: number } {
  const entry = files.get(path);
  if (!entry) throw missing(path);
  return { mtimeMs: entry.mtimeMs, size: entry.size };
}
