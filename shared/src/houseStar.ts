/** Hearts for the homes of other players, over all islands. The home with the most of them today is the house of the day. */
import { HOME_KINDS } from "./home.ts";

export interface Heart {
  code: string;
  town: string;
  cell: number;
  name: string;
  kind: number;
  /** Who gave it, unreadable. Never leaves the server. */
  by: string;
  day: number;
}
export interface LikedHouse { code: string; town: string; cell: number; name: string; kind: number; hearts: number }
export interface HouseBoard { today: boolean; houses: LikedHouse[] }

/** How long hearts are remembered, and how many at most. */
export const HEART_DAYS = 14;
export const HEARTS_MAX = 600;
/** One person, one day. */
export const HEARTS_A_DAY = 10;
const BOARD_MAX = 5;

const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.length > 0 ? value.replace(/[<>\u0000-\u001f]/g, "").slice(0, max) || null : null);
const count = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < max;

export function cleanHearts(raw: unknown): Heart[] {
  return (Array.isArray(raw) ? raw : []).slice(-HEARTS_MAX).flatMap((entry) => {
    const { code, town, cell, name, kind, by, day } = (entry ?? {}) as Record<string, unknown>;
    const [c, t, n, b] = [text(code, 64), text(town, 48), text(name, 24), text(by, 64)];
    return c && t && n && b && count(cell, 1_000_000) && count(kind, HOME_KINDS.length) && count(day, 1e6) ? [{ code: c, town: t, cell, name: n, kind, by: b, day }] : [];
  });
}

const same = (a: { code: string; cell: number }, b: { code: string; cell: number }): boolean => a.code === b.code && a.cell === b.cell;
export const heartsOf = (list: readonly Heart[], house: { code: string; cell: number }, day: number): number => list.filter((heart) => heart.day === day && same(heart, house)).length;
export const gave = (list: readonly Heart[], house: { code: string; cell: number }, by: string, day: number): boolean => list.some((heart) => heart.day === day && heart.by === by && same(heart, house));

/** Gives the heart or takes it back; null = enough for today. */
export function toggleHeart(list: readonly Heart[], heart: Heart): Heart[] | null {
  const fresh = list.filter((one) => one.day > heart.day - HEART_DAYS);
  if (gave(fresh, heart, heart.by, heart.day)) return fresh.filter((one) => !(one.day === heart.day && one.by === heart.by && same(one, heart)));
  if (fresh.filter((one) => one.day === heart.day && one.by === heart.by).length >= HEARTS_A_DAY) return null;
  return [...fresh, heart].slice(-HEARTS_MAX);
}

/** The best of today, or of the last day somebody gave a heart. With equally many, whoever had the first one leads. */
export function houseBoard(list: readonly Heart[], day: number): HouseBoard {
  const last = list.reduce((most, heart) => (heart.day <= day && heart.day > most ? heart.day : most), -1);
  const houses = new Map<string, LikedHouse>();
  for (const { code, town, cell, name, kind, day: at } of list) {
    if (at !== last) continue;
    const key = `${code}:${cell}`;
    const known = houses.get(key);
    // The newest heart knows the names of today
    houses.set(key, { code, town, cell, name, kind, hearts: (known?.hearts ?? 0) + 1 });
  }
  return { today: last === day, houses: [...houses.values()].sort((a, b) => b.hearts - a.hearts).slice(0, BOARD_MAX) };
}

/** What the server sent, checked. */
export function cleanBoard(raw: unknown): HouseBoard {
  const { today, houses } = (raw ?? {}) as Partial<HouseBoard>;
  return {
    today: today === true,
    houses: (Array.isArray(houses) ? houses : []).slice(0, BOARD_MAX).flatMap((entry) => {
      const { code, town, cell, name, kind, hearts } = (entry ?? {}) as unknown as Record<string, unknown>;
      const [c, t, n] = [text(code, 64), text(town, 48), text(name, 24)];
      return c && t && n && count(cell, 1_000_000) && count(kind, HOME_KINDS.length) && count(hearts, HEARTS_MAX + 1) ? [{ code: c, town: t, cell, name: n, kind, hearts }] : [];
    }),
  };
}
