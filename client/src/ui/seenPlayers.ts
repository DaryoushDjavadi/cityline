/** Remember player names seen online so the lobby directory keeps offline entries. */

export interface SeenStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SEEN_PLAYERS_KEY = "cityline-seen-players";
const MAX_SEEN = 80;

interface SeenIndex {
  version: 1;
  names: string[];
}

function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ").slice(0, 18);
}

export function listSeenPlayers(storage: SeenStore): string[] {
  try {
    const raw = storage.getItem(SEEN_PLAYERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<SeenIndex>;
    if (!Array.isArray(parsed.names)) return [];
    return parsed.names
      .filter((entry): entry is string => typeof entry === "string")
      .map(cleanName)
      .filter(Boolean)
      .slice(0, MAX_SEEN);
  } catch {
    return [];
  }
}

/** Merge newly seen online names to the front of the remembered list. */
export function rememberPlayers(storage: SeenStore, names: string[]): string[] {
  const incoming = names.map(cleanName).filter(Boolean);
  if (incoming.length === 0) return listSeenPlayers(storage);
  const seen = new Set<string>();
  const next: string[] = [];
  for (const name of [...incoming, ...listSeenPlayers(storage)]) {
    const key = name.toLocaleLowerCase("de-DE");
    if (seen.has(key)) continue;
    seen.add(key);
    next.push(name);
    if (next.length >= MAX_SEEN) break;
  }
  storage.setItem(SEEN_PLAYERS_KEY, JSON.stringify({ version: 1, names: next } satisfies SeenIndex));
  return next;
}
