/**
 * Races a city's players lay out themselves, and the duels ridden on them. A duel is open to everybody: ride at the
 * same time, or later against the ghost. Stakes are the players' own Taler. The server keeps all of it per city and
 * decides who won; the rules here are the same on both sides.
 */
import type { MarkBook } from "./marks.ts";

export const RACE_SPORTS = ["skate", "bike", "snow", "jetski", "foot"] as const;
export type RaceSport = (typeof RACE_SPORTS)[number];
/** race: through all gates, fastest wins. points: one minute, most points. tricks: do what the other one did (S.K.A.T.E.). */
export const RACE_MODES = ["race", "points", "tricks"] as const;
export type RaceMode = (typeof RACE_MODES)[number];

export const RACE_MAX_GATES = 16;
export const RACE_MAX_PER_CITY = 24;
export const RACE_STAKES = [0, 25, 100, 250] as const;
export const POINTS_SECONDS = 60;
/** Five tricks, one letter for each that is missed. */
export const TRICK_WORD = "SKATE";
export const TRICK_ROUNDS = TRICK_WORD.length;
/** Metres to either side of a gate's middle that still count. */
export const GATE_REACH = 6;
const MAX_RUN_MS = 10 * 60_000;
const BEST_KEPT = 8;
const GHOSTS_KEPT = 3;
export const GHOST_MAX = 6000;
/** Whoever has started must be back by then. */
export const RIDE_LIMIT_MS = 15 * 60_000;
const OPEN_LIMIT_MS = 7 * 24 * 3_600_000;
const DONE_KEPT_MS = 14 * 24 * 3_600_000;
const MAX_DUELS = 40;
const MAX_RIDERS = 4;

export interface RaceTrack { id: string; name: string; sport: RaceSport; mode: RaceMode; /** x, z of every gate; the first is the start. */ points: number[] }
export interface RaceResult { who: string; name: string; score: number }
export interface DuelEntry { who: string; name: string; /** When this one paid and set off. */ at: number; score: number | null; out?: boolean }
export interface Duel {
  id: string;
  race: string;
  stake: number;
  at: number;
  entries: DuelEntry[];
  /** What the first one landed, for `tricks`. */
  tricks?: string[];
  done?: { at: number; /** Empty = drawn. */ winner: string; pot: number };
}
export interface Race extends RaceTrack { by: string; best: RaceResult[] }
export interface RaceBook { races: Race[]; duels: Duel[]; /** Rides by "race/who" and "duel:who". */ ghosts: Record<string, number[]>; /** Records of single rides, see marks.ts. */ marks?: MarkBook }

export const freshRaceBook = (): RaceBook => ({ races: [], duels: [], ghosts: {} });
export const cleanRaceName = (raw: unknown): string => (typeof raw === "string" ? raw.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) : "");

export function cleanTrack(raw: unknown): Omit<RaceTrack, "id"> | null {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const name = cleanRaceName(from.name);
  const sport = RACE_SPORTS.find((s) => s === from.sport);
  const mode = RACE_MODES.find((m) => m === from.mode);
  if (!name || !sport || !mode || !Array.isArray(from.points)) return null;
  // Sneaking and walking bring no points
  if (mode !== "race" && sport === "foot") return null;
  const most = mode === "race" ? RACE_MAX_GATES : 1;
  const points = from.points.slice(0, most * 2);
  if (points.length % 2 || points.length < (mode === "race" ? 4 : 2) || !points.every((v) => typeof v === "number" && Math.abs(v) <= 4000)) return null;
  const round = (points as number[]).map((v) => Math.round(v * 10) / 10);
  for (let i = 2; i < round.length; i += 2) if (Math.hypot(round[i]! - round[i - 2]!, round[i + 1]! - round[i - 1]!) < 8) return null;
  return { name, sport, mode, points: round };
}

export const cleanGhost = (raw: unknown): number[] => (Array.isArray(raw) && raw.length <= GHOST_MAX && raw.length % 4 === 0 && raw.every((v) => Number.isInteger(v) && Math.abs(v as number) < 100_000) ? (raw as number[]) : []);

export function cleanScore(track: RaceTrack, raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  const score = Math.round(raw);
  if (track.mode === "points") return score >= 0 && score <= 5_000_000 ? score : null;
  if (track.mode === "tricks") return score >= 0 && score <= TRICK_ROUNDS ? score : null;
  // Nothing in the game goes faster than 60 m/s; the straight way between the gates is the least
  return score <= MAX_RUN_MS && score >= (trackLength(track.points) / 60) * 1000 && score > 500 ? score : null;
}

export function trackLength(points: readonly number[]): number {
  let sum = 0;
  for (let i = 2; i < points.length; i += 2) sum += Math.hypot(points[i]! - points[i - 2]!, points[i + 1]! - points[i - 1]!);
  return sum;
}

export const beats = (mode: RaceMode, a: number, b: number): boolean => (mode === "race" ? a < b : a > b);
export const formatScore = (mode: RaceMode, score: number): string =>
  mode === "race" ? `${Math.floor(score / 60_000)}:${((score % 60_000) / 1000).toFixed(1).padStart(4, "0").replace(".", ",")}` : mode === "points" ? `${score.toLocaleString("de-DE")} P` : `${score}/${TRICK_ROUNDS}`;

/** Letters collected so far, "S.K." */
export const lettersFor = (missed: number): string => TRICK_WORD.slice(0, missed).split("").join(".");

/** Puts a ride on the board of its race. Returns its place (0 = best), or -1 when it is not among the best. */
export function enterBest(book: RaceBook, race: Race, result: RaceResult, ghost: number[]): { place: number; record: boolean } {
  if (race.mode === "tricks") return { place: -1, record: false };
  const old = race.best.find((entry) => entry.who === result.who);
  const lead = race.best[0];
  const key = `${race.id}/${result.who}`;
  if (!old || beats(race.mode, result.score, old.score)) {
    race.best = [...race.best.filter((entry) => entry !== old), result].sort((a, b) => (beats(race.mode, a.score, b.score) ? -1 : a.score === b.score ? 0 : 1)).slice(0, BEST_KEPT);
    if (ghost.length > 0) book.ghosts[key] = ghost;
    const keep = new Set(race.best.slice(0, GHOSTS_KEPT).map((entry) => `${race.id}/${entry.who}`));
    for (const name of Object.keys(book.ghosts)) if (name.startsWith(`${race.id}/`) && !keep.has(name)) delete book.ghosts[name];
  }
  return { place: race.best.findIndex((entry) => entry.who === result.who), record: !lead || beats(race.mode, result.score, lead.score) };
}

export type Pay = (who: string, amount: number) => void;

function finish(book: RaceBook, duel: Duel, winner: string, now: number, pay: Pay): void {
  const pot = duel.stake * duel.entries.length;
  duel.done = { at: now, winner, pot };
  if (duel.stake > 0) {
    if (winner) pay(winner, pot);
    else for (const entry of duel.entries) pay(entry.who, duel.stake);
  }
  for (const name of Object.keys(book.ghosts)) if (name.startsWith(`${duel.id}:`)) delete book.ghosts[name];
}

/** Decides what can be decided, gives stakes back that nobody took, forgets old duels. Returns whether anything changed. */
export function settle(book: RaceBook, now: number, pay: Pay): boolean {
  let changed = false;
  book.duels = book.duels.filter((duel) => {
    if (duel.done) {
      if (now - duel.done.at < DONE_KEPT_MS) return true;
      changed = true;
      return false;
    }
    const race = book.races.find((r) => r.id === duel.race);
    for (const entry of duel.entries) {
      if (entry.score !== null || entry.out || now - entry.at < RIDE_LIMIT_MS) continue;
      entry.out = true;
      changed = true;
    }
    const first = duel.entries[0];
    const alone = duel.entries.length === 1;
    if (!race || !first || (alone && (first.out || now - duel.at > OPEN_LIMIT_MS))) {
      for (const entry of duel.entries) if (duel.stake > 0) pay(entry.who, duel.stake);
      for (const name of Object.keys(book.ghosts)) if (name.startsWith(`${duel.id}:`)) delete book.ghosts[name];
      changed = true;
      return false;
    }
    if (alone || duel.entries.some((entry) => entry.score === null && !entry.out)) return true;
    changed = true;
    const home = duel.entries.filter((entry) => entry.score !== null);
    if (race.mode === "tricks" && home.length > 1) {
      // More than half of what was shown has to be done again
      const other = home[1]!;
      finish(book, duel, other.score! * 2 > first.score! ? other.who : first.who, now, pay);
      return true;
    }
    const best = home.reduce<DuelEntry | null>((top, entry) => (!top || beats(race.mode, entry.score!, top.score!) ? entry : top), null);
    finish(book, duel, best && home.filter((entry) => entry.score === best.score).length === 1 ? best.who : "", now, pay);
    return true;
  });
  return changed;
}

export type RaceProblem = "missing" | "full" | "bad" | "poor" | "busy" | "own";

export function openDuel(book: RaceBook, raceId: string, stake: number, rider: { who: string; name: string }, id: string, now: number, take: (who: string, amount: number) => boolean): Duel | RaceProblem {
  if (!book.races.some((race) => race.id === raceId)) return "missing";
  if (!(RACE_STAKES as readonly number[]).includes(stake)) return "bad";
  if (book.duels.filter((duel) => !duel.done).length >= MAX_DUELS) return "full";
  if (book.duels.some((duel) => !duel.done && duel.race === raceId && duel.entries[0]?.who === rider.who)) return "busy";
  if (stake > 0 && !take(rider.who, stake)) return "poor";
  const duel: Duel = { id, race: raceId, stake, at: now, entries: [{ ...rider, at: now, score: null }] };
  book.duels.push(duel);
  return duel;
}

export function joinDuel(book: RaceBook, id: string, rider: { who: string; name: string }, now: number, take: (who: string, amount: number) => boolean): Duel | RaceProblem {
  const duel = book.duels.find((entry) => entry.id === id && !entry.done);
  const race = duel && book.races.find((entry) => entry.id === duel.race);
  if (!duel || !race) return "missing";
  if (duel.entries.some((entry) => entry.who === rider.who)) return "own";
  if (duel.entries.length >= (race.mode === "tricks" ? 2 : MAX_RIDERS)) return "full";
  // There is nothing to repeat yet
  if (race.mode === "tricks" && duel.entries[0]!.score === null) return "busy";
  if (duel.stake > 0 && !take(rider.who, duel.stake)) return "poor";
  duel.entries.push({ ...rider, at: now, score: null });
  return duel;
}

/** A finished ride of somebody who is in the duel. */
export function enterDuel(book: RaceBook, id: string, who: string, score: number, ghost: number[], tricks: readonly string[]): boolean {
  const duel = book.duels.find((entry) => entry.id === id && !entry.done);
  const entry = duel?.entries.find((one) => one.who === who);
  if (!duel || !entry || entry.score !== null || entry.out) return false;
  entry.score = score;
  if (ghost.length > 0) book.ghosts[`${duel.id}:${who}`] = ghost;
  if (entry === duel.entries[0] && tricks.length > 0) duel.tricks = tricks.slice(0, TRICK_ROUNDS).map((name) => name.slice(0, 40));
  return true;
}

/** Gives up. */
export function leaveDuel(book: RaceBook, id: string, who: string): boolean {
  const entry = book.duels.find((duel) => duel.id === id && !duel.done)?.entries.find((one) => one.who === who);
  if (!entry || entry.score !== null || entry.out) return false;
  entry.out = true;
  return true;
}

/** Changes a race or lays a new one. A new line starts with an empty board. */
export function saveTrack(book: RaceBook, id: string | null, track: Omit<RaceTrack, "id">, by: string, freshId: string): Race | RaceProblem {
  const old = id ? book.races.find((race) => race.id === id) : undefined;
  if (id && !old) return "missing";
  if (!old) {
    if (book.races.length >= RACE_MAX_PER_CITY) return "full";
    const race: Race = { ...track, id: freshId, by, best: [] };
    book.races.push(race);
    return race;
  }
  const same = old.sport === track.sport && old.mode === track.mode && old.points.join() === track.points.join();
  if (!same && book.duels.some((duel) => !duel.done && duel.race === old.id)) return "busy";
  Object.assign(old, track);
  if (!same) {
    old.best = [];
    for (const name of Object.keys(book.ghosts)) if (name.startsWith(`${old.id}/`)) delete book.ghosts[name];
  }
  return old;
}

/** Takes a race away; open stakes go back with the next `settle`. */
export function dropRace(book: RaceBook, id: string): boolean {
  const count = book.races.length;
  book.races = book.races.filter((race) => race.id !== id);
  for (const name of Object.keys(book.ghosts)) if (name.startsWith(`${id}/`)) delete book.ghosts[name];
  return book.races.length < count;
}
