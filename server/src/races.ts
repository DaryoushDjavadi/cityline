/** Races and duels of a city, one file per city. The rules are in shared/src/race.ts; money moves through the wallets of the profiles. */
import { createHash, randomUUID } from "node:crypto";
import { enterMarks } from "../../shared/src/marks.ts";
import {
  cleanGhost, cleanScore, cleanTrack, dropRace, enterBest, enterDuel, freshRaceBook, joinDuel, leaveDuel, openDuel, saveTrack, settle, type RaceBook,
} from "../../shared/src/race.ts";

export interface RaceDesk {
  read: (city: string) => string | null;
  write: (city: string, text: string) => void;
  /** Money of a profile; false when there is not enough. */
  take: (key: string, amount: number) => boolean;
  pay: (key: string, amount: number) => void;
}

/** The key of a profile stays here, the others only see this. */
export const riderId = (key: string): string => createHash("sha256").update(`rider:${key}`).digest("hex").slice(0, 12);
const shortId = (): string => randomUUID().replaceAll("-", "").slice(0, 10);

export function raceRequest(desk: RaceDesk, city: string, key: string, name: string, body: Record<string, unknown>, now: number): Record<string, unknown> {
  const text = desk.read(city);
  let book: RaceBook = freshRaceBook();
  if (text) book = { ...book, ...(JSON.parse(text) as Partial<RaceBook>) };
  const id = typeof body.id === "string" ? body.id : "";
  const rider = { who: key, name };
  const answer: Record<string, unknown> = { ok: true };
  let changed = settle(book, now, desk.pay);
  const tell = (result: object | string): void => {
    if (typeof result === "string") Object.assign(answer, { ok: false, reason: result });
    else {
      changed = true;
      answer.id = (result as { id: string }).id;
    }
  };
  if (body.op === "save") {
    const track = cleanTrack(body.track);
    tell(track ? saveTrack(book, id || null, track, name, shortId()) : "bad");
  } else if (body.op === "drop") {
    changed = dropRace(book, id) || changed;
  } else if (body.op === "open") tell(openDuel(book, id, Number(body.stake) || 0, rider, shortId(), now, desk.take));
  else if (body.op === "join") tell(joinDuel(book, id, rider, now, desk.take));
  else if (body.op === "quit") changed = leaveDuel(book, id, key) || changed;
  else if (body.op === "ride") {
    const race = book.races.find((entry) => entry.id === id);
    const score = race ? cleanScore(race, body.score) : null;
    if (!race || score === null) tell("bad");
    else {
      const ghost = cleanGhost(body.ghost);
      Object.assign(answer, enterBest(book, race, { ...rider, score }, ghost));
      const tricks = Array.isArray(body.tricks) ? body.tricks.filter((trick): trick is string => typeof trick === "string") : [];
      if (typeof body.duel === "string") answer.counted = enterDuel(book, body.duel, key, score, ghost, tricks);
      changed = true;
    }
  } else if (body.op === "marks") {
    const marks = (book.marks ??= {});
    const places = enterMarks(marks, rider, body.values, now);
    answer.places = places;
    changed = Object.keys(places).length > 0 || changed;
  } else if (body.op === "ghost") {
    const wanted = typeof body.who === "string" ? body.who : "";
    // Asked for with the short id
    const at = Object.keys(book.ghosts).find((entry) => entry.startsWith(id) && riderId(entry.slice(-40)) === wanted);
    return { ok: true, ghost: at ? book.ghosts[at] : [] };
  }
  changed = settle(book, now, desk.pay) || changed;
  if (changed) desk.write(city, JSON.stringify(book));
  const seen = JSON.stringify({ races: book.races, duels: book.duels, marks: book.marks ?? {} }).replace(/"who":"([0-9a-f]{40})"|"winner":"([0-9a-f]{40})"/g, (_all, who: string | undefined, winner: string) => (who ? `"who":"${riderId(who)}"` : `"winner":"${riderId(winner)}"`));
  return { ...answer, ...(JSON.parse(seen) as object), you: riderId(key) };
}
