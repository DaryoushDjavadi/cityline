/** What feasts there are and how the save keeps them (no imports from the city, so that no cycle arises). */
import { DAY_TICKS } from "./climate.ts";

export const FEST_KINDS = ["fire", "party", "fest", "market", "concert", "skate", "surf", "wedding"] as const;
export type FestKind = (typeof FEST_KINDS)[number];

export interface Fest { id: number; kind: FestKind; x: number; z: number; from: number; until: number }

export interface FestInfo { name: string; text: string; cost: number; ticks: number; effect: string; mood: number; mult: number; flat: number; where: "beach" | "square" | "skatepark" | "any" }
export const FEST_INFO: Readonly<Record<FestKind, FestInfo>> = {
  fire: { name: "Lagerfeuer", text: "Zum Dransetzen mit Freunden", cost: 0, ticks: DAY_TICKS / 2, effect: "", mood: 0, mult: 1, flat: 0, where: "beach" },
  party: { name: "Strandparty", text: "Musik, Drinks und Lichterketten im Sand", cost: 1_500, ticks: DAY_TICKS, effect: "beachparty", mood: 0.08, mult: 1, flat: 10, where: "beach" },
  fest: { name: "Stadtfest", text: "Bühne, Buden und nachts Feuerwerk", cost: 4_000, ticks: DAY_TICKS, effect: "fest", mood: 0.12, mult: 1.08, flat: 0, where: "square" },
  market: { name: "Weihnachtsmarkt", text: "Großer Baum, Holzbuden und Punsch, zwei Tage lang", cost: 3_000, ticks: DAY_TICKS * 2, effect: "christmas", mood: 0.07, mult: 1, flat: 25, where: "square" },
  concert: { name: "Konzert", text: "Eine Band spielt unter freiem Himmel", cost: 2_500, ticks: DAY_TICKS * 0.75, effect: "concert", mood: 0.1, mult: 1, flat: 0, where: "square" },
  skate: { name: "Skate-Contest", text: "Am Skatepark. Fahr mit und schlag die anderen", cost: 2_000, ticks: DAY_TICKS, effect: "contest", mood: 0.06, mult: 1, flat: 20, where: "skatepark" },
  surf: { name: "Surf-Contest", text: "Am Strand. Fahr mit und schlag die anderen", cost: 2_000, ticks: DAY_TICKS, effect: "contest", mood: 0.06, mult: 1, flat: 20, where: "beach" },
  wedding: { name: "Hochzeit", text: "Zwei sagen Ja, und alle tanzen", cost: 0, ticks: DAY_TICKS / 2, effect: "", mood: 0, mult: 1, flat: 0, where: "any" },
};

/** Camp fires that burn at the same time. Of the big feasts there is one, and one wedding beside it (wedding.ts). */
export const FIRES_MAX = 4;

export const isFestKind = (raw: unknown): raw is FestKind => FEST_KINDS.includes(raw as FestKind);

export function cleanFests(raw: unknown): Fest[] {
  return (Array.isArray(raw) ? raw : []).filter((f): f is Fest => !!f && typeof f === "object" && isFestKind(f.kind) && [f.id, f.x, f.z, f.from, f.until].every((v) => typeof v === "number" && Number.isFinite(v)))
    .slice(0, FIRES_MAX + 2).map(({ id, kind, x, z, from, until }) => ({ id, kind, x, z, from, until }));
}
