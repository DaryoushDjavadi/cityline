/** Who is married to whom: a player and a resident, or two players just for fun. Kept in the progress of the city, without imports from it. */
export type LookRecord = Record<string, string | number>;
export interface Couple {
  /** Profile of the player who asked, and the name. */
  a: string;
  an: string;
  /** What they wore, so that everybody sees them at the arch. Null = a look made from the name. */
  al: LookRecord | null;
  /** A resident ("ped-…") or the profile of the other player. */
  b: string;
  bn: string;
  bl: LookRecord | null;
  /** Day of the city, and the feast (festState.ts) where it happens. */
  day: number;
  fest: number;
}
export const COUPLES_MAX = 24;
/** Hearts it takes before somebody says yes. */
export const HEARTS_WED = 85;
/** What the partner cooks is better than what a housemate cooks. */
export const MEAL_WED = { minutes: 15, more: 0.4 } as const;
/** Two players who are married earn a little more while both are there. */
export const PAIR_BONUS = 0.1;
/** How long the ceremony takes before the dancing starts, seconds. */
export const CEREMONY = 38;

const WHO = /^[\w-]{1,48}$/;
export const isResident = (id: string): boolean => /^ped-\d{1,6}-\d{1,2}-\d{1,2}$/.test(id);
const text = (value: unknown): string => (typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 32) : "");

function cleanLook(raw: unknown): LookRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: LookRecord = {};
  for (const [key, value] of Object.entries(raw).slice(0, 32)) {
    if (!/^[a-zA-Z]{1,20}$/.test(key)) continue;
    if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string" && /^[\w-]{0,24}$/.test(value)) out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

export function cleanCouple(raw: unknown): Couple | null {
  const { a, an, al, b, bn, bl, day, fest } = (raw ?? {}) as Record<string, unknown>;
  if (typeof a !== "string" || !WHO.test(a) || isResident(a) || typeof b !== "string" || !WHO.test(b) || a === b || !text(an) || !text(bn)) return null;
  const whole = (value: unknown): number => (Number.isInteger(value) && (value as number) >= 0 && (value as number) < 1e8 ? value as number : 0);
  return { a, an: text(an), al: cleanLook(al), b, bn: text(bn), bl: cleanLook(bl), day: whole(day), fest: whole(fest) };
}
export function cleanCouples(raw: unknown): Couple[] {
  const taken = new Set<string>();
  return (Array.isArray(raw) ? raw : []).map(cleanCouple).filter((pair): pair is Couple => !!pair && !taken.has(pair.a) && !taken.has(pair.b) && !!taken.add(pair.a).add(pair.b)).slice(0, COUPLES_MAX);
}

export const coupleOf = (list: readonly Couple[] | undefined, who: string | null | undefined): Couple | null => (who ? list?.find((pair) => pair.a === who || pair.b === who) ?? null : null);
/** The other half. */
export const partnerOf = (pair: Couple, who: string): { id: string; name: string } => (pair.a === who ? { id: pair.b, name: pair.bn } : { id: pair.a, name: pair.an });

/** A question from player to player on its way through the room. */
export interface Woo { to: string; who: string }
export function cleanWoo(raw: unknown): Woo | null {
  const { to, who } = (raw ?? {}) as Record<string, unknown>;
  return typeof to === "string" && to.length > 0 && to.length <= 64 && typeof who === "string" && WHO.test(who) && !isResident(who) ? { to, who } : null;
}

const LINES: readonly (readonly [string, string])[] = [
  ["{a}, versprichst du, die letzte Pommes immer zu teilen?", "Ja! Meistens."],
  ["{a}, willst du auch dann noch da sein, wenn das Garagentor klemmt?", "Ja, mit Werkzeug!"],
  ["{a}, stehst du zu {b} bei Wind, Regen und Stromausfall?", "Ja, mit Taschenlampe!"],
  ["{a}, gibst du beim Kicker auch mal ein Tor zurück?", "Ja. Eins."],
];
/** What is said at the arch: same words for everybody who watches. */
export function vows(pair: Couple): { at: number; who: string; text: string }[] {
  const seed = (pair.a + pair.b).split("").reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  const one = LINES[seed % LINES.length]!;
  const two = LINES[(seed + 1 + (seed % 3)) % LINES.length]!;
  const [a, b] = [pair.an.split(" ")[0]!, pair.bn.split(" ")[0]!];
  const fill = (line: string, first: string, second: string): string => line.replaceAll("{a}", first).replaceAll("{b}", second);
  return [
    { at: 0.5, who: "", text: `Willkommen zur Hochzeit von ${a} und ${b}!` },
    { at: 10, who: "", text: fill(one[0], a, b) },
    { at: 13.6, who: a, text: one[1] },
    { at: 15.4, who: "", text: fill(two[0], b, a) },
    { at: 19, who: b, text: two[1] },
    { at: 21, who: "", text: "Dann erkläre ich euch hiermit zum lustigsten Paar der Insel!" },
    { at: 25.5, who: "", text: "Ein Hoch auf euch beide! Und jetzt wird getanzt." },
  ];
}
