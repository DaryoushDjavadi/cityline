/** What a player can change on a snow park piece. No runtime imports: progressState.ts needs this without cycles. */

export interface FunparkTune {
  /** Direction in degrees (0 = +z, 90 = +x). Without it the plain building rotation counts. */
  yaw?: number;
  /** Length of a rail or box in metres. */
  len?: number;
  /** Shift inside and around the cell in metres. */
  dx?: number;
  dz?: number;
  /** How far the back and the front end stand above the snow. For kickers `front` makes the lip higher or lower. */
  back?: number;
  front?: number;
  /** Paint, index into FUNPARK_COLORS. */
  color?: number;
}

export const FUNPARK_COLORS = [
  { name: "Original", hex: 0xd9482c },
  { name: "Rot", hex: 0xd9482c },
  { name: "Orange", hex: 0xe8812d },
  { name: "Gelb", hex: 0xf5b83a },
  { name: "Grün", hex: 0x5f9e4a },
  { name: "Petrol", hex: 0x2f9c9c },
  { name: "Blau", hex: 0x3a7fc4 },
  { name: "Rosa", hex: 0xe57f9c },
  { name: "Pflaume", hex: 0x5b4c58 },
] as const;

export const FUNPARK_MIN_LEN = 5;
export const FUNPARK_MAX_LEN = 16;

const LIMITS: Record<Exclude<keyof FunparkTune, "color" | "yaw">, [number, number]> = {
  len: [FUNPARK_MIN_LEN, FUNPARK_MAX_LEN],
  dx: [-8, 8],
  dz: [-8, 8],
  back: [-1.2, 3.5],
  front: [-1.2, 3.5],
};

/** Keeps only sensible numbers, two decimals each. Null when nothing was changed. */
export function cleanFunparkTune(raw: unknown): FunparkTune | null {
  if (!raw || typeof raw !== "object") return null;
  const from = raw as Record<string, unknown>;
  const out: FunparkTune = {};
  if (typeof from.yaw === "number" && Number.isFinite(from.yaw)) out.yaw = Math.round((((from.yaw % 360) + 360) % 360) * 100) / 100;
  for (const key of ["len", "dx", "dz", "back", "front"] as const) {
    const value = from[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const kept = Math.round(Math.max(LIMITS[key][0], Math.min(LIMITS[key][1], value)) * 100) / 100;
    if (kept !== 0) out[key] = kept;
  }
  if (Number.isInteger(from.color) && (from.color as number) > 0 && (from.color as number) < FUNPARK_COLORS.length) out.color = from.color as number;
  return Object.keys(out).length > 0 ? out : null;
}

export function cloneFunpark(raw: unknown): Record<number, FunparkTune> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<number, FunparkTune> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const cell = Number(key);
    const tune = Number.isInteger(cell) && cell >= 0 && cell < 65536 ? cleanFunparkTune(value) : null;
    if (!tune) continue;
    out[cell] = tune;
    count += 1;
  }
  return count > 0 ? out : undefined;
}
