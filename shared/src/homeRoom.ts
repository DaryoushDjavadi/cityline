/** What friends in the same home share for the moment: music, party, lamps and a thrown ball. Nothing of it is saved. */
import { PIECES_MAX } from "./home.ts";

export interface HomeRoom {
  /** Counts up with every change: the newest wins. */
  at: number;
  /** Record that plays, −1 = none, and how many seconds it has been running. */
  song: number;
  pos: number;
  party: boolean;
  /** Places in the list of pieces: lamps, screens and fires that are off. */
  off: number[];
}
/** What a message about a home can say, and the shortest time between two of them (ms). */
export const HOME_ACTS: ReadonlyMap<string, number> = new Map([["ring", 800], ["open", 800], ["room", 120], ["ball", 350], ["party", 15_000], ["game", 0], ["woo", 4_000], ["yes", 1_000]]);

export function cleanHomeRoom(raw: unknown): HomeRoom | null {
  const { at, song, pos, party, off } = (raw ?? {}) as Record<string, unknown>;
  if (typeof at !== "number" || !Number.isFinite(at) || at < 0 || !Number.isInteger(song) || (song as number) < -1 || (song as number) > 40 || typeof pos !== "number" || !Number.isFinite(pos)) return null;
  return { at, song: song as number, pos: Math.max(0, Math.min(1e6, pos)), party: party === true, off: (Array.isArray(off) ? off : []).filter((n): n is number => Number.isInteger(n) && n >= 0 && n < PIECES_MAX).slice(0, PIECES_MAX) };
}

/** At the pool table, the table football and the arcade machine: a word and numbers, see homeGames.ts. */
export interface HomeGameMessage { piece: number; t: string; d: number[] }
export function cleanHomeGame(raw: unknown): HomeGameMessage | null {
  const { piece, t, d } = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(piece) || (piece as number) < 0 || (piece as number) >= PIECES_MAX || typeof t !== "string" || !/^[a-z]{1,8}$/.test(t)) return null;
  if (!Array.isArray(d) || d.length > 48 || !d.every((n) => typeof n === "number" && Math.abs(n) <= 1e7)) return null;
  return { piece: piece as number, t, d: d as number[] };
}

/** Start and speed of a ball, in metres. */
export interface HomeBall { hoop: number; ball: number[] }
export function cleanHomeBall(raw: unknown): HomeBall | null {
  const { hoop, ball } = (raw ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(hoop) || (hoop as number) < 0 || (hoop as number) >= PIECES_MAX || !Array.isArray(ball) || ball.length !== 6 || !ball.every((n) => typeof n === "number" && Math.abs(n) <= 40)) return null;
  return { hoop: hoop as number, ball: ball as number[] };
}
