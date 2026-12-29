/** What a player left behind in a city, to tell them what changed when they come back. No page parts in here (tests use it). */
import type { KeyValueStore } from "../../../shared/src/index.ts";

export interface Left { at: number; pop: number; funds: number; rank: number; ach: number }

const KEY = "cityline-zuletzt";
const MOST = 30;
/** Gone for less: they only looked at something else. */
export const AWAY_MS = 2 * 3600_000;

type Book = Record<string, Left>;
const read = (store: KeyValueStore): Book => {
  try {
    const raw = JSON.parse(store.getItem(KEY) ?? "{}") as Book;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  } catch {
    return {};
  }
};

export function leftBehind(store: KeyValueStore, city: string): Left | null {
  const found = read(store)[city];
  return found && [found.at, found.pop, found.funds, found.rank, found.ach].every(Number.isFinite) ? found : null;
}

export function leaveBehind(store: KeyValueStore, city: string, now: Left): void {
  const book = read(store);
  book[city] = now;
  const names = Object.keys(book).sort((a, b) => (book[b]!.at || 0) - (book[a]!.at || 0));
  for (const old of names.slice(MOST)) delete book[old];
  try {
    store.setItem(KEY, JSON.stringify(book));
  } catch {
    // Full or private: then there is no summary next time
  }
}

export interface Change { label: string; value: string; tone: "good" | "bad" | "same" }

const bits = (n: number): number => { let c = 0; for (let v = n >>> 0; v; v &= v - 1) c += 1; return c; };

/** The few things worth a line. Empty when nothing happened. */
export function changesSince(old: Left, now: Left): Change[] {
  const out: Change[] = [];
  const count = (label: string, from: number, to: number, unit = ""): void => {
    const d = Math.round(to - from);
    if (d !== 0) out.push({ label, value: `${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString("de-DE")}${unit}`, tone: d > 0 ? "good" : "bad" });
  };
  count("Einwohner", old.pop, now.pop);
  count("Stadtkasse", old.funds, now.funds, " €");
  const fresh = bits(now.ach & ~old.ach);
  if (fresh > 0) out.push({ label: "Neue Erfolge", value: String(fresh), tone: "good" });
  return out;
}
