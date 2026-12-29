/** How a building was made to look by the players: paints, roof, awning, balconies, sign. Missing fields = as built. */
export const LOOK_PAINTS: readonly { name: string; hex: number }[] = [
  { name: "Creme", hex: 0xf6ebd9 }, { name: "Weiß", hex: 0xfbf7ef }, { name: "Gelb", hex: 0xf5b83a }, { name: "Orange", hex: 0xe8652d },
  { name: "Ziegelrot", hex: 0xd9482c }, { name: "Rosa", hex: 0xeeb0a4 }, { name: "Flieder", hex: 0xb79bb8 }, { name: "Pflaume", hex: 0x5b4c58 },
  { name: "Petrol", hex: 0x2f9c9c }, { name: "Mint", hex: 0xa9d8c8 }, { name: "Himmel", hex: 0xa8d3dc }, { name: "Grün", hex: 0x5c9a42 },
  { name: "Salbei", hex: 0xc9d3a4 }, { name: "Holz", hex: 0x9a5f3a }, { name: "Stein", hex: 0xc9bfb4 }, { name: "Dunkel", hex: 0x453b45 },
];
export const LOOK_ROOFS = ["Spitzdach", "Flachdach", "Schrägdach", "Aufbau", "Dachgarten"] as const;
/** Designs besides the first one, at most. */
export const LOOK_FORMS_MAX = 30;
export const LOOK_SIGN_MAX = 14;
/** Buildings painted with one command. */
export const LOOK_CELLS_MAX = 24;

export interface BuildLook {
  /** 0 = the first design, then the others. */
  form?: number;
  /** Indices into LOOK_PAINTS. */
  wall?: number;
  roof?: number;
  trim?: number;
  /** Index into LOOK_ROOFS. */
  top?: number;
  /** Stripes over the ground floor, -1 = none. */
  awning?: number;
  balcony?: boolean;
  sign?: string;
}

const whole = (v: unknown, low: number, high: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= low && v <= high;

export function cleanLookSign(raw: string): string {
  return raw.toLocaleUpperCase("de-DE").replace(/[^A-Z0-9ÄÖÜ !&.+'-]/g, "").replace(/\s+/g, " ").trimStart().slice(0, LOOK_SIGN_MAX);
}

/** Always the same order of fields, so two equal looks read the same. null = nothing changed. */
export function cleanLook(raw: unknown): BuildLook | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const last = LOOK_PAINTS.length - 1;
  const sign = typeof r.sign === "string" ? cleanLookSign(r.sign).trimEnd() : "";
  const look: BuildLook = {
    ...(whole(r.form, 0, LOOK_FORMS_MAX) ? { form: r.form } : {}),
    ...(whole(r.wall, 0, last) ? { wall: r.wall } : {}),
    ...(whole(r.roof, 0, last) ? { roof: r.roof } : {}),
    ...(whole(r.trim, 0, last) ? { trim: r.trim } : {}),
    ...(whole(r.top, 0, LOOK_ROOFS.length - 1) ? { top: r.top } : {}),
    ...(whole(r.awning, -1, last) ? { awning: r.awning } : {}),
    ...(typeof r.balcony === "boolean" ? { balcony: r.balcony } : {}),
    ...(sign ? { sign } : {}),
  };
  return Object.keys(look).length > 0 ? look : null;
}

export function cleanLooks(raw: unknown): Record<number, BuildLook> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, BuildLook> = {};
  for (const [key, value] of Object.entries(raw)) {
    const cell = Number(key);
    const look = Number.isInteger(cell) && cell >= 0 ? cleanLook(value) : null;
    if (look) out[cell] = look;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
