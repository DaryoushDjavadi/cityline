/** Records of a city: the three best of every kind of ride, one place per person. Kept next to the races. */
export type MarkSport = "skate" | "snow" | "wake" | "surf" | "bike" | "water" | "bmx" | "drive";

export interface MarkKind {
  id: string;
  sport: MarkSport;
  /** What the ride reports (sportGoals.hit). */
  what: string;
  name: string;
  unit: "Punkte" | "s" | "m";
  /** Nobody honest gets above. */
  most: number;
}

const kind = (sport: MarkSport, what: string, name: string, unit: MarkKind["unit"], most: number): MarkKind => ({ id: `${sport}-${what}`, sport, what, name, unit, most });
export const MARK_KINDS: readonly MarkKind[] = [
  kind("skate", "points", "Beste Fahrt", "Punkte", 50_000_000),
  kind("skate", "combo", "Beste Kombo", "Punkte", 20_000_000),
  kind("snow", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("snow", "air", "Längster Flug", "s", 20),
  kind("wake", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("wake", "air", "Längster Flug", "s", 12),
  kind("surf", "points", "Beste Session", "Punkte", 20_000_000),
  kind("bike", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("bike", "wheelie", "Längster Wheelie", "s", 600),
  kind("water", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("water", "height", "Höchster Sprung", "m", 60),
  kind("bmx", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("bmx", "combo", "Beste Kombo", "Punkte", 20_000_000),
  kind("drive", "points", "Beste Fahrt", "Punkte", 20_000_000),
  kind("drive", "driftpoints", "Bester Drift", "Punkte", 1_000_000),
];
export const MARK_PLACES = 3;

export interface MarkEntry { who: string; name: string; score: number; at: number }
export type MarkBook = Record<string, MarkEntry[]>;

const byId = new Map(MARK_KINDS.map((entry) => [entry.id, entry]));

export function cleanMark(id: string, raw: unknown): number | null {
  const mark = byId.get(id);
  if (!mark || typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0 || raw > mark.most) return null;
  return mark.unit === "Punkte" ? Math.round(raw) : Math.round(raw * 10) / 10;
}

/** Changes the book; returns the place (1 = city record) of every value that got in. */
export function enterMarks(book: MarkBook, rider: { who: string; name: string }, raw: unknown, now: number): Record<string, number> {
  const places: Record<string, number> = {};
  if (!raw || typeof raw !== "object") return places;
  for (const { id } of MARK_KINDS) {
    const score = cleanMark(id, (raw as Record<string, unknown>)[id]);
    if (!score) continue;
    const list = book[id] ?? [];
    const own = list.find((entry) => entry.who === rider.who);
    if (own && own.score >= score) continue;
    const next = [...list.filter((entry) => entry.who !== rider.who), { ...rider, score, at: now }].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, MARK_PLACES);
    const place = next.findIndex((entry) => entry.who === rider.who) + 1;
    if (place === 0) continue;
    book[id] = next;
    places[id] = place;
  }
  return places;
}

export const markText = (id: string, score: number): string => {
  const unit = byId.get(id)?.unit ?? "Punkte";
  return unit === "Punkte" ? `${score.toLocaleString("de-DE")} Punkte` : `${score.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${unit}`;
};
