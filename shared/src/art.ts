/** Pictures the players paint themselves: for boards, clothes, the flag of the city and walls. */

export const ART_KINDS = ["board", "shirt", "flag", "tag"] as const;
export type ArtKind = (typeof ART_KINDS)[number];

/** Pixels of the finished picture. */
export const ART_SIZE: Readonly<Record<ArtKind, readonly [number, number]>> = { board: [192, 768], shirt: [320, 320], flag: [384, 256], tag: [480, 288] };
/** Characters of the data URL. */
export const ART_CHARS = 260_000;
/** So many hang in the studio of a city; the oldest one makes room. */
export const ART_MAX = 60;
/** The last number a design can have on the line: something painted, which one stands in the look of the player. */
export const OWN_BOARD = 15;

export interface ArtEntry { id: string; kind: ArtKind; by: string; at: string }

export const isArtId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{12}$/.test(value);
export const isArtKind = (value: unknown): value is ArtKind => (ART_KINDS as readonly unknown[]).includes(value);
