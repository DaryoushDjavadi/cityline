/**
 * Optional saved state (progress.hunting) & coop sync sanitization for Hunting ("Jagen").
 * Old saves without `progress.hunting` load unchanged.
 */

export const HUNTING_SPECIES_IDS = [
  "deer",
  "boar",
  "fox",
  "hare",
  "duck",
  "pheasant",
  "bear",
  "wolf",
  "white_stag",
] as const;

export type HuntingSpeciesId = (typeof HUNTING_SPECIES_IDS)[number];

export const HUNTING_WEAPON_IDS = ["rifle_basic", "shotgun", "rifle_long", "bow"] as const;
export const HUNTING_SCOPE_IDS = ["scope_4x", "scope_8x", "scope_12x"] as const;
export const HUNTING_LURE_IDS = ["lure_none", "lure_deer", "lure_all"] as const;
export const HUNTING_CAMO_IDS = ["camo_none", "camo_forest", "camo_pro"] as const;

export const HUNTING_GEAR_IDS = [
  ...HUNTING_WEAPON_IDS,
  ...HUNTING_SCOPE_IDS,
  ...HUNTING_LURE_IDS,
  ...HUNTING_CAMO_IDS,
] as const;

export type HuntingGearSaveId = (typeof HUNTING_GEAR_IDS)[number];

const SPECIES_SET = new Set<string>(HUNTING_SPECIES_IDS);
const WEAPON_SET = new Set<string>(HUNTING_WEAPON_IDS);
const SCOPE_SET = new Set<string>(HUNTING_SCOPE_IDS);
const LURE_SET = new Set<string>(HUNTING_LURE_IDS);
const CAMO_SET = new Set<string>(HUNTING_CAMO_IDS);
const GEAR_SET = new Set<string>(HUNTING_GEAR_IDS);

const STARTER_GEAR_IDS: readonly HuntingGearSaveId[] = [
  "rifle_basic",
  "scope_4x",
  "lure_none",
  "camo_none",
];

export interface HuntingSaveRecord {
  count: number;
  maxKg: number;
  maxCm: number;
  lastTick?: number;
}

export interface HuntingSaveState {
  gear: HuntingGearSaveId[];
  weapon: string;
  scope: string;
  lure: string;
  camo: string;
  records: Partial<Record<HuntingSpeciesId, HuntingSaveRecord>>;
  total: number;
  points: number;
  /** Wildlife stock 0..1 (rounded to 3 decimals). */
  stock: number;
}

export interface HuntingCoopMessage {
  op: "kill" | "spook" | "lure";
  kind?: HuntingSpeciesId;
  x: number;
  z: number;
  radius?: number;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

export function isHuntingSpeciesId(v: unknown): v is HuntingSpeciesId {
  return typeof v === "string" && SPECIES_SET.has(v);
}

export function isHuntingGearId(v: unknown): v is HuntingGearSaveId {
  return typeof v === "string" && GEAR_SET.has(v);
}

export function freshHuntingSave(): HuntingSaveState {
  return {
    gear: [...STARTER_GEAR_IDS],
    weapon: "rifle_basic",
    scope: "scope_4x",
    lure: "lure_none",
    camo: "camo_none",
    records: {},
    total: 0,
    points: 0,
    stock: 1,
  };
}

/** Validate and bound an optional `progress.hunting` save block. Returns undefined if empty/default. */
export function cleanHunting(raw: unknown): HuntingSaveState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const src = raw as Partial<HuntingSaveState>;

  const gearSet = new Set<HuntingGearSaveId>(STARTER_GEAR_IDS);
  if (Array.isArray(src.gear)) {
    for (const id of src.gear.slice(0, 32)) {
      if (isHuntingGearId(id)) gearSet.add(id);
    }
  }
  const weapon = typeof src.weapon === "string" && WEAPON_SET.has(src.weapon) && gearSet.has(src.weapon as HuntingGearSaveId)
    ? src.weapon
    : "rifle_basic";
  const scope = typeof src.scope === "string" && SCOPE_SET.has(src.scope) && gearSet.has(src.scope as HuntingGearSaveId)
    ? src.scope
    : "scope_4x";
  const lure = typeof src.lure === "string" && LURE_SET.has(src.lure) && gearSet.has(src.lure as HuntingGearSaveId)
    ? src.lure
    : "lure_none";
  const camo = typeof src.camo === "string" && CAMO_SET.has(src.camo) && gearSet.has(src.camo as HuntingGearSaveId)
    ? src.camo
    : "camo_none";

  const records: Partial<Record<HuntingSpeciesId, HuntingSaveRecord>> = {};
  let sumCount = 0;
  if (src.records && typeof src.records === "object") {
    for (const [id, entry] of Object.entries(src.records).slice(0, 16)) {
      if (!isHuntingSpeciesId(id) || !entry || typeof entry !== "object") continue;
      const r = entry as Partial<HuntingSaveRecord>;
      const count = typeof r.count === "number" && Number.isFinite(r.count)
        ? Math.max(0, Math.min(1_000_000, Math.floor(r.count)))
        : 0;
      if (count <= 0) continue;
      const maxKg = typeof r.maxKg === "number" && Number.isFinite(r.maxKg)
        ? round1(Math.max(0.1, Math.min(1000, r.maxKg)))
        : 1;
      const maxCm = typeof r.maxCm === "number" && Number.isFinite(r.maxCm)
        ? Math.max(5, Math.min(500, Math.round(r.maxCm)))
        : 30;
      const lastTick = typeof r.lastTick === "number" && Number.isFinite(r.lastTick)
        ? Math.max(0, Math.floor(r.lastTick))
        : undefined;
      records[id] = { count, maxKg, maxCm, ...(lastTick !== undefined ? { lastTick } : {}) };
      sumCount += count;
    }
  }

  const rawTotal = typeof src.total === "number" && Number.isFinite(src.total)
    ? Math.max(0, Math.min(1_000_000, Math.floor(src.total)))
    : 0;
  const total = Math.max(rawTotal, sumCount);
  const points = typeof src.points === "number" && Number.isFinite(src.points)
    ? Math.max(0, Math.min(100_000_000, Math.floor(src.points)))
    : 0;
  const stock = typeof src.stock === "number" && Number.isFinite(src.stock)
    ? round3(Math.max(0, Math.min(1, src.stock)))
    : 1;

  const gear = [...gearSet];
  const isDefault =
    gear.length === STARTER_GEAR_IDS.length &&
    weapon === "rifle_basic" &&
    scope === "scope_4x" &&
    lure === "lure_none" &&
    camo === "camo_none" &&
    total === 0 &&
    points === 0 &&
    stock >= 0.999 &&
    Object.keys(records).length === 0;
  if (isDefault) return undefined;

  return { gear, weapon, scope, lure, camo, records, total, points, stock };
}

export function applyHuntingBuy(state: HuntingSaveState | undefined, gearId: string): HuntingSaveState | null {
  if (!isHuntingGearId(gearId)) return null;
  const next = cleanHunting(state) ?? freshHuntingSave();
  if (!next.gear.includes(gearId)) next.gear.push(gearId);
  if (WEAPON_SET.has(gearId)) next.weapon = gearId;
  else if (SCOPE_SET.has(gearId)) next.scope = gearId;
  else if (LURE_SET.has(gearId)) next.lure = gearId;
  else if (CAMO_SET.has(gearId)) next.camo = gearId;
  return next;
}

export function applyHuntingEquip(state: HuntingSaveState | undefined, gearId: string): HuntingSaveState | null {
  if (!isHuntingGearId(gearId)) return null;
  const next = cleanHunting(state) ?? freshHuntingSave();
  if (!next.gear.includes(gearId)) return null;
  if (WEAPON_SET.has(gearId)) next.weapon = gearId;
  else if (SCOPE_SET.has(gearId)) next.scope = gearId;
  else if (LURE_SET.has(gearId)) next.lure = gearId;
  else if (CAMO_SET.has(gearId)) next.camo = gearId;
  return next;
}

export function applyHuntingCatch(
  state: HuntingSaveState | undefined,
  kind: string,
  kg: number,
  cm: number,
  points: number,
  stock: number,
  tick: number,
): HuntingSaveState | null {
  if (!isHuntingSpeciesId(kind)) return null;
  if (!Number.isFinite(kg) || !Number.isFinite(cm) || kg <= 0 || cm <= 0) return null;
  const cleanKg = round1(Math.max(0.1, Math.min(1000, kg)));
  const cleanCm = Math.max(5, Math.min(500, Math.round(cm)));
  const cleanPts = Number.isFinite(points) ? Math.max(0, Math.min(100_000, Math.round(points))) : 0;
  const cleanStock = Number.isFinite(stock) ? round3(Math.max(0, Math.min(1, stock))) : 1;
  const next = cleanHunting(state) ?? freshHuntingSave();
  const prev = next.records[kind];
  next.records[kind] = {
    count: (prev?.count ?? 0) + 1,
    maxKg: prev ? Math.max(prev.maxKg, cleanKg) : cleanKg,
    maxCm: prev ? Math.max(prev.maxCm, cleanCm) : cleanCm,
    lastTick: Math.max(0, Math.floor(tick)),
  };
  next.total += 1;
  next.points = Math.min(100_000_000, next.points + cleanPts);
  next.stock = cleanStock;
  return next;
}

/** Validate a lightweight coop hunting relay event (kill / spook / lure). */
export function cleanHuntingCoopMessage(raw: unknown): HuntingCoopMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (b.op !== "kill" && b.op !== "spook" && b.op !== "lure") return null;
  const x = typeof b.x === "number" && Number.isFinite(b.x) ? Math.max(-2000, Math.min(2000, Math.round(b.x * 10) / 10)) : null;
  const z = typeof b.z === "number" && Number.isFinite(b.z) ? Math.max(-2000, Math.min(2000, Math.round(b.z * 10) / 10)) : null;
  if (x === null || z === null) return null;
  if (b.op === "kill") {
    if (!isHuntingSpeciesId(b.kind)) return null;
    return { op: "kill", kind: b.kind, x, z };
  }
  const radius = typeof b.radius === "number" && Number.isFinite(b.radius)
    ? Math.max(5, Math.min(120, Math.round(b.radius)))
    : 58;
  return { op: b.op, x, z, radius };
}
